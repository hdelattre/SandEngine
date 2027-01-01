// @ts-check

import { Particle } from "./particles.js";
import { cell, grid } from "./cells.js";

/** @typedef {import('./types.js').SimSize} SimSize */

export const LEVEL_ID = /** @type {const} */ ({
  SANDBOX: "sandbox",
  STEAM_ELEVATOR: "steam-elevator",
  CIRCUIT_LAB: "circuit-lab",
  CIRCUIT_FORGE: "circuit-forge",
  CIRCUIT_COUNTER: "circuit-counter",
  FIRST_BLOOM: "first-bloom",
  ICEBREAKER: "icebreaker",
  FIRELINE: "fireline",
  WAXWORKS: "waxworks",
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
    createCircuitCounterLevel(),
    firstBloom(),
    icebreaker(),
    fireline(),
    waxworks(),
    createCircuitForgeLevel(),
    createSteamElevatorLevel(),
  ];

  return levels;
}

/** @returns {LevelDef} */
function firstBloom() {
  const size={width:104,height:59};
  const {STONE,MOSS,SEED,STEM,BASALT,SPRING,WOOD,CRYSTAL}=Particle;
  return {
    id:LEVEL_ID.FIRST_BLOOM, name:"First Bloom", size, seed:731,
    allowedPaintIds:[STONE],budget:19,brush:1,material:STONE,
    goal:{x:82,y:17,wantId:STEM,stableChecks:4},
    hints:[
      "Repair the aqueduct so the seed grows through the gold square.",
      "The spring flows to the right. Seal the two breaks in the floor with stone.",
      "Use the line tool between the pairs of crystals. Leave the final drop open so water can reach the moss.",
    ],
    build:()=>{
      const {cells,dot,fill,hline,vline}=grid(size.width,size.height);
      fill(BASALT,8,6,17,43);
      vline(STONE,17,35,47);
      dot(cell(SPRING,{flags:1,data:4}),17,40);
      for(const [x,end,y] of [[18,25,39],[33,44,39],[45,53,32],[63,76,32]]) {
        fill(BASALT,x,y-2,end,y);
        hline(STONE,x,end,y);
        if (x!==18 && x!==45) dot(CRYSTAL,x,y-1);
        if (end===25 || end===53) dot(CRYSTAL,end,y-1);
        vline(WOOD,end-3,6,y-3);
        vline(WOOD,end-2,6,y-3);
      }
      vline(STONE,45,33,38);
      fill(BASALT,70,6,94,10);
      hline(MOSS,70,94,11);
      dot(SEED,82,12);
      // Spill from an unrepaired section never floods the seed from below.
      hline(Particle.DRAIN,2,101,3);
      return cells;
    }
  };
}

/** @returns {LevelDef} */
function icebreaker() {
  const size={width:104,height:59};
  const {SALT,BRINE,BASALT,SNOW,GLASS,STONE,OIL}=Particle;
  return {
    id:LEVEL_ID.ICEBREAKER, name:"Icebreaker", size, seed:401,
    allowedPaintIds:[SALT],budget:36,brush:1,material:SALT,
    goal:{x:52,y:11,wantId:BRINE,stableChecks:5},
    hints:[
      "Thaw the snow and collect brine under the oil.",
      "Sprinkle salt on the white bank. The brine is heavier than both the snow and the oil.",
      "Use the line tool to draw a row of salt above the snow. Follow the blue drops as they sink into the funnel.",
    ],
    build:()=>{
      const {cells,fill,vline,hline}=grid(size.width,size.height);
      fill(BASALT,29,6,75,10);
      for(let x=33;x<=71;x++) {
        const y=10+Math.floor(Math.abs(x-52)*.77);
        vline(STONE,x,10,y);
        vline(OIL,x,y+1,28);
      }
      for(const x of [32,72]) {
        vline(GLASS,x,10,44);
        hline(STONE,x-2,x+2,44);
      }
      fill(SNOW,33,29,71,34);
      return cells;
    }
  };
}

/** @returns {LevelDef} */
function fireline() {
  const size={width:104,height:59};
  const {CIRCUIT_POWER,FUSE,POWDER,STONE,BASALT,GLASS,GRAVEL}=Particle;
  return {
    id:LEVEL_ID.FIRELINE, name:"Fireline", size, seed:1301,
    allowedPaintIds:[FUSE],budget:27,brush:1,material:FUSE,
    goal:{x:81,y:9,wantId:GRAVEL,stableChecks:3},
    hints:[
      "Shatter the glass floor and catch a fragment in the gold square.",
      "Connect the orange fuse to the red power source. Fire sets off the flash powder.",
      "Complete the right-hand gap first, then draw back to the power source. Pressure breaks the glass above the chute.",
    ],
    build:()=>{
      const {cells,dot,box,hline,vline,fill}=grid(size.width,size.height);
      fill(BASALT,8,24,69,26);
      dot(CIRCUIT_POWER,12,27);
      hline(FUSE,24,38,27);
      hline(FUSE,51,70,27);
      for(const x of [12,31,56]) fill(STONE,x,9,x+2,23);
      box(70,18,92,37,BASALT);
      fill(POWDER,71,19,91,27);
      dot(FUSE,70,27);
      dot(GLASS,81,18);
      for(const x of [80,82]) vline(STONE,x,8,17);
      fill(BASALT,77,6,85,8);
      return cells;
    },
  };
}

/** @returns {LevelDef} */
function waxworks() {
  const size={width:104,height:59};
  const {BASALT,GLASS,HEATER,COOLER,WAX,CIRCUIT_POWER,CIRCUIT_WIRE}=Particle;
  return {
    id:LEVEL_ID.WAXWORKS,name:"Waxworks",size,seed:824,
    allowedPaintIds:[CIRCUIT_WIRE],budget:20,brush:1,material:CIRCUIT_WIRE,
    goal:{x:52,y:11,wantId:WAX,stableChecks:5},
    hints:[
      "Cast wax in the gold square. Connect the heater and the cooling plate.",
      "Wire the left power source to the orange heater. The liquid wax will fall down the glass chute.",
      "Complete the gap on the right to power the blue cooler. Switch to Temperature with T to see the heat transfer.",
    ],
    build:()=>{
      const {cells,fill,dot,vline,hline}=grid(size.width,size.height);
      fill(BASALT,38,35,65,38);
      fill(Particle.EMPTY,52,35,52,38);
      vline(WAX,52,39,42);
      vline(GLASS,51,11,44);
      vline(GLASS,53,11,44);
      hline(BASALT,42,61,9);
      hline(GLASS,50,54,10);
      vline(HEATER,51,39,42);
      dot(COOLER,52,10);
      dot(CIRCUIT_POWER,37,41);
      dot(CIRCUIT_POWER,67,10);
      hline(CIRCUIT_WIRE,38,40,41);
      hline(CIRCUIT_WIRE,49,50,41);
      vline(CIRCUIT_WIRE,50,39,42);
      hline(CIRCUIT_WIRE,53,55,10);
      hline(CIRCUIT_WIRE,64,66,10);
      return cells;
    },
  };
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
