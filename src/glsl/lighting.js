import { IDS } from "./common.js";

// Four-by-four blocks retain even one-pixel emitters. The fourth channel is
// transmission through the block, so solid walls attenuate the spread.
export const EMISSION = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D u_state;
out vec4 light;
${IDS}
void main() {
  ivec2 o = 4*ivec2(gl_FragCoord.xy);
  ivec2 sz = textureSize(u_state,0);
  vec3 peak = vec3(0.0);
  float blocked = 0.0;
  for (int i=0; i<16; ++i) {
    uvec4 s = texelFetch(u_state,min(o+ivec2(i&3,i>>2),sz-1),0);
    uint id = s.r;
    vec3 glow = vec3(0.0);
    if (id == P_LAVA || id == P_VENT) glow = vec3(1.0,0.235,0.035);
    else if (id == P_FIRE) glow = vec3(1.0,0.39,0.045);
    else if (id == P_SPARK) glow = vec3(0.73,0.85,1.0);
    else if (id == P_CIRCUIT_LAMP && s.b>0u) glow = vec3(1.0,0.74,0.33);
    else if (id == P_HEATER && s.b>0u) glow = vec3(0.98,0.16,0.02);
    else if (id == P_COOLER && s.b>0u) glow = vec3(0.14,0.6,1.0);
    else if (id == P_CRYSTAL) glow = vec3(0.05,0.65,0.59);
    else if (id == P_CIRCUIT_WIRE && s.b>0u) glow = vec3(0.28,0.045,0.0)*(float(s.b)/15.0);
    else if (id == P_WATER || id == P_ICE || id == P_BRINE) blocked += 0.17;
    else if (id != P_EMPTY && id != P_GLASS && id != P_SMOKE && id != P_STEAM) blocked += 1.0;
    peak = max(peak,glow);
  }
  light = vec4(peak,1.0-blocked*0.055);
}
`;

export const SPREAD = `#version 300 es
precision highp float;
uniform sampler2D u_light;
uniform vec2 u_stride;
in vec2 v_uv;
out vec4 light;
void main() {
  vec4 center = texture(u_light,v_uv);
  vec2 d = u_stride;
  vec3 l = texture(u_light,v_uv-vec2(d.x,0)).rgb;
  vec3 r = texture(u_light,v_uv+vec2(d.x,0)).rgb;
  vec3 u = texture(u_light,v_uv+vec2(0,d.y)).rgb;
  vec3 b = texture(u_light,v_uv-vec2(0,d.y)).rgb;
  // A second ring of bilinear samples keeps pin lights round instead
  // of turning every single-cell lamp into a conspicuous plus sign.
  vec2 diag = 0.72*d;
  vec3 nw = texture(u_light,v_uv+vec2(-diag.x,diag.y)).rgb;
  vec3 se = texture(u_light,v_uv+vec2(diag.x,-diag.y)).rgb;
  vec3 ne = texture(u_light,v_uv+diag).rgb;
  vec3 sw = texture(u_light,v_uv-diag).rgb;
  vec3 peak = max(max(max(l,r),max(u,b)),max(max(nw,se),max(ne,sw)));
  vec3 bounce = mix(0.125*(l+r+u+b+nw+se+ne+sw),peak,0.42);
  light = vec4(max(center.rgb*0.93,bounce*(0.23+0.68*center.a)),center.a);
}
`;

export const SURFACES = `
uniform sampler2D u_sky;
uniform sampler2D u_light;
uniform float u_day;
uniform float u_time;
uniform bool u_scenic;

