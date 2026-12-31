// @ts-check

import { Particle } from "./particles.js";
import { grid } from "./cells.js";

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
 * @property {number} brush
 * @property {number} material
 * @property {LevelGoal | null} goal
 * @property {string[]} hints
 * @property {() => ReturnType<typeof grid>["cells"]} build
 */

/**
 * @returns {LevelDef[]}
 */
export function createLevels() {
  /** @type {LevelDef[]} */
  const levels = [
    {
      id: LEVEL_ID.SANDBOX,
      name: "Sandbox",
      size: { width: 256, height: 144 },
      seed: 0,
      allowedPaintIds: Object.values(Particle),
      budget: null,
      brush: 6,
      material: Particle.SAND,
      goal: null,
      hints: [],
      build: () => grid(1, 1).cells,
    },
    createCircuitLabLevel(),
    createCircuitForgeLevel(),
    createCircuitCounterLevel(),
    createSteamElevatorLevel(),
  ];

  return levels;
}

/**
 * @returns {LevelDef}
 */
function createCircuitLabLevel() {
  const stone = Particle.STONE;
  const wire = Particle.CIRCUIT_WIRE;
  const power = Particle.CIRCUIT_POWER;
  const lamp = Particle.CIRCUIT_LAMP;
  const not = Particle.CIRCUIT_NOT;
  const battery = Particle.BATTERY;
  const metalWire = Particle.WIRE;
  const water = Particle.WATER;
  const oil = Particle.OIL;
  const ice = Particle.ICE;
  const clock = Particle.CIRCUIT_CLOCK_E;
  const toggle = Particle.CIRCUIT_TOGGLE_E;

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
      Particle.RELAY, Particle.THERMOSTAT, Particle.PRESSURE_SENSOR, Particle.WATER_SENSOR,
      Particle.FAN, Particle.HEATER, Particle.COOLER, Particle.PUMP,
      Particle.WIRE,
      Particle.BATTERY,
      Particle.WATER,
      Particle.ICE,
      Particle.OIL,
      Particle.PLANT,
      Particle.STONE,
    ],
    budget: null,
    brush: 1,
    material: Particle.CIRCUIT_POWER,
    goal: null,
    hints: [
      "Place or erase a power source beside a stone marker to switch an input on or off.",
      "The input cell sits directly to the right of each vertical marker.",
      "Press Q to rotate an inverter. Circuit power fades by 1 per wire cell, so double-NOT chains work like simple repeaters.",
      "Top row shows direct wire, inversion, OR merge, and NOR output.",
      "Middle row shows range cutoff, fan-out, NAND, and AND built from simpler parts.",
      "Bottom row shows battery-to-circuit bridging, spark/heat side effects, a ripple counter, and a lamp-heater demo.",
    ],
    build: () => {
      const { cells, dot, box, hline, vline } = grid(size.width, size.height);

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
        const yA = yMid + 4;
        const yB = yMid - 4;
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
        const yA = yMid + 4;
        const yB = yMid - 4;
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
        hline(stone,xSocket+7,xSocket+13,y-1);
        dot(stone,xSocket+13,y);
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
        dot(stone, xLamp + 1, y);
        dot(stone, xLamp - 1, y + 1);
        dot(ice, xLamp, y + 1);
        dot(stone, xLamp + 1, y + 1);
      }

      return cells;
    },
  };
}

/**
 * @returns {LevelDef}
 */
