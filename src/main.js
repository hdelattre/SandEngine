import { createEngine, materials } from "./engine.js";
import { Particle as P, ParticleFlag } from "./particles.js";
import { createLevels, LEVEL_ID } from "./levels.js";
import { directional } from "./cells.js";
import { cinderFalls, tideworks } from "./scenes.js";
import { lanternBay, baySky } from "./landscapes/lantern-bay.js";
import { auroraRidge, auroraSky } from "./landscapes/aurora-ridge.js";
import { bloomHollow, forestSky } from "./landscapes/bloom-hollow.js";
import { caverns } from "./terrain.js";
import { eveningSky } from "./sky.js";
import { History, putCells, saveWorld, loadWorld, decodeWorld, MAX_FILE_SIZE, MAX_CELLS } from "./world.js";
import { Viewport } from "./viewport.js";
import { templates } from "./blueprints.js";
import { initLiveControls, syncAutomata, syncSpeaker, toggleLivePanel, hideLivePanels } from "./live-controls.js";
import { Playback } from "./playback.js";
import { Probe } from "./probe.js";
import { initIcons, icon } from "./icons.js";
import { createPalette, shortcuts } from "./palette.js";
import { brushCell, clamp, tools, flood, copy, turnStamp, imageStamp, placeStamp, preview } from "./tools.js";

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const click = (id,handler) => { $(id).onclick=handler };
const change = (id,handler) => { $(id).onchange=handler };
const input = (id,handler) => { $(id).oninput=handler };
const checked = id => $(id).checked;
const setText = (id,text) => { $(id).textContent=text };
const press = (el,value) => el.setAttribute("aria-pressed",String(value));
const integer = (id,min,max) => clamp(Math.round(Number($(id).value)||0),min,max);
const levelList=createLevels();
const sandbox=levelList[0];
const allIds=Object.values(P);
const dirs=["North","East","South","West"];
const views=["material","temperature","wind","pressure"];
const speed=new Playback();
let toast;
function notify(msg) {
  clearTimeout(toast);
  setText("hintStatus",msg);
  $("hintStatus").hidden=false;
  toast=setTimeout(()=>{$("hintStatus").hidden=true},2400);
}
function fatal(error) {
  console.error(error);
  $("loadingOverlay").hidden=true;
  $("fatalOverlay").hidden=false;
  setText("fatalMessage",error.message||String(error));
}
function report(error) {
  console.warn(error);
  notify(error.message||String(error));
}
function activeDialog() { return document.querySelector("dialog[open]"); }
function close() { activeDialog()?.close(); }
function open(id) {
  hideLivePanels();
  close();
  $(id).showModal();
  if(id==="picker")palette.open();
  if(id==="prints" && !$("templates").childElementCount) buildTemplates();
}
function choice(name,handler) {
  const button=document.createElement("button");
  button.textContent=name;
  button.onclick=handler;
  return button;
}

let sim,history,viewport,probe,sky,sound,mix;
let level=sandbox;
let scene="falls";
let budget=null;
let goalStable=0;
let complete=false;
let busy=false;
let tool="paint";
let material=P.SAND;
let direction=1;
let agentDirection=4;
let autoHeading=true;
let stamp=null;
let force="heat";
let lastGoal=-Infinity;
const prints=[];
const palette=createPalette({select:selectMaterial,notify});
const isSandbox=()=>level===sandbox;
const limited=()=>!isSandbox();
const isAgent=()=>material===P.BOT||material===P.GLIDER;
const isDirectional=()=>directional.has(material)||material===P.CIRCUIT_CLOCK_E||material===P.CIRCUIT_TOGGLE_E;
const isBurst=()=>material===P.FIREWORK || material===P.STAR;
const fineBrush=()=>isDirectional() || isAgent() || isBurst() || (material>=P.CIRCUIT_WIRE && material<=P.PUMP)
  || [P.DRAIN,P.FUSE,P.SEED,P.STEM,P.FIREFLY].includes(material);
const radius=()=>integer("brushSize",1,48)-1;
const filter=()=>Number($("filter").value);
const pausing=()=>busy || Boolean(activeDialog()) || !$("timeline").hidden;

