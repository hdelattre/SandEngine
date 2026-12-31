import { IDS } from "./glsl/common.js";
import { FULLSCREEN_VERT } from "./shaders.js";
import { createFramebufferForTexture, createProgram, createRgba8Texture } from "./webgl.js";

// Sparse samples of the visible world. A pool at rest is silent, a waterfall
// hisses. Horizontal position determines the stereo field. Sample only when
// the user has turned sound on, and never wait for a GPU fence.
const width=48, height=27;
const activity = `#version 300 es
precision highp int;
precision highp float;
precision highp usampler2D;
uniform usampler2D u_world;
uniform vec4 u_rect;
uniform vec2 u_shift;
out vec4 volume;
${IDS}
void main() {
  ivec2 size=textureSize(u_world,0);
  volume=vec4(0.0);
  for(int i=0; i<4; i++) {
    vec2 jitter=fract(u_shift+vec2(i)*vec2(0.618,0.414));
    vec2 p=(gl_FragCoord.xy-0.5+jitter)/vec2(${width},${height});
    ivec2 c=ivec2((u_rect.xy+(p-0.5)*u_rect.zw)*vec2(size));
    if (any(lessThan(c,ivec2(0,1))) || any(greaterThanEqual(c,size))) continue;
    uvec4 s=texelFetch(u_world,c,0);
    bool falling=texelFetch(u_world,c-ivec2(0,1),0).r==P_EMPTY;
    if (s.r==P_WATER && falling) volume.r+=0.25;
    if (s.r==P_FIRE || s.r==P_SPARK) volume.g+=0.25;
    if (s.r==P_LAVA) volume.g+=0.035;
    if (s.r==P_STEAM || (s.r==P_SAND && falling)) volume.b+=0.25;
    volume.a+=max(0.0,float(s.g)-25.0)/920.0;
  }
}
`;

export function mixLevels(bytes) {
  const totals=[0,0,0,0], pans=[0,0,0,0];
  for(let i=0;i<bytes.length;i+=4) {
    const x=2*((i/4)%width)/(width-1)-1;
    for(let k=0;k<4;k++) {
      totals[k]+=bytes[i+k];
      pans[k]+=x*bytes[i+k];
    }
  }
  return totals.map((v,k)=>({level:Math.min(1,Math.sqrt(v/[900,1300,2300,500][k])),pan:pans[k]/(v||1)}));
}

// Generate colored noise locally. No microphone, samples or media requests.
export function noiseBank(context) {
  const master=context.createGain();
  master.gain.value=0.19;
  master.connect(context.destination);
  const bands=[850,340,4100,105].map((hz,k)=>{
    const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
    const values=buffer.getChannelData(0);
    for(let i=0;i<values.length;i++) {
      let n=Math.random()*2-1;
      if (k===1 && Math.random()<.999) n*=.28;
      values[i]=n;
    }
    const source=context.createBufferSource();
    source.buffer=buffer;
    source.loop=true;
    const filter=context.createBiquadFilter();
    filter.type=k===1?"lowpass":"bandpass";
    filter.frequency.value=hz;
    filter.Q.value=k===3?1.1:.6;
    const gain=context.createGain();
    gain.gain.value=0;
    const pan=context.createStereoPanner();
    source.connect(filter).connect(gain).connect(pan).connect(master);
    source.start();
    return {gain,pan};
  });
  return levels=>{
    const now=context.currentTime;
    bands.forEach(({gain,pan},i)=>{
      gain.gain.setTargetAtTime((levels?.[i].level??0)*[.52,1,.24,.9][i],now,levels ? .13 : .035);
      pan.pan.setTargetAtTime((levels?.[i].pan??0)*.76,now,.22);
    });
  };
}

export class WorldSound {
  constructor(sim, context) {
    this.sim=sim;
    this.context=context;
    this.mix=noiseBank(context);
    const {gl}=sim;
    this.texture=createRgba8Texture(gl,{width,height});
    this.fb=createFramebufferForTexture(gl,this.texture);
    this.program=createProgram(gl,FULLSCREEN_VERT,activity);
    this.rect=gl.getUniformLocation(this.program,"u_rect");
    this.shift=gl.getUniformLocation(this.program,"u_shift");
    this.bytes=new Uint8Array(width*height*4);
    this.buffer=gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER,this.bytes.length,gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    this.last=0;
    this.active=false;
  }

  update(now,playing) {
    const sim=this.sim;
    const gl=sim.gl;
    if(!playing && this.active) this.mix(null);
    this.active=playing;
    if(this.fence) {
      const state=gl.clientWaitSync(this.fence,0,0);
      if(state===gl.TIMEOUT_EXPIRED)return;
      gl.deleteSync(this.fence);
      this.fence=null;
      if(playing && state!==gl.WAIT_FAILED) {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,this.bytes);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
        this.mix(mixLevels(this.bytes));
      }
    }
    if(!playing || now-this.last<100)return;
    this.last=now;
    sim._useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,sim._srcTex());
    gl.uniform4f(this.rect,sim.camCenterX,sim.camCenterY,1/(sim.camZoom*sim.fitX),1/(sim.camZoom*sim.fitY));
    gl.uniform2f(this.shift,Math.random(),Math.random());
    sim._draw(this.fb,width,height);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.buffer);
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
  }

  dispose() {
    const {gl}=this.sim;
    if(this.fence) gl.deleteSync(this.fence);
    gl.deleteFramebuffer(this.fb);
    gl.deleteTexture(this.texture);
    gl.deleteBuffer(this.buffer);
    gl.deleteProgram(this.program);
    this.context.close();
  }
}
