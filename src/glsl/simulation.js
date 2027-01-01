import { IDS, MAKE_CELL, THERMAL, PHASES } from "./common.js";
import { DEFAULT_CIRCUIT_CLOCK_COUNTDOWN } from "../particles.js";
import { FIELD_UPDATE } from "./field.js";
import { GARDEN } from "./garden.js";
import { FIREWORKS } from "./fireworks.js";

const CORE = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform usampler2D u_props;
uniform usampler2D u_thermal0;
uniform usampler2D u_thermal1;
uniform usampler2D u_latent;
uniform ivec2 u_size;
uniform ivec2 u_dir;
uniform int u_parity;
uniform uint u_tick;
uniform uint u_seed;
uniform uint u_ambientTemp;
uniform uint u_passSalt;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

uniform bool u_walls;
uniform bool u_openEdges;

${IDS}

const uint T_FIRE = 245u;
const uint T_LAVA_SOLIDIFY = 150u;
const uint T_MUD_DRY = 175u;
const uint LAVA_HARDEN_THRESHOLD = 180u;
const uint T_LAVA_RESOFTEN = 170u;

bool inBounds(ivec2 c) {
  if (c.x < 0 || c.y < 0 || c.x >= u_size.x || c.y >= u_size.y) return false;
  if (u_walls && (c.y == 0 || c.x == 0 || c.x == (u_size.x - 1))) return false;
  return true;
}

uvec4 loadState(ivec2 c) {
  return texelFetch(u_state, c, 0);
}

uvec4 loadEnergy(ivec2 c) {
  return texelFetch(u_energy, c, 0);
}

uvec4 loadProps(uint id) {
  return texelFetch(u_props, ivec2(int(id), 0), 0);
}

${THERMAL}
${PHASES}

void ensureTempMin(inout uint e, uint id, uint tMin) {
  uint eMin = energyForTemp(id, tMin);
  if (e < eMin) e = eMin;
}

void clampTempMax(inout uint e, uint id, uint tMax) {
  uint eMax = energyForTemp(id, tMax);
  if (e > eMax) e = eMax;
}

void addHeat(inout uint e, uint id, uint dT) {
  uint dE = dT * heatCapacity(id);
  e = min(65535u, e + dE);
}

void removeHeat(inout uint e, uint id, uint dT) {
  uint dE = dT * heatCapacity(id);
  e = e > dE ? (e - dE) : 0u;
}

uint clampU8(int v) {
  return uint(v < 0 ? 0 : (v > 255 ? 255 : v));
}

uint hashU32(uint x) {
  x ^= x >> 16;
  x *= 0x7feb352du;
  x ^= x >> 15;
  x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}

uint randByte(uvec2 p, uint salt) {
  uint h = p.x * 374761393u + p.y * 668265263u;
  h ^= u_seed * 2654435761u;
  h ^= u_tick * 2246822519u;
  h ^= salt * 3266489917u;
  h = hashU32(h);
  return h & 255u;
}

bool hasFlag(uint flags, uint f) {
  return (flags & f) != 0u;
}

bool isFluid(uint flags) {
  return (flags & (FLAG_LIQUID | FLAG_GAS | FLAG_ENERGY)) != 0u;
}

bool canFallDown(ivec2 c, uint id, uvec4 p, uint pf) {
  if (hasFlag(pf, FLAG_IMMOVABLE) || (p.a == 0u)) return false;
  ivec2 dC = c + ivec2(0, -1);
  if (!inBounds(dC)) return false;

  uvec4 dS = loadState(dC);
  uint dId = dS.r;
  uvec4 dP = loadProps(dId);
  uint dF = dP.b;
  if (hasFlag(dF, FLAG_IMMOVABLE) || (dP.a == 0u)) return false;
  return p.r > dP.r;
}

int dirIndexFromDelta(ivec2 d) {
  if (d.x == 0 && d.y == 1) return 0;
  if (d.x == 1 && d.y == 1) return 1;
  if (d.x == 1 && d.y == 0) return 2;
  if (d.x == 1 && d.y == -1) return 3;
  if (d.x == 0 && d.y == -1) return 4;
  if (d.x == -1 && d.y == -1) return 5;
  if (d.x == -1 && d.y == 0) return 6;
  return 7;
}

int cycDiff8(int a, int b) {
  int d = abs(a - b);
  return d > 4 ? 8 - d : d;
}

uint packPlantMeta(uint dir, uint gene, uint cd) {
  return (dir & 7u) | ((gene & 7u) << 3u) | ((cd & 3u) << 6u);
}

// Agent meta layout (state.a):
// - bits 0..3: dir16 (0=up,2=up-right,...; odd values are in-between angles that dither between the adjacent 8 directions)
// - bit 4: movedParity (u_tick&1 of last move)
// - bit 5: drill (0=normal, 1=drill through anything)
// - bit 6: cooldown (0..1)
// - bit 7: version marker (always 1 for the current layout)
uint packBotMeta(uint dir16, uint drill, uint movedParity, uint cd) {
  return 128u | (dir16 & 15u) | ((movedParity & 1u) << 4u) | ((drill & 1u) << 5u) | ((cd & 1u) << 6u);
}

uint botDir(uint meta) { return meta & 15u; }
uint botMovedParity(uint meta) { return (meta >> 4u) & 1u; }
uint botDrill(uint meta) { return (meta >> 5u) & 1u; }
uint botCd(uint meta) { return (meta >> 6u) & 1u; }

ivec2 botDir8Vec(uint dir8) {
  if (dir8 == 0u) return ivec2(0, 1);
  if (dir8 == 1u) return ivec2(1, 1);
  if (dir8 == 2u) return ivec2(1, 0);
  if (dir8 == 3u) return ivec2(1, -1);
  if (dir8 == 4u) return ivec2(0, -1);
  if (dir8 == 5u) return ivec2(-1, -1);
  if (dir8 == 6u) return ivec2(-1, 0);
  return ivec2(-1, 1);
}

uint botBaseDir8(uint dir16) {
  return (dir16 >> 1u) & 7u;
}

uint botStepDir8(ivec2 c, uint dir16) {
  uint base = botBaseDir8(dir16);
  if ((dir16 & 1u) == 0u) return base;
  uint next = (base + 1u) & 7u;
  uint t = (u_tick + uint(c.x) + uint(c.y)) & 1u;
  return t == 0u ? base : next;
}

uint botTurnOffset(int i) {
  if (i == 0) return 1u;
  if (i == 1) return 7u;
  if (i == 2) return 2u;
  if (i == 3) return 6u;
  if (i == 4) return 3u;
  if (i == 5) return 5u;
  return 4u;
}

bool botPassable(uint id) {
  if (id == P_EMPTY) return true;
  uint f = loadProps(id).b;
  return hasFlag(f, FLAG_GAS) || hasFlag(f, FLAG_ENERGY);
}

bool botCanMoveDir8(ivec2 c, uint dir8) {
  ivec2 n = c + botDir8Vec(dir8);
  if (!inBounds(n)) return false;
  return botPassable(loadState(n).r);
}

bool botCanMove(ivec2 c, uint dir16) {
  uint base = botBaseDir8(dir16);
  if ((dir16 & 1u) == 0u) return botCanMoveDir8(c, base);
  uint next = (base + 1u) & 7u;
  return botCanMoveDir8(c, base) || botCanMoveDir8(c, next);
}

${MAKE_CELL}

void agentPaintCell(uint paintId, out uint id, out uint temp, out uint data, out uint meta, out uint e) {
  uvec4 s;
  makeCell(paintId, s, temp);
  id = s.r;
  data = s.b;
  meta = s.a;
  e = energyForTemp(id, temp);
}

`;

export const FIELD_FRAG = `${CORE}
const ivec2 DIRS[4] = ivec2[4](ivec2(0,1),ivec2(1,0),ivec2(0,-1),ivec2(-1,0));
${GARDEN}
${FIREWORKS}

uint circuitClamp15(uint p) {
  return min(15u, p);
}

uint circuitAnalogChargeToPower(uint charge) {
  // The bridge is lossy in both directions. A floating junction must decay.
  return circuitClamp15(charge / 16u);
}

bool circuitIsInverterId(uint id) {
  return id == P_CIRCUIT_NOT;
}

ivec2 circuitDir4Delta(uint dir4) {
  dir4 &= 3u;
  if (dir4 == 0u) return ivec2(0, 1);
  if (dir4 == 1u) return ivec2(1, 0);
  if (dir4 == 2u) return ivec2(0, -1);
  return ivec2(-1, 0);
}

bool circuitIsDirectionalSourceState(uvec4 s) {
  uint id = s.r;
  if (circuitIsInverterId(id) || (id >= P_RELAY && id <= P_WATER_SENSOR)) return true;
  return (id == P_CIRCUIT_CLOCK_E) || (id == P_CIRCUIT_TOGGLE_E);
}

ivec2 circuitOutDeltaFromState(uvec4 s) {
  uint id = s.r;
  if (id == P_CIRCUIT_CLOCK_E || id == P_CIRCUIT_TOGGLE_E) return circuitDir4Delta((s.a >> 6u) + 1u);
  if (circuitIsDirectionalSourceState(s)) return circuitDir4Delta(s.a);
  return ivec2(0, 0);
}

