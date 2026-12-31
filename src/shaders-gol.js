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
uniform uint u_seed;
uniform uint u_tick;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

${IDS}

bool inBounds(ivec2 c) {
  return c.x >= 0 && c.y >= 0 && c.x < u_size.x && c.y < u_size.y;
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

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (!inBounds(c)) {
    outState = uvec4(0u);
    outEnergy = uvec4(0u);
    return;
  }

  uvec4 cur = loadState(c);
  uvec4 curE = texelFetch(u_energy, c, 0);

  // Preserve hard boundaries (bottom + side walls).
  if (c.x == 0 || c.x == (u_size.x - 1) || c.y == 0) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  bool alive = cur.r != P_EMPTY;

  // Fetch neighbor states (out-of-bounds count as empty).
  ivec2 c0 = c + ivec2(-1, -1);
  ivec2 c1 = c + ivec2(0, -1);
  ivec2 c2 = c + ivec2(1, -1);
  ivec2 c3 = c + ivec2(-1, 0);
  ivec2 c4 = c + ivec2(1, 0);
  ivec2 c5 = c + ivec2(-1, 1);
  ivec2 c6 = c + ivec2(0, 1);
  ivec2 c7 = c + ivec2(1, 1);

  uvec4 n0 = inBounds(c0) ? loadState(c0) : uvec4(P_EMPTY);
  uvec4 n1 = inBounds(c1) ? loadState(c1) : uvec4(P_EMPTY);
  uvec4 n2 = inBounds(c2) ? loadState(c2) : uvec4(P_EMPTY);
  uvec4 n3 = inBounds(c3) ? loadState(c3) : uvec4(P_EMPTY);
  uvec4 n4 = inBounds(c4) ? loadState(c4) : uvec4(P_EMPTY);
  uvec4 n5 = inBounds(c5) ? loadState(c5) : uvec4(P_EMPTY);
  uvec4 n6 = inBounds(c6) ? loadState(c6) : uvec4(P_EMPTY);
  uvec4 n7 = inBounds(c7) ? loadState(c7) : uvec4(P_EMPTY);
  uvec4 e0 = inBounds(c0) ? texelFetch(u_energy, c0, 0) : uvec4(0u);
  uvec4 e1 = inBounds(c1) ? texelFetch(u_energy, c1, 0) : uvec4(0u);
  uvec4 e2 = inBounds(c2) ? texelFetch(u_energy, c2, 0) : uvec4(0u);
  uvec4 e3 = inBounds(c3) ? texelFetch(u_energy, c3, 0) : uvec4(0u);
  uvec4 e4 = inBounds(c4) ? texelFetch(u_energy, c4, 0) : uvec4(0u);
  uvec4 e5 = inBounds(c5) ? texelFetch(u_energy, c5, 0) : uvec4(0u);
  uvec4 e6 = inBounds(c6) ? texelFetch(u_energy, c6, 0) : uvec4(0u);
  uvec4 e7 = inBounds(c7) ? texelFetch(u_energy, c7, 0) : uvec4(0u);

  uint cnt = 0u;
  cnt += (n0.r != P_EMPTY) ? 1u : 0u;
  cnt += (n1.r != P_EMPTY) ? 1u : 0u;
  cnt += (n2.r != P_EMPTY) ? 1u : 0u;
  cnt += (n3.r != P_EMPTY) ? 1u : 0u;
  cnt += (n4.r != P_EMPTY) ? 1u : 0u;
  cnt += (n5.r != P_EMPTY) ? 1u : 0u;
  cnt += (n6.r != P_EMPTY) ? 1u : 0u;
  cnt += (n7.r != P_EMPTY) ? 1u : 0u;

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
    uint k = randByte(uvec2(c), 701u) % 3u;
    uvec4 born = uvec4(P_EMPTY);
    uvec4 bornE = uvec4(0u);
    if (n0.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n0; bornE = e0; } else k -= 1u; }
    if (n1.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n1; bornE = e1; } else k -= 1u; }
    if (n2.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n2; bornE = e2; } else k -= 1u; }
    if (n3.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n3; bornE = e3; } else k -= 1u; }
    if (n4.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n4; bornE = e4; } else k -= 1u; }
    if (n5.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n5; bornE = e5; } else k -= 1u; }
    if (n6.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n6; bornE = e6; } else k -= 1u; }
    if (n7.r != P_EMPTY && born.r == P_EMPTY) { if (k == 0u) { born = n7; bornE = e7; } else k -= 1u; }

    // Spawn the chosen neighbor's material, but with clean default metadata for that id.
    uint temp = tempFromEnergy(born.r, unpackEnergy(bornE));
    uvec4 s;
    uint nextTemp;
    makeCell(born.r, s, nextTemp);
    if (born.r == P_ICE) nextTemp = min(temp, nextTemp);
    else if (born.r == P_FIRE || born.r == P_SPARK || born.r == P_SMOKE || born.r == P_STEAM)
      nextTemp = max(temp, nextTemp);
    else if (born.r != P_LAVA && born.r != P_VENT) nextTemp = temp;
    if (born.r == P_FIRE) s.a = 10u;
    outState = s;
    outEnergy = packEnergyKeepBA(energyForTemp(s.r, nextTemp), curE.ba);
    return;
  }

  outState = cur;
  outEnergy = curE;
}
`;