function setupChrome() {
  initIcons();
  initLiveControls({
    pickPattern(next) {
      hideLivePanels();
      useStamp(next);
      notify("Click to place and enable Life across the grid");
    },
    updateRule:()=>updateAutomata("caRule").catch(report),
    updateMix(next) {mix=next; sound?.setMix(next)},
  });
  click("openAutomata",()=>{close();toggleLivePanel("automata")});
  click("openMixer",()=>{close();toggleLivePanel("mixer")});
  for (const dialog of document.querySelectorAll("dialog")) {
    const btn=choice("",close);
    btn.className="close";
    btn.title="Close (Esc)";
    btn.setAttribute("aria-label","Close");
    btn.innerHTML=icon("close");
    dialog.prepend(btn);
    dialog.addEventListener("click",e=>{
      if(e.target!==dialog) return;
      const rect=dialog.getBoundingClientRect();
      if(e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) close();
    });
    dialog.addEventListener("close",()=>{speed.previous=0;viewport.hideCursor()});
  }
  for(const b of document.querySelectorAll("[data-panel]")) b.onclick=()=>open(b.dataset.panel);
  for (const t of tools) {
    if(!t) {
      const sep=document.createElement("i");
      sep.className="divider";
      $("tools").append(sep);
      continue;
    }
    const [name,label]=t;
    const b=choice("",()=>setTool(name));
    b.id="tool-"+name;
    b.title=label;
    b.dataset.tool=name;
    b.setAttribute("aria-label",label);
    b.innerHTML=icon(name);
    $("tools").append(b);
  }
  $("filter").add(new Option("Any material","-1"));
  for (const id of allIds) {
    for(const menu of ["agentPaintSelect","caPaintSelect","filter"]) {
      if(menu==="agentPaintSelect" && [P.BOT,P.GLIDER].includes(id)) continue;
      $(menu).add(new Option(materials[id].name,String(id)));
    }
  }
  $("caPaintSelect").value=P.STONE;
  $("drainFilter").add(new Option("All fluids","0"));
  for (const id of allIds) {
    if (id===P.EMPTY) continue;
    const {flags,name}=materials[id];
    const fluid=flags & (ParticleFlag.LIQUID | ParticleFlag.GAS);
    if (fluid) $("drainFilter").add(new Option(name,String(id)));
    if (fluid || (flags & ParticleFlag.POWDER) || id===P.ICE || id===P.FIREWORK || id===P.STAR)
      $("outputMaterial").add(new Option(name,String(id)));
  }
  $("outputMaterial").value=P.FIREWORK;
  for(const b of document.querySelectorAll("[data-force]")) {
    b.onclick=()=>{force=b.dataset.force;syncTools()};
  }
  for(const b of document.querySelectorAll("[data-view]")) b.onclick=()=>{setView(b.dataset.view);close()};
  for(const amount of [.1,.25,.5,1,2,4]) {
    const b=choice(amount+"×",()=>{setSpeed("sps",Math.round(60*amount));close()});
    b.dataset.rate=String(60*amount);
    $("rates").append(b);
  }
  click("playPauseBtn",()=>run(!speed.running));
  click("stepBtn",step);
  click("rewind",rewind);
  click("undo",()=>undo(false));
  click("redo",()=>undo(true));
  click("clearBtn",clear);
  click("restart",()=>startWorld(scene));
  click("generate",()=>startWorld("caverns"));
  click("roll",()=>{$("terrainSeed").value=Math.floor(Math.random()*1000000)});
  click("save",save);
  click("saveFile",save);
  click("load",()=>$("fileInput").click());
  click("newImage",()=>$("imageInput").click());
  click("newCopy",()=>{close();setTool("copy")});
  click("rotate",()=>rotate(false));
  click("turn",()=>rotate(false));
  click("mirror",()=>rotate(true));
  click("saveBlueprint",keepStamp);
  click("focus",toggleFocus);
  click("exitFocus",toggleFocus);
  click("fullscreen",()=>toggleFullscreen().catch(report));
  click("placeSeed",()=>{hideLivePanels();setTool("seed");notify("Click to place and enable the emitter")});
  click("resume",()=>{finishSeek(true);run(true)});
  click("cancelRewind",()=>finishSeek(false));
  input("scrub",()=>{history.seek(Number($("scrub").value));restoreUI();syncTimeline()});
  input("brushSize",syncBrush);
  change("rateMode",()=>setSpeed($("rateMode").value,$("rateMode").value==="spf"?1:60));
  input("simRate",()=>setSpeed(speed.mode,Number($("simRate").value)));
  change("adaptive",()=>{speed.adaptive=checked("adaptive");speed.reset()});
  change("grid",()=>{viewport.overlayDirty=true});
  change("sound",async()=>{
    if(!checked("sound")) {
      sound?.dispose();
      sound=null;
      syncSpeaker();
      return;
    }
    let context;
    $("sound").disabled=true;
    try {
      context=new AudioContext();
      await context.resume();
      const {WorldSound}=await import("./sound.js");
      sound=new WorldSound(sim,context,mix);
    } catch(e) {
      context?.close();
      $("sound").checked=false;
      close();
      report(e);
    } finally {
      $("sound").disabled=false;
      syncSpeaker();
    }
  });
  change("showStats",()=>{$("status").hidden=!checked("showStats")});
  change("resSelect",()=>startWorld("blank"));
  change("openEdges",()=>{
    checkpoint();
    sim.setOpenEdgesEnabled(checked("openEdges"));
    sim.setWallsEnabled(!sim.openEdgesEnabled);
    viewport.dirty=true;
  });
  for(const id of ["lit","day","sky","reliefMode"]) input(id,updateView);
  for(const id of ["caMode","caRule","caDir","caPaintSelect","caInterval","golMode","golRate"]) {
    change(id,()=>updateAutomata(id).catch(report));
  }
  change("fileInput",async()=>{
    const file=$("fileInput").files[0];
    $("fileInput").value="";
    if(file) await openFile(file);
  });
  change("imageInput",()=>{
    const file=$("imageInput").files[0];
    $("imageInput").value="";
    if(file) importImage(file);
  });
  change("stampW",()=>resizeImage(true));
  change("stampH",()=>resizeImage(false));
  window.addEventListener("paste",e=>{
    const file=Array.from(e.clipboardData?.files??[]).find(f=>f.type.startsWith("image/"));
    if(file) {e.preventDefault();importImage(file)}
  });
  window.addEventListener("dragover",e=>e.preventDefault());
  window.addEventListener("drop",e=>{
    e.preventDefault();
    const file=e.dataTransfer.files[0];
    if (!file) return;
    if(file.name.toLowerCase().endsWith(".sand")) openFile(file);
    else importImage(file);
  });
  window.addEventListener("keydown",keyDown);
  window.addEventListener("keyup",e=>arrows.delete(e.key));
  window.addEventListener("blur",()=>{arrows.clear();viewport.cancel()});
  document.addEventListener("visibilitychange",()=>{
    speed.previous=0;
    viewport.dirty=true;
    if(document.hidden) sound?.update(performance.now(),false);
  });
  $("canvas").addEventListener("webglcontextlost",e=>{e.preventDefault();busy=true;fatal(Error("GPU context lost. Reload the page and try a smaller world."))});
}

