// One fragment per cell. Exchange heat with one disjoint neighbor, resolve
// phase changes and update the air and machines from the same old world.
export const FIELD_UPDATE = `
// Choose left/right, then down/up, visiting every edge once in four ticks.
// Both ends compute equal and opposite transfers, including at saturation.
uint conduct(ivec2 c, uint id, uint e) {
  ivec2 axis = (u_tick & 1u) == 0u ? ivec2(1,0) : ivec2(0,1);
  int parity = (c.x * axis.x + c.y * axis.y + int(u_tick >> 1u)) & 1;
  ivec2 n = c + (parity == 0 ? axis : -axis);
  if (!inBounds(n)) return e;
  uint other = loadState(n).r;
  uint e2 = unpackEnergy(loadEnergy(n));
  if (id == other && e == e2) return e;
  int delta = int(tempFromEnergy(other,e2)) - int(tempFromEnergy(id,e));
  if (delta == 0) return e;
  int k = int((loadProps(id).g + loadProps(other).g) >> 1u);
  int capacity = int(heatCapacity(id) + heatCapacity(other)) >> 1;
  int flux = delta * k * capacity / 16384;
  if (flux == 0 && k > 40) flux = sign(delta);
  return uint(int(e) + clamp(flux, -min(int(e),65535-int(e2)), min(int(e2),65535-int(e))));
}

// A powered pump exchanges a liquid/gas behind the intake with air in
// front. The axis and two-cell pairing prevent two pumps claiming one cell.
bool pumpSwap(ivec2 c, uvec4 s, out ivec2 other) {
  ivec2 axis = (u_tick & 1u) == 0u ? ivec2(1,0) : ivec2(0,1);
  int coord = c.x * axis.x + c.y * axis.y;
  ivec2 d = ((coord + int(u_tick >> 1u)) & 2) == 0 ? axis : -axis;
  other = c + 2 * d;
  if (!inBounds(other)) return false;
  uvec4 pump = loadState(c+d);
  if (pump.r != P_PUMP || pump.b == 0u) return false;
  ivec2 flow = circuitDir4Delta(pump.a);
  bool intake = flow == d;
  if (!intake && flow != -d) return false;
  uvec4 peer = loadState(other);
  uint fluid = intake ? s.r : peer.r;
  uint outlet = intake ? peer.r : s.r;
  return outlet == P_EMPTY && fluid != P_EMPTY && isFluid(loadProps(fluid).b);
}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  uvec4 s = loadState(c);
  uvec4 heat = loadEnergy(c);
  if (!inBounds(c)) {
    outState = s;
    outEnergy = heat;
    return;
  }
  uint oldId = s.r;
  uint e = conduct(c, oldId, unpackEnergy(heat));
  selfUpdate(c, s, e, 11u);
  s.r = phaseForEnergy(s.r, e);
  if (hasFlag(loadProps(s.r).b,FLAG_FLAMMABLE) && tempFromEnergy(s.r,e)>=214u) {
    s = uvec4(P_FIRE,0u,80u,8u);
    e = energyForTemp(P_FIRE,T_FIRE);
  }
  if (s.r == P_SAND && tempFromEnergy(s.r,e)>=225u) {
    s = uvec4(P_GLASS,0u,0u,0u);
  }

  // Fixed cells reflect the pressure field. Glass fractures under a large
  // pressure differential, releasing both the gas and the loose fragments.
  if (s.r == P_GLASS) {
    vec4 face;
    for (int i=0; i<4; i++) {
      ivec2 n = c+DIRS[i];
      face[i] = inBounds(n) ? float(loadState(n).g) : 0.0;
    }
    if (max(abs(face.x-face.z),abs(face.y-face.w)) > 105.0) s.r = P_GRAVEL;
  }
  // A fading trail must not block a later ray, especially directly below
  // a rising rocket. Solid walls still stop both rockets and sparks.
  if (oldId==P_STAR && s.b<32u) {
    for (int i=0; i<4; ++i) {
      ivec2 q = c+DIRS[i];
      if (!inBounds(q)) continue;
      uvec4 n = loadState(q);
      if (n.r==P_STAR && n.b>=32u) launchInto(q,-DIRS[i],n,s,e);
      if (s.b>=32u) break;
    }
  }
  if (loadProps(s.r).a == 0u) {
    s.g = 0u;
    outState = s;
    outEnergy = packEnergy(e);
    return;
  }

  ivec2 peer;
  if (pumpSwap(c,loadState(c),peer)) {
    outState = loadState(peer);
    outState.g = s.g;
    uint peerEnergy = conduct(peer,outState.r,unpackEnergy(loadEnergy(peer)));
    outEnergy = packEnergyKeepBA(peerEnergy, heat.ba);
    return;
  }

  // A damped pressure/velocity stencil. Pressure uses the spare state byte
  // and velocity the spare energy bytes. No extra full-size textures.
  float p = float(s.g);
  vec2 v = vec2(heat.ba)-128.0;
  vec2 grad = vec2(0.0);
  float divergence = 0.0;
  float laplace = 0.0;
  vec2 laplaceV = vec2(0.0);
  vec2 jet = vec2(0.0);
  bool ignite = false;
  bool drain = false;
  for (int i=0; i<4; i++) {
    ivec2 d = DIRS[i];
    ivec2 q = c+d;
    if (!inBounds(q)) continue;
    uvec4 nearCell = loadState(q);
    uint id = nearCell.r;
    if (id == P_FIRE || id == P_SPARK || id == P_LAVA || (id==P_FUSE && nearCell.b==1u)) ignite = true;
    if (id == P_DRAIN && isFluid(loadProps(s.r).b) && (nearCell.b==0u || s.r==nearCell.b)) {
      drain = drain || (u_tick % max(1u,nearCell.a))==0u;
    }
    if (id == P_HEATER && nearCell.b != 0u) addHeat(e,s.r,24u);
    if (id == P_COOLER && nearCell.b != 0u) removeHeat(e,s.r,22u);
    if (s.r==P_EMPTY && id>=P_CLOUD && id<=P_DISPENSER) {
      if (id<=P_BLOOM) growInto(q,-d,nearCell,s,e);
      else if (id==P_FIREWORK || id==P_STAR) launchInto(q,-d,nearCell,s,e);
      else if (id==P_DISPENSER && circuitDir4Delta(nearCell.a)==-d) {
        uint interval = (nearCell.a>>2u)+1u;
        // Stagger a row of outlets without keeping a separate clock.
        if ((u_tick+uint(q.x*37+q.y*11))%interval==0u) {
          uint t;
          makeCell(nearCell.b,s,t);
          e = energyForTemp(s.r,t);
        }
      }
    }
    if (id == P_SPRING || id == P_VENT || id == P_FAN) {
      if (circuitDir4Delta(nearCell.a) == -d) {
        if (id == P_FAN && nearCell.b != 0u) jet = -vec2(d)*127.0;
        // Source cells can optionally specify an emission interval.
        if (s.r == P_EMPTY && id != P_FAN && u_tick % max(1u,nearCell.b)==0u) {
          s.r = id == P_VENT ? P_LAVA : P_WATER;
          s.ba = uvec2(0u);
          e = energyForTemp(s.r, id == P_VENT ? 250u : u_ambientTemp);
          jet = -vec2(d)*90.0;
        }
      }
    }
    if (loadProps(id).a == 0u) continue;
    float dp = float(nearCell.g) - p;
    vec2 dv = (vec2(loadEnergy(q).ba) - 128.0) - v;
    grad += vec2(d)*dp;
    divergence += dot(vec2(d),dv);
    laplace += dp;
    laplaceV += dv;
  }

  if (drain) {
    s = uvec4(0u);
    e = energyForTemp(P_EMPTY,u_ambientTemp);
  }
  float pressure = p * 0.98 + 0.145 * laplace - 0.18 * divergence;
  v = v * 0.93 + 0.135 * laplaceV - 0.30 * grad;
  if (s.r == P_POWDER && (ignite || tempFromEnergy(s.r,e) > 185u)) {
    pressure = 255.0;
    // Keep the flash on the grain for one tick so it can ignite its
    // neighbors before the surrounding air carries it away.
    s = uvec4(P_FIRE,0u,22u,2u);
    e = energyForTemp(P_FIRE,255u);
  } else if (s.r == P_STEAM) {
    pressure += oldId == P_WATER ? 95.0 : 4.0;
    v.y += 3.0;
  } else if (s.r == P_FIRE) {
    pressure += 2.0;
    v.y += 6.0;
  } else if (s.r == P_EMPTY && e > 1140u) {
    v.y += min(6.0,float(e-1140u)*0.009);
  }
  if (jet != vec2(0.0)) {
    v = jet;
    pressure += 24.0;
  }
  if (c.y == u_size.y-1 || (u_openEdges && (c.x==0 || c.x==u_size.x-1 || c.y==0))) pressure = 0.0;
  // Truncate magnitudes toward zero to avoid permanent one-byte wind.
  s.g = uint(clamp(pressure,0.0,255.0));
  outState = s;
  outEnergy = packEnergyKeepBA(e, uvec2(clamp(trunc(v)+128.0,1.0,255.0)));
}
`;
