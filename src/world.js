// Lossless world snapshots. The interactive timeline stays on the GPU.
// Full-world CPU reads are reserved for operations like export and flood fill.
import { createFramebufferForTextures, createRgba8uiTexture } from "./webgl.js";
import { packPlane, unpackPlane } from "./codec.js";
import { Particle } from "./particles.js";

export function readCells(sim, x = 0, y = 0, width = sim.width, height = sim.height) {
  return {
    width, height, state: sim.readRegion(x, y, width, height),
    energy: sim._readAttachmentRegion(sim.gl.COLOR_ATTACHMENT1, x, y, width, height),
  };
}

export function putCells(sim, cells, x = 0, y = 0, add = false, respectWalls = false) {
  const { width, height, state, energy } = cells;
  const edge = respectWalls && sim.wallsEnabled ? 1 : 0;
  const x0 = Math.max(x, edge);
  const y0 = Math.max(y, edge);
  const w = Math.min(x + width, sim.width - edge) - x0;
  const h = Math.min(y + height, sim.height) - y0;
  if (w <= 0 || h <= 0) return;
  if (!add && w === width && h === height) {
    sim._restoreRegion(x0, y0, w, h, state, energy);
    return;
  }
  const out = add ? readCells(sim,x0,y0,w,h) : {state:new Uint8Array(w*h*4), energy:new Uint8Array(w*h*4)};
  for (let row = 0; row < h; row++) {
    const src = 4 * ((row + y0 - y) * width + x0 - x);
    const dst = 4 * row * w;
    if (!add) {
      out.state.set(state.subarray(src, src + w*4),dst);
      out.energy.set(energy.subarray(src, src + w*4),dst);
    } else {
      for (let i=0; i<w*4; i+=4) {
        if (out.state[dst+i] || !state[src+i]) continue;
        for (let j=0; j<4; j++) {
          out.state[dst+i+j] = state[src+i+j];
          out.energy[dst+i+j] = energy[src+i+j];
        }
      }
    }
  }
  sim._restoreRegion(x0,y0,w,h,out.state,out.energy);
}

const settings = ["tick","seed","ambientTemp","wallsEnabled","openEdgesEnabled","golEnabled","golInterval",
  "caEnabled","caGen","caSeedX","caSeedY","caRule","caDir","caInterval","caPaintId"];

function options(sim) {
  return Object.fromEntries(settings.map(k => [k, sim[k]]));
}

function caBytes(sim) {
  if (!sim.caEnabled) return new Uint8Array(0);
  const gl = sim.gl;
  const bytes = new Uint8Array(sim._caWidth * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sim._caFb[sim._caFront]);
  gl.readPixels(0,0,sim._caWidth,1,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,bytes);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return bytes;
}

function restoreCa(sim, bytes) {
  if (!bytes.length) return;
  const gl = sim.gl;
  gl.bindTexture(gl.TEXTURE_2D, sim._caTex[sim._caFront]);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,sim._caWidth,1,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,bytes);
}

// A texture-to-texture copy avoids stalling the animation on readPixels.
export function copyAttachments(gl, source, state, energy, x, y, w, h) {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
  gl.activeTexture(gl.TEXTURE0);
  gl.readBuffer(gl.COLOR_ATTACHMENT0);
  gl.bindTexture(gl.TEXTURE_2D,state);
  gl.copyTexSubImage2D(gl.TEXTURE_2D,0,x,y,x,y,w,h);
  gl.readBuffer(gl.COLOR_ATTACHMENT1);
  gl.bindTexture(gl.TEXTURE_2D,energy);
  gl.copyTexSubImage2D(gl.TEXTURE_2D,0,x,y,x,y,w,h);
}