uint at(ivec2 p) {
  return texelFetch(u_state,clamp(p,ivec2(0),u_size-1),0).r;
}
float grain(ivec2 p) {
  uvec2 q = uvec2(p);
  uint h = (q.x*374761393u) ^ (q.y*668265263u);
  h = (h ^ (h>>13u)) * 1274126177u;
  return float((h ^ (h>>16u)) & 1023u)/1023.0;
}
float rockNoise(ivec2 p) {
  // Layered, fractured strata, anchored in world coordinates.
  int tilt = int(5.0*sin(float(p.x)*0.059)+3.0*sin(float(p.x)*0.145));
  ivec2 layer = ivec2(p.x+p.y/3, p.y+tilt);
  return 0.53*grain(layer/ivec2(24,6)) + 0.28*grain(layer/ivec2(9,3)) + 0.19*grain(p);
}
vec3 studio(ivec2 p, vec2 sub) {
  vec2 uv = (vec2(p)+0.5)/vec2(u_size);
  uvec4 s = texelFetch(u_state,p,0);
  uint id = s.r;
  vec3 bg = u_scenic ? texture(u_sky,uv).rgb : vec3(0.046,0.056,0.080);
  vec3 light = texture(u_light,(vec2(p)+0.5)/(vec2(textureSize(u_light,0))*4.0)).rgb;
  bg *= u_day;
  if (id == P_EMPTY) {
    // Short vertical streaks smooth a fast jet at normal viewing distance.
    if (at(p+ivec2(0,1))==P_WATER && at(p-ivec2(0,1))==P_WATER) {
      float trail = grain(ivec2(p.x,int((float(p.y)+u_time)/13.0)));
      bg = mix(bg,vec3(0.12,0.69,0.93),0.52+trail*0.39);
    }
    return bg + light*vec3(0.80,0.78,0.80)*(1.0-bg);
  }
  float g = grain(p);
  float n = g-0.5;
  float x = float(p.x);
  float y = float(p.y);
  uint up = at(p+ivec2(0,1));
  bool surface = up != id;
  bool exposed = up == P_EMPTY;
  bool edge = at(p+ivec2(-1,0))!=id;
  bool right = at(p+ivec2(1,0))!=id;
  uvec4 energy = texelFetch(u_energy,p,0);
  uint t = tempFromEnergy(id,unpackEnergy(energy));
  vec3 color = shadeMaterial(id,t,s.b,s.a);
  float shine = 0.0;
  if (id==P_STONE || id==P_BASALT) {
    float k = rockNoise(p);
    vec3 deep = vec3(0.071,0.066,0.109);
    vec3 rim = vec3(0.235,0.218,0.292);
    if (id == P_STONE) {
      deep = vec3(0.157,0.178,0.248);
      rim = vec3(0.407,0.418,0.488);
    }
    float strata = smoothstep(0.22,0.88,k);
    color = mix(deep,rim,strata);
    color += 0.037*n;
    if (surface && up!=P_STONE && up!=P_BASALT) color += vec3(0.16,0.14,0.17);
    else if (edge && at(p-ivec2(1,0))==P_EMPTY) color += vec3(0.09,0.08,0.13);
    else if (at(p-ivec2(0,1))==P_EMPTY) color *= 0.62;
    if (t>166u) color += vec3(0.34,0.08,0.014)*clamp((float(t)-166.0)/70.0,0.0,1.0);
  } else if (id==P_MOSS || id==P_PLANT) {
    float k = 0.45*g+0.35*grain(p/3)+0.2*grain(p/7);
    if (exposed) k+=0.32;
    else if (at(p+ivec2(0,3))==P_EMPTY) k+=0.13;
    if (id==P_PLANT) k+=0.12;
    color=mix(vec3(0.026,0.18,0.145),vec3(0.11,0.55,0.346),k);
    color=mix(color,vec3(0.69,0.88,0.38),smoothstep(0.56,1.05,k));
  } else if (id==P_WOOD) {
    color=mix(vec3(0.235,0.098,0.084),vec3(0.585,0.304,0.13),0.7*grain(ivec2(p.x,p.y/6))+0.3*g);
  } else if (id==P_SAND) {
    float k = g*0.6+0.22+0.09*sin(y*0.67+x*0.13+sin(x*0.10));
    color=mix(vec3(0.76,0.411,0.139),vec3(1.0,0.842,0.442),k);
    if (exposed) color = vec3(1.0,0.91,0.62);
    if (up==P_WATER) color *= vec3(0.81,0.81,0.90);
  } else if (id==P_WATER || id==P_BRINE) {
    // Surface distance, stream edges, and a refracted sky sample.
    float shallow = float(at(p+ivec2(0,4))!=id)*0.29 + float(at(p+ivec2(0,13))!=id)*0.24
                  + float(at(p+ivec2(0,29))!=id)*0.25 + float(at(p+ivec2(0,48))!=id)*0.22;
    float stream = float(edge||right||at(p+ivec2(3,0))==P_EMPTY||at(p-ivec2(3,0))==P_EMPTY);
    float glint = grain(ivec2(x*0.15+u_time*0.07,y));
    float rush = grain(ivec2(p.x, int((y+u_time*1.25)/8.0)));
    vec3 sky = texture(u_sky,uv+vec2(0.004*n,0.003*glint)).rgb;
    color = mix(vec3(0.026,0.152,0.348),vec3(0.051,0.685,0.882),shallow);
    color += stream*vec3(0.078,0.28,0.31)*(0.5+rush);
    color += vec3(0.10,0.14,0.17)*(glint-0.45)*shallow + n*0.032;
    if (u_scenic) color=mix(color,sky,0.14);
    if (id==P_BRINE) color*=vec3(0.82,1.27,0.89);
    bool jet = exposed && at(p-ivec2(0,1))==P_EMPTY;
    if (jet) color=mix(vec3(0.05,0.49,0.86),vec3(0.69,0.97,1.0),rush);
    else if (exposed || (stream>0.0 && rush>0.85)) color=mix(color,vec3(0.63,0.966,1.0),0.58+0.42*g);
    if (at(p-ivec2(0,1))==P_STONE) color*=0.80;
  } else if (id==P_LAVA || id==P_VENT) {
    float k = 0.30*g+0.34*grain(ivec2(x/4.,(y+u_time*0.35)/5.))
            + 0.19*sin(0.4*y+0.19*x+u_time*0.06)+0.19;
    color = mix(vec3(0.67,0.059,0.015),vec3(1.0,0.36,0.015),smoothstep(0.14,0.66,k));
    color = mix(color,vec3(1.0,0.865,0.24),smoothstep(0.58,0.93,k+float(exposed)*0.26));
    color *= 1.0-float(s.b)*0.0038;
    shine=1.0;
  } else if (id==P_FIRE || id==P_SPARK) {
    float k = grain(p+ivec2(0,int(u_time)));
    color = id==P_SPARK ? vec3(1.,1.,0.76) : mix(vec3(0.98,0.24,0.05),vec3(1.,0.96,0.52),k);
    shine=1.0;
  } else if (id==P_SMOKE || id==P_STEAM) {
    color=mix(bg, id==P_SMOKE ? vec3(0.36,0.316,0.405) : vec3(0.77,0.92,0.985),0.4+0.16*n);
  } else if (id==P_GLASS || id==P_ICE) {
    color=mix(bg,color,id==P_GLASS?0.22:0.83);
    if (exposed || edge || right || at(p-ivec2(0,1))!=id) color+=vec3(0.21,0.25,0.31);
    if ((p.x-p.y)%17==0) color+=0.065;
  } else if (id==P_CRYSTAL) {
    color = mix(vec3(0.084,0.75,0.75),vec3(0.64,1.0,0.82),g);
    shine=1.0;
  } else if (id>=P_CIRCUIT_WIRE && id<=P_PUMP) {
    if ((s.b & 15u) > 0u) {
      shine = 1.0;
      if (id>=P_RELAY) color+=0.28;
    }
    // Visible pins when zoomed in.
    if (id==P_CIRCUIT_NOT || id==P_RELAY || id==P_FAN || id==P_PUMP ||
        (id>=P_THERMOSTAT && id<=P_WATER_SENSOR) || id==P_CIRCUIT_CLOCK_E || id==P_CIRCUIT_TOGGLE_E) {
      uint d = (id==P_CIRCUIT_CLOCK_E || id==P_CIRCUIT_TOGGLE_E) ? ((s.a>>6u)+1u)&3u : s.a & 3u;
      vec2 z = sub-0.5;
      vec2 f = d==0u ? vec2(0,1) : d==1u ? vec2(1,0) : d==2u ? vec2(0,-1) : vec2(-1,0);
      if (dot(z,f)>0.20 && abs(dot(z,f.yx))<0.175) color=vec3(1.0);
    }
  } else {
    color += 0.13*n;
    if (exposed) color+=0.065;
    if (id==P_WIRE && s.b>0u) color+=vec3(0.5,0.27,0.035)*float(s.b)/255.0;
  }
  color *= mix(0.28+0.72*u_day,1.0,shine);
  color += (1.0-shine)*light*(0.44+color*0.8);
  return applyRelief(color,p);
}
`;
