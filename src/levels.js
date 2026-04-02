// @ts-check

import { Particle } from "./particles.js";

/** @typedef {import('./types.js').ParticleDef} ParticleDef */
/** @typedef {import('./types.js').SimSize} SimSize */

export const LEVEL_ID = /** @type {const} */ ({
  SANDBOX: "sandbox",
  STEAM_ELEVATOR: "steam-elevator",
  CIRCUIT_LAB: "circuit-lab",
  CIRCUIT_FORGE: "circuit-forge",
  CIRCUIT_COUNTER: "circuit-counter",
});

/**
 * @typedef {object} LevelGoal
 * @property {number} x
 * @property {number} y
 * @property {number} wantId
 * @property {number} stableChecks
 */

/**
 * @typedef {object} LevelDef
 * @property {string} id
 * @property {string} name
 * @property {SimSize} size
 * @property {number} seed
 * @property {number[]} allowedPaintIds
 * @property {number | null} budget
 * @property {(radius: number) => number} paintCost
 * @property {LevelGoal | null} goal
 * @property {string[]} hints
 * @property {() => {source: CanvasImageSource, width: number, height: number, originX: number, originY: number}} buildStamp
 */

/**
 * @param {number} w
 * @param {number} h
 * @returns {HTMLCanvasElement | OffscreenCanvas}
 */
function makeOffscreenCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/**
 * @param {[number, number, number]} rgb
 * @returns {string}
 */
