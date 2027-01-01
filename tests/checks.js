import { lifePattern } from "../src/live-controls.js";
import { WorldSound, noiseBank, mixLevels } from "../src/sound.js";
import { packPlane, unpackPlane } from "../src/codec.js";
import { templates } from "../src/blueprints.js";
import { createEngine } from "../src/engine.js";
import { caverns } from "../src/terrain.js";
import { grid, transform, cell, temperature, energyFor } from "../src/cells.js";
import { Particle as P, defaultCellForParticle } from "../src/particles.js";
import { createLevels } from "../src/levels.js";
import { readCells, putCells, History, saveWorld, decodeWorld, loadWorld } from "../src/world.js";

const output = document.querySelector("pre");
const log = s => output.append(s+"\n");
window.addEventListener("unhandledrejection",e=>log(e.reason.stack));
window.addEventListener("error",e=>log(e.message));
let failures = 0, count = 0;
function assert(ok,msg="Assertion failed") { if (!ok) throw Error(msg); }
const equal = (a,b) => a.length === b.length && a.every((v,i)=>b[i]===v);
function exact(a,b) {
  assert(a.width===b.width && a.height===b.height,"Dimensions changed");
  for (const key of ["state","energy"]) assert(equal(a[key],b[key]),key+" mismatch at byte "+a[key].findIndex((v,i)=>v!==b[key][i]));
}
const paint = id => ({id,...defaultCellForParticle(id)});