function updateView() {
  sim.lit=checked("lit");
  sim.daylight=Number($("day").value)/100;
  sim.backdrop=checked("sky")?(sky??=eveningSky()):null;
  sim.setReliefMode($("reliefMode").value);
  $("day").disabled=$("sky").disabled=!sim.lit;
  viewport.dirty=true;
}
function setView(view) {
  sim.setViewMode(view);
  setText("viewName",view[0].toUpperCase()+view.slice(1));
  for(const b of document.querySelectorAll("[data-view]"))press(b,b.dataset.view===view);
  viewport.dirty=true;
}
function setSpeed(mode,rate) {
  speed.mode=mode;
  speed.rate=rate;
  speed.reset();
  $("rateMode").value=mode;
  $("simRate").max=mode==="spf"?12:1000;
  $("simRate").value=rate;
  setText("simRateValue",rate+(mode==="spf"?"/frame":"/s"));
  setText("rate",mode==="spf"?rate+"/f":+(rate/60).toFixed(2)+"×");
  for(const b of $("rates").children) press(b,mode==="sps"&&Number(b.dataset.rate)===rate);
}
function run(value) {
  if(!$("timeline").hidden)finishSeek(true);
  speed.running=value;
  speed.previous=0;
  const b=$("playPauseBtn");
  b.innerHTML=icon(value?"pause":"play");
  b.title=(value?"Pause":"Play")+" (Space)";
  b.setAttribute("aria-label",b.title);
  $("status").classList.toggle("paused",!value);
}
function step() {
  run(false);
  sim.step();
  if(isSandbox() && history.record()) updateHistory();
  viewport.dirty=true;
}
function syncBrush() {
  setText("brushSizeValue",(radius()*2+1)+" px");
  $("brushSize").style.setProperty("--value",radius()/47*100+"%");
  viewport.overlayDirty=true;
}
function changeBrush(delta) {
  $("brushSize").value=radius()+1+delta;
  syncBrush();
}
function syncTools() {
  for(const b of document.querySelectorAll("[data-tool]"))press(b,b.dataset.tool===tool);
  for(const b of document.querySelectorAll("[data-force]"))press(b,b.dataset.force===force);
  const interval=[P.DRAIN,P.SPRING,P.VENT].includes(material);
  $("drainWrap").hidden=material!==P.DRAIN;
  $("intervalWrap").hidden=!interval;
  $("turn").hidden=!isDirectional() && !isAgent();
  $("cloudWrap").hidden=material!==P.CLOUD;
  $("colorWrap").hidden=!isBurst() && material!==P.CRYSTAL;
  $("starColor").options[0].text=material===P.CRYSTAL ? "Jade" : "Surprise me";
  $("outputWrap").hidden=$("dispenseWrap").hidden=material!==P.DISPENSER;
  $("clockWrap").hidden=material!==P.CIRCUIT_CLOCK_E;
  const options=(isAgent()||isDirectional()||interval||material===P.CLOUD||isBurst()||material===P.CRYSTAL) && ["paint","line","circle","rect","fill"].includes(tool);
  $("materialOptions").hidden=!options;
  $("trailWrap").hidden=$("drillWrap").hidden=!isAgent();
  const name=isAgent()?(autoHeading?"Auto":["N","NE","E","SE","S","SW","W","NW"][agentDirection>>1]):dirs[direction];
  $("turn").innerHTML=icon("reset")+name;
  $("stampOptions").hidden=tool!=="stamp";
  $("stampMapBtn").hidden=Boolean(stamp?.cells);
  $("forceOptions").hidden=tool!=="heat";
  $("context").hidden=!(options||tool==="stamp"||tool==="heat") || !$("timeline").hidden;
  $("readout").hidden=tool!=="inspect";
  probe.last="";
  sim.canvas.style.cursor=tool==="hand"?"grab":"none";
  viewport.overlayDirty=true;
}
function setTool(next) {
  if (limited() && ["copy","stamp","fill","heat","seed"].includes(next)) return;
  if(next==="stamp" && !stamp) {open("prints");return}
  tool=next;
  syncTools();
}
let normalSize=6;
function selectMaterial(id) {
  if(!level.allowedPaintIds.includes(id))return;
  const wasFine=fineBrush();
  if(!wasFine) normalSize=Number($("brushSize").value);
  material=id;
  palette.set(id);
  if(!["rect","line","circle","fill"].includes(tool)) tool="paint";
  if(fineBrush()) $("brushSize").value=1;
  else if(wasFine) $("brushSize").value=normalSize;
  syncBrush();
  syncTools();
}
function rotate(mirror) {
  if(tool==="stamp" && stamp) {
    useStamp({...turnStamp(stamp,mirror),life:stamp.life});
  } else if(isAgent()) {
    if(autoHeading) {agentDirection=0;autoHeading=false}
    else if(agentDirection===14) autoHeading=true;
    else agentDirection+=2;
  } else if(isDirectional()) {
    direction=(direction+1)%4;
  }
  syncTools();
}