function rgbCss(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

/**
 * @param {ParticleDef[]} particleDefs
 * @returns {LevelDef[]}
 */
export function createLevels(particleDefs) {
  /** @type {LevelDef[]} */
  const levels = [
    {
      id: LEVEL_ID.SANDBOX,
      name: "Sandbox",
      size: { width: 256, height: 144 },
      seed: 0,
      allowedPaintIds: Object.values(Particle),
      budget: null,
      paintCost: () => 0,
      goal: null,
      hints: [],
      buildStamp: () => ({ source: makeOffscreenCanvas(1, 1), width: 1, height: 1, originX: 0, originY: 0 }),
    },
    createCircuitLabLevel(particleDefs),
    createCircuitForgeLevel(particleDefs),
    createCircuitCounterLevel(particleDefs),
    createSteamElevatorLevel(particleDefs),
  ];

  return levels;
}

/**
 * @param {ParticleDef[]} particleDefs
 * @returns {LevelDef}
 */
function createCircuitLabLevel(particleDefs) {
  const stone = rgbCss(particleDefs[Particle.STONE].color);
  const wire = rgbCss(particleDefs[Particle.CIRCUIT_WIRE].color);
  const power = rgbCss(particleDefs[Particle.CIRCUIT_POWER].color);
  const lamp = rgbCss(particleDefs[Particle.CIRCUIT_LAMP].color);
  const not = rgbCss(particleDefs[Particle.CIRCUIT_NOT].color);
  const battery = rgbCss(particleDefs[Particle.BATTERY].color);
  const metalWire = rgbCss(particleDefs[Particle.WIRE].color);
  const water = rgbCss(particleDefs[Particle.WATER].color);
  const oil = rgbCss(particleDefs[Particle.OIL].color);
  const ice = rgbCss(particleDefs[Particle.ICE].color);
  const clock = rgbCss(particleDefs[Particle.CIRCUIT_CLOCK_E].color);
  const toggle = rgbCss(particleDefs[Particle.CIRCUIT_TOGGLE_E].color);
  const air = "rgb(255, 255, 255)";

  /** @type {SimSize} */
  const size = { width: 256, height: 144 };

  return {
    id: LEVEL_ID.CIRCUIT_LAB,
    name: "Circuit Showcase",
    size,
    seed: 424242,
    allowedPaintIds: [
      Particle.CIRCUIT_WIRE,
      Particle.CIRCUIT_POWER,
      Particle.CIRCUIT_LAMP,
      Particle.CIRCUIT_NOT,
      Particle.CIRCUIT_CLOCK_E,
      Particle.CIRCUIT_TOGGLE_E,
      Particle.WIRE,
      Particle.BATTERY,
      Particle.WATER,
      Particle.ICE,
      Particle.OIL,
      Particle.PLANT,
      Particle.STONE,
    ],
    budget: null,
    paintCost: () => 0,
    goal: null,
    hints: [
      "Each box is already a complete demo. Bracket sockets are optional inputs: filled means ON, empty means OFF.",
      "Add or erase Power Sources only in those sockets. You are testing inputs, not filling in missing circuitry.",
      "Use Dir before placing inverters. Circuit power fades by 1 per wire cell, so double-NOT chains work like simple repeaters.",
      "Top row shows direct wire, inversion, OR merge, and NOR output.",
      "Middle row shows range cutoff, fan-out, NAND, and AND built from simpler parts.",
      "Bottom row shows battery-to-circuit bridging, spark/heat side effects, a ripple counter, and a lamp-heater demo.",
    ],
    buildStamp: () => {
      const w = size.width;
      const h = size.height;
      const canvas = makeOffscreenCanvas(w, h);
      // @ts-ignore - OffscreenCanvas/HTMLCanvasElement share getContext at runtime.
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas unavailable");

      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = air;
      ctx.fillRect(0, 0, w, h);

      /**
       * @param {string} color
       * @param {number} x0
       * @param {number} y0
       * @param {number} x1
       * @param {number} y1
       */
      function fill(color, x0, y0, x1, y1) {
        ctx.fillStyle = color;
        const rw = x1 - x0 + 1;
        const rh = y1 - y0 + 1;
        const cy = h - 1 - y1;
        ctx.fillRect(x0, cy, rw, rh);
      }

      /**
       * @param {string} color
       * @param {number} x
       * @param {number} y
       */
      function dot(color, x, y) {
        fill(color, x, y, x, y);
      }

      /**
       * @param {string} color
       * @param {number} x0
       * @param {number} x1
       * @param {number} y
       */
      function hline(color, x0, x1, y) {
        fill(color, x0, y, x1, y);
      }

      /**
       * @param {string} color
       * @param {number} x
       * @param {number} y0
       * @param {number} y1
       */
      function vline(color, x, y0, y1) {
        fill(color, x, y0, x, y1);
      }

      /**
       * @param {number} x0
       * @param {number} y0
       * @param {number} x1
       * @param {number} y1
       */
      function box(x0, y0, x1, y1) {
        hline(stone, x0, x1, y0);
        hline(stone, x0, x1, y1);
        vline(stone, x0, y0, y1);
        vline(stone, x1, y0, y1);
      }

      /**
       * @param {number} x0
       * @param {number} x1
       * @param {number} span
       */
      function centerStart(x0, x1, span) {
        return Math.floor((x0 + x1 - span) / 2);
      }

      const colX0 = [4, 66, 128, 190];
      const colX1 = [61, 123, 185, 247];
      const rowY0 = [100, 54, 8];
      const rowY1 = [138, 92, 46];

      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          box(colX0[col], rowY0[row], colX1[col], rowY1[row]);
        }
      }

      /**
       * Draw a 1-cell input socket marker (stone bracket + empty socket).
       * The caller must draw wire starting at xSocket+1.
       * @param {number} xSocket
       * @param {number} ySocket
       */
      function socket(xSocket, ySocket) {
        vline(stone, xSocket - 1, ySocket - 1, ySocket + 1);
      }

      /**
       * @param {number} x
       * @param {number} y
       */
      function powerSocket(x, y) {
        socket(x, y);
        dot(power, x, y);
      }

      // --- Top row (L→R): Wire, NOT, OR, NOR ---
      {
        const x0 = colX0[0];
        const y0 = rowY0[0];
        const x1 = colX1[0];
        const xSocket = centerStart(x0, x1, 13);
        const y = y0 + 19;
        socket(xSocket, y);
        hline(wire, xSocket + 1, xSocket + 12, y);
        dot(lamp, xSocket + 13, y);
      }

      {
        const x0 = colX0[1];
        const y0 = rowY0[0];
        const x1 = colX1[1];
        const xSocket = centerStart(x0, x1, 9);
        const y = y0 + 19;
        socket(xSocket, y);
        hline(wire, xSocket + 1, xSocket + 7, y);
        dot(not, xSocket + 8, y);
        dot(lamp, xSocket + 9, y);
      }

      {
        const x0 = colX0[2];
        const y0 = rowY0[0];
        const x1 = colX1[2];
        const xSocket = centerStart(x0, x1, 12);
        const yMid = y0 + 19;
        const yA = yMid + 5;
        const yB = yMid - 5;
        const xJoin = xSocket + 11;
        socket(xSocket, yA);
        socket(xSocket, yB);
        dot(power, xSocket, yA);
        hline(wire, xSocket + 1, xJoin, yA);
        hline(wire, xSocket + 1, xJoin, yB);
        vline(wire, xJoin, yB, yA);
        dot(lamp, xJoin + 1, yMid);
      }

      {
        const x0 = colX0[3];
        const y0 = rowY0[0];
        const x1 = colX1[3];
        const xSocket = centerStart(x0, x1, 13);
        const yMid = y0 + 19;
        const yA = yMid + 5;
        const yB = yMid - 5;
        const xIn = xSocket + 11;
        socket(xSocket, yA);
        socket(xSocket, yB);
        hline(wire, xSocket + 1, xIn, yA);
        hline(wire, xSocket + 1, xIn, yB);
        vline(wire, xIn, yB, yA);
        dot(not, xIn + 1, yMid);
        dot(lamp, xIn + 2, yMid);
      }

      // --- Middle row (L→R): Range, Split, NAND, AND ---
      {
        const x0 = colX0[0];
        const y0 = rowY0[1];
        const x1 = colX1[0];
        const xSocket = centerStart(x0, x1, 30);
        const y = y0 + 19;
        const xWire0 = xSocket + 1;
        const xWire1 = xSocket + 30;
        socket(xSocket, y);
        hline(wire, xWire0, xWire1, y);
        dot(lamp, xWire0 + 11, y + 1); // on
        dot(lamp, xWire0 + 14, y + 1); // on (edge)
        dot(lamp, xWire0 + 15, y + 1); // off (past range)
        dot(lamp, xWire1, y + 1); // off
      }

      {
        const x0 = colX0[1];
        const y0 = rowY0[1];
        const x1 = colX1[1];
        const xSocket = centerStart(x0, x1, 9);
        const y = y0 + 19;
        const xJ = xSocket + 8;
        socket(xSocket, y);
        hline(wire, xSocket + 1, xJ, y);
        dot(lamp, xJ + 1, y);
        dot(lamp, xJ, y + 1);
        dot(lamp, xJ, y - 1);
      }

      {
        const x0 = colX0[2];
        const y0 = rowY0[1];
        const x1 = colX1[2];
        const xSocket = centerStart(x0, x1, 10);
        const yMid = y0 + 19;
        const yA = yMid + 8;
        const yB = yMid - 8;
        const xInv = xSocket + 7;
        const xJoin = xInv + 1;
        socket(xSocket, yA);
        socket(xSocket, yB);
        dot(power, xSocket, yA);
        hline(wire, xSocket + 1, xInv - 1, yA);
        hline(wire, xSocket + 1, xInv - 1, yB);
        dot(not, xInv, yA);
        dot(not, xInv, yB);
        vline(wire, xJoin, yB, yA);
        dot(wire, xJoin + 1, yMid);
        dot(lamp, xJoin + 2, yMid);
      }

      {
        const x0 = colX0[3];
        const y0 = rowY0[1];
        const x1 = colX1[3];
        const xSocket = centerStart(x0, x1, 16);
        const yMid = y0 + 19;
        const yA = yMid + 8;
        const yB = yMid - 8;
        const xInv = xSocket + 7;
        const xJoin = xInv + 1;
        const xFinal = xSocket + 15;
        socket(xSocket, yA);
        socket(xSocket, yB);
        dot(power, xSocket, yA);
        hline(wire, xSocket + 1, xInv - 1, yA);
        hline(wire, xSocket + 1, xInv - 1, yB);
        dot(not, xInv, yA);
        dot(not, xInv, yB);
        vline(wire, xJoin, yB, yA);
        hline(wire, xJoin, xFinal - 1, yMid);
        dot(not, xFinal, yMid);
        dot(lamp, xFinal + 1, yMid);
      }

      // --- Bottom row (L→R): Battery bridge, Spark bridge, Counter, Heater ---
      {
        const x0 = colX0[0];
        const y0 = rowY0[2];
        const x1 = colX1[0];
        const y = y0 + 19;
        const xStart = centerStart(x0, x1, 11);
        dot(battery, xStart, y);
        hline(metalWire, xStart + 1, xStart + 4, y);
        hline(wire, xStart + 5, xStart + 10, y);
        dot(lamp, xStart + 11, y);
      }

      {
        const x0 = colX0[1];
        const y0 = rowY0[2];
        const x1 = colX1[1];
        const xSocket = centerStart(x0, x1, 12);
        const y = y0 + 19;
        socket(xSocket, y);
        hline(wire, xSocket + 1, xSocket + 6, y);
        hline(metalWire, xSocket + 7, xSocket + 11, y);
        dot(water, xSocket + 10, y + 1);
        dot(oil, xSocket + 12, y);
      }

      {
        const x0 = colX0[2];
        const y0 = rowY0[2];
        const x1 = colX1[2];
        const y = y0 + 19;
        const xStart = centerStart(x0, x1, 7);
        dot(clock, xStart, y);
        dot(wire, xStart + 1, y);
        for (let i = 0; i < 3; i++) {
          const xt = xStart + 2 + i * 2;
          dot(toggle, xt, y);
          dot(wire, xt + 1, y);
          dot(lamp, xt + 1, y + 1);
        }
        dot(lamp, xStart + 1, y + 1);
      }

      {
        const x0 = colX0[3];
        const y0 = rowY0[2];
        const x1 = colX1[3];
        const xSocket = centerStart(x0, x1, 8);
        const y = y0 + 17;
        const xLamp = xSocket + 8;
        socket(xSocket, y);
        hline(wire, xSocket + 1, xLamp - 1, y);
        dot(lamp, xLamp, y);
        dot(stone, xLamp - 1, y + 1);
        dot(ice, xLamp, y + 1);
        dot(stone, xLamp + 1, y + 1);
      }

      return { source: canvas, width: w, height: h, originX: 0, originY: 0 };
    },
  };
}