function capture(sim, slot) {
  const { gl, width, height } = sim;
  if (!slot) {
    const state = createRgba8uiTexture(gl,{width,height});
    const energy = createRgba8uiTexture(gl,{width,height});
    slot = { state, energy, fb: createFramebufferForTextures(gl,[state,energy]) };
  }
  copyAttachments(gl,sim._worldFb[sim._front],slot.state,slot.energy,0,0,width,height);
  slot.options = options(sim);
  slot.pristine = sim.pristine;
  slot.board = sim.board;
  slot.backdrop = sim.backdrop;
  if (sim.caEnabled) {
    if (!slot.emitter) slot.emitter=createRgba8uiTexture(gl,{width:sim._caWidth,height:1});
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,sim._caFb[sim._caFront]);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindTexture(gl.TEXTURE_2D,slot.emitter);
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,sim._caWidth,1);
  }
  return slot;
}

function restore(sim, slot) {
  copyAttachments(sim.gl,slot.fb,sim._srcTex(),sim._srcEnergyTex(),0,0,sim.width,sim.height);
  Object.assign(sim,slot.options);
  sim.backdrop = slot.backdrop;
  sim.pristine = slot.pristine;
  sim.board = slot.board;
  if (sim.caEnabled) {
    const {gl} = sim;
    if (!slot.emitterFb) slot.emitterFb=createFramebufferForTextures(gl,[slot.emitter]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,slot.emitterFb);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindTexture(gl.TEXTURE_2D,sim._caTex[sim._caFront]);
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,sim._caWidth,1);
  }
}

// Edit history and periodic snapshots share a hard memory budget. Periodic
// captures recycle the oldest slot. Paused scrubbing never allocates.
export class History {
  constructor(sim, budget = 96 * 1024 * 1024) {
    this.sim = sim;
    this.budget = budget;
    this.edits = [];
    this.future = [];
    this.frames = [];
    this.pool = [];
    this.reset();
  }

  reset() {
    const { gl, width, height } = this.sim;
    for (const list of [this.edits,this.future,this.frames,this.pool]) {
      for (const slot of list) {
        gl.deleteTexture(slot.state);
        gl.deleteTexture(slot.energy);
        gl.deleteFramebuffer(slot.fb);
        if (slot.emitter) gl.deleteTexture(slot.emitter);
        if (slot.emitterFb) gl.deleteFramebuffer(slot.emitterFb);
      }
      list.length = 0;
    }
    const capacity = Math.min(64,Math.floor(this.budget/(width*height*8)));
    this.maxEdits = capacity < 2 ? 0 : Math.min(24,Math.max(2,Math.ceil(capacity*0.45)));
    this.maxFrames = capacity - this.maxEdits;
    this.lastTick = -Infinity;
    this.selected = -1;
  }

  release(list) {
    this.pool.push(...list);
    list.length = 0;
  }

  edit() {
    this.branch();
    this.release(this.future);
    if (this.maxEdits < 2) return;
    // Reserve one slot for the inverse of the next undo.
    const reuse = this.edits.length >= this.maxEdits - 1 ? this.edits.shift() : this.pool.pop();
    this.edits.push(capture(this.sim,reuse));
  }

  move(redo = false) {
    const from = redo ? this.future : this.edits;
    const to = redo ? this.edits : this.future;
    if (!from.length) return false;
    const slot = from.pop();
    to.push(capture(this.sim,this.pool.pop()));
    restore(this.sim,slot);
    this.pool.push(slot);
    this.release(this.frames);
    this.lastTick = -Infinity;
    this.selected = -1;
    return true;
  }

  record(force = false) {
    if (this.maxFrames < 2 || this.selected !== -1) return;
    if (!force && this.sim.tick - this.lastTick < 30) return;
    const reuse = this.frames.length >= this.maxFrames ? this.frames.shift() : this.pool.pop();
    this.frames.push(capture(this.sim,reuse));
    this.lastTick = this.sim.tick;
    return true;
  }

  seek(index) {
    if (index < 0 || index >= this.frames.length) return;
    this.selected = index;
    restore(this.sim,this.frames[index]);
  }

  branch() {
    if (this.selected === -1) return;
    this.release(this.frames.splice(this.selected + 1));
    this.lastTick = this.sim.tick;
    this.selected = -1;
    this.release(this.future);
    // A scrubbed branch must never undo an edit from its discarded future.
    this.release(this.edits.filter(s => s.options.tick > this.sim.tick));
    this.edits = this.edits.filter(s => s.options.tick <= this.sim.tick);
  }
}