function updateHistory() {
  $("undo").disabled=limited() || !history.edits.length;
  $("redo").disabled=limited() || !history.future.length;
  $("rewind").disabled=limited() || !history.frames.length;
}
function checkpoint() {
  if(limited())return;
  history.edit();
  updateHistory();
}
function restoreUI() {
  $("sky").checked=Boolean(sim.backdrop);
  $("mission").hidden=isSandbox() && sim.board!=="tideworks" && !landscapes.get(sim.board)?.hints;
  viewport.overlayDirty=true;
  if(viewport.cover!==Boolean(sim.backdrop) && (landscapes.has(scene) || scene==="caverns"))viewport.reset(Boolean(sim.backdrop));
  $("openEdges").checked=sim.openEdgesEnabled;
  syncAutomata(sim);
  viewport.dirty=true;
  updateHistory();
}
function undo(redo) {
  if(limited() || !$("timeline").hidden)return;
  if(history.move(redo)) {
    run(false);
    restoreUI();
    notify(redo?"Redone":"Undone");
  }
}
function rewind() {
  if(limited() || !history.frames.length)return;
  if(!$("timeline").hidden) {finishSeek(false);return}
  hideLivePanels();
  $("automataBtn").disabled=true;
  run(false);
  history.record(true);
  $("timeline").hidden=false;
  $("scrub").max=history.frames.length-1;
  $("scrub").value=$("scrub").max;
  syncTimeline();
  syncTools();
}
function syncTimeline() {
  setText("position","Tick "+sim.tick);
}
function finishSeek(keep) {
  if($("timeline").hidden)return;
  if(!keep) history.seek(history.frames.length-1);
  history.branch();
  $("timeline").hidden=true;
  $("automataBtn").disabled=limited();
  restoreUI();
  syncTools();
}
function clear() {
  if(limited()){startWorld(scene);return}
  finishSeek(false);
  checkpoint();
  sim.clear();
  sim.backdrop=null;
  sim.board=null;
  $("mission").hidden=true;
  $("sky").checked=false;
  viewport.reset();
  history.release(history.frames);
  history.record(true);
  updateHistory();
  viewport.dirty=true;
}
async function updateAutomata(id,place=false) {
  if(limited() || busy || !$("timeline").hidden)return;
  busy=true;
  if(!place) checkpoint();
  try {
    if(id==="golMode") await sim.setGolEnabled(place || checked("golMode"));
    if(id==="caMode") await sim.setCaEnabled(place || checked("caMode"));
    if(id==="caDir") sim.setCaDir(integer("caDir",0,3));
    sim.caInterval=integer("caInterval",1,32);
    sim.golInterval=integer("golRate",1,32);
    sim.caRule=integer("caRule",0,255);
    sim.caPaintId=Number($("caPaintSelect").value);
  } finally {
    busy=false;
    restoreUI();
  }
}

function useStamp(next) {
  if(!next || limited())return;
  stamp=next;
  $("stampW").value=stamp.width;
  $("stampH").value=stamp.height;
  $("stampW").max=sim.width;
  $("stampH").max=sim.height;
  close();
  setTool("stamp");
}
function resizeImage(horizontal) {
  if(!stamp || stamp.cells)return;
  let w=integer("stampW",1,sim.width);
  let h=integer("stampH",1,sim.height);
  if(checked("stampLock")) {
    const scale=Math.min(horizontal?w/stamp.base.width:h/stamp.base.height,sim.width/stamp.base.width,sim.height/stamp.base.height);
    w=Math.max(1,Math.round(stamp.base.width*scale));
    h=Math.max(1,Math.round(stamp.base.height*scale));
  }
  stamp.width=w;stamp.height=h;
  $("stampW").value=w;$("stampH").value=h;
  viewport.overlayDirty=true;
}
function buildTemplates() {
  for (const {name,description,cells} of templates()) {
    const base=preview(cells);
    const button=choice(name,()=>useStamp({base,cells,width:cells.width,height:cells.height}));
    button.title=description;
    const describe=()=>setText("blueprintHint",description);
    button.onpointerenter=describe;
    button.onfocus=describe;
    button.prepend(base);
    $("templates").append(button);
  }
}

