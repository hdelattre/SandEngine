// A rocket advances into empty space, leaving a short-lived trail. At its
// apex the four cardinal rays fork twice, producing 20 ballistic paths.
// Everything lives in ordinary cells. Head data is 32 + age, lower values
// count down the fading tail. Flags pack a three-bit hue and a ray index.
export const FIREWORKS = `
uint burstColor(ivec2 c, uint color) {
  return color!=0u ? color : 32u * (1u+randByte(uvec2(c),530u)%7u);
}

bool rayRests(uint age, uint lane) {
  uint k = age%7u;
  return age>=4u && lane==2u && (k==1u || k==5u);
}

void fireworkUpdate(ivec2 c, inout uint id, inout uint data, inout uint meta, inout uint e) {
  if (id==P_FUSE) {
    if (data==0u) {
      bool lit = tempFromEnergy(id,e)>186u;
      for (int i=0; i<4 && !lit; ++i) {
        ivec2 q = c+DIRS[i];
        if (!inBounds(q)) continue;
        uvec4 n = loadState(q);
        lit = n.r==P_FIRE || n.r==P_SPARK || n.r==P_LAVA || n.r==P_CIRCUIT_POWER ||
          (n.r==P_FUSE && n.b==1u) || (n.r==P_WIRE && n.b>=120u) ||
          (n.r==P_CIRCUIT_WIRE && n.b>0u);
      }
      if (lit) data = 5u;
    } else if (data>1u) data--;
    else {
      id = P_FIRE;
      data = 12u;
      meta = 4u;
      e = energyForTemp(P_FIRE,T_FIRE);
    }
  } else if (id==P_FIREWORK) {
    ivec2 above = c+ivec2(0,1);
    uint next = inBounds(above) ? loadState(above).r : P_STONE;
    if (next==P_WATER || next==P_BRINE) {
      id = P_SMOKE;
      data = 18u;
      meta = 0u;
    } else {
      id = P_STAR;
      bool burst = data==1u || next!=P_EMPTY || c.y>=u_size.y-2;
      data = burst ? 32u : 14u;
      meta = burst ? burstColor(c,meta&224u) : 0u;
    }
  } else if (id==P_STAR) {
    if (data>=32u) {
      if (rayRests(data-32u,(meta&31u)%5u)) data++;
      else data = 22u+randByte(uvec2(c),514u)%8u;
    } else if (data>1u) data--;
    else {
      id = P_EMPTY;
      data = 0u;
      meta = 0u;
      e = energyForTemp(id,u_ambientTemp);
    }
  }
}

void launchInto(ivec2 source, ivec2 d, uvec4 parent, inout uvec4 s, inout uint e) {
  if (parent.r==P_FIREWORK) {
    if (d.y!=1 || parent.b==1u || source.y>=u_size.y-2) return;
    uint flight = parent.b;
    if (flight==0u) {
      uint target = uint(u_size.y)*(90u+randByte(uvec2(source),520u)%54u)/256u;
      flight = clamp(min(target,uint(u_size.y-1-source.y)*4u/5u),2u,255u);
    }
    s.rba = uvec3(P_FIREWORK,flight-1u,parent.a);
  } else {
    if (parent.b<32u) return;
    uint age = parent.b-32u;
    uint color = parent.a&224u;
    uint ray = parent.a&31u;
    if (age==0u) {
      ray = uint(dirIndexFromDelta(d)/2)*5u+2u;
      color = burstColor(source,color);
    } else {
      uint lane = ray%5u;
      if (age>=43u+((ray*13u+color)%17u) || rayRests(age,lane)) return;
      ivec2 forward = DIRS[int((ray/5u)&3u)];
      ivec2 side = ivec2(forward.y,-forward.x);
      if (age==2u || (age==5u && lane!=2u)) {
        if (d==side && lane>=2u) ray++;
        else if (d==-side && lane<=2u) ray--;
        else if (d!=forward) return;
      } else {
        // Integer slopes approximate equal radial speed without trigonometry.
        uint k = age%7u;
        bool across = age>=4u && (k==1u || k==5u || (k==3u && (lane==0u || lane==4u)));
        ivec2 stepDir = across ? (lane>2u ? side : -side) : forward;
        if (age>22u && age%5u==0u) stepDir = ivec2(0,-1);
        if (d!=stepDir) return;
      }
    }
    s.rba = uvec3(P_STAR,parent.b+1u,color|ray);
  }
  e = energyForTemp(s.r,u_ambientTemp);
}
`;
