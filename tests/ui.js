// Run in a separate page so the user's active world is never touched.
const frame = document.querySelector("iframe");
const result = document.querySelector("pre");
const log = text => result.append(text+"\n");
const wait = () => new Promise(r=>requestAnimationFrame(r));
async function until(condition) {
  const start=performance.now();
  while(!condition()) {
    if(performance.now()-start>15000) throw Error("Timeout waiting for "+condition);
    await wait();
  }
}
function check(test,context) {
  if (!test) throw Error(context);
}
async function test() {
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  const get = id => doc.getElementById(id);
  const button = id => get(id).click();
  const key = key => doc.body.dispatchEvent(new win.KeyboardEvent("keydown",{key,bubbles:true,code:key===" "?"Space":"Key"+key.toUpperCase()}));
  const select = (id,value) => {
    get(id).value=value;
    get(id).dispatchEvent(new Event("change"));
  };
  const changeScene = async id => {
    button("worldBtn");
    const option=doc.querySelector('[data-scene="'+id+'"]');
    option.click();
    await until(()=>get("worldName").textContent===option.textContent);
    await wait();
  };
  const noError = () => check(get("fatalOverlay").hidden,get("fatalMessage").textContent);
  const errors=[];
  win.addEventListener("error",e=>errors.push(e.message));
  win.addEventListener("unhandledrejection",e=>errors.push(e.reason));
  await until(()=>get("loadingOverlay").hidden);
  noError();
  log("✓ Browser startup");

  for (const [w,h] of [[320,568],[390,844],[480,720],[667,375],[768,1024],[844,390],[900,630],[1024,768],[1152,720],[1280,720],[1440,900],[1920,1080]]) {
    frame.width=w;frame.height=h;
    await wait();await wait();
    const root=doc.documentElement;
    check(root.scrollWidth===w && root.scrollHeight===h,"Viewport overflow "+w+" × "+h+" → "+root.scrollWidth+" × "+root.scrollHeight);
    const nodes=Array.from(doc.querySelectorAll("header button, #brushControl button, .zoom button, .view button, #particleMoreBtn"));
    const rects=nodes.map(n=>n.getBoundingClientRect());
    for (const [buttonId,panel] of [["automataBtn","automata"],["soundBtn","mixer"]]) {
      button(buttonId);
      const box=get(panel).getBoundingClientRect();
      check(box.x>=0 && box.right<=w && box.bottom<=h && box.height>0,"Panel clipped at "+w);
      check(get(panel).scrollWidth===get(panel).clientWidth,"Panel too wide at "+w);
      button(buttonId);
    }
    rects.forEach((r,i)=>{
      if(!r.width)return;
      check(r.left>=0 && r.right<=w+1,"Clipped "+nodes[i].id+" at "+w);
      for(let j=i+1;j<rects.length;j++) {
        const q=rects[j];
        if(!q.width)continue;
        check(r.left>=q.right-1 || r.right<=q.left+1 || r.top>=q.bottom-1 || r.bottom<=q.top+1,
          "Overlap "+nodes[i].id+" "+nodes[j].id+" at "+w);
      }
    });
  }
  log("✓ 12 viewport sizes from 320 to 1920 px");
  frame.width=1280;frame.height=720;
  await wait();
  button("particleMoreBtn");
  check(get("picker").open,"Picker did not open");
  get("particleSearch").value="pressure sensor";
  get("particleSearch").dispatchEvent(new Event("input"));
  const found=get("particleGrid").querySelectorAll("button");
  check(found.length===1,"Search");
  found[0].click();
  check(get("brushSize").value==="1" && !get("materialOptions").hidden,"Sensor tools");
  key("k");
  check(!get("clockWrap").hidden,"Clock control");
  select("clockPeriod","5");
  key("q");
  check(get("turn").textContent==="South","Clock rotation");
  key("1");
  check(get("brushSize").value==="6","Brush restoration");
  log("✓ Search, device direction, and brush restoration");
  button("tool-stamp");
  check(get("templates").childElementCount===6,"Template library");
  get("templates").firstChild.click();
  button("rotate");
  button("mirror");
  button("saveBlueprint");
  check(get("library").childElementCount===1,"Keep stamp");
  key("d");
  log("✓ Blueprint selection, transforms, and session library");
  key("g");
  check(!get("automata").hidden && !doc.querySelector("dialog[open]"),"Automata shortcut");
  check(get("patterns").children.length===3,"Life patterns unavailable");
  select("golRate","8");
  check(get("golRate").nextElementSibling.textContent==="Every 8 ticks","Life speed feedback");
  button("golMode");
  await until(()=>get("automataName").textContent==="Life");
  button("golMode");
  await until(()=>get("automataName").textContent==="Automata");
  get("rules").querySelector('[data-rule="90"]').click();
  check(get("caRule").value==="90","Rule preset");
  get("caMode").click();
  await until(()=>get("automataName").textContent==="Rule 90");
  key("Escape");
  check(get("automata").hidden,"Close automata");
  button("soundBtn");
  const water=get("waterLevel");
  water.value=18;
  water.dispatchEvent(new Event("input"));
  check(water.nextElementSibling.textContent==="18%","Mixer feedback");
  button("resetMix");
  check(water.value===water.defaultValue && !get("sound").checked,"Reset enabled sound");
  button("soundBtn");
  log("✓ Live automata panel, intervals, rule presets, mixer levels and reset");
  button("stepBtn");
  await wait();
  button("undo");
  check(!get("caMode").checked,"Undo automaton");
  button("redo");
  check(get("caMode").checked,"Redo automaton");
  button("stepBtn");
  await wait();
  button("rewind");
  check(!get("timeline").hidden,"Timeline not enabled");
  get("scrub").value=0;
  get("scrub").dispatchEvent(new Event("input"));
  button("resume");
  await wait();
  check(get("timeline").hidden && get("playPauseBtn").title.includes("Pause"),"Resume");
  log("✓ Automata, undo, redo, scrub, and resume");
  const levels=["circuit-lab","circuit-forge","circuit-counter","steam-elevator","first-bloom","icebreaker","fireline","waxworks"];
  for (const id of [...levels,"tideworks","poster","falls","lantern-bay","aurora-ridge","bloom-hollow","blank"]) {
    await changeScene(id);
    button("stepBtn");
    await wait();
    check(!get("caMode").checked,"Emitter carried into "+id);
    check(get("automataBtn").disabled===levels.includes(id),"Level controls "+id);
    if(id==="lantern-bay") check(!get("colorWrap").hidden && get("brushSize").value==="1","Firework brush");
    noError();
  }
  log("✓ World switching and stepping including poster conversion");
  button("settingsBtn");
  select("resSelect","512x288");
  await wait();
  button("stepBtn");
  await until(()=>get("statsInfo").textContent.includes("512 × 288"));
  for(const mode of ["temperature","wind","pressure","material"]) {
    key("t");
    await wait();
    check(get("viewName").textContent.toLowerCase()===mode,"View "+mode);
    noError();
  }
  log("✓ Resize and four view modes");

  // Exercise real input handling with in-memory files. No actual download,
  // clipboard access, or filesystem permission is necessary.
  const { createEngine } = await import("../src/engine.js");
  const { saveWorld, putCells } = await import("../src/world.js");
  const { tideworks } = await import("../src/scenes.js");
  const engine=createEngine(document.createElement("canvas"),176,99);
  putCells(engine,tideworks());
  engine.lit=true;
  engine.daylight=.25;
  function drop(file) {
    const data=new win.DataTransfer();
    data.items.add(file);
    win.dispatchEvent(new win.DragEvent("drop",{dataTransfer:data}));
  }
  drop(new win.File([saveWorld(engine)],"example.sand"));
  await until(()=>get("worldName").textContent==="Loaded world");
  check(get("resSelect").value==="176x99" && get("day").value==="25","File metadata");
  check(get("playPauseBtn").title.includes("Play"),"Loaded world must start paused");
  engine.board="lantern-bay";
  engine.backdrop=document.createElement("canvas");
  drop(new win.File([saveWorld(engine)],"bay.sand"));
  await until(()=>get("levelHint").textContent.includes("firework"));
  check(get("sky").checked && !get("mission").hidden,"Saved landscape did not return");
  drop(new win.File(["partial"],"broken.sand"));
  await until(()=>get("hintStatus").textContent.includes("Invalid"));
  check(get("worldName").textContent==="Loaded world","Invalid file replaced world");
  const img=document.createElement("canvas");
  img.width=32;img.height=16;
  const ctx=img.getContext("2d");
  ctx.fillStyle="#caa86c";ctx.fillRect(0,0,32,16);
  const png=await new Promise(r=>img.toBlob(r));
  drop(new win.File([png],"pixels.png",{type:"image/png"}));
  await until(()=>!get("stampOptions").hidden && !get("stampMapBtn").hidden);
  button("stampMapBtn");
  select("stampW","64");
  check(get("stampH").value==="32","Stamp aspect ratio");
  get("mapping").close();
  noError();
  log("✓ World import, rejected truncated save, image drop, and stamp sizing");
  check(errors.length===0,errors.join("\n"));
  document.title="PASS";
  log("Done");
}
window.addEventListener("load",()=>test().catch(error=>{
  document.title="FAIL";
  log(error.stack);
}));