function keepStamp() {
  if(!stamp || limited())return;
  const old=prints.findIndex(s=>s.base===stamp.base);
  if(old!==-1) prints.splice(old,1);
  prints.unshift({...stamp});
  let bytes=0;
  for (let i=0;i<prints.length;i++) {
    const {base,cells}=prints[i];
    bytes+=base.width*base.height*(cells?12:4);
    if(i>=8 || (i>0 && bytes>64*1024*1024)) {prints.length=i;break}
  }
  $("kept").hidden=false;
  $("library").replaceChildren();
  for(const saved of prints) {
    const button=choice(saved.width+" × "+saved.height,()=>useStamp({...saved}));
    button.prepend(saved.base);
    $("library").append(button);
  }
  notify("Blueprint kept for this session");
}
async function importImage(file) {
  if(limited() || busy)return;
  busy=true;
  try {
    useStamp(await imageStamp(file,sim));
  } catch {
    notify("Unable to read this image");
  } finally {busy=false}
}
function stampSettings() {
  sim.stampHueStrength=Number($("stampHue").value)/100;
  sim.stampBiasWater=Number($("stampBiasWater").value)/100;
  sim.stampBiasPlant=Number($("stampBiasPlant").value)/100;
  sim.stampBiasStone=Number($("stampBiasStone").value)/100;
  sim.stampDither=Number($("stampDither").value)/100;
  return {addMode:checked("addMode"),edgeStone:checked("edgeStone"),
    allowAgents:checked("allowAgents"),allowCircuits:checked("allowCircuits")};
}

function save() {
  if(limited()||busy)return;
  const url=URL.createObjectURL(saveWorld(sim));
  const link=document.createElement("a");
  link.href=url;
  link.download="SandEngine-"+sim.tick+".sand";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
  close();
}
async function openFile(file) {
  if(busy)return;
  if(file.size>MAX_FILE_SIZE) {close();notify("World file is too large");return}
  try {
    const data=decodeWorld(await file.arrayBuffer(),sim.gl.getParameter(sim.gl.MAX_TEXTURE_SIZE));
    await startWorld("file",data);
  } catch(e) {close();notify(e.message||"Could not open world")}
}

const landscapes = new Map([
  ["falls",{name:"Cinder Falls",sky:eveningSky,build:cinderFalls,material:P.SAND}],
  ["lantern-bay",{name:"Lantern Bay",sky:baySky,build:lanternBay,material:P.FIREWORK,hints:[
    "Click above the bridge to launch a firework. Choose a color below.",
    "The six dispensers on the bridge launch fireworks. Pick Dispenser in Machines, choose an output and turn it with Q.",
    "Try a starburst inside a glass box, or draw with colored crystal to light up the shore.",
  ]}],
  ["aurora-ridge",{name:"Aurora Ridge",sky:auroraSky,build:auroraRidge,material:P.SALT,hints:[
    "Salt the snow or erase the glass dam to release the upper lake.",
    "Choose Cloud in Gases to paint more snow. Heat a cloud to make rain.",
    "Try digging a channel to the lava pocket. Hot lava turns into basalt and flashes water into steam.",
  ]}],
  ["bloom-hollow",{name:"Bloom Hollow",sky:forestSky,build:bloomHollow,material:P.WATER,hints:[
    "Water the soil beneath the mushrooms to grow flowers.",
    "Seeds on mud sprout on their own. Leave room above the stalk for petals. Try planting some in the floating nursery.",
    "Select Firefly in Life and turn down daylight in View to see the fireflies glow.",
  ]}],
]);
const scenes = new Map([
  ...Array.from(landscapes,([id,land])=>[id,land.name]),
  ["blank","Empty sandbox"],
  ["tideworks","Tideworks"],
  ["poster","Original poster"],
]);
let loadedFile;
function resolution(w,h) {
  const val=w+"x"+h;
  if(!Array.from($("resSelect").options).some(o=>o.value===val)) $("resSelect").add(new Option(w+" × "+h,val));
  $("resSelect").value=val;
}
function setupWorlds() {
  for (const [id,name] of [...scenes,...levelList.slice(1).map(l=>[l.id,l.name])]) {
    const b=choice(name,()=>startWorld(id));
    b.dataset.scene=id;
    const entry=levelList.find(l=>l.id===id);
    b.title=(landscapes.get(id)?.hints ?? entry?.hints)?.[0] ?? name;
    $(scenes.has(id)?"sceneList":entry.goal?"challengeList":"levelList").append(b);
  }
  const max=sim.gl.getParameter(sim.gl.MAX_TEXTURE_SIZE);
  for(const w of [256,384,512,768,1024,1280,1536,1792,2048,2560,3072,3840,4096,5120,6144,7680]) {
    if(w<=max) resolution(w,Math.round(w*9/16));
  }
  resolution(768,432);
  $("terrainSeed").value=clamp(parseInt(query.get("seed")??"",10)||4207,1,999999);
  const match=/^(\d+)[x×](\d+)$/i.exec(query.get("res")??"");
  if(match) {
    const w=Number(match[1]),h=Number(match[2]);
    if(w>=3 && h>=3 && w<=max && h<=max && w*h<=MAX_CELLS) resolution(w,h);
  }
}

