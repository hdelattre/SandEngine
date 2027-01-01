import { Particle as P } from "./particles.js";
import { materials } from "./engine.js";
import { icon } from "./icons.js";

const groups = {
  Favorites: [P.SAND,P.WATER,P.STONE,P.WOOD,P.PLANT,P.FIRE,P.OIL,P.LAVA,P.ICE,P.ACID,P.SMOKE,P.SPARK],
  Powders: [P.SAND,P.DIRT,P.SALT,P.SNOW,P.SEED,P.GRAVEL,P.POWDER],
  Liquids: [P.WATER,P.OIL,P.LAVA,P.ACID,P.BRINE,P.MUD,P.MELTED_WAX],
  Solids: [P.STONE,P.WOOD,P.GLASS,P.ICE,P.BASALT,P.CRYSTAL,P.MOSS,P.WAX,P.FUSE],
  Gases: [P.STEAM,P.SMOKE,P.CLOUD,P.EMPTY],
  Energy: [P.FIRE,P.SPARK,P.FUSE,P.FIREWORK,P.STAR,P.BATTERY,P.WIRE,P.HEATER,P.COOLER],
  Life: [P.SEED,P.STEM,P.BLOOM,P.FIREFLY,P.PLANT,P.MOSS,P.BOT,P.GLIDER],
  Machines: [P.DISPENSER,P.FAN,P.PUMP,P.SPRING,P.DRAIN,P.VENT,P.THERMOSTAT,P.PRESSURE_SENSOR,P.WATER_SENSOR],
  Circuits: [P.CIRCUIT_WIRE,P.CIRCUIT_POWER,P.CIRCUIT_LAMP,P.CIRCUIT_NOT,P.RELAY,P.CIRCUIT_CLOCK_E,P.CIRCUIT_TOGGLE_E],
};

export const shortcuts = {
  1:P.SAND,2:P.WATER,3:P.STONE,4:P.DIRT,5:P.MUD,6:P.OIL,7:P.PLANT,8:P.FIRE,9:P.SMOKE,0:P.STEAM,
  "-":P.LAVA,"=":P.ACID,i:P.ICE,s:P.SALT,b:P.BRINE,w:P.WIRE,e:P.SPARK,v:P.BATTERY,r:P.CIRCUIT_WIRE,
  p:P.CIRCUIT_POWER,l:P.CIRCUIT_LAMP,n:P.CIRCUIT_NOT,k:P.CIRCUIT_CLOCK_E,y:P.CIRCUIT_TOGGLE_E,
};