bool circuitOutputsToward(uvec4 source, ivec2 deltaFromSourceToTarget) {
  return deltaFromSourceToTarget == circuitOutDeltaFromState(source);
}

uint circuitPowerFromNeighborToWire(ivec2 deltaToNeighbor, uvec4 n) {
  uint nid = n.r;
  uint ndata = n.b & 15u;
  if (nid == P_CIRCUIT_POWER) return 15u;
  if (nid == P_BATTERY || nid == P_SPARK) return 15u;
  if (nid == P_WIRE) return circuitAnalogChargeToPower(n.b);
  if (nid == P_CIRCUIT_WIRE) return (ndata > 0u) ? (ndata - 1u) : 0u;
  if (circuitIsDirectionalSourceState(n) && circuitOutputsToward(n, -deltaToNeighbor)) return ndata;
  return 0u;
}

uint circuitPowerFromNeighborToInput(ivec2 deltaToNeighbor, uvec4 n) {
  uint nid = n.r;
  uint ndata = n.b & 15u;
  if (nid == P_CIRCUIT_POWER) return 15u;
  if (nid == P_BATTERY || nid == P_SPARK) return 15u;
  if (nid == P_WIRE) return circuitAnalogChargeToPower(n.b);
  if (nid == P_CIRCUIT_WIRE) return ndata;
  if (circuitIsDirectionalSourceState(n) && circuitOutputsToward(n, -deltaToNeighbor)) return ndata;
  return 0u;
}

// Record which neighboring wires supplied this sample. Never echo it
// straight back into those wires on the next tick. This keeps a short
// clock pulse distinct along long runs and at fan-out junctions.
uint circuitMaxWireInputPower(ivec2 c, out uint incoming) {
  uint p = 0u;
  incoming = 0u;
  for (uint dir=0u; dir<4u; ++dir) {
    ivec2 d = circuitDir4Delta(dir);
    if (!inBounds(c+d)) continue;
    uvec4 n = loadState(c+d);
    if (n.r == P_CIRCUIT_WIRE && (n.a & (1u << (dir ^ 2u))) != 0u) continue;
    uint candidate = circuitPowerFromNeighborToWire(d,n);
    if (candidate == 0u || candidate < p) continue;
    if (candidate > p) incoming = 0u;
    incoming |= 1u << dir;
    p = candidate;
  }
  return p;
}

uint circuitMaxInputPower(ivec2 c) {
  uint p = 0u;
  ivec2 n;

  n = c + ivec2(1, 0);
  if (inBounds(n)) p = max(p, circuitPowerFromNeighborToInput(ivec2(1, 0), loadState(n)));
  n = c + ivec2(-1, 0);
  if (inBounds(n)) p = max(p, circuitPowerFromNeighborToInput(ivec2(-1, 0), loadState(n)));
  n = c + ivec2(0, 1);
  if (inBounds(n)) p = max(p, circuitPowerFromNeighborToInput(ivec2(0, 1), loadState(n)));
  n = c + ivec2(0, -1);
  if (inBounds(n)) p = max(p, circuitPowerFromNeighborToInput(ivec2(0, -1), loadState(n)));

  return circuitClamp15(p);
}