async function startWorld(id,file=null) {
  if (busy)return;
  busy=true;
  close();
  finishSeek(false);
  viewport.cancel();
  hideLivePanels();
  const next=levelList.find(l=>l.id===id)??sandbox;
  const landscape=landscapes.get(id);
  try {
    let image;
    if(id==="poster"||id==="image") {
      const url=id==="poster"?"./assets/poster.jpg":query.get("img")||query.get("image");
      const res=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"});
      if(!res.ok) throw Error("Could not load image");
      image=await res.blob();
    }
    history.reset();
    level=next;
    scene=id;
    sim.board=id;
    sky=null;
    loadedFile=id==="file"?file??loadedFile:null;
    if(id==="file") {
      await loadWorld(sim,loadedFile);
    } else {
      sim.golEnabled=sim.caEnabled=false;
      sim.ambientTemp=128;
      sim.seed=id==="caverns"?integer("terrainSeed",1,999999):(level.seed || 43719)>>>0;
      sim.openEdgesEnabled=id==="poster" || id==="image";
      sim.wallsEnabled=!sim.openEdgesEnabled;
      const [width,height]=$("resSelect").value.split("x").map(Number);
      let size={width,height};
      if(limited()) size=level.size;
      else if(landscape || id==="caverns") size={width:768,height:432};
      else if(id==="tideworks") size={width:176,height:99};
      if(size.width!==sim.width || size.height!==sim.height)sim.setWorldSize(size.width,size.height);
      else sim.clear();
      if(landscape) putCells(sim,landscape.build());
      else if(id==="caverns") {
        sky=eveningSky();
        putCells(sim,caverns(sim.seed,sky));
      }
      else if(id==="tideworks") putCells(sim,tideworks(),0,0,false,true);
      else if(limited()) putCells(sim,level.build(),0,0,false,true);
      else if(image) {
        const art=await imageStamp(image,sim,true);
        if(id==="poster") {art.width=sim.width;art.height=sim.height}
        placeStamp(sim,art,{x:sim.width>>1,y:sim.height>>1},{...stampSettings(),addMode:false});
      }
    }
    const name=id==="caverns"?"Caverns "+sim.seed:scenes.get(id)??(id==="file"?"Loaded world":id==="image"?"Image sandbox":level.name);
    setText("worldName",name);
    for(const b of document.querySelectorAll("[data-scene]")) press(b,b.dataset.scene===scene);
    document.body.classList.toggle("level",limited());
    for(const el of ["blueprintsBtn","tool-stamp","tool-copy","tool-fill","tool-heat","newCopy","newImage","saveBlueprint","resSelect",
      "automataBtn","openAutomata","caMode","golMode","caRule","caInterval","caPaintSelect","caDir","golRate","placeSeed","openEdges","save","saveFile"]) {
      $(el).disabled=limited();
    }
    if(!limited()) resolution(sim.width,sim.height);
    budget=level.budget;
    complete=false;
    goalStable=0;
    lastGoal=-Infinity;
    if(id==="file" && landscapes.has(loadedFile.display.landscape)) sim.board=loadedFile.display.landscape;
    const scenery=landscapes.get(sim.board);
    if(scenery) sky=scenery.sky();
    const hints = id==="tideworks" ? [
      "A liquid sensor controls the pumps. Trace the red signal, then follow the steam to the condenser.",
      "The spring at the top feeds both float switches. Each drives a pump through a pair of repeaters.",
      "The lower tank boils the water. A pressure sensor in the riser and level lamps on the right tell you what happens next.",
      "Try cutting the red wire or using the temperature view. Everything here is editable.",
    ] : scenery?.hints ?? level.hints;
    setText("levelHint",hints[0]??"");
    $("instructions").replaceChildren(...hints.map(text=>{
      const p=document.createElement("p");p.textContent=text;return p;
    }));
    $("levelHint").title=hints.join(" ");
    mission();
    $("clearBtn").innerHTML=icon(limited()?"reset":"trash")+"<span>"+(limited()?"Restart":"Clear")+"</span>";
    $("clearBtn").title=limited()?"Restart (C)":"Clear (C)";
    $("clearBtn").setAttribute("aria-label",$("clearBtn").title);
    $("addMode").checked=false;
    $("singlePaint").checked=false;
    $("filter").value=-1;
    normalSize=level.brush;
    $("brushSize").value=normalSize;
    $("sky").checked=Boolean(landscape) || id==="caverns" || (id==="file" && loadedFile.display.sky);
    if (id==="file") {
      if (loadedFile.display.caverns) {
        sim.board="caverns";
        sky=eveningSky();
        caverns(sim.seed,sky);
      }
      $("lit").checked=loadedFile.display.lit;
      $("day").value=loadedFile.display.day;
      $("reliefMode").value=loadedFile.display.relief;
    }
    palette.limit(level.allowedPaintIds);
    direction=1;
    setTool("paint");
    selectMaterial(id==="tideworks"?P.CIRCUIT_WIRE:landscape?.material ?? level.material);
    syncBrush();
    setView("material");
    updateView();
    viewport.reset(checked("sky")||id==="poster");
    history.reset();
    if(isSandbox()) history.record(true);
    restoreUI();
    speed.reset();
    run(id!=="file"&&id!=="poster"&&id!=="image"&&!query.has("paused"));
    $("hintStatus").hidden=true;
    if(!history.maxEdits&&isSandbox()) notify("Undo and rewind unavailable at this size");
  } catch(e) {
    if(id==="image") {
      busy=false;
      await startWorld("blank");
    }
    report(e);
  } finally {busy=false}
}

function mission() {
  const goal=level.goal;
  setText("goalStatus",complete?"Complete!":goal?budget+" cells left":"");
}
function checkGoal() {
  const goal=level.goal;
  if(!goal || complete || sim.tick===lastGoal || sim.tick-lastGoal<6)return;
  lastGoal=sim.tick;
  goalStable=sim.readCell(goal.x,goal.y).id===goal.wantId?goalStable+1:0;
  if(goalStable>=goal.stableChecks) {
    complete=true;
    run(false);
    mission();
  }
}