export const info = {
  [P.EMPTY]:"Clears material under the brush. You can also right-drag.",
  [P.SAND]:"Piles up, sinks through liquids and fuses into glass under intense heat.",
  [P.DIRT]:"Soil feeds roots and turns into mud on contact with water.",
  [P.GRAVEL]:"Heavy grains, also produced by fracturing glass.",
  [P.WATER]:"Freezes, boils and nourishes plants. Use Heat or Cool to change its phase.",
  [P.WOOD]:"A solid, flammable building material.",
  [P.MOSS]:"A fixed layer of flammable greenery.",
  [P.GLASS]:"Transparent barrier. A strong pressure difference turns it into gravel.",
  [P.BASALT]:"Dark rock with lower thermal conductivity than stone.",
  [P.STONE]:"Immovable wall that conducts heat and blocks air.",
  [P.STEAM]:"Rises, builds pressure and condenses as it loses energy.",
  [P.BRINE]:"Stays liquid in the cold. Boil it in an open pan to recover salt and steam.",
  [P.SALT]:"Dissolves in water, thaws snow and ice into brine, and stresses plants.",
  [P.SMOKE]:"Rises, drifts in the wind and fades away.",
  [P.OIL]:"Floats on water and catches fire easily.",
  [P.FIRE]:"Ignites fuel and releases hot air. Water quenches it.",
  [P.SPARK]:"A brief pulse that charges metal wire.",
  [P.LAVA]:"Ignites fuel and slowly cools into stone. Water quenches hot lava into basalt and steam.",
  [P.POWDER]:"Fire, sparks or heat trigger a burst of pressure.",
  [P.CRYSTAL]:"Choose a color to cast light without adding heat.",
  [P.PLANT]:"Branches in search of light, water and soil.",
  [P.MUD]:"Wet soil that dries back into dirt with heat.",
  [P.ICE]:"Absorbs heat before it melts into water.",
  [P.ACID]:"Dissolves dirt, mud and plants. Loses strength over time.",
  [P.WIRE]:"Conducts battery charge, produces sparks and heats water.",
  [P.BATTERY]:"Supplies adjacent wires and circuits.",
  [P.BOT]:"Moves around obstacles and paints a trail. Optional drill mode cuts through solids.",
  [P.GLIDER]:"Travels in a straight line, leaving a trail of your chosen material.",
  [P.CIRCUIT_WIRE]:"Carries a signal up to 15 cells. A repeater restores its range.",
  [P.CIRCUIT_POWER]:"A constant 15-unit signal. Erase to turn off.",
  [P.CIRCUIT_LAMP]:"Lights up when powered and heats nearby water or ice.",
  [P.CIRCUIT_NOT]:"Outputs power if the rear input is off. Rotate with Q.",
  [P.CIRCUIT_TOGGLE_E]:"Flips its output on each rising edge at the rear input.",
  [P.CIRCUIT_CLOCK_E]:"A square wave with a selectable period. Rotate the output with Q.",
  [P.RELAY]:"A one-way signal booster. Reads behind and outputs ahead.",
  [P.FAN]:"Attach a power source to blow air in the selected direction.",
  [P.PUMP]:"Power from either side to move fluid from the rear to empty space in front.",
  [P.THERMOSTAT]:"Sends power forward when the cell behind reaches 165 heat units.",
  [P.PRESSURE_SENSOR]:"Sends power forward when pressure behind it reaches 38.",
  [P.WATER_SENSOR]:"Sends power forward while a liquid touches the rear.",
  [P.HEATER]:"Power with a circuit or battery to heat adjacent cells.",
  [P.COOLER]:"Power with a circuit or battery to cool adjacent cells.",
  [P.DRAIN]:"Removes a chosen fluid, or all fluids, at a set interval.",
  [P.SPRING]:"Continuously releases water in the selected direction.",
  [P.VENT]:"A permanent heat source that emits lava.",
  [P.SNOW]:"Drifts down and floats on water. Try a fan, salt or heat.",
  [P.CLOUD]:"Paint a rain or snow cloud. Heat or cool it to change what falls.",
  [P.SEED]:"Water a seed on dirt, sand or moss. A seed on mud can sprout right away.",
  [P.STEM]:"Grows a stalk with leaves and a flower. Leave space overhead.",
  [P.BLOOM]:"Colorful petals grow at the tips of sprouts. They glow gently in the dark.",
  [P.FIREFLY]:"Wanders through open air and pulses with golden light. Try lowering daylight.",
  [P.FUSE]:"Light one end with fire, a spark or a powered wire. Each link burns for five ticks.",
  [P.FIREWORK]:"Flies up and bursts into colored stars. Water snuffs it out.",
  [P.STAR]:"Set off an instant burst of light. Solid walls stop the rays.",
  [P.DISPENSER]:"Choose a material and interval. Rotate with Q to direct the stream.",
  [P.WAX]:"A solid seal. Heat it until it melts, then let it cool to set it again.",
  [P.MELTED_WAX]:"Floats, burns and hardens as it cools. Try pouring it into water.",
};

const keyNames = Object.fromEntries(Object.entries(shortcuts).map(([key,id])=>[id,key.toUpperCase()]));