/**
 * @param {ParticleDef[]} particleDefs
 * @returns {LevelDef}
 */
function createCircuitForgeLevel(particleDefs) {
  const stone = rgbCss(particleDefs[Particle.STONE].color);
  const wire = rgbCss(particleDefs[Particle.CIRCUIT_WIRE].color);
  const power = rgbCss(particleDefs[Particle.CIRCUIT_POWER].color);
  const ice = rgbCss(particleDefs[Particle.ICE].color);
  const air = "rgb(255, 255, 255)";

  /** @type {SimSize} */
  const size = { width: 256, height: 144 };

  return {
    id: LEVEL_ID.CIRCUIT_FORGE,
    name: "Circuit Forge",
    size,
    seed: 7777,
    allowedPaintIds: [Particle.CIRCUIT_WIRE, Particle.CIRCUIT_LAMP, Particle.CIRCUIT_NOT, Particle.STONE],
    budget: 220,
    paintCost: () => 1,
    goal: { x: 70, y: 79, wantId: Particle.WATER, stableChecks: 4 },
    hints: [
      "Melt the ice target into water.",
      "Only the fixed source is live; you cannot paint more power sources here.",
      "Power fades over distance, so use a double-NOT as a repeater/booster.",
      "Lit lamps heat adjacent ice and water.",
    ],
    buildStamp: () => {
      const w = size.width;
      const h = size.height;
      const canvas = makeOffscreenCanvas(w, h);
      // @ts-ignore - OffscreenCanvas/HTMLCanvasElement share getContext at runtime.
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas unavailable");

      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = air;
      ctx.fillRect(0, 0, w, h);

      /**
       * @param {string} color
       * @param {number} x0
       * @param {number} y0
       * @param {number} x1
       * @param {number} y1
       */
      function fill(color, x0, y0, x1, y1) {
        ctx.fillStyle = color;
        const rw = x1 - x0 + 1;
        const rh = y1 - y0 + 1;
        const cy = h - 1 - y1;
        ctx.fillRect(x0, cy, rw, rh);
      }

      /**
       * @param {string} color
       * @param {number} x
       * @param {number} y
       */
      function dot(color, x, y) {
        fill(color, x, y, x, y);
      }

      /**
       * @param {string} color
       * @param {number} x0
       * @param {number} x1
       * @param {number} y
       */
      function hline(color, x0, x1, y) {
        fill(color, x0, y, x1, y);
      }

      /**
       * @param {string} color
       * @param {number} x
       * @param {number} y0
       * @param {number} y1
       */
      function vline(color, x, y0, y1) {
        fill(color, x, y0, x, y1);
      }

      /**
       * @param {number} x0
       * @param {number} y0
       * @param {number} x1
       * @param {number} y1
       */
      function box(x0, y0, x1, y1) {
        hline(stone, x0, x1, y0);
        hline(stone, x0, x1, y1);
        vline(stone, x0, y0, y1);
        vline(stone, x1, y0, y1);
      }

      /**
       * @param {number} xSocket
       * @param {number} ySocket
       */
      function socket(xSocket, ySocket) {
        vline(stone, xSocket - 1, ySocket - 1, ySocket + 1);
      }

      box(8, 70, 92, 88);
      socket(14, 79);
      dot(power, 14, 79);

      // Visual relay markers at roughly one wire-range apart.
      vline(stone, 28, 74, 76);
      vline(stone, 44, 74, 76);
      vline(stone, 60, 74, 76);

      // Forge block: lamp goes in the left niche, target ice sits in the sealed pocket.
      fill(stone, 68, 77, 72, 81);
      dot(air, 69, 79);
      dot(ice, 70, 79);

      // A short starter run so the puzzle is about relays, not the first click.
      hline(wire, 15, 19, 79);

      return { source: canvas, width: w, height: h, originX: 0, originY: 0 };
    },
  };
}