function createCircuitForgeLevel() {
  const size = {width:96, height:54};
  return {
    id: LEVEL_ID.CIRCUIT_FORGE,
    name: "Circuit Forge",
    size,
    seed: 7777,
    allowedPaintIds: [Particle.CIRCUIT_WIRE, Particle.CIRCUIT_LAMP, Particle.RELAY, Particle.STONE],
    budget: 80,
    brush: 1,
    material: Particle.CIRCUIT_WIRE,
    goal: { x: 78, y: 26, wantId: Particle.WATER, stableChecks: 4 },
    hints: [
      "Melt the ice with a powered lamp. Use repeaters above the three markers to extend the signal.",
      "Each signal reaches 15 wire cells. Point the repeaters right and put a lamp directly left of the ice.",
    ],
    build: () => {
      const {cells,fill,dot,box,hline,vline} = grid(size.width,size.height);
      box(6,14,89,38);
      dot(Particle.CIRCUIT_POWER,16,26);
      hline(Particle.CIRCUIT_WIRE,17,22,26);
      for(const x of [31,47,63]) vline(Particle.STONE,x,20,22);
      fill(Particle.STONE,76,24,80,28);
      hline(Particle.EMPTY,76,77,26);
      dot(Particle.ICE,78,26);
      return cells;
    },
  };
}

/** @returns {LevelDef} */
function createCircuitCounterLevel() {
  const size = {width:124, height:70};
  return {
    id: LEVEL_ID.CIRCUIT_COUNTER,
    name: "Circuit Counter",
    size,
    seed: 12345,
    allowedPaintIds: [
      Particle.CIRCUIT_WIRE, Particle.CIRCUIT_POWER, Particle.CIRCUIT_LAMP, Particle.CIRCUIT_NOT,
      Particle.CIRCUIT_CLOCK_E, Particle.CIRCUIT_TOGGLE_E, Particle.STONE,
    ],
    budget: null,
    brush: 1,
    material: Particle.CIRCUIT_POWER,
    goal: null,
    hints: [
      "The clock drives an 8-bit ripple counter. Each toggle halves the frequency. Pause and step to follow a pulse.",
      "The leftmost lamp tracks the clock. The first bit has a weight of 1 and the last has a weight of 128.",
    ],
    build: () => {
      const {cells,dot,box,hline,vline} = grid(size.width,size.height);
      box(6,13,117,56);
      dot(Particle.CIRCUIT_CLOCK_E,13,28);
      dot(Particle.CIRCUIT_WIRE,14,28);
      dot(Particle.CIRCUIT_LAMP,14,29);
      for (let i=0; i<8; i++) {
        const x=15+i*12;
        dot(Particle.CIRCUIT_TOGGLE_E,x,28);
        hline(Particle.CIRCUIT_WIRE,x+1,x+11,28);
        vline(Particle.CIRCUIT_WIRE,x+5,29,36);
        dot(Particle.CIRCUIT_LAMP,x+5,37);
        dot(Particle.STONE,x+1,27);
      }
      return cells;
    },
  };
}

/** @returns {LevelDef} */
function createSteamElevatorLevel() {
  const size = {width:112, height:64};
  return {
    id: LEVEL_ID.STEAM_ELEVATOR,
    name: "Steam Elevator",
    size,
    seed: 1337,
    allowedPaintIds: [Particle.STONE],
    budget: 48,
    brush: 1,
    material: Particle.STONE,
    goal: { x: 74, y: 31, wantId: Particle.WATER, stableChecks: 5 },
    hints: [
      "Use stone to seal the chimney and the catch basin. Collect condensed water in the yellow square.",
      "Close the gap in the roof, then repair the floor below the target. The blue modules at the far end cool steam into water.",
    ],
    build: () => {
      const {cells,dot,fill,box,hline,vline} = grid(size.width,size.height);
      const {STONE,EMPTY,WATER,HEATER,COOLER,CIRCUIT_POWER,SPRING}=Particle;
      box(10,5,45,21);
      fill(WATER,11,8,44,15);
      hline(CIRCUIT_POWER,11,44,6);
      hline(HEATER,11,44,7);
      dot(SPRING,27,8);
      dot(SPRING,29,8);
      box(24,21,39,53);
      hline(EMPTY,25,38,21);
      box(39,44,65,53);
      box(65,30,95,53);
      vline(EMPTY,39,45,52);
      vline(EMPTY,65,45,52);
      hline(COOLER,66,94,52);
      hline(CIRCUIT_POWER,66,94,53);
      hline(EMPTY,25,43,53);
      hline(EMPTY,70,85,30);
      return cells;
    },
  };
}
