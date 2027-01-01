import { IDS, THERMAL } from "./common.js";

import { SURFACES, TINTS } from "./lighting.js";

export const RENDER_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

in vec2 v_uv;

uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform sampler2D u_palette;
uniform usampler2D u_thermal0;
uniform usampler2D u_latent;
uniform ivec2 u_size;
uniform uint u_ambientTemp;
uniform vec2 u_camCenter;
uniform vec2 u_camZoom;

out vec4 outColor;

#ifndef RELIEF_MODE
#define RELIEF_MODE 0
#endif

#ifndef VIEW_MODE
// 0 classic, 1 temperature, 2 wind, 3 pressure, 4 lit
#define VIEW_MODE 0
#endif

${IDS}
${TINTS}
const float TAU = 6.28318530718;

vec3 hsv2rgb(vec3 c) {
  vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  rgb = rgb * rgb * (3.0 - 2.0 * rgb);
  return c.z * mix(vec3(1.0), rgb, c.y);
}

vec2 decodeComplex(uvec2 ba) {
  return (vec2(ba) - 128.0) / 128.0;
}

vec2 windAt(ivec2 c) {
  uvec4 e = texelFetch(u_energy, c, 0);
  return decodeComplex(e.ba);
}

${THERMAL}

vec3 windColor(vec2 w) {
  float mag = clamp(length(w), 0.0, 1.0);
  if (mag < 1e-4) return vec3(0.0);
  float hue = atan(w.y, w.x) / TAU + 0.5;
  float val = pow(mag, 0.6);
  return hsv2rgb(vec3(hue, 0.9, val));
}

vec3 temperatureColor(float t) {
  // 0..1: cold->hot
  vec3 c0 = vec3(0.12, 0.22, 0.65);
  vec3 c1 = vec3(0.08, 0.70, 0.82);
  vec3 c2 = vec3(0.98, 0.84, 0.22);
  vec3 c3 = vec3(0.95, 0.18, 0.10);
  float a = smoothstep(0.0, 1.0, t);
  vec3 c = mix(c0, c1, smoothstep(0.0, 0.33, a));
  c = mix(c, c2, smoothstep(0.33, 0.75, a));
  c = mix(c, c3, smoothstep(0.75, 1.0, a));
  return c;
}

vec3 shadeMaterial(uint id, uint temp, uint data, uint meta) {
  vec3 base = texelFetch(u_palette, ivec2(int(id), 0), 0).rgb;
  float heat = (float(temp) - float(u_ambientTemp)) / 128.0; // ~[-1..1]
  vec3 warm = vec3(1.0, 0.45, 0.15);
  vec3 cool = vec3(0.25, 0.45, 1.0);
  vec3 shaded = base;
  shaded = mix(shaded, warm, clamp(heat, 0.0, 1.0) * 0.35);
  shaded = mix(shaded, cool, clamp(-heat, 0.0, 1.0) * 0.25);
  if (id==P_STAR) return starColor(meta>>5u)*clamp(float(data)/15.,.22,1.);
  if (id==P_CRYSTAL && meta!=0u) return starColor(meta);
  if (id==P_BLOOM) return petal(meta);
  if (id==P_FIREFLY) return shaded*(.46+.54*pulse(data));
  if (id==P_FUSE && data!=0u) return vec3(1.,.92,.47);

  if (
    id == P_CIRCUIT_WIRE ||
    id == P_CIRCUIT_POWER ||
    id == P_CIRCUIT_LAMP ||
    id == P_CIRCUIT_NOT ||
    id == P_CIRCUIT_CLOCK_E ||
    id == P_CIRCUIT_TOGGLE_E
  ) {
    float p = clamp(float(data & 15u) / 15.0, 0.0, 1.0);
    if (id == P_CIRCUIT_WIRE) {
      vec3 glow = vec3(1.0, 0.18, 0.10);
      shaded = mix(shaded, glow, 0.75 * p);
    } else if (id == P_CIRCUIT_POWER) {
      vec3 glow = vec3(1.0, 0.25, 0.12);
      shaded = mix(shaded, glow, 0.85);
    } else if (id == P_CIRCUIT_LAMP) {
      vec3 on = vec3(1.0, 0.95, 0.70);
      shaded = mix(shaded, on, 0.85 * smoothstep(0.0, 1.0, p));
    } else {
      if (id == P_CIRCUIT_NOT) {
        uint d = meta & 3u;
        vec3 glow;
        if (d == 0u) glow = vec3(0.62, 0.96, 0.22); // N
        else if (d == 1u) glow = vec3(1.0, 0.62, 0.10); // E
        else if (d == 2u) glow = vec3(0.96, 0.46, 0.16); // S
        else glow = vec3(0.96, 0.26, 0.38); // W
        shaded = mix(shaded, glow, 0.65 * p);
      } else {
        vec3 glow = vec3(1.0, 0.62, 0.10);
        shaded = mix(shaded, glow, 0.65 * p);
      }
    }
  }

  return shaded;
}