/**
 * @param {ParticleDef[]} particleDefs
 * @returns {LevelDef}
 */
function createCircuitCounterLevel(particleDefs) {
  const stone = rgbCss(particleDefs[Particle.STONE].color);
  const wire = rgbCss(particleDefs[Particle.CIRCUIT_WIRE].color);
  const lamp = rgbCss(particleDefs[Particle.CIRCUIT_LAMP].color);
  const clock = rgbCss(particleDefs[Particle.CIRCUIT_CLOCK_E].color);
  const toggle = rgbCss(particleDefs[Particle.CIRCUIT_TOGGLE_E].color);
  const air = "rgb(255, 255, 255)";

  /** @type {SimSize} */
  const size = { width: 256, height: 144 };

  return {
    id: LEVEL_ID.CIRCUIT_COUNTER,
    name: "Circuit Counter",
    size,
    seed: 12345,
    allowedPaintIds: [
      Particle.CIRCUIT_WIRE,
      Particle.CIRCUIT_POWER,
      Particle.CIRCUIT_LAMP,
      Particle.CIRCUIT_NOT,
      Particle.CIRCUIT_CLOCK_E,
      Particle.CIRCUIT_TOGGLE_E,
      Particle.STONE,
    ],
    budget: null,
    paintCost: () => 0,
    goal: null,
    hints: [
      "An 8-bit ripple counter driven by a free-running clock.",
      "Watch the bits (lamps) toggle; use Play/Pause to inspect propagation.",
      "Tip: bump sim speed for faster high bits.",
      "Hotkeys: R wire, L lamp, K clock, Y toggle.",
    ],
    buildStamp: () => {
      const w = size.width;
      const h = size.height;
      const canvas = makeOffscreenCanvas(w, h);
      // @ts-ignore - OffscreenCanvas/HTMLCanvasElement share getContext at runtime.
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas unavailable");

      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = air;
      ctx.fillRect(0, 0, w, h);

      /**
       * @param {string} color
       * @param {number} x0
       * @param {number} y0
       * @param {number} x1
       * @param {number} y1
       */
      function fill(color, x0, y0, x1, y1) {
        ctx.fillStyle = color;
        const rw = x1 - x0 + 1;
        const rh = y1 - y0 + 1;
        const cy = h - 1 - y1;
        ctx.fillRect(x0, cy, rw, rh);
      }

      /**
       * @param {string} color
       * @param {number} x
       * @param {number} y
       */
      function dot(color, x, y) {
        fill(color, x, y, x, y);
      }

      /**
       * @param {string} color
       * @param {number} x0
       * @param {number} x1
       * @param {number} y
       */
      function hline(color, x0, x1, y) {
        fill(color, x0, y, x1, y);
      }

      /**
       * @param {string} color
       * @param {number} x
       * @param {number} y0
       * @param {number} y1
       */
      function vline(color, x, y0, y1) {
        fill(color, x, y0, x, y1);
      }

      /**
       * @param {number} x0
       * @param {number} y0
       * @param {number} x1
       * @param {number} y1
       */
      function box(x0, y0, x1, y1) {
        hline(stone, x0, x1, y0);
        hline(stone, x0, x1, y1);
        vline(stone, x0, y0, y1);
        vline(stone, x1, y0, y1);
      }

      // Main panel.
      box(10, 12, 245, 120);

      // Counter chain: clock -> (wire,toggle)*8
      const y = 52;
      const x0 = 22;
      const bits = 8;

      // Clock drives the first wire cell.
      dot(clock, x0, y);
      dot(wire, x0 + 1, y);

      for (let i = 0; i < bits; i++) {
        const xt = x0 + 2 + i * 2;
        dot(toggle, xt, y);
        dot(wire, xt + 1, y);
        // Bit indicator lamp above the wire (so it doesn't break the chain).
        dot(lamp, xt + 1, y + 1);
        // Small tick mark for readability.
        dot(stone, xt + 1, y - 1);
      }

      // Clock indicator lamp.
      dot(lamp, x0 + 1, y + 1);

      // Visual separator between low/high nibble (placed off the chain).
      dot(stone, x0 + 10, y + 1);
      dot(stone, x0 + 10, y - 1);

      return { source: canvas, width: w, height: h, originX: 0, originY: 0 };
    },
  };
}

