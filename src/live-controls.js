import { grid } from "./cells.js";
import { Particle } from "./particles.js";
import { icon } from "./icons.js";

const $ = id => document.getElementById(id);
const panels = { automata: "automataBtn", mixer: "soundBtn" };

export function hideLivePanels() {
  for (const [name,button] of Object.entries(panels)) {
    $(name).hidden=true;
    $(button).setAttribute("aria-expanded","false");
  }
}

export function toggleLivePanel(name) {
  const button=$(panels[name]);
  if (button.disabled) return;
  const wasHidden=$(name).hidden;
  hideLivePanels();
  if (wasHidden) {
    $(name).hidden=false;
    button.setAttribute("aria-expanded","true");
  }
  button.focus({preventScroll:true});
}

function intervalLabel(range) {
  const label=range.value==="1" ? "Every tick" : "Every "+range.value+" ticks";
  range.nextElementSibling.textContent=label;
  range.setAttribute("aria-valuetext",label);
}

export function syncAutomata(sim) {
  $("caMode").checked=sim.caEnabled;
  $("golMode").checked=sim.golEnabled;
  $("caRule").value=sim.caRule;
  $("caDir").value=sim.caDir;
  $("caPaintSelect").value=sim.caPaintId;
  $("caInterval").value=sim.caInterval;
  $("golRate").value=sim.golInterval;
  for (const range of [$("caInterval"),$("golRate")]) intervalLabel(range);
  for (const button of $("rules").children) {
    button.setAttribute("aria-pressed",String(Number(button.dataset.rule)===sim.caRule));
  }
  const active=[];
  if (sim.golEnabled) active.push("Life");
  if (sim.caEnabled) active.push("Rule "+sim.caRule);
  $("automataBtn").classList.toggle("active",active.length>0);
  $("automataName").textContent=active.join(" + ") || "Automata";
}

// Use stationary cells so a Life seed is stable between generations.
const patterns = {
  Glider: [".#.","..#","###"],
  Blinker: ["...","###","..."],
  Pulsar: [
    "..###...###..",".............","#....#.#....#","#....#.#....#",
    "#....#.#....#","..###...###..",".............","..###...###..",
    "#....#.#....#","#....#.#....#","#....#.#....#",".............","..###...###..",
  ],
};
export function lifePattern(name) {
  const rows=patterns[name];
  const {cells,dot}=grid(rows[0].length,rows.length);
  rows.forEach((row,y)=>{
    for(let x=0;x<row.length;x++) if(row[x]==="#") dot(Particle.CRYSTAL,x,rows.length-1-y);
  });
  return cells;
}

export function initLiveControls({pickPattern,updateRule,updateMix}) {
  for (const [name,button] of Object.entries(panels)) {
    $(button).onclick=()=>toggleLivePanel(name);
    $(name).querySelector(".liveTitle button").onclick=()=>toggleLivePanel(name);
  }
  for (const name of Object.keys(patterns)) {
    const cells=lifePattern(name);
    const base=document.createElement("canvas");
    base.width=cells.width;
    base.height=cells.height;
    const ctx=base.getContext("2d");
    ctx.fillStyle="#ffd16a";
    for(let y=0;y<cells.height;y++) {
      for(let x=0;x<cells.width;x++) {
        if(cells.state[4*(x+y*cells.width)]) ctx.fillRect(x,cells.height-y-1,1,1);
      }
    }
    const btn=document.createElement("button");
    btn.append(base,name);
    btn.onclick=()=>{
      // A kept stamp may move its canvas into the blueprint library.
      const image=base.cloneNode();
      image.getContext("2d").drawImage(base,0,0);
      pickPattern({base:image,cells,width:cells.width,height:cells.height,life:true});
    };
    $("patterns").append(btn);
  }
  for (const range of [$("caInterval"),$("golRate")]) range.oninput=()=>intervalLabel(range);
  for (const button of $("rules").children) {
    button.onclick=()=>{
      if ($("caRule").value===button.dataset.rule) return;
      $("caRule").value=button.dataset.rule;
      updateRule();
    };
  }

  const levels=Array.from($("mixer").querySelectorAll("input[type=range]"));
  const sync=()=>{
    for (const range of levels) {
      range.nextElementSibling.textContent=range.value+"%";
      range.setAttribute("aria-valuetext",range.value+"%");
    }
    const [volume,...channels]=levels.map(el=>Number(el.value)/100);
    updateMix({volume,channels});
    syncSpeaker();
  };
  for (const range of levels) range.oninput=sync;
  $("resetMix").onclick=()=>{
    for (const range of levels) range.value=range.defaultValue;
    sync();
  };
  sync();
}

export function syncSpeaker() {
  const on=$("sound").checked && Number($("volume").value)>0;
  $("soundBtn").innerHTML=icon(on?"speaker":"mute");
  $("soundBtn").classList.toggle("active",on);
  $("soundBtn").setAttribute("aria-label","Sound mixer, "+(on?"on":"muted"));
}
