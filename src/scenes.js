import { Particle as P } from "./particles.js";
import { cell, grid } from "./cells.js";

// All coordinates are in simulation cells, Y up. Author at 768×432 so a
// one-cell wire, vent or spring stays intact on every display.
export function cinderFalls() {
  const {cells, dot, fill, hline, vline, disk} = grid(768,432);
  let seed = 334276;
  const random = max => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return Math.floor(seed/4294967296*max);
  };
  const pixel = (id,x,y) => dot(id,Math.round(x),Math.round(y));
  const rock = P.BASALT;
  const green = P.MOSS;
  const height = (x,points) => {
    for (let i=1;i<points.length;i++) {
      const [a,b]=points[i-1], [c,d]=points[i];
      if (x<=c) return Math.round(b+(x-a)*(d-b)/(c-a));
    }
    return points.at(-1)[1];
  };

  function tree(x,y,h) {
    const width=Math.floor(h/22);
    fill(P.WOOD,x-width,y,x+width,y+h-5);
    for (let j=4;j<h*.86;j++) {
      const r=Math.floor(j*.28*(.48+(j%Math.floor(h*.19))/(h*.27)));
      for(let k=-r;k<=r;k++) {
        const py = y+h-j-Math.floor(Math.abs(k)*.32)+random(3);
        if (Math.abs(k)<r*.8 || random(5)>0) vline(green,x+k,py-2,py);
      }
    }
    vline(green,x,y+h-5,y+h);
  }

  function grove(x,y,h) {
    const crown=y+h;
    for(let i=0;i<h;i++) {
      const k=Math.ceil((h-i)*.05);
      hline(P.WOOD,x-k,x+k,y+i);
    }
    for(const [dx,dy,r] of [[-22,-7,13],[18,-6,16],[-6,-4,20],[8,7,16],[-15,7,10]]) {
      for(let i=0;i<26;i++) pixel(P.WOOD,x+dx*i/26,crown-22+(dy+22)*i/26);
      for(let i=0;i<125;i++) {
        const a=random(360)*Math.PI/180;
        const dist=random(r);
        disk(green,Math.round(x+dx+Math.cos(a)*dist),Math.round(crown+dy+Math.sin(a)*dist*.61),2+random(3));
      }
    }
  }

  function vines(x,y,length) {
    for (let i=0;i<length;i++) {
      const dx=Math.floor(1.4*Math.sin(i*.23));
      dot(green,x+dx,y-i);
      if(random(6)===0) hline(green,x+dx-1,x+dx+1,y-i);
    }
  }

  // Two basins. The underground caves and arches are carved out below.
  const floor=[[0,116],[125,118],[158,95],[195,59],[227,45],[271,55],[328,74],[366,79],
    [431,94],[455,128],[468,124],[490,88],[519,62],[573,69],[617,106],[688,117],[767,132]];
  for(let x=0;x<768;x++) {
    const y=height(x,floor)+Math.floor(3*Math.sin(x*.11))+random(3);
    vline(rock,x,0,y);
    if(x<450 && y<110) vline(P.WATER,x,y+1,110);
    if(x>456 && y<103) vline(P.LAVA,x,y+1,103);
    if(x>254 && x<451) {
      const top=height(x,[[254,70],[308,113],[333,118],[387,154],[434,121],[451,115]]);
      vline(P.SAND,x,y+1,top+random(2));
    }
  }

  // Waterfall and granite overhang. Hidden drains regulate the pool level.
  const left=[[0,287],[34,280],[55,263],[76,260],[87,247],[110,256],[126,235],[150,231],[191,232]];
  for(let x=0;x<=191;x++) {
    const top=height(x,left)+Math.floor(Math.sin(x*.17)*2)+random(2);
    const bottom=x<107 ? 70 : height(x,[[107,72],[128,136],[145,145],[150,183],[168,192],[191,213]])+random(9);
    vline(rock,x,bottom,top);
    if(x<128) {
      vline(green,x,top-2-random(6),top+random(4));
      if(random(6)===0) vline(P.PLANT,x,top+1,top+random(6));
    } else {
      vline(P.WATER,x,top+1,242+random(2));
    }
    if(x>115 && random(4)===0) vines(x,bottom,random(31)+6);
  }
  for(const [x,y,h] of [[13,280,74],[39,271,43],[66,256,89],[92,248,37]]) tree(x,y,h);
  grove(117,249,48);
  for(let x=130;x<148;x++) dot(cell(P.SPRING,{flags:0}),x,233);
  // Vertical jets maintain an uninterrupted supply even as the top pool settles.
  for(let x=191;x<204;x++) {
    const top=240+random(5);
    vline(P.WATER,x,107,top);
    dot(cell(P.SPRING,{flags:2}),x,top);
  }
  for(let x=205;x<211;x++) vline(P.WATER,x,113,222-random(30));
  for(let x=177;x<221;x+=2) dot(P.DRAIN,x,100);
  for(let x=137;x<147;x++) dot(P.DRAIN,x,112);

  // A stepped volcanic ridge with a molten throat, feeding the lava lake.
  const volcano=[[543,88],[573,132],[581,168],[598,175],[609,201],[614,234],[637,255],[653,251],
    [673,212],[701,204],[720,161],[745,185],[767,187]];
  for(let x=542;x<768;x++) {
    const top=height(x,volcano)+random(4)+Math.floor(2*Math.sin(x*.27));
    vline(rock,x,65,top);
    if(x>=569 && x<=640) vline(P.LAVA,x,top+1,top+5+random(3));
    if(x>=650 && x<705) vline(P.LAVA,x,top+1,top+random(3));
    if(x>717 && x<743) vline(P.GRAVEL,x,top+1,top+random(9));
  }
  for(let i=0;i<11;i++) {
    const x=637+i;
    vline(P.LAVA,x,95,256+random(7));
    dot(cell(P.VENT,{flags:0}),x,247+random(5));
  }
  for(let x=560;x<573;x++) {
    const top=140+random(6);
    vline(P.LAVA,x,93,top);
    dot(cell(P.VENT,{flags:2}),x,top);
  }
  for(let t=0;t<83;t++) {
    const y=239-t;
    const x=629-Math.floor(t*.52+3*Math.sin(t*.10));
    hline(P.LAVA,x-5,x+4+random(3),y);
    if (t%5===0) dot(cell(P.VENT,{flags:2}),x-3,y);
  }
  for(let i=0;i<165;i++) {
    const d=random(45)-22;
    const y=260+random(51-Math.abs(d)*2);
    pixel(i%9===0?P.FIRE:P.SMOKE,642+d,y);
  }

  // Foreground lava tubes, and a crystal cavern beneath the waterfall.
  function carve(cx,cy,rx,ry,liquid,depth) {
    for(let dx=-rx;dx<=rx;dx++) {
      const dy = Math.floor(ry*Math.sqrt(1-(dx/rx)**2));
      const bottom = cy-dy+random(5);
      const top = cy+dy-random(7);
      const x = cx+dx;
      vline(P.EMPTY,x,bottom,top);
      vline(liquid,x,bottom,Math.min(top,cy-depth));
      if (liquid===P.WATER && random(13)===0) vines(x,top,random(12)+2);
      if (liquid===P.LAVA && dx%9===0 && bottom<cy-depth) dot(P.VENT,x,bottom);
    }
  }
  carve(84,65,65,43,P.WATER,8);
  carve(682,84,73,56,P.LAVA,6);
  for(let i=0;i<23;i++) {
    const x=624+random(109);
    dot(P.FIRE,x,79+random(8));
  }
  for (let i=0;i<16;i++) {
    const x=30+random(106);
    const h=random(17)+5;
    for(let j=0;j<h;j++) {
      const r=Math.floor((h-j)*.16);
      hline(P.CRYSTAL,x-r,x+r,52+j);
    }
  }
  for (let i=0;i<220;i++) {
    const x=620+random(59);
    const y=135+random(103);
    const offset=Math.round(Math.sin(y*.105)*9+Math.sin(y*.27)*3);
    if (Math.abs(x-642-offset)<4) dot(P.LAVA,x,y);
  }

  // Small islands give the player somewhere to build above the falls.
  function island(cx,cy,r) {
    for(let x=-r;x<=r;x++) {
      const bottom=cy-Math.floor((r-Math.abs(x))*.65)-random(7);
      const top=cy+Math.round(Math.cos(x*.092)*2)+random(3);
      vline(rock,x+cx,bottom,top);
      vline(green,x+cx,top-2-random(4),top+random(3));
      if (random(5)===0) vines(cx+x,bottom,random(18)+5);
    }
  }
  island(274,194,37);
  tree(270,195,48);
  tree(288,194,26);
  island(450,220,48);
  grove(464,220,33);
  for(let x=393;x<435;x++) {
    const top=height(x,[[393,225],[411,238],[435,222]]);
    vline(P.SAND,x,224,top);
  }
  for(let x=396;x<402;x++) vline(P.SAND,x,152+random(18),214);
  for(let x=0;x<768;x++) {
    dot(rock,x,0);
    if(x>482 && x<565 && x%4===0) dot(P.VENT,x,74);
  }
  return cells;
}