// Sixteen-pixel illustrations. The same glyphs are used in the tray and
// searchable library, regardless of screen density or system emoji fonts.
const sprites = new Map();
function sprite(id) {
  if (!sprites.has(id)) {
    const canvas = document.createElement("canvas");
    canvas.width=canvas.height=16;
    const ctx = canvas.getContext("2d");
    let seed = 476+id;
    const roll = n => {seed=(seed*16807)%2147483647;return seed%n};
    const shades = {
      [P.OIL]:["#383347","#51445f","#73607c","#9d80ab","#e1c9ff"],
      [P.LAVA]:["#98231b","#d33619","#ff6325","#ffae26","#fff2a4"],
      [P.FIRE]:["#d52e0d","#fa5214","#ff8022","#ffca42","#fff6aa"],
      [P.WATER]:["#1956b9","#2377de","#269df2","#69caff","#c1f2ff"],
      [P.SAND]:["#a06329","#ce8c37","#f0b84e","#ffda72","#fff0b9"],
      [P.WOOD]:["#653522","#98542d","#c27c43","#e9a766","#ffd291"],
      [P.STONE]:["#454960","#636980","#858ba2","#adb2c3","#d2d5e2"],
      [P.SMOKE]:["#4d5362","#6b7182","#9096a5","#adb2bf","#d9dfe4"],
      [P.PLANT]:["#1c6540","#289253","#4bba59","#85d64a","#c1ee7a"],
      [P.SPARK]:["#cd7421","#ffae23","#ffce3f","#ffe86f","#fffdd1"],
      [P.SNOW]:["#2f639b","#689bd4","#8ec6ff","#c0eaff","#f6fdff"],
      [P.FIREWORK]:["#632d47","#b64660","#f05b48","#ffb850","#fff0ab"],
      [P.SEED]:["#6b3f27","#895124","#b97832","#edb35b","#ffdf8d"],
      [P.FIREFLY]:["#364969","#85b4b0","#bded91","#ffdf50","#fff8ac"],
      [P.WAX]:["#925832","#c98739","#ecac51","#ffda88","#fff2cf"],
      [P.BLOOM]:["#8c3455","#ca4268","#f47499","#ffb2c5","#ffe4ce"],
    };
    const palette = shades[id] || [.57,.78,1,1.19,1.42].map((f,i) =>
      "rgb("+materials[id].color.map(c=>Math.round(c*f+(i-2)*12)).join(",")+")");
    const paint = (x,y,k,w=1,h=1) => {
      ctx.fillStyle=typeof k==="string"?k:palette[Math.min(4,Math.max(0,k))];
      ctx.fillRect(x,y,w,h);
    };
    const draw = (rows,x=0,y=0) => rows.forEach((row,j)=>{
      for(let i=0;i<row.length;i++) if(row[i]!==".")paint(x+i,y+j,Number(row[i]));
    });
    if ([P.SAND,P.SALT,P.DIRT,P.POWDER,P.GRAVEL,P.MUD].includes(id)) {
      for(let j=0;j<8;j++) {
        const left=Math.max(0,6-j), right=8+j;
        for(let x=left;x<=right;x++) paint(x,j+6,j===7?roll(2):x===left?4:x<7?roll(3)+2:roll(3)+1);
      }
      for(const [x,y] of [[6,1],[9,3],[4,5],[12,6],[6,4],[2,7],[13,8]])paint(x,y,3);
    } else if ([P.WATER,P.OIL,P.ACID,P.BRINE,P.LAVA,P.MELTED_WAX].includes(id)) {
      draw([".....33",".....33","....3332","....3322","...333222","..33332222",".3343222221",".3443222221","344322222211","344322222211","343222222111","133222221110",".1222221110","..11111100","....0000"],2,0);
      if (id===P.LAVA)draw(["...3....","..33..3.",".333.33.",".3433333","33443333","34444433",".344433."],4,6);
      if (id===P.ACID) {paint(2,3,3,2,2);paint(13,6,4);paint(11,1,2)}
    } else if (id===P.SNOW) {
      draw([".......3","....3..4..3",".....3.4.3","..3...343...3","..43...4...34","...43..4..34",".3..4334334..3","344444444444443",".3..4334334..3","...43..4..34","..43...4...34","..3...343...3",".....3.4.3","....3..4..3",".......3"],0,0);
    } else if (id===P.CLOUD) {
      draw(["....44444","...4333334","..433333334",".343332223344","43333222222234","43222222222221",".222222211111","..1111111111"],1,1);
      for (let x=3;x<=13;x+=4) {
        paint(x,10,"#59bdff",1,2);
        paint(x-1,12,"#269df2",1,2);
      }
    } else if (id===P.SEED) {
      draw([".........32",".......3332",".....443332","...44333221","..443332221",".4433322211","3433322211","333222111","22221110",".111100","..000"],2,3);
      paint(10,1,"#97db67",5,2);
    } else if (id===P.STEM) {
      draw(["......3",".....433","......32",".......2..34444",".......2.433332",".444...2333321","343332.22221",".3322222","..122212","....1122",".......2",".......1","......11"],0,1);
      paint(3,14,"#b27846",10,1);
    } else if (id===P.BLOOM) {
      draw([".....3333","....433332","....433332","..33.3221.33",".433321123332","433332..233322","33221....12221","12221....12210",".12222..22210","...32222222","..4332112222","..3321..1221","...11....11"],1,1);
      paint(6,6,"#ffbf30",4,4);paint(7,6,"#fff395",2,2);
    } else if (id===P.FIREFLY) {
      draw(["..1.......1","...1.....1","....00000","...0400040","11.0000000.11","2110000000112","2221000001222",".22233333222","..134444431","...3444443","...2344432","....23332",".....222"],1,1);
    } else if (id===P.FIREWORK) {
      draw(["..........22","........2222",".......22112","......221112",".....424422","....244442","...222442","..412222..1","..12221..11","..012..1111","...0..1111","..0","33.4","3.4"],1,1);
    } else if (id===P.STAR) {
      for(let k=0;k<12;k++) for(let r=2;r<=7;r++) {
        const a=k*Math.PI/6;
        paint(8+Math.round(Math.cos(a)*r),8+Math.round(Math.sin(a)*r),k%3===0?"#ffc653":r===7?4:2);
      }
      paint(7,7,4,3,3);
    } else if (id===P.FUSE) {
      draw([".........4",".......3.4.3","........343","......3444443","........343",".......2.4.3","....2321.4","...2321","...31","..32",".23","232","21"],1,1);
    } else if (id===P.WAX) {
      draw(["....000","....010","..4444444",".433333334","43444444332","34333222321","23333222321","23132222211","23112222211","23112222211","22112222211","12222222111",".111111111"],2,1);
    } else if (id===P.FIRE) {
      draw(["......2","......22",".....222",".....2222","....22222..2","..2.233222.2","..22233322222",".222233333222",".222333333321","1223333433321","1223333443321","1123334443321",".12234444321.","..122344321..","....11221...."],1,0);
    } else if (id===P.SPARK) {
      draw(["......44444",".....44444",".....4444","....4444","...4444","..4444","..444444444",".333333333",".....3333","....3333","....333","...333","..33","..3",".3"],2,1);
    } else if (id===P.PLANT || id===P.MOSS) {
      draw([".........44444",".......4443332","......44333222","......43332221","......3322211.","......32211...","3322.22.......","3333222.......",".233221...4433","..22211.433321","....111.32221.","......122211..","......111.....","......11......"],1,1);
    } else if (id===P.STONE || id===P.BASALT) {
      draw([".....333333","....34433332","...343333222","..33333222211",".333222222111",".3322222211111","33222221111111","32222211111110","12222111111100",".111111000000","..0000000000"],1,3);
    } else if (id===P.WOOD) {
      for(let y=2;y<14;y++) for(let x=2;x<14;x++) paint(x,y, y===2||x===2?3:y===13||x===13?0:1+roll(3));
      draw(["0000000000","0333333330","0300000030","0303333030","0303003030","0303003030","0303333030","0300000030","0333333330","0000000000"],3,3);
    } else if (id===P.SMOKE || id===P.STEAM) {
      draw(["...33","..3322","..32211","...2111.33","......33332",".....332222","..333322221","..32222211","332222211133","3222111122221","2222111222111",".21111111111","...1111111"],1,1);
    } else if (id===P.ICE || id===P.GLASS || id===P.CRYSTAL) {
      draw(["...4444444444","..44333333332",".443333334432","4444444444421","4322222244321","4322222442321","4322224422321","4322244222321","4322442222321","4324422222321","432222222232","43222222223","3333333333"],1,1);
    } else if (id===P.EMPTY) {
      ctx.strokeStyle="#b1bcc7";ctx.setLineDash([2,2]);ctx.strokeRect(2.5,2.5,11,11);
    } else {
      paint(1,6,1,14,4);paint(1,6,3,14);
      if (id!==P.CIRCUIT_WIRE && id!==P.WIRE) {
        paint(3,3,0,10,11);paint(3,2,2,10,10);paint(4,3,3,8,1);paint(5,5,0,6,6);
        const glyph = {
          [P.FAN]:["22..2.","22.22.","..33..",".233..",".22.22",".2..22"],
          [P.CIRCUIT_CLOCK_E]:["..333.",".3...3","3..4.3","3..443","3....3",".3333."],
          [P.CIRCUIT_NOT]:["4.....","44....","444.44","444.44","44....","4....."],
          [P.CIRCUIT_LAMP]:[".4444.","444444","444444",".4444.","..33..","..22.."],
          [P.PUMP]:["...4..","...44.","444444","444444","...44.","...4.."],
          [P.DISPENSER]:["444444",".4444.","..44..","..44..","......",".4..4."],
          [P.BOT]:["......","44..44","44..44","......",".4444.","......"],
          [P.BATTERY]:["..33..","..33..","333333","333333","..33..","..33.."],
        };
        draw(glyph[id]||["......",".4444.",".4334.",".4334.",".4444.","......"],5,5);
      }
    }
    sprites.set(id,canvas);
  }
  const src=sprites.get(id);
  const out=src.cloneNode();
  out.getContext("2d").drawImage(src,0,0);
  return out;
}