const MAGIC = 0x53414e44; // SAND
const VERSION = 1;
export const MAX_CELLS = 7680 * 4320;
export const MAX_FILE_SIZE = MAX_CELLS * 8 + 131072;

// The file has a 12-byte prelude, a bounded UTF-8 settings header, then
// two losslessly encoded RGBA8UI planes and the optional 1D automaton.
// If packing would not save space the original bytes are stored instead.
export function saveWorld(sim) {
  const { width, height, state, energy } = readCells(sim);
  const display={sky:Boolean(sim.backdrop),landscape:sim.board,caverns:sim.board==="caverns",
    lit:sim.lit,day:Math.round(sim.daylight*100),relief:sim.reliefMode};
  const a=packPlane(state);
  const b=packPlane(energy);
  const header = new TextEncoder().encode(JSON.stringify({
    width,height,...options(sim),display,stateBytes:a.length,energyBytes:b.length,
  }));
  const prelude = new DataView(new ArrayBuffer(12));
  prelude.setUint32(0,MAGIC);
  prelude.setUint32(4,VERSION);
  prelude.setUint32(8,header.length);
  return new Blob([prelude,header,a,b,caBytes(sim)],{type:"application/octet-stream"});
}

export function decodeWorld(buffer, maxSide = 16384) {
  const invalid = () => { throw new Error("Invalid or unsupported SandEngine world"); };
  if (buffer.byteLength < 12 || buffer.byteLength > MAX_FILE_SIZE) invalid();
  const prelude = new DataView(buffer);
  if (prelude.getUint32(0) !== MAGIC || prelude.getUint32(4) !== VERSION) invalid();
  const n = prelude.getUint32(8);
  if (n > 4096 || n+12 > buffer.byteLength) invalid();
  let info;
  try { info = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,12,n))); }
  catch { invalid(); }
  if (!info || typeof info !== "object") invalid();
  const { width, height, display } = info;
  if (!display || typeof display.sky!=="boolean" || typeof display.lit!=="boolean" ||
      !["off","edges","dunes"].includes(display.relief)) invalid();
  range(display.day,0,100);
  function range(v,min,max) {
    if (!Number.isSafeInteger(v) || v < min || v > max) invalid();
  }
  range(width,1,maxSide);
  range(height,1,maxSide);
  if (width * height > MAX_CELLS) invalid();
  for (const k of settings) {
    if (k.endsWith("Enabled")) {
      if (typeof info[k] !== "boolean") invalid();
    } else range(info[k],0,0xffffffff);
  }
  range(info.caRule,0,255);
  range(info.caDir,0,3);
  range(info.caSeedX,0,width-1);
  range(info.caSeedY,0,height-1);
  range(info.golInterval,1,32);
  range(info.caInterval,1,32);
  range(info.ambientTemp,0,255);
  const length = 4*width*height;
  const tail = info.caEnabled ? 4*Math.max(width,height) : 0;
  const {stateBytes,energyBytes}=info;
  range(stateBytes,1,length);
  range(energyBytes,1,length);
  if (buffer.byteLength !== n+12+stateBytes+energyBytes+tail) invalid();
  const state = unpackPlane(new Uint8Array(buffer,12+n,stateBytes),length);
  const energy = unpackPlane(new Uint8Array(buffer,12+n+stateBytes,energyBytes),length);
  const ca = new Uint8Array(buffer,12+n+stateBytes+energyBytes,tail);
  const known = new Uint8Array(256);
  for (const id of Object.values(Particle)) known[id] = 1;
  if (!known[info.caPaintId]) invalid();
  for (let i=0; i<state.length; i+=4) if (!known[state[i]]) invalid();
  return {width,height,state,energy,ca,display,options:options(info)};
}

export async function loadWorld(sim, world) {
  const cfg = world.options;
  await Promise.all([sim.setGolEnabled(cfg.golEnabled),sim.setCaEnabled(cfg.caEnabled)]);
  if (world.width !== sim.width || world.height !== sim.height) sim.setWorldSize(world.width, world.height);
  Object.assign(sim,cfg);
  putCells(sim,world);
  restoreCa(sim,world.ca);
}