#if RELIEF_MODE != 0
float massFromId(uint id) {
  // A simple mass proxy for relief shading.
  // Exclude gases/energy so piles feel "heavier" than smoke/steam/flame.
  if (id == P_EMPTY) return 0.0;
  if (id==P_FIRE || id==P_SMOKE || id==P_STEAM || id==P_SPARK ||
      id==P_STAR || id==P_FIREWORK || id==P_FIREFLY || id==P_CLOUD) return 0.0;
  return 1.0;
}

float massAt(ivec2 c) {
  c = clamp(c, ivec2(0), u_size - ivec2(1));
  uint id = texelFetch(u_state, c, 0).r;
  return massFromId(id);
}

#if RELIEF_MODE == 2
float headAt(ivec2 c) {
  // Approximate column "head"/pressure by looking upward a few cells.
  // Heavier piles => higher head => smoother dune-like gradients.
  float h = 0.0;
  float w = 1.0;
  float wsum = 0.0;
  for (int i = 0; i < 8; i++) {
    h += massAt(c + ivec2(0, i)) * w;
    wsum += w;
    w *= 0.84;
  }
  return (wsum > 0.0) ? (h / wsum) : 0.0;
}

#endif

float reliefLightFromGrad(float hx, float hy) {
  float z = 2.2; // relief strength
  vec3 n = normalize(vec3(-hx, -hy, z));
  vec3 l = normalize(vec3(-0.55, 0.65, 0.55));
  float diff = max(dot(n, l), 0.0);
  float ambient = 0.62;
  float light = ambient + (1.0 - ambient) * diff;

  // Normalize so a perfectly-flat surface (hx=hy=0) stays at ~1.0 brightness.
  float flatDiff = max(l.z, 0.0);
  float flatLight = ambient + (1.0 - ambient) * flatDiff;
  light = (flatLight > 1e-6) ? (light / flatLight) : light;

  return clamp(light, 0.55, 1.65);
}

vec3 applyRelief(vec3 base, ivec2 c) {
  float hx;
  float hy;

#if RELIEF_MODE == 2
  float hL = headAt(c + ivec2(-1, 0));
  float hR = headAt(c + ivec2(1, 0));
  float hD = headAt(c + ivec2(0, -1));
  float hU = headAt(c + ivec2(0, 1));
  hx = hR - hL;
  hy = hU - hD;
#else
  float hL = massAt(c + ivec2(-1, 0));
  float hR = massAt(c + ivec2(1, 0));
  float hD = massAt(c + ivec2(0, -1));
  float hU = massAt(c + ivec2(0, 1));
  hx = hR - hL;
  hy = hU - hD;
#endif

  return base * reliefLightFromGrad(hx, hy);
}
#else
vec3 applyRelief(vec3 base, ivec2 c) {
  return base;
}
#endif

#if VIEW_MODE == 4
${SURFACES}
#endif

void main() {
  vec2 uv = (v_uv - vec2(0.5)) / max(u_camZoom, 1e-3) + u_camCenter;
  if (any(lessThan(uv,vec2(0))) || any(greaterThan(uv,vec2(1)))) {
    outColor = vec4(0.043,0.053,0.074,1);
    return;
  }
  vec2 p = uv * vec2(u_size);
  ivec2 c = clamp(ivec2(floor(p)),ivec2(0),u_size-1);
#if VIEW_MODE == 4
  outColor = vec4(studio(c,fract(p)),1.0);
#elif VIEW_MODE == 3
  uvec4 s = texelFetch(u_state,c,0);
  float pressure = sqrt(float(s.g)/255.0);
  vec3 col = s.r==P_EMPTY ? vec3(0.041,0.049,0.08) : vec3(0.13,0.17,0.23);
  col = mix(col, vec3(0.21,0.77,0.93), smoothstep(0.,0.49,pressure));
  col = mix(col, vec3(1.,0.22,0.054), smoothstep(0.49,0.9,pressure));
  outColor = vec4(col,1.0);
#elif VIEW_MODE == 2
  outColor = vec4(windColor(windAt(c)), 1.0);
#else
  uvec4 s = texelFetch(u_state,c,0);
  uint temp = tempFromEnergy(s.r,unpackEnergy(texelFetch(u_energy,c,0)));
#if VIEW_MODE == 1
  outColor = vec4(temperatureColor(float(temp)/255.0), 1.0);
#else
  outColor = vec4(applyRelief(shadeMaterial(s.r,temp,s.b,s.a),c), 1.0);
#endif
#endif
}
`;