export function createPalette({ select, notify }) {
  const tray = document.getElementById("particleHotbar");
  const tabs = document.getElementById("categories");
  const picker = document.getElementById("picker");
  const search = document.getElementById("particleSearch");
  const all = document.getElementById("particleGrid");
  const details = document.getElementById("details");
  let active = "Favorites";
  let allowed = Object.values(P);
  let current = P.SAND;
  const favorites = groups.Favorites;
  for (const row of [tabs,tray]) {
    row.addEventListener("wheel",e=>{
      if (!e.deltaY || e.deltaX || e.ctrlKey || row.scrollWidth<=row.clientWidth) return;
      e.preventDefault();
      row.scrollLeft+=e.deltaY*(e.deltaMode?16:1);
    },{passive:false});
  }

  function tile(id) {
    const def = materials[id];
    const btn = document.createElement("button");
    btn.className = "tile";
    btn.dataset.id = id;
    btn.setAttribute("aria-pressed",String(id===current));
    const key = keyNames[id];
    btn.title = def.name+(key?" ("+key+")":"")+" · "+info[id];
    btn.setAttribute("aria-label",def.name);
    btn.append(sprite(id),document.createTextNode(def.name));
    if (key) {
      const hint=document.createElement("small");
      hint.textContent=key;
      btn.append(hint);
    }
    function describe() { details.textContent = info[id]; }
    btn.addEventListener("pointerenter",describe);
    btn.addEventListener("focus",describe);
    btn.addEventListener("click",event=>{
      if (event.shiftKey) {
        const index=favorites.indexOf(id);
        if (index>=0 && favorites.length===1) return;
        if (index>=0) favorites.splice(index,1);
        else favorites.push(id);
        notify(index>=0?"Removed from favorites":"Added to favorites");
        renderTabs();
        renderTray();
        return;
      }
      if (picker.open) picker.close();
      select(id);
    });
    return btn;
  }

  const choices = name => groups[name].filter(id=>allowed.includes(id));
  function renderTray() {
    for (const tab of tabs.children) tab.setAttribute("aria-pressed",String(active===tab.dataset.name));
    tray.replaceChildren(...choices(active).map(tile));
    tray.scrollLeft=0;
    const selected = tray.querySelector('[aria-pressed=true]');
    if (selected) selected.scrollIntoView({block:"nearest",inline:"nearest"});
  }

  function renderTabs() {
    tabs.replaceChildren();
    for(const name of Object.keys(groups)) {
      if (!choices(name).length) continue;
      const tab = document.createElement("button");
      tab.dataset.name=name;
      tab.textContent=name;
      if (name==="Favorites") {
        tab.title="Shift-click a material to add or remove it";
        tab.insertAdjacentHTML("afterbegin",icon("star"));
      }
      tab.onclick=()=>{active=name;renderTray()};
      tabs.append(tab);
    }
    if (!choices(active).length) active=tabs.firstChild.dataset.name;
  }

  function library() {
    const term=search.value.trim().toLowerCase();
    const ids=allowed.filter(id=>materials[id].name.toLowerCase().includes(term));
    all.replaceChildren(...ids.map(tile));
    details.textContent=ids.length ? "Select a material or Shift-click to edit favorites." : "No matching material";
  }
  search.addEventListener("input",library);
  search.addEventListener("keydown",e=>{
    if (e.key==="Enter") {e.preventDefault();all.querySelector("button")?.click()}
  });
  return {
    open() {search.value="";library();search.focus()},
    limit(ids) {
      allowed=ids;
      active="Favorites";
      renderTabs();
      renderTray();
    },
    set(id) {
      current=id;
      if (!choices(active).includes(id)) {
        active=Object.keys(groups).find(name=>choices(name).includes(id)) ?? active;
        renderTray();
        tabs.querySelector("[aria-pressed=true]")?.scrollIntoView({block:"nearest",inline:"nearest"});
      }
      for (const btn of tray.children) {
        const selected=Number(btn.dataset.id)===id;
        btn.setAttribute("aria-pressed",String(selected));
        if(selected) btn.scrollIntoView({block:"nearest",inline:"nearest"});
      }
    },
  };
}