async function run() {
  const sim = createEngine(document.querySelector("canvas"),64,40,42);
  const gl = sim.gl;
  function steps(n) { for (let i=0;i<n;i++) sim.step(); }
  function at(x,y) {return sim.readCell(x,y)}
  function countId(id) {
    const a=sim.readRegion(0,0,sim.width,sim.height);
    let n=0;
    for(let i=0;i<a.length;i+=4) n+=a[i]===id;
    return n;
  }
  async function test(name, fn) {
    count++;
    try {
      sim.setWorldSize(64,40);
      const g=grid(64,40);
      await fn(g,()=>putCells(sim,g.cells));
      assert(!gl.isContextLost(),"Context lost");
      const err = gl.getError();
      assert(err===gl.NO_ERROR,"WebGL "+err);
      log("✓ "+name);
    } catch(e) {failures++;log("FAIL "+name+" "+e.stack)}
  }

  await test("CPU and shader energy agree for all materials",()=>{
    for (const id of Object.values(P)) {
      const x=2+id;
      sim.paintCircle(x,8,paint(id),0);
      const {state,energy}=readCells(sim,x,8,1,1);
      const expected = cell(id);
      if (id === P.PLANT) {
        // Brush-painted plants randomize their direction and growth gene.
        assert((state[3] >> 3) >= 3 && (state[3] >> 3) <= 6);
        expected[3] = state[3];
      }
      assert(equal([...state,...energy],expected), "Bad initial state for "+id);
      const temp=defaultCellForParticle(id).initialTemp;
      assert(temperature(id,energyFor(id,temp))===temp,"Bad temperature for "+id);
    }
  });
  await test("Strokes are contiguous, clipped, filtered and budgeted atomically",()=>{
    const before=readCells(sim);
    const result=sim.paintCircles([2,9,31,9],paint(P.STONE),0,{shape:1,maxChanges:29});
    assert(!result.applied && result.changedCells===30);
    exact(before,readCells(sim));
    sim.paintCircles([2,9,31,9],paint(P.STONE),0,{shape:1,maxChanges:30});
    sim.paintCircles([1,8,40,10],paint(P.ICE),0,{shape:2,filter:P.STONE});
    assert(countId(P.ICE)===30);
    sim.paintCircle(0,0,paint(P.WATER),4);
    assert(at(0,0).id===P.STONE && at(1,1).id===P.WATER);
  });
  await test("Empty-world fast path wakes on first edit",()=>{
    let passes=0;
    const draw=sim._draw;
    sim._draw=function(...args) {passes++;return draw.call(this,...args)};
    try {
      steps(16);
      assert(passes===0 && sim.tick===16);
      sim.paintCircle(16,20,paint(P.SAND),0);
      passes=0;
      steps(1);
      assert(passes===6);
    } finally {sim._draw=draw}
  });
  await test("One-cell walls and closed corners hold back water",({vline,hline,fill,dot},install)=>{
    fill(P.WATER,7,8,24,22);
    vline(P.STONE,25,1,39);
    dot(P.WATER,35,15);
    for (const [x,y] of [[34,15],[36,15],[35,14],[35,16]]) dot(P.STONE,x,y);
    hline(P.STONE,0,63,0);
    install();steps(90);
    const east=sim.readRegion(26,0,38,40);
    assert(at(35,15).id===P.WATER);
    assert(east.filter((v,i)=>i%4===0 && v===P.WATER).length===1);
  });
  await test("Extreme heat fuses sand and ignites wood",({dot},install)=>{
    dot(cell(P.SAND,{initialTemp:245}),15,17);
    dot(cell(P.WOOD,{initialTemp:240}),30,15);
    install();steps(1);
    assert(countId(P.GLASS)===1 && countId(P.FIRE)===1);
  });
  await test("Clouds respond to temperature and salt thaws snow without overheating",({hline,dot,box},install)=>{
    hline(P.CLOUD,3,23,32);
    hline(cell(P.CLOUD,{initialTemp:72}),36,57,32);
    box(26,8,28,11);
    dot(P.SNOW,27,9);
    dot(P.SALT,27,10);
    install();steps(80);
    assert(countId(P.WATER)>0 && countId(P.SNOW)>0);
    const {state,energy}=readCells(sim,27,9,1,1);
    assert(state[0]===P.BRINE && temperature(state[0],energy[0]+256*energy[1])<150);
  });
  await test("Quenching lava and boiling brine produce separate solid and vapor cells",({box,dot},install)=>{
    box(10,8,12,12);
    dot(P.LAVA,11,9);dot(P.WATER,11,10);
    box(20,8,22,12);
    dot(cell(P.BRINE,{initialTemp:250}),21,9);
    install();steps(3);
    assert(countId(P.BASALT)===1 && countId(P.STEAM)===2 && countId(P.SALT)===1);
  });
  await test("Flower growth needs moisture and terminates at the petals",({dot,hline},install)=>{
    hline(P.MOSS,3,60,4);
    dot(P.SEED,12,5);dot(P.SEED,40,5);
    dot(P.MUD,40,4);
    install();steps(125);
    assert(at(12,5).id===P.SEED && at(40,5).id===P.STEM);
    const petals=countId(P.BLOOM);
    assert(petals>4);
    steps(100);assert(countId(P.BLOOM)===petals);
  });
  await test("Fireworks launch, branch, replay from a save and fade completely",async()=>{
    sim.setWorldSize(144,144);
    sim.paintCircle(72,28,paint(P.FIREWORK),0);
    steps(5);assert(at(72,33).id===P.FIREWORK);
    sim.clear();
    sim.paintCircle(72,72,paint(P.STAR),0);
    steps(24);
    const scene=readCells(sim);
    let heads=0;
    for(let i=0;i<scene.state.length;i+=4)
      if(scene.state[i]===P.STAR && scene.state[i+2]>=32)heads++;
    assert(heads===20,"Lost rays "+heads);
    const saved=decodeWorld(await saveWorld(sim).arrayBuffer());
    steps(18);const later=readCells(sim);
    await loadWorld(sim,saved);steps(18);exact(later,readCells(sim));
    steps(60);assert(countId(P.STAR)===0);
  });
  await test("Dispenser rotates without losing its output or cadence",()=>{
    const g=grid(3,3);
    g.dot(cell(P.DISPENSER,{data:P.SAND,flags:4*7+1}),1,1);
    const turned=transform(g.cells);
    putCells(sim,turned,18,23);
    assert(at(19,24).flags===30 && at(19,24).data===P.SAND);
    steps(32);assert(countId(P.SAND)===4);
  });
  await test("Generated terrain repeats for the same seed",()=>{
    const a=caverns(775);
    exact(a,caverns(775));
    assert(!equal(a.state,caverns(776).state));
  });
  await test("Sand and liquid conserved, sand settles",({fill},install)=>{
    fill(P.SAND,15,26,23,30);
    fill(P.WATER,11,1,45,6);
    install(); steps(80);
    assert(countId(P.SAND)===45 && countId(P.WATER)===210);
    assert(at(19,29).id===P.EMPTY);
  });
  await test("Conduction conserves energy in a closed system",({fill},install)=>{
    fill(P.STONE,0,0,63,39);
    fill(cell(P.STONE,{initialTemp:244}),15,12,22,17);
    install();
    function sum() {
      const {energy}=readCells(sim);
      let total=0;
      for(let i=0;i<energy.length;i+=4) total+=energy[i]+energy[i+1]*256;
      return total;
    }
    const before=sum();steps(16);assert(sum()===before);
    assert(readCells(sim,14,13,1,1).energy[0]!==0);
  });
  await test("Steam remains vapor, thermal brush melts ice",({dot,box},install)=>{
    dot(P.STEAM,20,13);
    box(30,10,32,12);
    dot(P.ICE,31,11); install();
    sim.paintCircle(31,11,paint(P.EMPTY),0,{force:[112,0,0,0]});
    steps(1);
    assert(countId(P.STEAM)===1);
    assert(at(31,11).id===P.WATER);
  });
  await test("Directional relay, lamp, wire range and disconnected decay",({dot,hline},install)=>{
    dot(P.CIRCUIT_POWER,4,10);
    hline(P.CIRCUIT_WIRE,5,23,10);
    dot(P.RELAY,16,10);dot(P.CIRCUIT_LAMP,24,10);
    dot(P.WIRE,22,11);
    install();steps(30);
    assert(at(24,10).data===15 && at(22,11).data>0);
    sim.paintCircle(4,10,paint(P.EMPTY),0);steps(180);
    assert(at(24,10).data===0 && at(22,11).data===0,"Floating connection stayed powered");
  });
  await test("Powered heaters and coolers act on neighboring cells",({dot,box},install)=>{
    for (const x of [10,25]) {
      box(x-1,9,x+3,11);
      dot(P.CIRCUIT_POWER,x,10);
      dot(x===10?P.HEATER:P.COOLER,x+1,10);
      dot(x===10?P.ICE:P.WATER,x+2,10);
    }
    install();steps(8);
    assert(at(12,10).id===P.WATER);
    assert(at(27,10).id===P.ICE);
  });
  await test("Fan, pressure sensor and burst glass",({dot},install)=>{
    dot(P.CIRCUIT_POWER,9,20);dot(P.FAN,10,20);
    dot(cell(P.EMPTY,{pressure:255}),30,20);dot(P.GLASS,31,20);
    dot(P.PRESSURE_SENSOR,30,21);
    dot(cell(P.PRESSURE_SENSOR,{flags:0}),30,21);
    install();steps(1);
    assert(at(30,21).data===15 && countId(P.GRAVEL)===1);
    steps(3);assert(readCells(sim,11,20,1,1).energy[2]>200);
  });
  await test("Pump moves liquid without duplicating it",({dot,box},install)=>{
    box(11,16,15,18);
    dot(P.CIRCUIT_POWER,13,18);dot(P.PUMP,13,17);dot(P.WATER,12,17);
    install();steps(8);
    assert(countId(P.WATER)===1 && at(14,17).id===P.WATER);
  });
  await test("Exact clipboard and directional transforms",({dot},install)=>{
    dot(cell(P.CIRCUIT_NOT,{flags:2,pressure:54,vx:91,vy:-22}),10,10);
    dot(P.FIRE,11,10); install();
    const part=readCells(sim,10,10,3,2);
    exact(part,transform(transform(transform(transform(part)))));
    exact(part,transform(transform(part,true),true));
    putCells(sim,part,20,20);exact(part,readCells(sim,20,20,3,2));
  });
  await test("GPU undo, redo and rewind reproduce both textures",({dot},install)=>{
    dot(P.SAND,9,20);install();
    const h=new History(sim,64*40*8*6);
    const a=readCells(sim);
    h.edit();h.record();steps(6);
    const b=readCells(sim);h.record(true);
    assert(h.move());exact(a,readCells(sim));assert(sim.tick===0);
    assert(h.move(true));exact(b,readCells(sim));
    h.record();steps(9);h.record(true);h.seek(0);exact(b,readCells(sim));h.branch();
    h.reset();
  });
  await test("Packed and raw save planes, long repeated runs and short literals",()=>{
    for(const n of [1,2,3,127,128,129,319,1024,8192]) {
      const a=new Uint8Array(4*n);
      for(const mode of [0,1,2]) {
        for(let i=0;i<a.length;i++) a[i]=(mode===0?i%4:mode===1?i:i%29<14?0:i+13)&255;
        const packed=packPlane(a);
        assert(packed.length<=a.length);
        assert(equal(a,unpackPlane(packed,a.length)));
      }
    }
    const packed=packPlane(new Uint8Array(65536));
    assert(packed.length<1024,"Poor compression on empty world");
    let rejected=false;
    try {unpackPlane(packed.slice(0,-1),65536)} catch {rejected=true}
    assert(rejected);
  });
  await test("World file round trip, deterministic continuation and malformed input",async({fill},install)=>{
    fill(P.OIL,12,10,16,14);install();steps(15);
    const bytes=await saveWorld(sim).arrayBuffer();
    const world=decodeWorld(bytes);
    steps(12);const next=readCells(sim);
    sim.clear();await loadWorld(sim,world);steps(12);exact(next,readCells(sim));
    for(const sample of [bytes.slice(1),bytes.slice(0,-1),new ArrayBuffer(4)]) {
      let rejected=false;try{decodeWorld(sample)}catch{rejected=true}assert(rejected);
    }
  });
  await test("Optional automata compile and preserve emitter state", async()=>{
    await sim.setGolEnabled(true);steps(2);await sim.setGolEnabled(false);
    await sim.setCaEnabled(true);steps(8);
    const history=new History(sim);
    history.edit();
    const bytes=await saveWorld(sim).arrayBuffer();
    steps(5);const next=readCells(sim);
    history.move();
    steps(5);exact(next,readCells(sim));history.reset();
    sim.clear();await loadWorld(sim,decodeWorld(bytes));steps(5);
    exact(next,readCells(sim));await sim.setCaEnabled(false);
  });
  await test("Every built-in level initializes directly, independent of stamp settings",()=>{
    sim.stampHueStrength=1;
    for(const level of createLevels().slice(1)) {
      const cells=level.build();
      sim.setWorldSize(cells.width,cells.height);
      putCells(sim,cells);
      exact(cells,readCells(sim));
      if(level.id==="circuit-counter")assert(countId(P.CIRCUIT_CLOCK_E)===1);
      steps(2);
    }
  });
  for (const level of createLevels().filter(l=>l.goal)) {
    await test(level.name+" has a legal solution",()=>{
      const {width,height}=level.size;
      sim.setWorldSize(width,height);
      sim.seed=level.seed;
      putCells(sim,level.build(),0,0,false,true);
      const goal=level.goal;
      if (["first-bloom","icebreaker","fireline","waxworks"].includes(level.id)) {
        steps(300);
        assert(at(goal.x,goal.y).id!==goal.wantId,"Solved without input");
      }
      let budget=level.budget;
      function place(id,x0,x1,y) {
        assert(level.allowedPaintIds.includes(id));
        const result=sim.paintCircles([x0,y,x1,y],paint(id),0,{shape:1,maxChanges:budget});
        assert(result.applied);
        budget-=result.changedCells;
      }
      if(level.id==="circuit-forge") {
        place(P.CIRCUIT_WIRE,23,76,26);
        for(const x of [31,47,63]) place(P.RELAY,x,x,26);
        place(P.CIRCUIT_LAMP,77,77,26);
      } else if(level.id==="first-bloom") {
        place(P.STONE,26,32,39);
        place(P.STONE,54,62,32);
      } else if(level.id==="icebreaker") {
        place(P.SALT,37,68,35);
      } else if(level.id==="fireline") {
        place(P.FUSE,39,50,27);
        place(P.FUSE,13,23,27);
      } else if(level.id==="waxworks") {
        place(P.CIRCUIT_WIRE,41,48,41);
        place(P.CIRCUIT_WIRE,56,63,10);
      } else {
        place(P.STONE,25,43,53);
        place(P.STONE,70,85,30);
      }
      let stable=0;
      for (let i=0;i<240 && stable<goal.stableChecks;i++) {
        steps(6);
        stable=at(goal.x,goal.y).id===goal.wantId?stable+1:0;
      }
      assert(stable>=goal.stableChecks,"Target unreachable");
    });
  }
  await test("Showcase OR, NOR, NAND and AND truth tables",()=>{
    const level=createLevels().find(l=>l.id==="circuit-lab");
    sim.setWorldSize(level.size.width,level.size.height);
    putCells(sim,level.build());
    const gates=[
      [150,119,4,162,(a,b)=>a||b],
      [212,119,4,225,(a,b)=>!(a||b)],
      [151,73,8,161,(a,b)=>!(a&&b)],
      [210,73,8,226,(a,b)=>a&&b],
    ];
    for(const a of [0,1]) for(const b of [0,1]) {
      for(const [x,y,gap] of gates) {
        sim.paintCircle(x,y+gap,paint(a?P.CIRCUIT_POWER:P.EMPTY),0);
        sim.paintCircle(x,y-gap,paint(b?P.CIRCUIT_POWER:P.EMPTY),0);
      }
      steps(40);
      for(const [x,y,gap,out,expected] of gates) {
        const lamp=at(out,y);
        assert(lamp.id===P.CIRCUIT_LAMP && Boolean(lamp.data)===Boolean(expected(a,b)),
          "Gate "+out+" input "+a+b+" got "+lamp.data);
      }
    }
  });
  await test("Clock pulses stay distinct over a long wire",({dot,hline},install)=>{
    dot(P.CIRCUIT_CLOCK_E,5,25);
    hline(P.CIRCUIT_WIRE,6,19,25);
    dot(P.CIRCUIT_TOGGLE_E,20,25);
    install();
    let changes=0;
    let previous=0;
    for(let i=0; i<16; i++) {
      steps(6);
      const now=at(20,25).data;
      if(previous!==now) changes++;
      previous=now;
    }
    assert(changes>=6,"Pulse reflected into its source");
  });
  await test("Stock machines work and can rotate four times losslessly",()=>{
    const designs=templates();
    const stamp=(name)=>{
      sim.clear();
      const {cells}=designs.find(d=>d.name===name);
      putCells(sim,cells,8,3);
    };
    for(const {cells} of designs) {
      exact(cells,transform(transform(transform(transform(cells)))));
    }
    stamp("Glass capsule");
    sim.paintCircle(19,7,paint(P.SPARK),0);
    steps(10);
    assert(countId(P.GRAVEL)>0,"Glass did not burst");
    stamp("Steam jet");
    steps(100);
    assert(countId(P.STEAM)>0,"No steam produced");
    stamp("Ice machine");
    steps(30);
    assert(countId(P.ICE)>0,"Cooling failed");
    stamp("Sand printer");
    steps(12);
    assert(countId(P.SAND)>20 && countId(P.GLIDER)===7,"Agent tracks lost");
    stamp("Wind tunnel");
    steps(4);
    assert(readCells(sim,10,8,1,1).energy[2]>160,"Fans unpowered");
    stamp("Pulse train");
    steps(10);
    assert(at(13,7).data===15,"Lamp never powered");
    steps(16);
    assert(at(13,7).data===0,"Lamp latched");
  });
  await test("Life presets cycle at the selected interval",async()=>{
    await sim.setGolEnabled(true);
    sim.golInterval=4;
    for(const [name,period] of [["Blinker",2],["Pulsar",3],["Glider",4]]) {
      sim.clear();
      const seed=lifePattern(name);
      putCells(sim,seed,16,16);
      const n=countId(P.STONE)+countId(P.CRYSTAL);
      steps(1);
      const first=readCells(sim);
      steps(3);
      exact(first,readCells(sim));
      steps(4*(period-1));
      const dx=name==="Glider"?1:0;
      const after=readCells(sim,16+dx,16-dx,seed.width,seed.height);
      assert(countId(P.STONE)+countId(P.CRYSTAL)===n && equal(seed.state,after.state),name+" changed");
    }
    await sim.setGolEnabled(false);
    sim.golInterval=1;
  });
  await test("Minification keeps one-cell stripes stable through subpixel pans",()=>{
    const canvas=sim.canvas;
    const w=canvas.width,h=canvas.height;
    const sample=new Uint8Array(4);
    try {
      // Same three-to-one footprint as a 3072-wide world at 1024 px.
      sim.setWorldSize(96,48);
      canvas.width=32;canvas.height=16;
      const g=grid(96,48);
      const contrasting=cell(P.SAND,{initialTemp:240,vx:100,pressure:200});
      for(let y=0; y<48; y+=3) g.hline(contrasting,0,95,y);
      putCells(sim,g.cells);
      const before=readCells(sim);
      function red(offset) {
        sim.camCenterY=0.5+offset/48;
        sim.render();
        gl.readPixels(16,8,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample);
        return sample[0];
      }
      for(const mode of ["classic","material","pressure","temperature","wind"]) {
        sim.lit=mode==="material";
        sim.setViewMode(mode==="classic"?"material":mode);
        const values=Array.from({length:12},(_,i)=>red(i/4));
        assert(Math.max(...values)-Math.min(...values)<3,mode+" varied with camera phase "+values);
        if(mode==="material") assert(values[0]>80 && values[0]<105,"Wrong coverage "+values);
      }
      sim.setViewMode("material");
      sim.lit=true;
      sim.camZoom=4;
      assert(Math.abs(red(-.25)-red(.75))>200,"Magnification lost per-cell detail");
      exact(before,readCells(sim));
    } finally {
      canvas.width=w;canvas.height=h;
      sim.camCenterY=.5;sim.camZoom=1;sim.lit=false;sim.setViewMode("material");
    }
  });
  await test("Mixer balances active layers and silences a muted channel",async()=>{
    async function measure(index,settings) {
      const audio=new OfflineAudioContext(2,48000,48000);
      const mix=noiseBank(audio);
      mix([0,1,2,3].map(i=>({level:Number(i===index || index===4),pan:0})),settings);
      const data=(await audio.startRendering()).getChannelData(0);
      let energy=0,peak=0;
      for(let i=24000;i<data.length;i++) {
        energy+=data[i]*data[i];
        peak=Math.max(peak,Math.abs(data[i]));
      }
      assert(peak<0.20,"Peak too high");
      return Math.sqrt(energy/24000);
    }
    const water=await measure(0);
    const fire=await measure(1);
    assert(water>.0008 && water<.004,"Falling water level "+water);
    assert(fire>water*.95 && fire<water*2,"Water and fire out of balance");
    assert(await measure(0,{volume:1,channels:[0,1,1,1]})===0,"Muted water audible");
    assert(await measure(4,{volume:1,channels:[1,1,1,1]})>0,"Mixer silent");
  });
  await test("Offline effects use the visible world, stereo position and silence",async({fill},install)=>{
    const context=new OfflineAudioContext(2,24000,48000);
    const effects=new WorldSound(sim,context);
    fill(P.FIRE,3,5,18,30);install();
    effects.update(120,true);
    for(let i=0; i<100 && effects.fence; i++) {
      await new Promise(resolve=>requestAnimationFrame(resolve));
      effects.update(130,true);
    }
    const levels=mixLevels(effects.bytes);
    assert(levels[1].level>0 && levels[1].pan<0);
    assert(levels[0].level===0 && levels[2].level===0);
    const rendered=await context.startRendering();
    const amplitude=channel=>rendered.getChannelData(channel).reduce((v,n)=>v+n*n,0);
    assert(amplitude(0)>amplitude(1) && amplitude(1)>0);
    const silent=new OfflineAudioContext(2,4000,48000);
    noiseBank(silent)(null);
    const quiet=await silent.startRendering();
    assert(quiet.getChannelData(0).every(n=>n===0));
  });
  await test("All render modes compile",()=>{
    for(const view of ["material","temperature","wind","pressure","material"]) {
      if(view==="pressure") sim.lit=true;
      sim.setViewMode(view);
      for(const relief of ["off","edges","dunes"]) {
        sim.reliefMode=relief;sim.render();
      }
    }
  });
  log((count-failures)+"/"+count+" passed");
  document.title = failures ? "FAIL" : "PASS";
}
run();