function brush(from,to) {
  let heading=agentDirection;
  if(autoHeading && (to.x!==from.x || to.y!==from.y)) {
    heading=(Math.round(Math.atan2(to.x-from.x,to.y-from.y)*8/Math.PI)+16)%16;
    agentDirection=heading;
  }
  const cell=brushCell(material,isAgent()?heading:direction,Number($("agentPaintSelect").value),checked("agentDrill"));
  if(material===P.CIRCUIT_CLOCK_E) {
    const code=Number($("clockPeriod").value);
    cell.data|=code<<4;
    if(code) cell.flags=(cell.flags&192)|((1<<code)-1);
  }
  if(material===P.DRAIN) {
    cell.data=Number($("drainFilter").value);
    cell.flags=integer("sourceInterval",1,120);
  }
  if(material===P.DISPENSER) {
    cell.data=Number($("outputMaterial").value);
    cell.flags|=(integer("dispenseRate",1,64)-1)<<2;
  }
  if(material===P.CLOUD) cell.initialTemp=Number($("cloudType").value);
  if(isBurst()) cell.flags=Number($("starColor").value)<<5;
  if(material===P.CRYSTAL) cell.flags=Number($("starColor").value);
  if(material===P.SPRING || material===P.VENT) cell.data=integer("sourceInterval",1,120);
  return cell;
}
function paint(mode,from,to) {
  const erasing=mode==="erase";
  const cell=erasing?brushCell(P.EMPTY,0,0,false):brush(from,to);
  const opts={shape:1,filter:filter(),addMode:checked("addMode")};
  const centers=[from.x,from.y,to.x,to.y];
  if(budget!==null && !erasing) opts.maxChanges=budget;
  let r=radius();
  if(mode==="rect") {opts.shape=2;r=0}
  if(mode==="circle") {
    opts.shape=0;
    centers.length=2;
    r=Math.round(Math.hypot(to.x-from.x,to.y-from.y));
  }
  if(mode==="heat") {
    const dx=to.x-from.x,dy=to.y-from.y;
    const k=110/Math.max(1,Math.hypot(dx,dy));
    opts.force=force==="heat"?[20,0,0,0]:force==="cool"?[-20,0,0,0]:force==="burst"?[0,176,0,0]:
      [0,0,Math.round(k*dx),dx||dy?Math.round(k*dy):70];
  }
  const result=sim.paintCircles(centers,cell,r,opts);
  if(!result.applied)notify("Not enough cells left");
  else if(budget!==null && !erasing) {budget-=result.changedCells;mission()}
  viewport.dirty=true;
}

const controls = {
  blocked: pausing,
  tool:()=>tool,
  resizeBrush:changeBrush,
  continuous:()=>speed.running && !checked("singlePaint") && budget===null && !isAgent() && !isDirectional() && !isBurst(),
  begin(mode,point) {
    if(mode==="pick") {
      const id=sim.readCell(point.x,point.y).id;
      selectMaterial(id);
      return;
    }
    if(["inspect","copy","rect","line","circle"].includes(mode))return;
    checkpoint();
    if(mode==="seed") {
      $("hintStatus").hidden=true;
      sim.setCaSeed(point.x,point.y);
      if(!sim.caEnabled) updateAutomata("caMode",true).catch(report);
      setTool("paint");
    } else if(mode==="fill") {
      flood(sim,point.x,point.y,brush(point,point),filter(),checked("addMode"));
    } else if(mode==="stamp" && stamp) {
      placeStamp(sim,stamp,point,stampSettings());
      if(stamp.life) {
        $("hintStatus").hidden=true;
        if(!sim.golEnabled) updateAutomata("golMode",true).catch(report);
        setTool("paint");
      }
    } else paint(mode,point,point);
    viewport.dirty=true;
  },
  stroke(mode,from,to) {paint(mode,from,to)},
  end(mode,from,to) {
    if(mode==="copy") useStamp(copy(sim,from,to));
    if(["line","circle","rect"].includes(mode)) {
      checkpoint();
      paint(mode,from,to);
    }
  },
};