void selfUpdate(ivec2 c, inout uvec4 s, inout uint e, uint salt) {
  uint id = s.r;
  uint data = s.b;
  uint meta = s.a;

  uvec4 p = loadProps(id);
  uint pf = p.b;

  // Type-specific updates (temperature is derived from energy).
  if (id == P_FIRE) {
    uint eMin = energyForTemp(P_FIRE, T_FIRE);
    if (e < eMin) e = eMin;

    // Fire persists longer near fuel so it can spread (including downward).
    bool nearFuel = false;
    bool fuelBelow = false;
    ivec2 n;

    n = c + ivec2(0, -1);
    if (inBounds(n)) {
      uint nid = loadState(n).r;
      if (hasFlag(loadProps(nid).b, FLAG_FLAMMABLE)) {
        nearFuel = true;
        fuelBelow = true;
      }
    }

    n = c + ivec2(1, 0);
    if (!nearFuel && inBounds(n)) {
      uint nid = loadState(n).r;
      if (hasFlag(loadProps(nid).b, FLAG_FLAMMABLE)) nearFuel = true;
    }
    n = c + ivec2(-1, 0);
    if (!nearFuel && inBounds(n)) {
      uint nid = loadState(n).r;
      if (hasFlag(loadProps(nid).b, FLAG_FLAMMABLE)) nearFuel = true;
    }
    n = c + ivec2(0, 1);
    if (!nearFuel && inBounds(n)) {
      uint nid = loadState(n).r;
      if (hasFlag(loadProps(nid).b, FLAG_FLAMMABLE)) nearFuel = true;
    }

    if (nearFuel) data = max(data, 120u);
    if (fuelBelow) meta = max(meta, 2u);
    else if (meta > 0u) meta -= 1u;

    if (data > 0u) {
      bool doDecay = true;
      if (nearFuel) doDecay = false;
      else if (meta > 0u) doDecay = false;
      else if ((u_tick & 1u) != 0u) doDecay = false; // slower burn rate
      if (doDecay) data -= 1u;
    }
    if (data == 0u) {
      id = P_SMOKE;
      uint eMax = energyForTemp(P_SMOKE, 180u);
      if (e > eMax) e = eMax;
      data = 140u;
      meta = 0u;
    }
  } else if (id == P_SMOKE) {
    if (data > 0u) data -= 1u;
    if (data == 0u) {
      id = P_EMPTY;
      e = energyForTemp(P_EMPTY, u_ambientTemp);
    }
  } else if (id == P_LAVA) {
    // Lava only hardens after being exposed to air/gas and sufficiently cooled.
    bool exposed = false;
    ivec2 n;

    n = c + ivec2(1, 0);
    if (!exposed && inBounds(n)) {
      uint nid = loadState(n).r;
      exposed = (nid == P_EMPTY) || (nid == P_SMOKE) || (nid == P_STEAM);
    }
    n = c + ivec2(-1, 0);
    if (!exposed && inBounds(n)) {
      uint nid = loadState(n).r;
      exposed = (nid == P_EMPTY) || (nid == P_SMOKE) || (nid == P_STEAM);
    }
    n = c + ivec2(0, 1);
    if (!exposed && inBounds(n)) {
      uint nid = loadState(n).r;
      exposed = (nid == P_EMPTY) || (nid == P_SMOKE) || (nid == P_STEAM);
    }
    n = c + ivec2(0, -1);
    if (!exposed && inBounds(n)) {
      uint nid = loadState(n).r;
      exposed = (nid == P_EMPTY) || (nid == P_SMOKE) || (nid == P_STEAM);
    }

    uint temp = tempFromEnergy(P_LAVA, e);
    if (exposed) {
      // Extra surface cooling to make lava spread before crusting.
      int d2 = int(temp) - int(u_ambientTemp);
      if (d2 > 0) {
        uint lossT = uint(1 + (d2 / 48)); // 1..3
        uint lossE = lossT * heatCapacity(P_LAVA);
        e = e > lossE ? (e - lossE) : 0u;
        temp = tempFromEnergy(P_LAVA, e);
      }

      if (temp <= T_LAVA_SOLIDIFY && (u_tick & 7u) == 0u) {
        uint under = T_LAVA_SOLIDIFY - temp;
        uint inc = 1u + (under >> 5u); // 1..4
        uint r = randByte(uvec2(c), salt);
        if (r < 48u) inc += 1u;
        data = min(255u, data + inc);
        if (data >= LAVA_HARDEN_THRESHOLD) {
          id = P_STONE;
          data = 0u;
          meta = 0u;
        }
      } else if (temp >= T_LAVA_RESOFTEN) {
        if (data > 0u) data -= 1u;
      }
    } else {
      // Not exposed: harden progress relaxes.
      if (data > 0u) data = data > 2u ? (data - 2u) : 0u;
    }
  } else if (id == P_MUD) {
    // Mud slowly dries when warm.
    uint temp = tempFromEnergy(P_MUD, e);
    if (temp >= T_MUD_DRY && data > 0u) {
      uint r = randByte(uvec2(c), salt);
      uint loss = 1u + (r < 64u ? 2u : 0u);
      data = data > loss ? (data - loss) : 0u;
    }
    if (data == 0u && temp >= T_MUD_DRY) {
      id = P_DIRT;
    }
  } else if (id == P_PLANT) {
    // Plant has a tiny lifecycle: consumes energy when stressed, gains a bit when exposed,
    // and can die back into dirt/air when starved.
    uint dir = meta & 7u;
    uint gene = (meta >> 3u) & 7u;
    uint cd = (meta >> 6u) & 3u;
    if (cd > 0u) cd -= 1u;

    uint temp = tempFromEnergy(P_PLANT, e);

    bool exposed = false;
    bool nearWater = false;
    bool nearSoil = false;
    ivec2 n;

    n = c + ivec2(1, 0);
    if (inBounds(n)) {
      uint nid = loadState(n).r;
      uint nf = loadProps(nid).b;
      if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
      if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
      if (nid == P_DIRT || nid == P_MUD) nearSoil = true;
    }
    n = c + ivec2(-1, 0);
    if (inBounds(n)) {
      uint nid = loadState(n).r;
      uint nf = loadProps(nid).b;
      if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
      if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
      if (nid == P_DIRT || nid == P_MUD) nearSoil = true;
    }
    n = c + ivec2(0, 1);
    if (inBounds(n)) {
      uint nid = loadState(n).r;
      uint nf = loadProps(nid).b;
      if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
      if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
      if (nid == P_DIRT || nid == P_MUD) nearSoil = true;
    }
    n = c + ivec2(0, -1);
    if (inBounds(n)) {
      uint nid = loadState(n).r;
      uint nf = loadProps(nid).b;
      if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
      if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
      if (nid == P_DIRT || nid == P_MUD) nearSoil = true;
    }

    // Baseline metabolism: costs more when cold/hot or dehydrated.
    uint cost = 1u;
    if (temp < 100u || temp > 205u) cost += 1u;
    if (!nearWater) cost += 1u;
    if (data > 0u) data = data > cost ? (data - cost) : 0u;

    // Photosynthesis: small steady gain when exposed and in a comfortable temp range.
    if (exposed && temp > 110u && temp < 190u) {
      uint gain = 1u + (gene >> 2u);
      if (nearWater) gain += 1u;
      if (data < 240u) data = min(255u, data + gain);
    }

    // Slowly re-orient growth direction based on environment.
    if (cd == 0u) {
      uint r = randByte(uvec2(c), salt + 41u);
      if (exposed) {
        if (r < 28u) dir = (r < 16u) ? 0u : ((r < 22u) ? 1u : 7u); // up-biased
      } else if (nearSoil || nearWater) {
        if (r < 28u) dir = (r < 16u) ? 4u : ((r < 22u) ? 3u : 5u); // down-biased
      } else {
        if (r < 8u) dir = r & 7u;
      }
    }

    bool alive = true;
    if (data == 0u && !nearWater) {
      uint r = randByte(uvec2(c), salt + 77u);
      uint chance = exposed ? 10u : 4u;
      if (temp < 90u || temp > 210u) chance += 10u;
      if (r < chance) {
        ivec2 below = c + ivec2(0, -1);
        bool supported = false;
        if (inBounds(below)) {
          uint bid = loadState(below).r;
          uint bf = loadProps(bid).b;
          supported = (bid != P_EMPTY) && !hasFlag(bf, FLAG_GAS) && !hasFlag(bf, FLAG_ENERGY);
        }
        if (supported) {
          id = P_DIRT;
          e = energyForTemp(P_DIRT, temp);
        } else {
          id = P_EMPTY;
          e = energyForTemp(P_EMPTY, u_ambientTemp);
        }
        meta = 0u;
        alive = false;
      }
    }

    if (alive) meta = packPlantMeta(dir, gene, cd);
  } else if (id == P_BOT) {
    uint dir = 0u;
    uint drill = 0u;
    uint movedParity = 0u;
    uint cd = 0u;

    if ((meta & 128u) == 0u) {
      // Legacy bot meta:
      // bit0 dir (0=right,1=left), bit2 lastMoveTickParity, bits3..4 cooldown.
      uint oldDir = meta & 1u;
      movedParity = (meta >> 2u) & 1u;
      cd = (meta >> 3u) & 3u;
      dir = (oldDir == 0u) ? 4u : 12u;
      drill = 0u;
    } else {
      dir = botDir(meta);
      drill = botDrill(meta);
      movedParity = botMovedParity(meta);
      cd = botCd(meta);
    }
    if (cd > 0u) cd -= 1u;

    bool blocked = (drill == 0u) && !botCanMove(c, dir);
    if (blocked && cd == 0u) {
      // When blocked, snap to a passable 8-way direction (even dir16)
      // so we don't dither into a blocked neighbor.
      uint base8 = botBaseDir8(dir);
      uint chosen8 = (base8 + 4u) & 7u;
      for (int i = 0; i < 7; i++) {
        uint d8 = (base8 + botTurnOffset(i)) & 7u;
        if (botCanMoveDir8(c, d8)) {
          chosen8 = d8;
          break;
        }
      }
      dir = (chosen8 << 1u) & 15u;
      cd = 1u;
    }

    meta = packBotMeta(dir, drill, movedParity, cd);
  } else if (id == P_GLIDER) {
    uint dir = 0u;
    uint drill = 0u;
    uint movedParity = 0u;
    uint cd = 0u;

    if ((meta & 128u) == 0u) {
      // Legacy glider meta used the legacy bot layout.
      uint oldDir = meta & 1u;
      movedParity = (meta >> 2u) & 1u;
      cd = (meta >> 3u) & 3u;
      dir = (oldDir == 0u) ? 4u : 12u;
      drill = 0u;
    } else {
      dir = botDir(meta);
      drill = botDrill(meta);
      movedParity = botMovedParity(meta);
      cd = botCd(meta);
    }
    if (cd > 0u) cd -= 1u;

    // Glider keeps a straight heading, but bounces (reflects) off obstacles/walls.
    bool blocked = (drill == 0u) && !botCanMove(c, dir);
    if (blocked && cd == 0u) {
      uint step8 = botStepDir8(c, dir);
      ivec2 d = botDir8Vec(step8);

      bool xBlocked = false;
      bool yBlocked = false;
      if (d.x != 0) {
        ivec2 nx = c + ivec2(d.x, 0);
        xBlocked = !inBounds(nx) || !botPassable(loadState(nx).r);
      }
      if (d.y != 0) {
        ivec2 ny = c + ivec2(0, d.y);
        yBlocked = !inBounds(ny) || !botPassable(loadState(ny).r);
      }

      // If the diagonal cell is blocked but both axis-adjacent cells are open, slide along one axis.
      if (d.x != 0 && d.y != 0) {
        ivec2 nd = c + d;
        bool diagBlocked = !inBounds(nd) || !botPassable(loadState(nd).r);
        if (diagBlocked && !xBlocked) {
          dir = (d.x > 0) ? 4u : 12u;
          cd = 1u;
        } else if (diagBlocked && !yBlocked) {
          dir = (d.y > 0) ? 0u : 8u;
          cd = 1u;
        } else {
          if (xBlocked) dir = (16u - dir) & 15u;
          if (yBlocked) dir = (8u - dir) & 15u;
          if (!xBlocked && !yBlocked) dir = (dir + 8u) & 15u;
          cd = 1u;
        }
      } else {
        if (xBlocked) dir = (16u - dir) & 15u;
        if (yBlocked) dir = (8u - dir) & 15u;
        if (!xBlocked && !yBlocked) dir = (dir + 8u) & 15u;
        cd = 1u;
      }
    }

    meta = packBotMeta(dir, drill, movedParity, cd);
  } else if (id == P_ACID) {
    // Acid slowly loses strength.
    if (data > 0u && (randByte(uvec2(c), salt) < 6u)) data -= 1u;
    if (data == 0u) {
      id = P_EMPTY;
      e = energyForTemp(P_EMPTY, u_ambientTemp);
    }
  } else if (id == P_SPARK) {
    if (data > 0u) data -= 1u;
    if (data == 0u) {
      id = P_EMPTY;
      e = energyForTemp(P_EMPTY, u_ambientTemp);
      meta = 0u;
    }
  } else if (id == P_WIRE) {
    // Wire charge (data) decays, and arc cooldown (meta) counts down.
    if (data > 0u) data -= 1u;
    if (meta > 0u) meta -= 1u;
  } else if (id == P_CIRCUIT_POWER) {
    data = 15u;
    meta = 0u;
  } else if (id == P_CIRCUIT_WIRE) {
    data = circuitMaxWireInputPower(c,meta);
  } else if (id == P_CIRCUIT_LAMP) {
    uint inP = circuitMaxInputPower(c);
    data = (inP > 0u) ? 15u : 0u;
    meta = 0u;
  } else if (circuitIsInverterId(id)) {
    uint dir4 = meta & 3u;
    ivec2 outD = circuitDir4Delta(dir4);
    ivec2 inD = -outD;
    uint inP = 0u;
    ivec2 n = c + inD;
    if (inBounds(n)) inP = circuitPowerFromNeighborToInput(inD, loadState(n));
    data = (inP > 0u) ? 0u : 15u;
    meta = (meta & ~3u) | dir4;
  } else if (id == P_CIRCUIT_CLOCK_E) {
    uint count = meta & 63u;
    // High nibble selects the period. Zero is the original 12-tick clock.
    uint code = min(6u, data >> 4u);
    uint reload = code == 0u ? ${DEFAULT_CIRCUIT_CLOCK_COUNTDOWN}u : (1u << code) - 1u;
    if (count == 0u) data ^= 15u;
    meta = (meta & 192u) | (count == 0u ? reload : count - 1u);
  } else if (id == P_CIRCUIT_TOGGLE_E) {
    ivec2 d = -circuitDir4Delta((meta >> 6u) + 1u);
    ivec2 n = c + d;
    bool inOn = inBounds(n) && circuitPowerFromNeighborToInput(d, loadState(n)) != 0u;
    bool prevOn = (meta & 2u) != 0u;
    uint state = meta & 1u;
    if (inOn && !prevOn) state ^= 1u;
    meta = (meta & 192u) | (state & 1u) | (uint(inOn) << 1u);
    data = state != 0u ? 15u : 0u;
  } else if (id >= P_RELAY && id <= P_WATER_SENSOR) {
    ivec2 d = -circuitDir4Delta(meta);
    ivec2 n = c + d;
    bool on = false;
    if (inBounds(n)) {
      uvec4 inputCell = loadState(n);
      if (id == P_RELAY) on = circuitPowerFromNeighborToInput(d, inputCell) > 0u;
      if (id == P_THERMOSTAT) on = tempFromEnergy(inputCell.r, unpackEnergy(loadEnergy(n))) >= 165u;
      if (id == P_PRESSURE_SENSOR) on = inputCell.g >= 38u;
      if (id == P_WATER_SENSOR) on = hasFlag(loadProps(inputCell.r).b, FLAG_LIQUID);
    }
    data = on ? 15u : 0u;
  } else if (id >= P_FAN && id <= P_PUMP) {
    data = circuitMaxInputPower(c) > 0u ? 15u : 0u;
    if (id == P_HEATER && data != 0u) e = energyForTemp(id, 250u);
    if (id == P_COOLER && data != 0u) e = energyForTemp(id, 55u);
  } else if (id == P_VENT) {
    e = energyForTemp(id, 250u);
  } else if (id>=P_SEED && id<=P_FIREFLY) {
    gardenUpdate(c,id,data,meta,e);
  } else if (id>=P_FUSE && id<=P_STAR) {
    fireworkUpdate(c,id,data,meta,e);
  }

  // Open top boundary: gases/energy vent out of the world.
  if (c.y == (u_size.y - 1) && id != P_EMPTY) {
    if (hasFlag(pf, FLAG_GAS) || hasFlag(pf, FLAG_ENERGY)) {
      id = P_EMPTY;
      data = 0u;
      meta = 0u;
      e = energyForTemp(P_EMPTY, u_ambientTemp);
    }
  }

  if (u_openEdges && id != P_EMPTY) {
    if (c.x == 0 || c.y == 0 || c.x == (u_size.x - 1) || c.y == (u_size.y - 1)) {
      id = P_EMPTY;
      data = 0u;
      meta = 0u;
      e = energyForTemp(P_EMPTY, u_ambientTemp);
    }
  }

  if (id == P_BOT || id == P_GLIDER) meta = (meta & ~16u) | (((u_tick & 1u) ^ 1u) << 4u);
  s.r = id;
  s.b = data;
  s.a = meta;
}


