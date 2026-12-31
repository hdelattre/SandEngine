// @ts-check

import { IDS, THERMAL, PHASES, MAKE_CELL } from "./glsl/common.js";

export const WOLFRAM_UPDATE_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

uniform usampler2D u_ca;
uniform int u_width;
uniform uint u_rule;

layout(location = 0) out uvec4 outCa;

uint bitAt(int x) {
  if (x < 0 || x >= u_width) return 0u;
  return texelFetch(u_ca, ivec2(x, 0), 0).r & 1u;
}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  int x = c.x;
  if (x < 0 || x >= u_width) {
    outCa = uvec4(0u);
    return;
  }

  uint l = bitAt(x - 1);
  uint m = bitAt(x);
  uint r = bitAt(x + 1);
  uint idx = (l << 2u) | (m << 1u) | r; // 0..7 (000..111)
  uint next = (u_rule >> idx) & 1u;
  outCa = uvec4(next, 0u, 0u, 0u);
}
`;

export const WOLFRAM_APPLY_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform usampler2D u_ca;
uniform usampler2D u_thermal0;
uniform usampler2D u_thermal1;
uniform usampler2D u_latent;
uniform ivec2 u_size;
uniform uint u_ambientTemp;
uniform uint u_paintId;
uniform int u_emitAxis; // 0=row (emitY), 1=column (emitX)
uniform int u_emitPos;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

${IDS}

${THERMAL}
${PHASES}

${MAKE_CELL}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (c.x < 0 || c.y < 0 || c.x >= u_size.x || c.y >= u_size.y) {
    outState = uvec4(0u);
    outEnergy = uvec4(0u);
    return;
  }

  uvec4 cur = texelFetch(u_state, c, 0);
  uvec4 curE = texelFetch(u_energy, c, 0);

  if (u_paintId == P_EMPTY) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  int axis = u_emitAxis;
  if (axis == 0) {
    if (c.y != u_emitPos) {
      outState = cur;
      outEnergy = curE;
      return;
    }
  } else {
    if (c.x != u_emitPos) {
      outState = cur;
      outEnergy = curE;
      return;
    }
  }

  int idx = (axis == 0) ? c.x : c.y;
  uint bit = texelFetch(u_ca, ivec2(idx, 0), 0).r & 1u;
  if (bit == 0u || cur.r != P_EMPTY) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  uvec4 s;
  uint initialTemp;
  makeCell(u_paintId, s, initialTemp);
  outState = s;
  outEnergy = packEnergyKeepBA(energyForTemp(s.r, initialTemp), curE.ba);
}
`;
