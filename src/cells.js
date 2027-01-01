// Construction, editing and storage all use the same layout as the GPU.
// The origin is the bottom left, including for file I/O.
import { Particle as P, createThermalDefs, defaultCellForParticle } from "./particles.js";

const thermal = createThermalDefs();

export function energyFor(id, temp) {
  const t = thermal[id];
  let energy = t.heatCapacity * temp;
  if (id === t.liquidId && id !== t.solidId) energy += t.latentFusion;
  else if (id === t.gasId && id !== t.liquidId) energy += t.latentFusion + t.latentVaporization;
  return Math.min(65535, Math.max(0, Math.round(energy)));
}

export function temperature(id, energy) {
  const t = thermal[id];
  const c = t.heatCapacity;
  if (energy < c * t.meltTemp + t.latentFusion) return Math.min(t.meltTemp, Math.floor(energy / c));
  energy -= t.latentFusion;
  if (energy < c * t.boilTemp + t.latentVaporization) return Math.min(t.boilTemp, Math.floor(energy / c));
  return Math.min(255, Math.floor((energy - t.latentVaporization) / c));
}

export function cell(id, options) {
  const { data, flags, initialTemp, pressure = 0, vx = 0, vy = 0 } = { ...defaultCellForParticle(id), ...options };
  const e = energyFor(id, initialTemp);
  return [id, pressure, data, flags, e & 255, e >> 8, 128 + vx, 128 + vy];
}

const defaults = Array.from({length: 256}, (_, id) => cell(id));
export const directional = new Set([P.CIRCUIT_NOT, P.RELAY, P.THERMOSTAT, P.WATER_SENSOR, P.PRESSURE_SENSOR, P.FAN, P.PUMP, P.SPRING, P.VENT, P.DISPENSER]);

export function allocate(width, height) {
  const size = width * height * 4;
  return { width, height, state: new Uint8Array(size), energy: new Uint8Array(size) };
}

// Build authored worlds from IDs directly, never via image quantization.
export function grid(width, height) {
  const cells = allocate(width, height);
  const { state, energy } = cells;
  function dot(material, x, y) {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const p = typeof material === "number" ? defaults[material] : material;
    const i = 4 * (x + y * width);
    state[i] = p[0];
    state[i+1] = p[1];
    state[i+2] = p[2];
    state[i+3] = p[3];
    energy[i] = p[4];
    energy[i+1] = p[5];
    energy[i+2] = p[6];
    energy[i+3] = p[7];
  }
  function fill(material, x0, y0, x1, y1) {
    const right = Math.min(width - 1, x1);
    const top = Math.min(height - 1, y1);
    for (let y = Math.max(y0,0); y <= top; y++) {
      for (let x = Math.max(x0,0); x <= right; x++) dot(material, x, y);
    }
  }
  const hline = (id, x0, x1, y) => fill(id, x0, y, x1, y);
  const vline = (id, x, y0, y1) => fill(id, x, y0, x, y1);
  function box(x0, y0, x1, y1, id = P.STONE) {
    hline(id,x0,x1,y0);
    hline(id,x0,x1,y1);
    vline(id,x0,y0,y1);
    vline(id,x1,y0,y1);
  }
  function disk(id, cx, cy, radius) {
    for (let dy = -radius; dy <= radius; dy++) {
      const dx = Math.floor(Math.sqrt(radius * radius - dy * dy));
      hline(id,cx-dx,cx+dx,cy+dy);
    }
  }
  fill(P.EMPTY,0,0,width-1,height-1);
  return { cells, dot, fill, hline, vline, box, disk };
}

// Rotate clockwise, or reflect across the vertical axis. Rotate velocity and
// any encoded direction with the material, including the clock and toggles.
export function transform(cells, mirror = false) {
  const { width: w, height: h, state, energy } = cells;
  const out = mirror ? allocate(w,h) : allocate(h,w);
  const turn = (dir, n) => (mirror ? n - dir : dir + n/4) % n;
  for (let y=0; y<h; y++) {
    for (let x=0; x<w; x++) {
      const i = 4 * (x + y*w);
      const j = 4 * (mirror ? w-1-x + y*w : y + (w-1-x)*h);
      const id = state[i];
      let flags = state[i+3];
      if (id === P.CIRCUIT_WIRE) {
        flags=0;
        for (let d=0; d<4; d++) if (state[i+3] & (1<<d)) flags |= 1 << turn(d,4);
      }
      if (directional.has(id)) flags = (flags & ~3) | turn(flags & 3, 4);
      if (id === P.CIRCUIT_CLOCK_E || id === P.CIRCUIT_TOGGLE_E) {
        const dir = ((flags >> 6) + 1) % 4;
        flags = (flags & 63) | (((turn(dir,4)+3)%4) << 6);
      }
      if (id === P.PLANT || id === P.FIREFLY) flags = (flags & ~7) | turn(flags & 7, 8);
      if (id === P.STAR && state[i+2]>32) {
        const ray=flags&31, lane=ray%5;
        flags=(flags&224) | (turn(Math.floor(ray/5),4)*5+(mirror?4-lane:lane));
      }
      if (id === P.BOT || id === P.GLIDER) flags = (flags & ~15) | turn(flags & 15,16);
      out.state[j] = id;
      out.state[j+1] = state[i+1];
      out.state[j+2] = state[i+2];
      out.state[j+3] = flags;
      out.energy[j] = energy[i];
      out.energy[j+1] = energy[i+1];
      out.energy[j+2] = mirror ? Math.min(255,256-energy[i+2]) : energy[i+3];
      out.energy[j+3] = mirror ? energy[i+3] : Math.min(255,256-energy[i+2]);
    }
  }
  return out;
}
