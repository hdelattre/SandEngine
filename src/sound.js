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
    vec2 jitter=fract(u_shift+gl_FragCoord.yx*vec2(0.75488,0.56984)+float(i)*vec2(0.618,0.414));
    vec2 p=(gl_FragCoord.xy-0.5+jitter)/vec2(${width},${height});
    ivec2 c=ivec2(floor((u_rect.xy+(p-0.5)*u_rect.zw)*vec2(size)));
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

// Activity is a density, not a switch. The previous square-root curve hit
// full volume with 15 falling water samples in a field of 5,184.
const density = [1400, 900, 1650, 720];
export function mixLevels(bytes) {
  const totals=[0,0,0,0], pans=[0,0,0,0];
  for (let i=0; i<bytes.length; i+=4) {
    const x=2*(((i/4)%width)+0.5)/width-1;
    for (let k=0; k<4; k++) {
      totals[k]+=bytes[i+k];
      pans[k]+=x*bytes[i+k];
    }
  }
  return totals.map((value,i)=>({
    level: Math.sqrt(value/(value+density[i])),
    pan: pans[i]/(value+96),
  }));
}

// No recordings or external assets. Make four noise beds once on opt-in.
// Each has its own spectral range, texture and non-matching loop length.
const voices = [
  // low / high cutoff (Hz), loop seconds, RMS at full gain, activity smoothing (s)
  {low:110, high:1060, seconds:7.1, rms:.012, response:.28}, // water
  {low:65,  high:350,  seconds:6.3, rms:.009, response:.16}, // fire
  {low:530, high:2700, seconds:5.7, rms:.008, response:.21}, // sand and steam
  {low:42,  high:165,  seconds:4.9, rms:.013, response:.09}, // pressure
];

function texture(context, index) {
  const {low,high,seconds,rms}=voices[index];
  const rate=24000;
  const count=Math.round(rate*seconds);
  const overlap=Math.round(.08*rate);
  const buffer=context.createBuffer(1,count,rate);
  const data=buffer.getChannelData(0);
  const coefficient=hz=>1-Math.exp(-2*Math.PI*hz/rate);
  const a=coefficient(high), b=coefficient(low);
  let smooth=0, body=0, slow=0, pulse=0, phase=0, pitch=0;
  const decay=Math.exp(-1/(rate*(index===0 ? .021 : .008)));
  for (let i=0; i<count+overlap; i++) {
    const white=Math.random()*2-1;
    smooth+=a*(white-smooth);
    body+=a*(smooth-body);
    slow+=b*(body-slow);
    let value=body-slow;
    // Damp short resonances under the rush of water, and soften little
    // bursts of higher-frequency noise over the low fire sound.
    if (index===0) {
      if (Math.random()<8/rate) {
        pitch=2*Math.PI*(310+Math.random()*560)/rate;
        pulse=.035+Math.random()*.075;
        phase=0;
      }
      value+=Math.sin(phase)*pulse;
      phase+=pitch;
      pitch*=1.00018;
    } else if (index===1) {
      if (Math.random()<11/rate) pulse=.05+Math.random()*.24;
      value+=pulse*smooth*5;
    }
    pulse*=decay;
    // Crossfade the end into the beginning to avoid a periodic click.
    if (i<count) data[i]=value;
    else {
      const j=i-count;
      const angle=j/overlap*Math.PI*.5;
      data[j]=data[j]*Math.sin(angle)+value*Math.cos(angle);
    }
  }
  // Calibrate after filtering, not before. Even with every slider at
  // maximum, the sum of the four peak bounds leaves plenty of headroom.
  let energy=0;
  for (let i=0; i<count; i++) energy+=data[i]*data[i];
  const scale=rms/Math.sqrt(energy/count);
  for (let i=0; i<count; i++) data[i]=Math.max(-6*rms,Math.min(6*rms,scale*data[i]));
  return buffer;
}

const defaults={volume:.75,channels:[.45,.75,.65,.70]};

export function noiseBank(context) {
  const master=context.createGain();
  master.gain.value=0;
  master.connect(context.destination);
  const bands=voices.map((_,i)=>{
    const source=context.createBufferSource();
    source.buffer=texture(context,i);
    source.loop=true;
    const gain=context.createGain();
    gain.gain.value=0;
    const pan=context.createStereoPanner();
    source.connect(gain).connect(pan).connect(master);
    source.start();
    return {gain,pan};
  });
  return (levels,settings=defaults,adjusting=false)=>{
    const now=context.currentTime;
    master.gain.setTargetAtTime(levels?settings.volume:0,now,levels ? .032 : .012);
    bands.forEach(({gain,pan},i)=>{
      const target=(levels?.[i].level??0)*settings.channels[i];
      gain.gain.setTargetAtTime(target,now,adjusting || !levels ? .025 : voices[i].response);
      pan.pan.setTargetAtTime((levels?.[i].pan??0)*.68,now,.34);
    });
  };
}

export class WorldSound {
  constructor(sim, context, settings=defaults) {
    this.settings=settings;
    this.levels=null;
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
    this.last=0;
    this.active=false;
  }

  setMix(settings) {
    this.settings=settings;
    if (this.active && this.levels) this.mix(this.levels,settings,true);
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
        this.levels=mixLevels(this.bytes);
        this.mix(this.levels,this.settings);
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
    // Start a fresh stream for the next 5 KiB sample. Rewriting a fenced
    // READ buffer can cause ANGLE to keep a redundant CPU shadow copy.
    gl.bufferData(gl.PIXEL_PACK_BUFFER,this.bytes.length,gl.STREAM_READ);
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
    this.mix(null);
    // Give the short mute ramp time to finish before releasing the device.
    setTimeout(()=>this.context.close(),120);
  }
}
