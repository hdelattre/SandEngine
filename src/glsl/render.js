import { IDS, THERMAL } from "./common.js";

import { SURFACES } from "./lighting.js";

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
// 0 material, 1 temperature, 2 wind
#define VIEW_MODE 0
#endif

${IDS}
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
  if (id == 8u) return 0.0;  // FIRE
  if (id == 9u) return 0.0;  // SMOKE
  if (id == 10u) return 0.0; // STEAM
  if (id == 17u) return 0.0; // SPARK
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

float headAtFast(ivec2 c) {
  // Cheaper approximation for minified rendering.
  float h = 0.0;
  float w = 1.0;
  float wsum = 0.0;
  for (int i = 0; i < 4; i++) {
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
#if VIEW_MODE == 4
  ivec2 c = clamp(ivec2(floor(p)),ivec2(0),u_size-1);
  outColor = vec4(studio(c,fract(p)),1.0);
#elif VIEW_MODE == 3
  ivec2 c = clamp(ivec2(floor(p)),ivec2(0),u_size-1);
  uvec4 s = texelFetch(u_state,c,0);
  float pressure = sqrt(float(s.g)/255.0);
  vec3 col = s.r==P_EMPTY ? vec3(0.041,0.049,0.08) : vec3(0.13,0.17,0.23);
  col = mix(col, vec3(0.21,0.77,0.93), smoothstep(0.,0.49,pressure));
  col = mix(col, vec3(1.,0.22,0.054), smoothstep(0.49,0.9,pressure));
  outColor = vec4(col,1.0);
#else
  vec2 fw = fwidth(p);
  bool minified = max(fw.x, fw.y) > 1.0;

  if (!minified) {
    ivec2 c = ivec2(floor(p));
    c = clamp(c, ivec2(0), u_size - ivec2(1));
#if VIEW_MODE == 1
    uvec4 s = texelFetch(u_state, c, 0);
    uint temp = tempFromEnergy(s.r, unpackEnergy(texelFetch(u_energy, c, 0)));
    outColor = vec4(temperatureColor(float(temp) / 255.0), 1.0);
    return;
#elif VIEW_MODE == 2
    outColor = vec4(windColor(windAt(c)), 1.0);
    return;
#else
    uvec4 s = texelFetch(u_state, c, 0);
    uint id = s.r;
    uint temp = tempFromEnergy(id, unpackEnergy(texelFetch(u_energy, c, 0)));
    vec3 base = shadeMaterial(id, temp, s.b, s.a);
    base = applyRelief(base, c);
    outColor = vec4(base, 1.0);
    return;
#endif
  }

  ivec2 c0 = ivec2(floor(p));
  ivec2 s00 = clamp(c0, ivec2(0), u_size - ivec2(1));
  ivec2 s10 = clamp(c0 + ivec2(1, 0), ivec2(0), u_size - ivec2(1));
  ivec2 s01 = clamp(c0 + ivec2(0, 1), ivec2(0), u_size - ivec2(1));
  ivec2 s11 = clamp(c0 + ivec2(1, 1), ivec2(0), u_size - ivec2(1));

#if VIEW_MODE == 2
  vec2 w = (windAt(s00) + windAt(s10) + windAt(s01) + windAt(s11)) * 0.25;
  outColor = vec4(windColor(w), 1.0);
  return;
#endif

#if VIEW_MODE != 2
  uvec4 a = texelFetch(u_state, s00, 0);
  uvec4 b = texelFetch(u_state, s10, 0);
  uvec4 c = texelFetch(u_state, s01, 0);
  uvec4 d = texelFetch(u_state, s11, 0);
  uvec4 ea = texelFetch(u_energy, s00, 0);
  uvec4 eb = texelFetch(u_energy, s10, 0);
  uvec4 ec = texelFetch(u_energy, s01, 0);
  uvec4 ed = texelFetch(u_energy, s11, 0);
#endif

#if VIEW_MODE == 1
  float t = (
    float(tempFromEnergy(a.r, unpackEnergy(ea))) +
    float(tempFromEnergy(b.r, unpackEnergy(eb))) +
    float(tempFromEnergy(c.r, unpackEnergy(ec))) +
    float(tempFromEnergy(d.r, unpackEnergy(ed)))
  ) * 0.25 / 255.0;
  outColor = vec4(temperatureColor(t), 1.0);
  return;
#endif

#if VIEW_MODE == 0
  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  uint ta = tempFromEnergy(a.r, unpackEnergy(ea));
  uint tb = tempFromEnergy(b.r, unpackEnergy(eb));
  uint tc = tempFromEnergy(c.r, unpackEnergy(ec));
  uint td = tempFromEnergy(d.r, unpackEnergy(ed));

  if (a.r != P_EMPTY) {
    sum += shadeMaterial(a.r, ta, a.b, a.a);
    wsum += 1.0;
  }
  if (b.r != P_EMPTY) {
    sum += shadeMaterial(b.r, tb, b.b, b.a);
    wsum += 1.0;
  }
  if (c.r != P_EMPTY) {
    sum += shadeMaterial(c.r, tc, c.b, c.a);
    wsum += 1.0;
  }
  if (d.r != P_EMPTY) {
    sum += shadeMaterial(d.r, td, d.b, d.a);
    wsum += 1.0;
  }

  if (wsum <= 0.0) {
    outColor = vec4(shadeMaterial(P_EMPTY, ta, a.b, 0u), 1.0);
  } else {
#if RELIEF_MODE != 0
#if RELIEF_MODE == 2
    float h00 = headAtFast(s00);
    float h10 = headAtFast(s10);
    float h01 = headAtFast(s01);
    float h11 = headAtFast(s11);
#else
    float h00 = massFromId(a.r);
    float h10 = massFromId(b.r);
    float h01 = massFromId(c.r);
    float h11 = massFromId(d.r);
#endif
    float hx = ((h10 - h00) + (h11 - h01)) * 0.5;
    float hy = ((h01 - h00) + (h11 - h10)) * 0.5;
    float light = reliefLightFromGrad(hx, hy);
    outColor = vec4((sum / wsum) * light, 1.0);
#else
    outColor = vec4(sum / wsum, 1.0);
#endif
  }
#endif
#endif
}
`;
