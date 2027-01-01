import { FULLSCREEN_VERT } from "./shaders.js";
import { createProgram, createRgba8Texture, createFramebufferForTexture } from "./webgl.js";

// The simulation textures contain integer IDs and packed fields. Resolve
// those into real colors first, then filter the colors in screen space.
// The tent radius is one output pixel. Two adjacent weights combine into
// one hardware-linear sample per axis, gathering four cells at once.
const RESOLVE = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D u_colors;
uniform vec2 u_center;
uniform vec2 u_span;
uniform vec2 u_footprint;
in vec2 v_uv;
out vec4 outColor;

vec2 pair(float x, float center, float radius, float offset) {
  // Blend two half-cell offsets at strong reductions. This cancels the
  // residual odd/even pattern from alternating one-cell lines.
  vec2 d = vec2(x,x+1.0)-center;
  vec2 weights = max(vec2(0),radius-abs(d-offset)) + max(vec2(0),radius-abs(d+offset));
  float sum = weights.x+weights.y;
  return vec2(x + weights.y/max(sum,0.00001), sum);
}

void main() {
  vec2 uv = u_center + (v_uv-0.5)*u_span;
  if (any(lessThan(uv,vec2(0))) || any(greaterThan(uv,vec2(1)))) {
    outColor = vec4(0.043,0.053,0.074,1);
    return;
  }
  vec2 size = vec2(textureSize(u_colors,0));
  vec2 p = uv*size;
  // Bound the work even if the browser reduces the stage to a few pixels.
  vec2 radius = clamp(u_footprint,vec2(1),vec2(16));
  vec2 shift = 0.5*smoothstep(vec2(1),vec2(2),radius);
  vec2 lo = floor(p-radius-shift+0.5)+0.5;
  vec2 hi = p+radius+shift;
  vec4 sum = vec4(0);
  for (float y=lo.y; y<hi.y; y+=2.0) {
    vec2 row = pair(y,p.y,radius.y,shift.y);
    for (float x=lo.x; x<hi.x; x+=2.0) {
      vec2 col = pair(x,p.x,radius.x,shift.x);
      sum += textureLod(u_colors,vec2(col.x,row.x)/size,0.0)*(row.y*col.y);
    }
  }
  outColor = vec4(sum.rgb/sum.a,1);
}
`;

export class Minifier {
  constructor(gl) {
    this.program=createProgram(gl,FULLSCREEN_VERT,RESOLVE);
    this.center=gl.getUniformLocation(this.program,"u_center");
    this.span=gl.getUniformLocation(this.program,"u_span");
    this.footprint=gl.getUniformLocation(this.program,"u_footprint");
  }

  release(gl) {
    if (!this.fb) return;
    gl.deleteFramebuffer(this.fb);
    gl.deleteTexture(this.texture);
    this.texture=this.fb=null;
  }

  draw(sim,spanX,spanY) {
    const {gl,width,height,canvas,camCenterX,camCenterY}=sim;
    if (!this.fb) {
      // Allocate only for minified views and reuse across pans and zooms.
      gl.activeTexture(gl.TEXTURE7);
      this.texture=createRgba8Texture(gl,{width,height});
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      this.fb=createFramebufferForTexture(gl,this.texture);
    }
    const dx=spanX*width/canvas.width;
    const dy=spanY*height/canvas.height;
    // Only shade visible cells plus the filter support at the edge.
    const left=Math.max(0,Math.floor((camCenterX-spanX/2)*width-dx-1));
    const bottom=Math.max(0,Math.floor((camCenterY-spanY/2)*height-dy-1));
    const right=Math.min(width,Math.ceil((camCenterX+spanX/2)*width+dx+1));
    const top=Math.min(height,Math.ceil((camCenterY+spanY/2)*height+dy+1));
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(left,bottom,right-left,top-bottom);
    sim._draw(this.fb,width,height);
    gl.disable(gl.SCISSOR_TEST);

    sim._useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,this.texture);
    gl.uniform2f(this.center,camCenterX,camCenterY);
    gl.uniform2f(this.span,spanX,spanY);
    gl.uniform2f(this.footprint,dx,dy);
    sim._draw(null,canvas.width,canvas.height);
  }
}