${FIELD_UPDATE}
`;

export const MATTER_FRAG = `${CORE}
uint bridgePower(uint id, uint data) {
  // Loads and gate inputs cannot feed their own supply through an adjacent wire.
  if (id == P_CIRCUIT_POWER) return 15u;
  return id == P_CIRCUIT_WIRE ? min(data, 15u) : 0u;
}

uint columnMass2(ivec2 c) {
  uint m = 0u;
  for (int i = 1; i <= 2; i++) {
    int y = c.y + i;
    if (y >= u_size.y) break;
    uvec4 s = loadState(ivec2(c.x, y));
    uint id = s.r;
    if (id == P_EMPTY) continue;
    uvec4 p = loadProps(id);
    uint f = p.b;
    if (hasFlag(f, FLAG_GAS) || hasFlag(f, FLAG_ENERGY)) continue;
    m += 1u;
  }
  return m;
}

void tryPlantGrow(
  ivec2 plantC,
  ivec2 delta,
  inout uint plantId,
  inout uint plantTemp,
  inout uint plantData,
  inout uint plantMeta,
  inout uint tgtId,
  inout uint tgtTemp,
  inout uint tgtData,
  inout uint tgtMeta,
  uint salt
) {
  if (plantId != P_PLANT) return;

  bool tgtIsAir = (tgtId == P_EMPTY);
  bool tgtIsSoil = (tgtId == P_DIRT) || (tgtId == P_MUD);
  if (!(tgtIsAir || tgtIsSoil)) return;

  uint dir = plantMeta & 7u;
  uint gene = (plantMeta >> 3u) & 7u;
  uint cd = (plantMeta >> 6u) & 3u;

  if (cd != 0u) return;
  uint minEnergy = tgtIsSoil ? 160u : 130u;
  if (plantData < minEnergy) return;
  if (plantTemp > 220u) return;
  if (tgtTemp > 220u) return;

  ivec2 tgtC = plantC + delta;
  int dIdx = dirIndexFromDelta(delta);
  int diff = cycDiff8(dIdx, int(dir));

  uint chance = 4u + gene * 2u;
  if (diff == 0) chance += 28u;
  else if (diff == 1) chance += 18u;
  else if (diff == 2) chance += 8u;
  else if (diff == 3) chance += gene;

  // Bias upward, but allow some sideways branching.
  if (dIdx == 0 || dIdx == 1 || dIdx == 7) chance += 10u;
  if (dIdx == 2 || dIdx == 6) chance += (gene >> 1u);

  // Root growth is possible but rarer.
  if (dIdx == 4 || dIdx == 3 || dIdx == 5) chance = (chance * 3u) >> 2;

  // Don't grow upward into soil.
  if (tgtIsSoil && (dIdx == 0 || dIdx == 1 || dIdx == 7)) return;

  // Nearby context makes growth feel more organic.
  uint plantNeighbors = 0u;
  bool exposed = false;
  bool nearWater = false;

  ivec2 n;

  n = plantC + ivec2(1, 0);
  if (inBounds(n)) {
    uint nid = loadState(n).r;
    uint nf = loadProps(nid).b;
    if (nid == P_PLANT) plantNeighbors += 1u;
    if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
    if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
  }
  n = plantC + ivec2(-1, 0);
  if (inBounds(n)) {
    uint nid = loadState(n).r;
    uint nf = loadProps(nid).b;
    if (nid == P_PLANT) plantNeighbors += 1u;
    if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
    if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
  }
  n = plantC + ivec2(0, 1);
  if (inBounds(n)) {
    uint nid = loadState(n).r;
    uint nf = loadProps(nid).b;
    if (nid == P_PLANT) plantNeighbors += 1u;
    if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
    if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
  }
  n = plantC + ivec2(0, -1);
  if (inBounds(n)) {
    uint nid = loadState(n).r;
    uint nf = loadProps(nid).b;
    if (nid == P_PLANT) plantNeighbors += 1u;
    if (nid == P_EMPTY || hasFlag(nf, FLAG_GAS) || hasFlag(nf, FLAG_ENERGY)) exposed = true;
    if (nid == P_WATER || nid == P_BRINE || nid == P_MUD) nearWater = true;
  }

  // Diagonals only influence the "tip" metric.
  n = plantC + ivec2(1, 1); if (inBounds(n) && loadState(n).r == P_PLANT) plantNeighbors += 1u;
  n = plantC + ivec2(-1, 1); if (inBounds(n) && loadState(n).r == P_PLANT) plantNeighbors += 1u;
  n = plantC + ivec2(1, -1); if (inBounds(n) && loadState(n).r == P_PLANT) plantNeighbors += 1u;
  n = plantC + ivec2(-1, -1); if (inBounds(n) && loadState(n).r == P_PLANT) plantNeighbors += 1u;

  // Tips branch more aggressively; dense clusters slow down.
  if (plantNeighbors <= 1u) chance += 18u;
  else if (plantNeighbors == 2u) chance += 8u;
  else if (plantNeighbors >= 5u) chance = chance > 10u ? (chance - 10u) : 0u;

  // Light/exposure biases shoots up; buried plant biases roots.
  if (exposed) {
    if (delta.y > 0) chance += 14u;
    else if (delta.y == 0) chance += 4u;
  } else {
    if (tgtIsSoil || delta.y < 0) chance += 10u;
    else chance = (chance * 3u) >> 2;
  }

  // Water nearby makes all growth more likely; without it, shoots are timid.
  if (nearWater) chance += 6u;
  else if (delta.y > 0 && plantData < (minEnergy + 64u)) chance = (chance * 3u) >> 2;

  // Air growth is where most "branching" is visible, so bias toward it a bit.
  if (tgtIsAir) {
    chance += 8u;
    if (delta.y > 0) chance += (delta.x == 0 ? 8u : 14u);
    else if (delta.y == 0) chance += 14u;
  }

  // Air growth prefers to attach to something instead of floating.
  if (tgtIsAir) {
    bool supported = false;
    ivec2 below = tgtC + ivec2(0, -1);
    if (inBounds(below)) {
      uint bid = loadState(below).r;
      uint bf = loadProps(bid).b;
      supported = (bid != P_EMPTY) && !hasFlag(bf, FLAG_GAS) && !hasFlag(bf, FLAG_ENERGY);
    }
    if (!supported && delta.y == 0) chance = (chance * 7u) >> 3;
  }

  // Soil colonization is rarer unless it's wet.
  if (tgtIsSoil) {
    chance = (chance * 3u) >> 2;
    if (tgtId == P_MUD) chance += 10u;
    bool waterAdj = false;
    n = tgtC + ivec2(1, 0); if (!waterAdj && inBounds(n)) { uint nid = loadState(n).r; waterAdj = (nid == P_WATER) || (nid == P_BRINE) || (nid == P_MUD); }
    n = tgtC + ivec2(-1, 0); if (!waterAdj && inBounds(n)) { uint nid = loadState(n).r; waterAdj = (nid == P_WATER) || (nid == P_BRINE) || (nid == P_MUD); }
    n = tgtC + ivec2(0, 1); if (!waterAdj && inBounds(n)) { uint nid = loadState(n).r; waterAdj = (nid == P_WATER) || (nid == P_BRINE) || (nid == P_MUD); }
    n = tgtC + ivec2(0, -1); if (!waterAdj && inBounds(n)) { uint nid = loadState(n).r; waterAdj = (nid == P_WATER) || (nid == P_BRINE) || (nid == P_MUD); }
    if (waterAdj) chance += 10u;
  }

  chance += (plantData - minEnergy) >> 4; // 0..~7
  chance = min(chance, 140u);

  uint r = randByte(uvec2(plantC), salt);
  if (r >= chance) return;

  uint give = 36u + gene * 7u;
  if (tgtIsSoil) give += 18u;
  if (plantData <= give + 8u) return;

  plantData -= give;
  plantMeta = packPlantMeta(dir, gene, 3u);

  uint r2 = randByte(uvec2(plantC), salt + 13u);
  int rot = int(r2 % 3u) - 1;
  int childDir = (dIdx + rot + 8) % 8;

  uint childGene = gene;
  if (r2 < 18u && childGene < 7u) childGene += 1u;
  else if (r2 > 236u && childGene > 0u) childGene -= 1u;

  tgtId = P_PLANT;
  tgtTemp = plantTemp;
  tgtData = tgtIsSoil ? ((give * 3u) >> 2) : give;
  tgtMeta = packPlantMeta(uint(childDir), childGene, 2u);
}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);

  // Dephase neighboring columns while keeping both ends of each pair in sync.
  int axis = u_dir.x != 0 ? c.x : c.y + int(hashU32(uint(c.x)) & 1u);
  bool isA = ((axis + u_parity) & 1) == 0;

  ivec2 aC = isA ? c : (c - u_dir);
  ivec2 bC = isA ? (c + u_dir) : c;
  bool aIsHere = isA;

  if (!inBounds(aC) || !inBounds(bC)) {
    uvec4 s = loadState(c);
    outState = s;
    outEnergy = loadEnergy(c);
    return;
  }

  uvec4 a = loadState(aC);
  uvec4 b = loadState(bC);
  // Uniform runs dominate real worlds. Only these four identical pairs can react.
  if (a.r == b.r && a.r != P_PLANT && a.r != P_WIRE && a.r != P_BOT && a.r != P_GLIDER) {
    outState = isA ? a : b;
    outEnergy = loadEnergy(c);
    return;
  }
  // No movement or diagonal chemistry through closed corners. Both
  // fragments test the same two orthogonal neighbors before exchanging.
  if (u_dir.x!=0 && u_dir.y!=0 &&
      loadProps(loadState(ivec2(aC.x,bC.y)).r).a==0u &&
      loadProps(loadState(ivec2(bC.x,aC.y)).r).a==0u) {
    outState = isA ? a : b;
    outEnergy = loadEnergy(c);
    return;
  }
  uvec4 aE4 = loadEnergy(aC);
  uvec4 bE4 = loadEnergy(bC);
  uint aE = unpackEnergy(aE4);
  uint bE = unpackEnergy(bE4);
  vec2 windAvg = (vec2(aE4.ba + bE4.ba) - 256.0) / 256.0;

  uint aId = a.r;
  uint bId = b.r;
  // A firefly can drift in any direction without buoyancy. Only exchange
  // with air, keeping the pressure and velocity field at each location.
  if ((aId==P_FIREFLY && bId==P_EMPTY) || (bId==P_FIREFLY && aId==P_EMPTY)) {
    bool fromA = aId==P_FIREFLY;
    uint dir = (fromA ? a.a : b.a)&7u;
    bool fly = botDir8Vec(dir)==(fromA ? u_dir : -u_dir) &&
      randByte(uvec2(aC),305u+u_passSalt)<127u;
    outState = (isA!=fly) ? a : b;
    outState.g = isA ? a.g : b.g;
    outEnergy = packEnergyKeepBA((isA!=fly) ? aE : bE,isA ? aE4.ba : bE4.ba);
    return;
  }
  uint aTemp = tempFromEnergy(aId, aE);
  uint bTemp = tempFromEnergy(bId, bE);
  // Evaporation needs a free cell directly above the brine. Use one
  // disjoint pair for both products, even on a crowded boiling surface.
  if (aId==P_EMPTY && bId==P_BRINE && bTemp>=215u && u_dir.x==0) {
    outState = uvec4(isA ? P_STEAM : P_SALT,isA ? a.g : b.g,0u,0u);
    outEnergy = packEnergyKeepBA(energyForTemp(outState.r,bTemp),isA ? aE4.ba : bE4.ba);
    return;
  }
  uint aData = a.b;
  uint bData = b.b;
  uint aMeta = a.a;
  uint bMeta = b.a;

  uvec4 aP = loadProps(aId);
  uvec4 bP = loadProps(bId);
  uint aF = aP.b;
  uint bF = bP.b;

  // --- Pair chemistry ---
  // An empty partner only participates in these reactions.
  if ((aId != P_EMPTY && bId != P_EMPTY) ||
  aId == P_PLANT || bId == P_PLANT || aId == P_WIRE || bId == P_WIRE ||
  aId == P_BOT || bId == P_BOT || aId == P_GLIDER || bId == P_GLIDER) {

    // Plant energy exchange + refuel near water/soil.
    if (aId == P_PLANT && bId == P_PLANT) {
      int diff = int(aData) - int(bData);
      int transfer = diff / 10;
      if (transfer != 0) {
        aData = clampU8(int(aData) - transfer);
        bData = clampU8(int(bData) + transfer);
      }
    }

    if (aId == P_PLANT && bId == P_WATER) {
      aData = min(255u, aData + 14u);
    } else if (bId == P_PLANT && aId == P_WATER) {
      bData = min(255u, bData + 14u);
    } else if (aId == P_PLANT && bId == P_MUD) {
      aData = min(255u, aData + 8u);
    } else if (bId == P_PLANT && aId == P_MUD) {
      bData = min(255u, bData + 8u);
    } else if (aId == P_PLANT && bId == P_DIRT) {
      aData = min(160u, aData + 1u);
    } else if (bId == P_PLANT && aId == P_DIRT) {
      bData = min(160u, bData + 1u);
    }

    // Plant stress from salinity.
    if (aId == P_PLANT && bId == P_BRINE) {
      aData = aData > 10u ? (aData - 10u) : 0u;
    } else if (bId == P_PLANT && aId == P_BRINE) {
      bData = bData > 10u ? (bData - 10u) : 0u;
    } else if (aId == P_PLANT && bId == P_SALT) {
      aData = aData > 18u ? (aData - 18u) : 0u;
    } else if (bId == P_PLANT && aId == P_SALT) {
      bData = bData > 18u ? (bData - 18u) : 0u;
    }

    // Dirt + water -> mud.
    if (aId == P_DIRT && bId == P_WATER) {
      aId = P_MUD;
      aData = 200u;
    } else if (bId == P_DIRT && aId == P_WATER) {
      bId = P_MUD;
      bData = 200u;
    } else if (aId == P_DIRT && bId == P_BRINE) {
      aId = P_MUD;
      aData = 200u;
    } else if (bId == P_DIRT && aId == P_BRINE) {
      bId = P_MUD;
      bData = 200u;
    }

    // Salt thaws frozen water. Re-encode the solvent's temperature since
    // brine and water have different heat capacities and latent heats.
    if (aId == P_SALT && (bId == P_WATER || bId == P_ICE || bId == P_SNOW)) {
      aId = P_EMPTY;
      aE = energyForTemp(P_EMPTY, u_ambientTemp);
      aTemp = u_ambientTemp;
      bId = P_BRINE;
      bE = energyForTemp(P_BRINE,bTemp);
      bData = 120u;
      bMeta = 0u;
    } else if (bId == P_SALT && (aId == P_WATER || aId == P_ICE || aId == P_SNOW)) {
      bId = P_EMPTY;
      bE = energyForTemp(P_EMPTY, u_ambientTemp);
      bTemp = u_ambientTemp;
      aId = P_BRINE;
      aE = energyForTemp(P_BRINE,aTemp);
      aData = 120u;
      aMeta = 0u;
    } else if (aId == P_SALT && bId == P_BRINE) {
      if (bData < 250u) {
        aId = P_EMPTY;
        aE = energyForTemp(P_EMPTY, u_ambientTemp);
        aTemp = u_ambientTemp;
        bData = min(255u, bData + 40u);
      }
    } else if (bId == P_SALT && aId == P_BRINE) {
      if (aData < 250u) {
        bId = P_EMPTY;
        bE = energyForTemp(P_EMPTY, u_ambientTemp);
        bTemp = u_ambientTemp;
        aData = min(255u, aData + 40u);
      }
    }

    // Quenching forms a dark crust. Both fragments see the same pair,
    // so a single drop can only solidify one cell of lava.
    if ((aId==P_LAVA && bId==P_WATER) || (bId==P_LAVA && aId==P_WATER)) {
      bool topLava = aId==P_LAVA;
      if ((topLava ? aTemp : bTemp)>160u) {
        aId = topLava ? P_BASALT : P_STEAM;
        bId = topLava ? P_STEAM : P_BASALT;
        aE = energyForTemp(aId,topLava ? 154u : 225u);
        bE = energyForTemp(bId,topLava ? 225u : 154u);
        aData = bData = aMeta = bMeta = 0u;
      }
    }

    // Lava ignites flammables on contact.
    if (aId == P_LAVA && hasFlag(bF, FLAG_FLAMMABLE)) {
      uint r = randByte(uvec2(aC), 77u + u_passSalt);
      if (r < 64u) {
        bId = P_FIRE;
        ensureTempMin(bE, P_FIRE, T_FIRE);
        bTemp = tempFromEnergy(P_FIRE, bE);
        bData = 70u;
        bMeta = 10u;
      }
    } else if (bId == P_LAVA && hasFlag(aF, FLAG_FLAMMABLE)) {
      uint r = randByte(uvec2(aC), 79u + u_passSalt);
      if (r < 64u) {
        aId = P_FIRE;
        ensureTempMin(aE, P_FIRE, T_FIRE);
        aTemp = tempFromEnergy(P_FIRE, aE);
        aData = 70u;
        aMeta = 10u;
      }
    }

    // Fire interaction (ignition + quench).
    {
      uint r = randByte(uvec2(aC), 101u + u_passSalt);

      // Fire + water/brine: quench.
      if (aId == P_FIRE && (bId == P_WATER || bId == P_BRINE)) {
        aId = P_SMOKE;
        clampTempMax(aE, P_SMOKE, 185u);
        aTemp = tempFromEnergy(P_SMOKE, aE);
        aData = 90u;
        addHeat(bE, bId, 48u);
        bTemp = tempFromEnergy(bId, bE);
      } else if (bId == P_FIRE && (aId == P_WATER || aId == P_BRINE)) {
        bId = P_SMOKE;
        clampTempMax(bE, P_SMOKE, 185u);
        bTemp = tempFromEnergy(P_SMOKE, bE);
        bData = 90u;
        addHeat(aE, aId, 48u);
        aTemp = tempFromEnergy(aId, aE);
      }

      // Fire + ice: melt + quench.
      if (aId == P_FIRE && bId == P_ICE) {
        aId = P_SMOKE;
        clampTempMax(aE, P_SMOKE, 185u);
        aTemp = tempFromEnergy(P_SMOKE, aE);
        aData = 90u;
        addHeat(bE, bId, 70u);
        bTemp = tempFromEnergy(bId, bE);
      } else if (bId == P_FIRE && aId == P_ICE) {
        bId = P_SMOKE;
        clampTempMax(bE, P_SMOKE, 185u);
        bTemp = tempFromEnergy(P_SMOKE, bE);
        bData = 90u;
        addHeat(aE, aId, 70u);
        aTemp = tempFromEnergy(aId, aE);
      }

      // Fire + flammable: ignite with temperature-influenced chance.
      if (aId == P_FIRE && hasFlag(bF, FLAG_FLAMMABLE)) {
        uint chance = 18u + (bTemp > 170u ? 22u : 0u);
        if (bId == P_OIL) chance += 12u;
        else if (bId == P_PLANT) chance += 4u;
        if (u_dir.x == 0 && u_dir.y == -1) chance += 14u; // allow downward spread
        else if (u_dir.y != 0) chance += 6u;
        if (r < chance) {
          bId = P_FIRE;
          ensureTempMin(bE, P_FIRE, T_FIRE);
          bTemp = tempFromEnergy(P_FIRE, bE);
          bData = 80u;
          bMeta = 10u;
          aData = max(aData, 120u); // keep fire alive near fuel
        }
      } else if (bId == P_FIRE && hasFlag(aF, FLAG_FLAMMABLE)) {
        uint chance = 18u + (aTemp > 170u ? 22u : 0u);
        if (aId == P_OIL) chance += 12u;
        else if (aId == P_PLANT) chance += 4u;
        if (u_dir.x == 0 && u_dir.y == -1) chance += 10u;
        else if (u_dir.y != 0) chance += 4u;
        if (r < chance) {
          aId = P_FIRE;
          ensureTempMin(aE, P_FIRE, T_FIRE);
          aTemp = tempFromEnergy(P_FIRE, aE);
          aData = 80u;
          aMeta = 10u;
          bData = max(bData, 120u);
        }
      }
    }

    // Acid dissolves dissolvables (and slowly eats sand).
    {
      uint r = randByte(uvec2(aC), 151u + u_passSalt);
      if (aId == P_ACID) {
        bool canDissolve = hasFlag(bF, FLAG_DISSOLVABLE) || (bId == P_SAND);
        if (canDissolve) {
          uint chance = hasFlag(bF, FLAG_DISSOLVABLE) ? 36u : 10u;
          if (r < chance && aData > 0u && bId != P_STONE) {
            bId = P_EMPTY;
            bE = energyForTemp(P_EMPTY, u_ambientTemp);
            bTemp = u_ambientTemp;
            uint cost = hasFlag(bF, FLAG_DISSOLVABLE) ? 10u : 5u;
            aData = aData > cost ? (aData - cost) : 0u;
          }
        }
      } else if (bId == P_ACID) {
        bool canDissolve = hasFlag(aF, FLAG_DISSOLVABLE) || (aId == P_SAND);
        if (canDissolve) {
          uint chance = hasFlag(aF, FLAG_DISSOLVABLE) ? 36u : 10u;
          if (r < chance && bData > 0u && aId != P_STONE) {
            aId = P_EMPTY;
            aE = energyForTemp(P_EMPTY, u_ambientTemp);
            aTemp = u_ambientTemp;
            uint cost = hasFlag(aF, FLAG_DISSOLVABLE) ? 10u : 5u;
            bData = bData > cost ? (bData - cost) : 0u;
          }
        }
      }
    }

    // Electricity: wire charge + sparks.
    {
      uint rA = randByte(uvec2(aC), 181u + u_passSalt);
      uint rB = randByte(uvec2(bC), 183u + u_passSalt);
      bool orth = (u_dir.x == 0 || u_dir.y == 0);

      // Battery charges adjacent wire.
      if (orth && aId == P_BATTERY && bId == P_WIRE) {
        bData = max(bData, 220u);
      } else if (orth && bId == P_BATTERY && aId == P_WIRE) {
        aData = max(aData, 220u);
      }

      // Wire-wire charge propagation.
      if (orth && aId == P_WIRE && bId == P_WIRE) {
        int diff = int(aData) - int(bData);
        int transfer = diff / 4;
        if (transfer != 0) {
          aData = clampU8(int(aData) - transfer);
          bData = clampU8(int(bData) + transfer);
        }
      }

      // Spark charges wire.
      if (aId == P_WIRE && bId == P_SPARK) {
        aData = min(255u, aData + 120u);
        bId = P_EMPTY;
        bE = energyForTemp(P_EMPTY, u_ambientTemp);
        bTemp = u_ambientTemp;
        bData = 0u;
        bMeta = 0u;
        aMeta = max(aMeta, 2u);
      } else if (bId == P_WIRE && aId == P_SPARK) {
        bData = min(255u, bData + 120u);
        aId = P_EMPTY;
        aE = energyForTemp(P_EMPTY, u_ambientTemp);
        aTemp = u_ambientTemp;
        aData = 0u;
        aMeta = 0u;
        bMeta = max(bMeta, 2u);
      }

      // Charged wire arcs into air, spawning spark (wire.meta is a cooldown).
      if (orth && aId == P_WIRE && bId == P_EMPTY && aData >= 180u && aMeta == 0u) {
        uint chance = 6u + ((aData - 180u) >> 3); // 6..~15
        if (rA < chance) {
          bId = P_SPARK;
          uint t = aTemp > T_FIRE ? aTemp : T_FIRE;
          bE = energyForTemp(P_SPARK, t);
          bTemp = tempFromEnergy(P_SPARK, bE);
          bData = 18u;
          bMeta = 0u;
          aData = aData > 50u ? (aData - 50u) : 0u;
          aMeta = 10u;
        }
      } else if (orth && bId == P_WIRE && aId == P_EMPTY && bData >= 180u && bMeta == 0u) {
        uint chance = 6u + ((bData - 180u) >> 3); // 6..~15
        if (rB < chance) {
          aId = P_SPARK;
          uint t = bTemp > T_FIRE ? bTemp : T_FIRE;
          aE = energyForTemp(P_SPARK, t);
          aTemp = tempFromEnergy(P_SPARK, aE);
          aData = 18u;
          aMeta = 0u;
          bData = bData > 50u ? (bData - 50u) : 0u;
          bMeta = 10u;
        }
      }

      // Charged wire heats nearby water/brine (simple shock heating).
      if (orth && aId == P_WIRE && (bId == P_WATER || bId == P_BRINE) && aData >= 120u) {
        uint heat = 6u + (aData >> 5u); // 6..13
        addHeat(bE, bId, heat);
        bTemp = tempFromEnergy(bId, bE);
        aData = aData > 8u ? (aData - 8u) : 0u;
      } else if (orth && bId == P_WIRE && (aId == P_WATER || aId == P_BRINE) && bData >= 120u) {
        uint heat = 6u + (bData >> 5u); // 6..13
        addHeat(aE, aId, heat);
        aTemp = tempFromEnergy(aId, aE);
        bData = bData > 8u ? (bData - 8u) : 0u;
      }

      // Wire can ignite flammables when highly charged.
      if (aId == P_WIRE && hasFlag(bF, FLAG_FLAMMABLE) && aData >= 210u) {
        uint chance = 12u + ((aData - 210u) >> 2); // 12..23
        if (rA < chance) {
          bId = P_FIRE;
          ensureTempMin(bE, P_FIRE, T_FIRE);
          bTemp = tempFromEnergy(P_FIRE, bE);
          bData = 70u;
          bMeta = 10u;
          aData = aData > 80u ? (aData - 80u) : 0u;
          aMeta = 12u;
        }
      } else if (bId == P_WIRE && hasFlag(aF, FLAG_FLAMMABLE) && bData >= 210u) {
        uint chance = 12u + ((bData - 210u) >> 2); // 12..23
        if (rB < chance) {
          aId = P_FIRE;
          ensureTempMin(aE, P_FIRE, T_FIRE);
          aTemp = tempFromEnergy(P_FIRE, aE);
          aData = 70u;
          aMeta = 10u;
          bData = bData > 80u ? (bData - 80u) : 0u;
          bMeta = 12u;
        }
      }

      // Spark fizzles in liquids/ice and can ignite flammables.
      if (aId == P_SPARK && (bId == P_WATER || bId == P_BRINE)) {
        aId = P_EMPTY;
        aE = energyForTemp(P_EMPTY, u_ambientTemp);
        aTemp = u_ambientTemp;
        aData = 0u;
        aMeta = 0u;
        addHeat(bE, bId, 24u);
        bTemp = tempFromEnergy(bId, bE);
      } else if (bId == P_SPARK && (aId == P_WATER || aId == P_BRINE)) {
        bId = P_EMPTY;
        bE = energyForTemp(P_EMPTY, u_ambientTemp);
        bTemp = u_ambientTemp;
        bData = 0u;
        bMeta = 0u;
        addHeat(aE, aId, 24u);
        aTemp = tempFromEnergy(aId, aE);
      } else if (aId == P_SPARK && bId == P_ICE) {
        aId = P_EMPTY;
        aE = energyForTemp(P_EMPTY, u_ambientTemp);
        aTemp = u_ambientTemp;
        aData = 0u;
        aMeta = 0u;
        addHeat(bE, bId, 32u);
        bTemp = tempFromEnergy(bId, bE);
      } else if (bId == P_SPARK && aId == P_ICE) {
        bId = P_EMPTY;
        bE = energyForTemp(P_EMPTY, u_ambientTemp);
        bTemp = u_ambientTemp;
        bData = 0u;
        bMeta = 0u;
        addHeat(aE, aId, 32u);
        aTemp = tempFromEnergy(aId, aE);
      } else if (aId == P_SPARK && hasFlag(bF, FLAG_FLAMMABLE)) {
        if (rA < 90u) {
          bId = P_FIRE;
          ensureTempMin(bE, P_FIRE, T_FIRE);
          bTemp = tempFromEnergy(P_FIRE, bE);
          bData = 70u;
          bMeta = 10u;
          aId = P_EMPTY;
          aE = energyForTemp(P_EMPTY, u_ambientTemp);
          aTemp = u_ambientTemp;
          aData = 0u;
          aMeta = 0u;
        }
      } else if (bId == P_SPARK && hasFlag(aF, FLAG_FLAMMABLE)) {
        if (rB < 90u) {
          aId = P_FIRE;
          ensureTempMin(aE, P_FIRE, T_FIRE);
          aTemp = tempFromEnergy(P_FIRE, aE);
          aData = 70u;
          aMeta = 10u;
          bId = P_EMPTY;
          bE = energyForTemp(P_EMPTY, u_ambientTemp);
          bTemp = u_ambientTemp;
          bData = 0u;
          bMeta = 0u;
        }
      }
    }

    // Powered circuit parts can now couple into the analog wire/effects system,
    // and lit lamps act like small heaters / hot bulbs.
    {
      bool orth = (u_dir.x == 0 || u_dir.y == 0);
      uint aCircuitP = aId == P_CIRCUIT_LAMP ? aData : bridgePower(aId, aData);
      uint bCircuitP = bId == P_CIRCUIT_LAMP ? bData : bridgePower(bId, bData);
      uint r = randByte(uvec2(aC), 205u + u_passSalt);

      if (orth && aId == P_WIRE && bId != P_CIRCUIT_LAMP && bCircuitP > 0u) {
        aData = max(aData, min(255u, bCircuitP * 15u));
      } else if (orth && bId == P_WIRE && aId != P_CIRCUIT_LAMP && aCircuitP > 0u) {
        bData = max(bData, min(255u, aCircuitP * 15u));
      }

      if (orth && aId == P_CIRCUIT_LAMP && aCircuitP > 0u) {
        if (bId == P_WATER || bId == P_BRINE) {
          addHeat(bE, bId, 3u + (aCircuitP >> 1u));
          bTemp = tempFromEnergy(bId, bE);
        } else if (bId == P_ICE) {
          addHeat(bE, bId, 5u + (aCircuitP >> 1u));
          bTemp = tempFromEnergy(bId, bE);
        } else if (hasFlag(bF, FLAG_FLAMMABLE) && aCircuitP >= 12u) {
          uint chance = 10u + (aCircuitP - 12u) * 10u;
          if (r < chance) {
            bId = P_FIRE;
            ensureTempMin(bE, P_FIRE, T_FIRE);
            bTemp = tempFromEnergy(P_FIRE, bE);
            bData = 70u;
            bMeta = 10u;
          }
        }
      } else if (orth && bId == P_CIRCUIT_LAMP && bCircuitP > 0u) {
        if (aId == P_WATER || aId == P_BRINE) {
          addHeat(aE, aId, 3u + (bCircuitP >> 1u));
          aTemp = tempFromEnergy(aId, aE);
        } else if (aId == P_ICE) {
          addHeat(aE, aId, 5u + (bCircuitP >> 1u));
          aTemp = tempFromEnergy(aId, aE);
        } else if (hasFlag(aF, FLAG_FLAMMABLE) && bCircuitP >= 12u) {
          uint chance = 10u + (bCircuitP - 12u) * 10u;
          if (r < chance) {
            aId = P_FIRE;
            ensureTempMin(aE, P_FIRE, T_FIRE);
            aTemp = tempFromEnergy(P_FIRE, aE);
            aData = 70u;
            aMeta = 10u;
          }
        }
      }
    }

    // Plant grows with directional branching (metadata-driven).
    if (aId == P_PLANT && (bId == P_EMPTY || bId == P_DIRT || bId == P_MUD)) {
      uint prev = bId;
      tryPlantGrow(aC, u_dir, aId, aTemp, aData, aMeta, bId, bTemp, bData, bMeta, 201u + u_passSalt);
      if (prev != bId) bE = energyForTemp(bId, bTemp);
    } else if (bId == P_PLANT && (aId == P_EMPTY || aId == P_DIRT || aId == P_MUD)) {
      uint prev = aId;
      tryPlantGrow(bC, -u_dir, bId, bTemp, bData, bMeta, aId, aTemp, aData, aMeta, 203u + u_passSalt);
      if (prev != aId) aE = energyForTemp(aId, aTemp);
    }

    if (aId == P_BOT || aId == P_GLIDER || bId == P_BOT || bId == P_GLIDER) {
      uint parity = u_tick & 1u;
      uint dir = uint(dirIndexFromDelta(u_dir));
      if ((aId == P_BOT || aId == P_GLIDER) && botMovedParity(aMeta) != parity &&
      botStepDir8(aC, botDir(aMeta)) == dir && (botPassable(bId) || botDrill(aMeta) != 0u)) {
        bId = aId;
        bData = aData;
        bMeta = (aMeta & ~16u) | (parity << 4u);
        bE = aE;
        agentPaintCell(bData, aId, aTemp, aData, aMeta, aE);
      } else if ((bId == P_BOT || bId == P_GLIDER) && botMovedParity(bMeta) != parity &&
      botStepDir8(bC, botDir(bMeta)) == ((dir + 4u) & 7u) && (botPassable(aId) || botDrill(bMeta) != 0u)) {
        aId = bId;
        aData = bData;
        aMeta = (bMeta & ~16u) | (parity << 4u);
        aE = bE;
        agentPaintCell(aData, bId, bTemp, bData, bMeta, bE);
      }
    }

  }

  // Apply the updated ids/data back.
  a.r = aId;
  b.r = bId;
  a.b = aData;
  b.b = bData;
  a.a = aMeta;
  b.a = bMeta;
  // Phase resolution runs once per cell in the field pass.

  // Reload props after chemistry changes.
  aP = loadProps(aId);
  bP = loadProps(bId);
  aF = aP.b;
  bF = bP.b;

  // --- Movement ---
  {
    bool gravityPass = (u_dir.y != 0);
    bool diagonalPass = gravityPass && (u_dir.x != 0);
    bool movingAir = abs(windAvg.x) + abs(windAvg.y) > 0.10;
    bool lift = gravityPass && !diagonalPass && windAvg.y > 0.47 && aId == P_EMPTY &&
      bP.a > 0u && (windAvg.y > 0.82 || hasFlag(bF, FLAG_GAS));
    bool gust = !gravityPass && movingAir &&
    ((aId == P_EMPTY && bP.a > 0u && windAvg.x < -0.55) ||
    (bId == P_EMPTY && aP.a > 0u && windAvg.x > 0.55));
    if ((lift || gust) && randByte(uvec2(aC), 255u + u_passSalt) < 220u) {
      uvec4 tmp = a; a = b; b = tmp;
      uint tmpE = aE; aE = bE; bE = tmpE;
    } else if (gravityPass) {
      bool aImmovable = hasFlag(aF, FLAG_IMMOVABLE) || (aP.a == 0u);
      bool bImmovable = hasFlag(bF, FLAG_IMMOVABLE) || (bP.a == 0u);
      if (!aImmovable && !bImmovable) {
        uint aD = aP.r;
        uint bD = bP.r;
        if (aD > bD && !(bId == P_EMPTY && windAvg.y > 0.82)) {
          bool bPinnedFire = (bId == P_FIRE) && (bMeta != 0u);
          bool aIsGasEnergy = hasFlag(aF, FLAG_GAS) || hasFlag(aF, FLAG_ENERGY);
          if (bPinnedFire && aIsGasEnergy) {
            // Keep newly-ignited flames anchored so they can spread into adjacent fuel.
          }
          // Prevent "falling sideways": only allow diagonal fall if straight-down is blocked.
          else if (diagonalPass && canFallDown(aC, aId, aP, aF)) {
            // no swap
          } else {
            uint prob = aP.a;
            if (diagonalPass) {
              float align = clamp(windAvg.x * float(u_dir.x), -1.0, 1.0);
              float response = hasFlag(aF, FLAG_LIQUID) ? 1.0 : (hasFlag(aF, FLAG_GAS) || hasFlag(aF, FLAG_ENERGY)) ? 0.75 : hasFlag(aF, FLAG_POWDER) ? 0.25 : 0.0;
              float mult = 1.0 + 0.35 * response * align;
              prob = uint(clamp(float(prob) * mult, 0.0, 255.0));
            }
            uint r = randByte(uvec2(aC), 251u + u_passSalt);
            if (r < prob) {
              uvec4 tmp = a;
              a = b;
              b = tmp;
              uint tmpE = aE;
              aE = bE;
              bE = tmpE;
            }
          }
        }
      }
    } else {
      // Horizontal diffusion + liquid leveling (powders don't slide sideways).
      bool aPowder = hasFlag(aF, FLAG_POWDER);
      bool bPowder = hasFlag(bF, FLAG_POWDER);
      bool aStatic = hasFlag(aF, FLAG_IMMOVABLE) || (aP.a == 0u);
      bool bStatic = hasFlag(bF, FLAG_IMMOVABLE) || (bP.a == 0u);
      if (!aStatic && !bStatic) {
        bool aDisplaceable = (aId == P_EMPTY) || hasFlag(aF, FLAG_GAS) || hasFlag(aF, FLAG_ENERGY);
        bool bDisplaceable = (bId == P_EMPTY) || hasFlag(bF, FLAG_GAS) || hasFlag(bF, FLAG_ENERGY);

        // Liquids push sideways more aggressively under "head" (simple pressure proxy).
        // Only level sideways when the liquid can't fall straight down.
        if ((aId==P_SNOW && bId==P_EMPTY) || (bId==P_SNOW && aId==P_EMPTY)) {
          ivec2 from = aId==P_SNOW ? aC : bC;
          float breeze = (aId==P_SNOW ? 1.0 : -1.0)*windAvg.x;
          if (from.y>0 && loadState(from-ivec2(0,1)).r==P_EMPTY &&
              float(randByte(uvec2(aC),311u))<55.0+breeze*170.0) {
            uvec4 tmp = a; a = b; b = tmp;
            uint tmpE = aE; aE = bE; bE = tmpE;
          }
        } else if (!aPowder && hasFlag(bF, FLAG_LIQUID) && aDisplaceable) {
          if (canFallDown(bC, bId, bP, bF)) {
            // no sideways move while falling
          } else {
            uint headFrom = columnMass2(bC);
            uint headTo = columnMass2(aC);
            int hd = int(headFrom) - int(headTo);
            uint base = bP.a;
            uint prob = (hd > 0) ? base : ((hd == 0) ? ((base * 3u) >> 2) : (base >> 2));
            float align = clamp(-windAvg.x, -1.0, 1.0);
            float mult = 1.0 + 0.6 * align;
            prob = uint(clamp(float(prob) * mult, 0.0, 255.0));
            uint r = randByte(uvec2(aC), 93u + u_passSalt);
            if (r < prob) {
              uvec4 tmp = a;
              a = b;
              b = tmp;
              uint tmpE = aE;
              aE = bE;
              bE = tmpE;
            }
          }
        } else if (!bPowder && hasFlag(aF, FLAG_LIQUID) && bDisplaceable) {
          if (canFallDown(aC, aId, aP, aF)) {
            // no sideways move while falling
          } else {
            uint headFrom = columnMass2(aC);
            uint headTo = columnMass2(bC);
            int hd = int(headFrom) - int(headTo);
            uint base = aP.a;
            uint prob = (hd > 0) ? base : ((hd == 0) ? ((base * 3u) >> 2) : (base >> 2));
            float align = clamp(windAvg.x, -1.0, 1.0);
            float mult = 1.0 + 0.6 * align;
            prob = uint(clamp(float(prob) * mult, 0.0, 255.0));
            uint r = randByte(uvec2(aC), 91u + u_passSalt);
            if (r < prob) {
              uvec4 tmp = a;
              a = b;
              b = tmp;
              uint tmpE = aE;
              aE = bE;
              bE = tmpE;
            }
          }
        } else {
          // Non-liquid fluids diffuse more gently (mainly into air).
          if (aId == P_EMPTY && !bPowder && isFluid(bF) && bId != P_EMPTY && !(bId == P_FIRE && bMeta != 0u)) {
            uint prob = (bP.a >> 1);
            float align = clamp(-windAvg.x, -1.0, 1.0);
            float response = (hasFlag(bF, FLAG_GAS) || hasFlag(bF, FLAG_ENERGY)) ? 1.0 : 0.4;
            float mult = 1.0 + 0.5 * response * align;
            prob = uint(clamp(float(prob) * mult, 0.0, 255.0));
            uint r = randByte(uvec2(aC), 91u + u_passSalt);
            if (r < prob) {
              uvec4 tmp = a;
              a = b;
              b = tmp;
              uint tmpE = aE;
              aE = bE;
              bE = tmpE;
            }
          } else if (bId == P_EMPTY && !aPowder && isFluid(aF) && aId != P_EMPTY && !(aId == P_FIRE && aMeta != 0u)) {
            uint prob = (aP.a >> 1);
            float align = clamp(windAvg.x, -1.0, 1.0);
            float response = (hasFlag(aF, FLAG_GAS) || hasFlag(aF, FLAG_ENERGY)) ? 1.0 : 0.4;
            float mult = 1.0 + 0.5 * response * align;
            prob = uint(clamp(float(prob) * mult, 0.0, 255.0));
            uint r = randByte(uvec2(aC), 93u + u_passSalt);
            if (r < prob) {
              uvec4 tmp = a;
              a = b;
              b = tmp;
              uint tmpE = aE;
              aE = bE;
              bE = tmpE;
            }
          }
        }
      }
    }
  }

  outState = aIsHere ? a : b;
  outState.g = loadState(c).g;
  outEnergy = packEnergyKeepBA(aIsHere ? aE : bE, aIsHere ? aE4.ba : bE4.ba);
}
`;