/**
 * @param {ParticleDef[]} particleDefs
 * @returns {LevelDef}
 */
function createSteamElevatorLevel(particleDefs) {
  const stone = rgbCss(particleDefs[Particle.STONE].color);
  const water = rgbCss(particleDefs[Particle.WATER].color);
  const lava = rgbCss(particleDefs[Particle.LAVA].color);
  const air = "rgb(255, 255, 255)";

  /** @type {SimSize} */
  const size = { width: 256, height: 144 };

  return {
    id: LEVEL_ID.STEAM_ELEVATOR,
    name: "Steam Elevator",
    size,
    seed: 1337,
    allowedPaintIds: [Particle.STONE],
    budget: 4200,
    paintCost: (radius) => Math.max(1, Math.round((radius * radius) / 8)),
    goal: { x: 228, y: 91, wantId: Particle.WATER, stableChecks: 3 },
    hints: ["Goal: condense water in the condenser.", "Stone only (erase allowed).", "Tip: patch the riser vent + pipe roof leak (T shows heat)."],
    buildStamp: () => {
      const w = size.width;
      const h = size.height;
      const canvas = makeOffscreenCanvas(w, h);
      // @ts-ignore - OffscreenCanvas/HTMLCanvasElement share getContext at runtime.
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas unavailable");

      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = air;
      ctx.fillRect(0, 0, w, h);

      /**
       * @param {string} color
       * @param {number} x0
       * @param {number} y0
       * @param {number} x1
       * @param {number} y1
       */
      function fill(color, x0, y0, x1, y1) {
        ctx.fillStyle = color;
        const rw = x1 - x0 + 1;
        const rh = y1 - y0 + 1;
        const cy = h - 1 - y1;
        ctx.fillRect(x0, cy, rw, rh);
      }

      // --- Stone structure (draw solid, then carve) ---
      // Boiler (water) + heater (lava) separated by a 1-tile stone wall.
      fill(stone, 10, 1, 95, 30);
      fill(air, 11, 2, 94, 29);

      fill(stone, 95, 1, 120, 30);
      fill(air, 96, 2, 119, 29);

      // Riser (steam elevator).
      fill(stone, 40, 30, 60, 120);
      fill(air, 41, 31, 59, 119);
      fill(air, 44, 30, 56, 30); // boiler -> riser opening

      // Horizontal pipe to the condenser.
      fill(stone, 60, 115, 200, 119);
      fill(air, 61, 116, 199, 118);
      fill(air, 60, 116, 60, 118); // riser -> pipe opening

      // Condenser: connected high so condensed water can't fall back.
      fill(stone, 200, 90, 246, 119);
      fill(air, 201, 91, 245, 118);
      fill(air, 200, 116, 200, 118); // pipe -> condenser opening

      // Riser vent (seal it).
      fill(air, 40, 86, 40, 92);

      // Pipe roof leak (seal it).
      fill(air, 120, 119, 140, 119);

      // --- Fluids ---
      // Boiler water.
      fill(water, 11, 2, 94, 10);

      // Lava heat source.
      fill(lava, 96, 2, 119, 28);

      return { source: canvas, width: w, height: h, originX: 0, originY: 0 };
    },
  };
}
