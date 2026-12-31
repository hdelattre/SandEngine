// Warm, fixed-workload throughput. Measure entire batches with one
// synchronizing read at the end, never just dispatch time or rAF cadence.
import { createEngine } from "../src/engine.js";
import { Particle as P, defaultCellForParticle } from "../src/particles.js";
import { cinderFalls } from "../src/scenes.js";
import { eveningSky } from "../src/sky.js";
import { putCells } from "../src/world.js";

const log = s => document.querySelector("pre").append(s+"\n");
const median = values => [...values].sort((a,b)=>a-b)[values.length>>1];

function populate(sim,width) {
  const height=Math.round(width*9/16);
  if (width!==sim.width || height!==sim.height) sim.setWorldSize(width,height);
  else sim.clear();
  const ids=[P.WATER,P.SAND,P.LAVA,P.OIL,P.STONE,P.PLANT];
  for (let i=0;i<ids.length;i++) {
    const id=ids[i];
    sim.paintCircle(Math.round((i%3+0.5)*width/3),Math.round(height*(i<3 ? .75 : .25)),
      {id,...defaultCellForParticle(id)},Math.round(height*.21));
  }
}

function benchmark() {
  const sim=createEngine(document.querySelector("canvas"),768,432,528);
  const gl=sim.gl;
  const ext=gl.getExtension("WEBGL_debug_renderer_info");
  log(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER));
  sim.setOpenEdgesEnabled(true);
  sim.setWallsEnabled(false);
  const pixel=new Uint8Array(4);
  function batch(count,mode) {
    for(let i=0;i<count;i++) {
      sim.step();
      if(mode) sim.render();
    }
    if(mode) gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    else sim.readCell(1,1);
    if(gl.getError()!==gl.NO_ERROR || gl.isContextLost()) throw Error("WebGL error");
  }
  const width=Number(new URLSearchParams(location.search).get("width"));
  const sizes=Number.isInteger(width) && width>=128 && width<=3840 ? [width] : [768,1280,1920];
  log("Milliseconds per tick · median of seven runs · 1280 × 720 output");
  log("Grid           Simulation   + Classic   + Lighting");
  for (const w of sizes) {
    const steps=w>=1920?6:12;
    const times=[[],[],[]];
    for(let sample=-1; sample<7; sample++) {
      for (let j=0;j<3;j++) {
        const mode=(j+sample+1)%3;
        sim.lit=mode===2;
        populate(sim,w);
        batch(4,mode);
        const start=performance.now();
        batch(steps,mode);
        if (sample>=0) times[mode].push((performance.now()-start)/steps);
      }
    }
    log((sim.width+" × "+sim.height).padEnd(14)+times.map(v=>median(v).toFixed(3).padStart(12)).join(""));
  }
  sim.lit=true;
  sim.setOpenEdgesEnabled(false);
  sim.setWallsEnabled(true);
  sim.setWorldSize(768,432);
  sim.backdrop=eveningSky();
  putCells(sim,cinderFalls());
  batch(24,2);
  const samples=Array.from({length:9},()=>{
    const start=performance.now();
    batch(18,2);
    return (performance.now()-start)/18;
  });
  log("Cinder Falls · 768 × 432 with lighting · "+median(samples).toFixed(3)+" ms / tick");
  log("Done");
}

try { benchmark() } catch(e) { log(e.stack || e); document.title="FAIL" }