// A running, editable feedback system. Nothing below is animated by the
// scene builder. Each part is a normal particle and can be copied or erased.
export function tideworks() {
  const {cells,box,fill,hline,vline,dot}=grid(176,99);
  const {STONE, BASALT, GLASS, WATER, EMPTY, CIRCUIT_LAMP:lamp, CIRCUIT_WIRE:wire,
    CIRCUIT_POWER:power, HEATER, COOLER, PRESSURE_SENSOR, WATER_SENSOR}=P;
  const relay=dir=>cell(P.RELAY,{flags:dir});
  function tank(x,y,w,h) {
    box(x,y,x+w,y+h,BASALT);
    box(x+1,y+1,x+w-1,y+h-1,GLASS);
    for (const cx of [x,x+w]) {
      for (const cy of [y,y+h]) fill(STONE,cx-1,cy-1,cx+1,cy+1);
    }
  }
  // Two float switches independently supply a pair of pumps through
  // external wiring. The sealed divider stops steam rising into the feed.
  tank(22,56,46,26);
  fill(WATER,24,58,66,69);
  dot(cell(P.SPRING,{flags:2,data:6}),45,81);
  for (const sign of [-1,1]) {
    const port = 45+sign*22;
    const bus = 45+sign*30;
    dot(cell(WATER_SENSOR,{flags:sign>0?1:3}),port,70);
    hline(wire,Math.min(port+sign,bus),Math.max(port+sign,bus),70);
    dot(lamp,bus+sign,70);
    vline(wire,bus,57,69);
    dot(relay(2),bus,65);
    const valve=45+sign*16;
    hline(wire,Math.min(bus,valve+sign),Math.max(bus,valve+sign),57);
    dot(relay(sign>0?3:1),bus-sign*4,57);
    dot(cell(P.PUMP,{flags:2}),valve,57);
    dot(EMPTY,valve,56);
    // Vent only steam at the discharge so a gas bubble cannot block the inlet.
    dot(cell(P.DRAIN,{data:P.STEAM,flags:11}),valve+1,56);
  }
  // Boiler inlet. A heat sensor reads the plate and drives an indicator.
  tank(22,13,46,42);
  for (const x of [29,61]) fill(EMPTY,x-1,54,x+1,55);
  // Sloped baffles direct rising vapor into the outlet on the right.
  for (let x=24; x<67; x++) {
    if (Math.abs(x-29)<2 || Math.abs(x-61)<2) continue;
    const ceiling=53-Math.floor((67-x)*.18);
    vline(BASALT,x,ceiling,53);
  }
  fill(WATER,24,17,66,28);
  hline(power,24,66,15);
  hline(HEATER,24,66,16);
  dot(cell(P.THERMOSTAT,{flags:3}),23,16);
  hline(wire,15,22,16);
  vline(wire,15,17,22);
  dot(lamp,15,23);
  // Heat exchanger. The riser carries steam above the cold tank.
  box(68,46,93,54);
  box(85,54,93,79);
  box(93,71,111,79);
  tank(111,13,42,69);
  fill(EMPTY,67,47,68,53);
  hline(EMPTY,86,92,54);
  vline(EMPTY,93,72,78);
  fill(EMPTY,111,72,112,78);
  fill(P.STEAM,69,47,92,53);
  fill(P.STEAM,86,54,92,78);
  fill(P.STEAM,93,72,125,78);
  dot(cell(PRESSURE_SENSOR,{flags:1}),93,60);
  hline(wire,94,100,60);
  dot(lamp,101,60);
  hline(power,75,83,45);
  hline(HEATER,75,83,46);
  hline(power,113,151,81);
  hline(COOLER,113,151,80);
  fill(WATER,113,15,151,29);
  for (let y=19;y<=67;y+=8) {
    dot(cell(WATER_SENSOR,{flags:1}),152,y);
    hline(wire,153,158,y);
    dot(lamp,159,y);
  }
  hline(P.DRAIN,116,121,66);
  return cells;
}
