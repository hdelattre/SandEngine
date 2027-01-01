// @ts-check

import { DEFAULT_AMBIENT_TEMP } from "./particles.js";
import { IDS, THERMAL, PHASES, MAKE_CELL } from "./glsl/common.js";

export const GOL_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform usampler2D u_thermal0;
uniform usampler2D u_thermal1;
uniform usampler2D u_latent;
uniform ivec2 u_size;
uniform bool u_walls;
uniform uint u_seed;
uniform uint u_tick;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

${IDS}

bool inBounds(ivec2 c) {
  // Hard boundaries are drawn as stone, but are outside the Life board.
  int margin = u_walls ? 1 : 0;
  return c.x >= margin && c.y >= margin && c.x < u_size.x-margin && c.y < u_size.y;
}

uvec4 loadState(ivec2 c) {
  return texelFetch(u_state, c, 0);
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

${THERMAL}
${PHASES}

const uint u_ambientTemp = ${DEFAULT_AMBIENT_TEMP}u;
${MAKE_CELL}

const ivec2 offsets[8] = ivec2[8](
  ivec2(-1,-1), ivec2(0,-1), ivec2(1,-1), ivec2(-1,0),
  ivec2(1,0), ivec2(-1,1), ivec2(0,1), ivec2(1,1)
);

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  uvec4 cur = loadState(c);
  uvec4 curE = texelFetch(u_energy,c,0);
  if (!inBounds(c)) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  bool alive = cur.r != P_EMPTY;
  uint cnt = 0u;
  uint pick = randByte(uvec2(c),701u) % 3u;
  ivec2 parent = c;
  uint parentId = P_EMPTY;
  for (int i=0; i<8; ++i) {
    ivec2 q = c+offsets[i];
    if (!inBounds(q)) continue;
    uint id = loadState(q).r;
    if (id == P_EMPTY) continue;
    if (cnt == pick) {
      parent = q;
      parentId = id;
    }
    cnt++;
    if (cnt > 3u) break;
  }

  if (alive) {
    if (cnt == 2u || cnt == 3u) {
      outState = cur;
      outEnergy = curE;
      return;
    }
    uint temp = tempFromEnergy(cur.r, unpackEnergy(curE));
    uvec4 s = uvec4(P_EMPTY, 0u, 0u, 0u);
    outState = s;
    outEnergy = packEnergyKeepBA(energyForTemp(s.r, temp), curE.ba);
    return;
  }

  if (cnt == 3u) {
    // Only a birth needs the chosen neighbor's energy.
    uint temp = tempFromEnergy(parentId, unpackEnergy(texelFetch(u_energy,parent,0)));
    uvec4 s;
    uint nextTemp;
    makeCell(parentId, s, nextTemp);
    if (parentId == P_ICE) nextTemp = min(temp, nextTemp);
    else if (parentId == P_FIRE || parentId == P_SPARK || parentId == P_SMOKE || parentId == P_STEAM)
      nextTemp = max(temp, nextTemp);
    else if (parentId != P_LAVA && parentId != P_VENT) nextTemp = temp;
    if (parentId == P_FIRE) s.a = 10u;
    outState = s;
    outEnergy = packEnergyKeepBA(energyForTemp(s.r, nextTemp), curE.ba);
    return;
  }

  outState = cur;
  outEnergy = curE;
}
`;
