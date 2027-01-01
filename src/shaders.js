// @ts-check

import { IDS, THERMAL, PHASES, MAKE_CELL } from "./glsl/common.js";
export { MATTER_FRAG, FIELD_FRAG } from "./glsl/simulation.js";
export { RENDER_FRAG } from "./glsl/render.js";

export const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  // One oversized triangle covers the viewport without a diagonal seam.
  v_uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(v_uv * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const CLEAR_FRAG = `#version 300 es
precision highp int;
precision highp usampler2D;

uniform ivec2 u_size;
uniform uint u_ambientTemp;
uniform usampler2D u_thermal0;
uniform usampler2D u_thermal1;
uniform usampler2D u_latent;
uniform int u_walls;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

${IDS}

${THERMAL}
${PHASES}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  // Bottom + side walls; top is open.
  bool wall = (u_walls != 0) && ((c.y == 0) || (c.x == 0) || (c.x == (u_size.x - 1)));
  uint id = wall ? P_STONE : P_EMPTY;
  outState = uvec4(id, 0u, 0u, 0u);
  outEnergy = packEnergy(energyForTemp(id, u_ambientTemp));
}
`;

export const WALLS_FRAG = `#version 300 es
precision highp int;
precision highp usampler2D;

uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform ivec2 u_size;
uniform uint u_ambientTemp;
uniform usampler2D u_thermal0;
uniform usampler2D u_thermal1;
uniform usampler2D u_latent;
uniform int u_walls;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

${IDS}

${THERMAL}
${PHASES}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  uvec4 cur = texelFetch(u_state, c, 0);
  uvec4 curE = texelFetch(u_energy, c, 0);

  bool isWall = (c.y == 0) || (c.x == 0) || (c.x == (u_size.x - 1));
  if (!isWall) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  uint id = (u_walls != 0) ? P_STONE : P_EMPTY;
  uvec4 s = uvec4(id, 0u, 0u, 0u);
  outState = s;
  outEnergy = packEnergyKeepBA(energyForTemp(id, u_ambientTemp), curE.ba);
}
`;

export const PAINT_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

#define MAX_PAINT_PTS 24

uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform usampler2D u_thermal0;
uniform usampler2D u_thermal1;
uniform usampler2D u_latent;
uniform ivec2 u_size;
uniform ivec2 u_centers[MAX_PAINT_PTS];
uniform int u_count;
uniform int u_radius;
uniform int u_shape;
uniform int u_filter;
uniform ivec4 u_force; // heating, excess pressure, velocity X/Y
uniform uvec3 u_paintState;
uniform uint u_paintTemp;
uniform uint u_seed;
uniform uint u_tick;
uniform int u_addMode;
uniform int u_walls;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

${IDS}

${THERMAL}
${PHASES}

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

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (c.x < 0 || c.y < 0 || c.x >= u_size.x || c.y >= u_size.y) {
    outState = uvec4(0u);
    outEnergy = uvec4(0u);
    return;
  }
  uvec4 cur = texelFetch(u_state, c, 0);
  uvec4 curE = texelFetch(u_energy, c, 0);

  if (u_walls != 0 && (c.y == 0 || c.x == 0 || c.x == (u_size.x - 1))) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  bool hit = false;
  if (u_shape == 1) {
    // A swept disk is continuous even on very long strokes between events.
    vec2 a = vec2(c-u_centers[0]);
    vec2 d = vec2(u_centers[1]-u_centers[0]);
    vec2 diff = a - d * clamp(dot(a,d) / max(dot(d,d), 1.0),0.0,1.0);
    hit = length(diff) <= float(u_radius)+0.5;
  } else if (u_shape == 2) {
    hit = all(greaterThanEqual(c,min(u_centers[0],u_centers[1]))) &&
          all(lessThanEqual(c,max(u_centers[0],u_centers[1])));
  } else {
    for (int i = 0; i < MAX_PAINT_PTS; i++) {
      if (i >= u_count) break;
      ivec2 d = c - u_centers[i];
      if (d.x*d.x + d.y*d.y <= u_radius*u_radius) {
        hit = true;
        break;
      }
    }
  }

  if (hit && (u_filter < 0 || cur.r == uint(u_filter))) {
    if (u_force != ivec4(0)) {
      int e = int(unpackEnergy(curE)) + u_force.x * int(heatCapacity(cur.r));
      outState = cur;
      outState.g = uint(clamp(int(cur.g)+u_force.y,0,255));
      uvec2 v = uvec2(clamp(ivec2(curE.ba)+u_force.zw,ivec2(1),ivec2(255)));
      outEnergy = packEnergyKeepBA(uint(clamp(e,0,65535)),v);
      return;
    }
    uvec4 s = uvec4(u_paintState.x, 0u, u_paintState.y, u_paintState.z);
    uint nextTemp = u_paintTemp;

    if (u_addMode != 0 && s.r != P_EMPTY) {
      uint curId = cur.r;
      if (curId != P_EMPTY) {
        bool changed = false;
        uvec4 nextCell = cur;
        uint curTemp = tempFromEnergy(curId, unpackEnergy(curE));

        // Meaningful single-cell interactions for "add" mode.
        if ((s.r==P_FIRE || s.r==P_SPARK) && curId==P_FUSE) {
          nextCell.b = 5u;
          nextTemp = curTemp;
          changed = true;
        } else if (s.r == P_FIRE && (curId == P_PLANT || curId == P_OIL || curId==P_WOOD ||
            curId==P_MOSS || curId==P_SEED || curId==P_STEM || curId==P_BLOOM || curId==P_MELTED_WAX)) {
          nextCell = uvec4(P_FIRE, 0u, 80u, 10u);
          nextTemp = max(curTemp, 245u);
          changed = true;
        } else if (s.r == P_WATER && curId == P_DIRT) {
          nextCell = uvec4(P_MUD, 0u, 200u, 0u);
          nextTemp = (curTemp + u_paintTemp) >> 1;
          changed = true;
        } else if (s.r == P_WATER && curId == P_FIRE) {
          nextCell = uvec4(P_SMOKE, 0u, 90u, 0u);
          nextTemp = min(curTemp, 185u);
          changed = true;
        } else if (s.r == P_SALT && (curId == P_WATER || curId==P_SNOW || curId==P_ICE)) {
          nextCell = uvec4(P_BRINE, 0u, 120u, 0u);
          nextTemp = curTemp;
          changed = true;
        } else if (s.r == P_SPARK && curId == P_WIRE) {
          nextCell.b = min(255u, nextCell.b + 120u);
          nextCell.a = max(nextCell.a, 2u);
          nextTemp = curTemp;
          changed = true;
        } else if (s.r == P_PLANT && (curId == P_DIRT || curId == P_MUD)) {
          nextCell = s;
          nextTemp = (curTemp + u_paintTemp) >> 1;
          if (nextCell.b < 120u) nextCell.b = 120u;
          changed = true;
        } else if ((curId == P_BOT || curId == P_GLIDER) && (s.r != P_BOT && s.r != P_GLIDER)) {
          // Configure an agent:
          // - Add-mode + Spark toggles drill mode.
          // - Add-mode + any other particle sets the paint target id (state.b).
          nextCell = cur;
          if (s.r == P_SPARK) nextCell.a ^= 32u;
          else nextCell.b = s.r;
          outState = nextCell;
          outEnergy = curE;
          return;
        }

        if (!changed) {
          outState = cur;
          outEnergy = curE;
          return;
        }
        s = nextCell;
      }
    }

    // Plant gets per-cell randomized growth metadata so it grows in branching patterns.
    if (s.r == P_PLANT) {
      uint r0 = randByte(uvec2(c), 17u);
      uint r1 = randByte(uvec2(c), 19u);

      // Favor upward growth directions for nicer initial shapes.
      uint dir;
      if (r0 < 190u) {
        uint k = r1 % 3u;
        dir = (k == 0u) ? 0u : ((k == 1u) ? 1u : 7u);
      } else {
        dir = r1 & 7u;
      }

      uint gene = (r1 >> 3u) & 7u;
      gene = 3u + (gene >> 1u); // 3..6
      uint cooldown = 0u;

      s.a = (dir & 7u) | ((gene & 7u) << 3u) | (cooldown << 6u);
      if (s.b < 120u) s.b = 120u;
    }

    s.g = 0u;
    outState = s;
    outEnergy = packEnergyKeepBA(energyForTemp(s.r, nextTemp), curE.ba);
  }
  else {
    outState = cur;
    outEnergy = curE;
  }
}
`;

export const STAMP_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform sampler2D u_image;
uniform sampler2D u_palette;
uniform usampler2D u_thermal0;
uniform usampler2D u_thermal1;
uniform usampler2D u_latent;
uniform ivec2 u_size;
uniform ivec2 u_imgSize;
uniform ivec2 u_origin;
uniform uint u_ambientTemp;
uniform int u_edgeStone;
uniform int u_addMode;
uniform int u_walls;
uniform int u_allowAgents;
uniform int u_allowCircuits;
uniform float u_hueStrength;
uniform float u_dither;
uniform float u_biasPlant;
uniform float u_biasWater;
uniform float u_biasStone;

layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;

${IDS}

uvec4 loadState(ivec2 c) {
  return texelFetch(u_state, c, 0);
}

uvec4 loadEnergy(ivec2 c) {
  return texelFetch(u_energy, c, 0);
}

${THERMAL}
${PHASES}
${MAKE_CELL}

float colorDist(vec3 a, vec3 b) {
  vec3 d = a - b;
  return dot(d, d);
}

uint hashU32(uint x) {
  x ^= x >> 16u;
  x *= 0x7feb352du;
  x ^= x >> 15u;
  x *= 0x846ca68bu;
  x ^= x >> 16u;
  return x;
}

float rand01(ivec2 p, uint salt) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
  h ^= salt * 3266489917u;
  h = hashU32(h);
  return float(h & 0xffffu) / 65535.0;
}

uint hueTarget(vec3 rgb) {
  float mx = max(max(rgb.r, rgb.g), rgb.b);
  float mn = min(min(rgb.r, rgb.g), rgb.b);
  float d = mx - mn;
  float sat = d / max(mx, 1e-5);
  float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  if (sat < 0.18 || lum < 0.08) return 255u;

  float h = 0.0;
  if (d > 1e-5) {
    if (mx == rgb.r) h = mod((rgb.g - rgb.b) / d, 6.0);
    else if (mx == rgb.g) h = ((rgb.b - rgb.r) / d) + 2.0;
    else h = ((rgb.r - rgb.g) / d) + 4.0;
    h /= 6.0;
    if (h < 0.0) h += 1.0;
  }
  float deg = h * 360.0;
  if (deg >= 80.0 && deg <= 160.0) return P_PLANT;
  if (deg >= 185.0 && deg <= 255.0) return P_WATER;
  if (deg >= 35.0 && deg <= 78.0) return P_SAND;
  return 255u;
}

uint mapColor(vec3 rgb, uint targetId) {
  float best = 1e9;
  uint bestId = P_STONE;
  for (int id = 0; id <= int(P_BASALT); id++) {
    vec3 pc = texelFetch(u_palette, ivec2(id, 0), 0).rgb;
    if (pc.r > 0.99 && pc.g < 0.01 && pc.b > 0.99) continue;
    uint pid = uint(id);
    if (u_allowAgents == 0 && (pid == P_BOT || pid == P_GLIDER)) continue;
    if (u_allowCircuits == 0 && (pid >= P_CIRCUIT_WIRE && pid <= P_PUMP)) continue;
    if (pid == P_VENT || pid == P_SPRING || pid == P_DRAIN) continue;
    float score = colorDist(rgb, pc);
    if (pid == P_PLANT) score -= u_biasPlant * 0.06;
    if (pid == P_WATER) score -= u_biasWater * 0.06;
    if (pid == P_STONE) score -= u_biasStone * 0.06;
    if (targetId != 255u && pid == targetId) score -= u_hueStrength * 0.08;
    if (score < best) {
      best = score;
      bestId = pid;
    }
  }
  return bestId;
}

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  uvec4 cur = loadState(c);
  uvec4 curE = loadEnergy(c);

  // Preserve boundaries (bottom + side walls).
  if (u_walls != 0 && (c.x == 0 || c.x == (u_size.x - 1) || c.y == 0)) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  ivec2 ic = c - u_origin;
  if (ic.x < 0 || ic.y < 0 || ic.x >= u_imgSize.x || ic.y >= u_imgSize.y) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  vec4 px = texelFetch(u_image, ic, 0);

  // Treat transparency as "no-op" so you can paste over an existing world.
  if (px.a < 0.05) {
    outState = cur;
    outEnergy = curE;
    return;
  }

  float mx = max(max(px.r, px.g), px.b);
  float mn = min(min(px.r, px.g), px.b);
  float sat = (mx - mn) / max(mx, 1e-5);
  float lum = dot(px.rgb, vec3(0.2126, 0.7152, 0.0722));

  // Near-white backgrounds become air (common for pasted images).
  if (lum > 0.97 && sat < 0.08) {
    if (u_addMode != 0) {
      outState = cur;
      outEnergy = curE;
    } else {
      uvec4 s;
      uint initialTemp;
      makeCell(P_EMPTY, s, initialTemp);
      outState = s;
      outEnergy = packEnergyKeepBA(energyForTemp(s.r, initialTemp), curE.ba);
    }
    return;
  }

  // Very dark, low-saturation pixels become stone (useful for outlines).
  if (lum < 0.05 && sat < 0.25) {
    if (u_addMode != 0 && cur.r != P_EMPTY) {
      outState = cur;
      outEnergy = curE;
    } else {
      uvec4 s;
      uint initialTemp;
      makeCell(P_STONE, s, initialTemp);
      outState = s;
      outEnergy = packEnergyKeepBA(energyForTemp(s.r, initialTemp), curE.ba);
    }
    return;
  }

  // High-frequency edges become stone to preserve crisp shapes.
  if (u_edgeStone != 0) {
    ivec2 imMax = u_imgSize - ivec2(1);
    ivec2 lC = ivec2(max(ic.x - 1, 0), ic.y);
    ivec2 rC = ivec2(min(ic.x + 1, imMax.x), ic.y);
    ivec2 dC = ivec2(ic.x, max(ic.y - 1, 0));
    ivec2 uC = ivec2(ic.x, min(ic.y + 1, imMax.y));

    vec4 pxL = texelFetch(u_image, lC, 0);
    vec4 pxR = texelFetch(u_image, rC, 0);
    vec4 pxD = texelFetch(u_image, dC, 0);
    vec4 pxU = texelFetch(u_image, uC, 0);

    float lumL = dot(pxL.rgb, vec3(0.2126, 0.7152, 0.0722));
    float lumR = dot(pxR.rgb, vec3(0.2126, 0.7152, 0.0722));
    float lumD = dot(pxD.rgb, vec3(0.2126, 0.7152, 0.0722));
    float lumU = dot(pxU.rgb, vec3(0.2126, 0.7152, 0.0722));

    // Treat transparent neighbors as bright background.
    if (ic.x == 0) lumL = 1.0;
    if (ic.x == imMax.x) lumR = 1.0;
    if (ic.y == 0) lumD = 1.0;
    if (ic.y == imMax.y) lumU = 1.0;
    if (pxL.a < 0.05) lumL = 1.0;
    if (pxR.a < 0.05) lumR = 1.0;
    if (pxD.a < 0.05) lumD = 1.0;
    if (pxU.a < 0.05) lumU = 1.0;

    float e = max(max(abs(lum - lumL), abs(lum - lumR)), max(abs(lum - lumD), abs(lum - lumU)));
    float avg = (lumL + lumR + lumD + lumU) * 0.25;
    // Only stamp on the "darker" side of an edge so outlines stay ~1px thick.
    if (e > 0.22 && (lum + 0.025) < avg) {
      if (u_addMode != 0 && cur.r != P_EMPTY) {
        outState = cur;
        outEnergy = curE;
      } else {
        uvec4 s;
        uint initialTemp;
        makeCell(P_STONE, s, initialTemp);
        outState = s;
        outEnergy = packEnergyKeepBA(energyForTemp(s.r, initialTemp), curE.ba);
      }
      return;
    }
  }

  vec3 rgb = px.rgb;
  if (u_dither > 0.0) {
    float n = rand01(ic, 911u) - 0.5;
    rgb = clamp(rgb + n * (u_dither * 0.12), 0.0, 1.0);
  }
  uint tId = (u_hueStrength > 0.0) ? hueTarget(rgb) : 255u;
  uint id = mapColor(rgb, tId);
  if (u_addMode != 0) {
    if (id == P_EMPTY) {
      outState = cur;
      outEnergy = curE;
    } else if (cur.r != P_EMPTY) {
      outState = cur;
      outEnergy = curE;
    } else {
      uvec4 s;
      uint initialTemp;
      makeCell(id, s, initialTemp);
      outState = s;
      outEnergy = packEnergyKeepBA(energyForTemp(s.r, initialTemp), curE.ba);
    }
  } else {
    uvec4 s;
    uint initialTemp;
    makeCell(id, s, initialTemp);
    outState = s;
    outEnergy = packEnergyKeepBA(energyForTemp(s.r, initialTemp), curE.ba);
  }
}
`;
