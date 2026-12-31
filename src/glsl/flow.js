import { IDS } from "./common.js";

// Horizontal transport beyond the immediate neighbors. Pair two strips of
// equal width. Every cell belongs to exactly one pair, so no two fragments
// can claim the same particle. A single solid pixel blocks the entire path.
export const FLOW_FRAG = `#version 300 es
precision highp int;
precision highp usampler2D;
uniform usampler2D u_state;
uniform usampler2D u_energy;
uniform usampler2D u_props;
uniform int u_stride;
uniform int u_offset;
layout(location = 0) out uvec4 outState;
layout(location = 1) out uvec4 outEnergy;
${IDS}

uint idAt(ivec2 c) { return texelFetch(u_state,c,0).r; }
bool mobile(uint id) {
  return id==P_WATER || id==P_BRINE || id==P_OIL || id==P_ACID || id==P_STEAM || id==P_SMOKE;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  uvec4 a = texelFetch(u_state,p,0);
  uvec4 e = texelFetch(u_energy,p,0);
  outState = a;
  outEnergy = e;
  if (p.y==0 || p.y==textureSize(u_state,0).y-1 || (a.r!=P_EMPTY && !mobile(a.r))) return;
  int dir = (((p.x+u_offset)/u_stride)&1)==0 ? 1 : -1;
  ivec2 q = p+ivec2(dir*u_stride,0);
  if (q.x<0 || q.x>=textureSize(u_state,0).x) return;
  uvec4 b = texelFetch(u_state,q,0);
  if ((a.r == P_EMPTY && !mobile(b.r)) || (a.r!=P_EMPTY && b.r!=P_EMPTY)) return;
  ivec2 from = a.r==P_EMPTY ? q : p;
  ivec2 to = a.r==P_EMPTY ? p : q;
  uint id = a.r==P_EMPTY ? b.r : a.r;
  // Gases spread beneath a ceiling just as water spreads on the ground.
  bool gas = id==P_SMOKE || id==P_STEAM;
  if (gas && (u_stride%5!=0)) return;
  ivec2 gravity = ivec2(0,gas?1:-1);
  uint below = idAt(from+gravity);
  if (below==P_EMPTY || (!gas && (texelFetch(u_props,ivec2(int(below),0),0).b & FLAG_GAS)!=0u)) return;
  bool head = idAt(from-gravity)==id;
  if (!head && idAt(to+gravity)!=P_EMPTY) return;
  for (int i=1;i<12;i++) {
    if (i>=u_stride) break;
    uint between = idAt(p+ivec2(dir*i,0));
    if (between!=P_EMPTY && between!=id) return;
  }
  outState = b;
  outState.g = a.g;
  outEnergy.rg = texelFetch(u_energy,q,0).rg;
}
`;