const arrows=new Set();
function keyDown(e) {
  if(busy || activeDialog())return;
  if(e.key==="Escape" && (!$("automata").hidden || !$("mixer").hidden)) {
    e.preventDefault();
    hideLivePanels();
    sim.canvas.focus({preventScroll:true});
    return;
  }
  const key=e.key.toLowerCase();
  const mod=e.metaKey || e.ctrlKey;
  // Keep panel shortcuts available after dragging a slider.
  if (!mod && !e.altKey && !e.repeat && !e.target.matches?.("textarea,select,input[type=search]")) {
    if(key==="g") {toggleLivePanel("automata");return}
    if(key==="m") {$("sound").click();return}
  }
  if(e.target.matches?.("input,select,textarea"))return;
  if(mod) {
    if(key==="s"){e.preventDefault();save()}
    if(key==="z"||key==="y"){e.preventDefault();undo(e.shiftKey||key==="y")}
    return;
  }
  if(e.key.startsWith("Arrow")) {
    e.preventDefault();
    arrows.add(e.key);
    return;
  }
  if(e.repeat && !["[","]","."].includes(key)) return;

  if(e.code==="Space"){e.preventDefault();run(!speed.running)}
  else if(key==="escape") {
    if(!$("timeline").hidden)finishSeek(false);
    else if(document.body.classList.contains("focus"))toggleFocus();
    else {viewport.cancel();setTool("paint")}
  }
  else if(key==="[")changeBrush(-1);
  else if(key==="]")changeBrush(1);
  else if(key===".")step();
  else if(key==="c")clear();
  else if(key==="a"){$("addMode").checked=!checked("addMode");notify(checked("addMode")?"Add mode on":"Add mode off")}
  else if(key==="t")setView(views[(views.indexOf(sim.viewMode)+1)%views.length]);
  else if(key==="q")rotate(false);
  else if(key==="x")setTool("copy");
  else if(key==="d")setTool("paint");
  else if(key==="f")toggleFullscreen().catch(report);
  else if(key==="h")toggleFocus();
  else if(key==="?")open("help");
  else if(key==="/"){e.preventDefault();open("picker")}
  else if(key in shortcuts)selectMaterial(shortcuts[key]);
}
function toggleFocus() {
  hideLivePanels();
  close();
  $("exitFocus").hidden=!document.body.classList.toggle("focus");
}
async function toggleFullscreen() {
  if(document.fullscreenElement) await document.exitFullscreen();
  else if(document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
  else toggleFocus();
}

let lastProbe=0,lastStats=0,lastFrame=0;
function inspect(now) {
  if(tool!=="inspect" && !probe.fence)return;
  const point=viewport.cursor;
  const sample=tool==="inspect" || probe.fence?probe.poll():null;
  const active=tool==="inspect" && point && !pausing();
  if ($("readout").hidden===Boolean(active)) $("readout").hidden=!active;
  if(!active)return;
  if(sample) {
    const {x,y,id,temp,energy,pressure,data,flags,vx,vy}=sample;
    const info=[
      materials[id].name+" · "+x+", "+y,
      "Temperature "+temp+" / 255",
      "Energy "+energy+" · Pressure "+pressure,
      "Flow "+vx+", "+vy,
      (id===P.WIRE?"Charge":id>=P.CIRCUIT_WIRE && id<=P.PUMP?"Signal":"Data")+" "+(id===P.CIRCUIT_CLOCK_E?data&15:data)+" · Flags "+flags,
    ];
    $("readout").replaceChildren(...info.map((line,i)=>{
      const el=document.createElement(i===0?"strong":"span");
      el.textContent=line;
      return el;
    }));
  }
  const key=point.x+","+point.y+","+sim.tick;
  if(!probe.fence && now-lastProbe>90 && (key!==probe.last || viewport.drag)) {
    probe.request(point.x,point.y);
    probe.last=key;
    lastProbe=now;
  }
}

function frame(now) {
  try {
    const dt=Math.min(.05,(now-lastFrame)/1000);
    lastFrame=now;
    const stopped=pausing()||document.hidden;
    if(stopped)speed.previous=0;
    if(!stopped && arrows.size) {
      const k=dt*viewport.h*.72;
      viewport.pan(k*(Number(arrows.has("ArrowLeft"))-Number(arrows.has("ArrowRight"))),
        k*(Number(arrows.has("ArrowUp"))-Number(arrows.has("ArrowDown"))));
    }
    const steps=stopped?0:speed.advance(now);
    if(!stopped)viewport.stroke(steps>0);
    for(let i=0;i<steps;i++) sim.step();
    if(steps>0 && !sim.pristine && isSandbox() && !viewport.drag && history.record()) updateHistory();
    if(!stopped && limited()) checkGoal();
    if((steps && !sim.pristine) || viewport.dirty) {
      sim.render();
      viewport.dirty=false;
    }
    if(viewport.overlayDirty)viewport.draw({tool,radius:radius(),stamp,grid:checked("grid"),goal:level.goal});
    inspect(now);
    if(sound) sound.update(now,speed.running && !stopped && !sim.pristine);
    if(now-lastStats>350 || lastStats===0) {
      const live=speed.running && !stopped;
      const size=sim.width+" × "+sim.height;
      const fps=Math.round(speed.fps)+" FPS";
      const sps=Math.round(speed.sps)+" SPS";
      setText("status",live?(viewport.w<540?fps:fps+"  ·  "+sps):"Paused  ·  "+sim.tick);
      setText("statsInfo",size+" · Tick "+sim.tick+" · "+history.frames.length+" rewind frames");
      lastStats=now;
    }
    requestAnimationFrame(frame);
  } catch(error) {fatal(error)}
}

async function boot() {
  // Paint the initial UI before linking the GPU programs.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  sim=createEngine($("canvas"),768,432);
  history=new History(sim);
  probe=new Probe(sim);
  viewport=new Viewport(sim,controls);
  setupChrome();
  setupWorlds();
  setSpeed("sps",60);
  const world=query.get("world");
  const initial=world==="caverns"||scenes.has(world)||levelList.some(l=>l.id===world && l.id!==LEVEL_ID.SANDBOX)
    ?world:query.has("img")||query.has("image")?"image":query.has("res")||world===LEVEL_ID.SANDBOX?"blank":"falls";
  await startWorld(initial);
  $("loadingOverlay").hidden=true;
  requestAnimationFrame(frame);
}
boot().catch(fatal);
