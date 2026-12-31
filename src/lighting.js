import { createProgram, createRgba8Texture, createFramebufferForTexture } from "./webgl.js";
import { FULLSCREEN_VERT } from "./shaders.js";
import { EMISSION, SPREAD } from "./glsl/lighting.js";

const broad = [1,2,4,2,1];
const local = [1,1.5,1];

// This pass is optional. Each light texel covers 16 simulation cells.
export class Lighting {
  constructor(sim) {
    this.sim = sim;
    const { gl } = sim;
    this.emission = createProgram(gl,FULLSCREEN_VERT,EMISSION);
    this.spread = createProgram(gl,FULLSCREEN_VERT,SPREAD);
    this.stride = gl.getUniformLocation(this.spread,"u_stride");
    this.sky = createRgba8Texture(gl,{width:1,height:1});
    this.textures = [];
    this.fbs = [];
    this.background = undefined;
  }

  prepare() {
    const sim = this.sim;
    const {gl,backdrop} = sim;
    const w = Math.ceil(sim.width/4);
    const h = Math.ceil(sim.height/4);
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      for (let i=0;i<2;i++) {
        if (this.textures[i]) gl.deleteTexture(this.textures[i]);
        if (this.fbs[i]) gl.deleteFramebuffer(this.fbs[i]);
        const tex = createRgba8Texture(gl,{width:w,height:h});
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        this.textures[i] = tex;
        this.fbs[i] = createFramebufferForTexture(gl,tex);
      }
    }
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,this.sky);
    if (this.background !== backdrop) {
      if (backdrop) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,backdrop);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      }
      this.background = backdrop;
    }
    sim._useProgram(this.emission);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,sim._srcTex());
    sim._draw(this.fbs[0],w,h);
    sim._useProgram(this.spread);
    let front=0;
    for (const distance of w>=112 ? broad : local) {
      gl.bindTexture(gl.TEXTURE_2D,this.textures[front]);
      gl.uniform2f(this.stride,distance/w,distance/h);
      front=1-front;
      sim._draw(this.fbs[front],w,h);
    }
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,this.textures[front]);
  }
}
