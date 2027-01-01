import { Particle as P } from "../particles.js";
import { cell } from "../cells.js";
import { landscape, profile, sky, width, jewel } from "./art.js";

const waterline=99;
export function baySky() {
  const {canvas,stars,sun,haze,mountains,random,rect}=sky(791,[
    [0,"#060922"],[.36,"#1d1d50"],[.52,"#45316e"],[.66,"#aa5177"],[.79,"#ff9660"],[1,"#331d45"],
  ]);
  stars(630,206);
  haze(592,319,110,"#868df4");
  sun(592,319,26,["#fdba99","#ffdcc4","#fff3d8","#fff2df"]);
  for(let i=0;i<34;i++) {
    const y=200+random(122), x=random(width), w=20+random(105);
    if (y>310 && x<600 && x+w>555) continue;
    const c=y>250?"#b26cbb33":"#ff8b9770";
    rect(c,x,y,w,1);
    rect(c,x+random(w/3),y+1,w*.53,1+random(2));
    rect(c,x+w*.45,y+3,w*.2,2);
  }
  mountains([[0,194],[143,150],[208,204],[263,165],[310,179],[411,137],
    [470,152],[572,204],[633,215],[726,162],[767,184]],"#7a466f","#523969");
  mountains([[0,181],[116,204],[207,158],[290,132],[350,144],[416,109],
    [548,134],[681,188],[767,183]],"#3c2a57","#302551",10);
  // Tiled roofs, spires and distant window lights.
  for(let x=-10;x<width;) {
    const w=7+random(20);
    const h=11+random(22);
    const y=waterline+h;
    rect("#1c193d",x,0,w,y);
    const spire=random(9)===0;
    const floors=spire ? 2+random(4) : 1;
    for(let j=0;j<floors;j++) {
      const a=x+j,b=w-2*j,v=y+j*9;
      rect("#221a3f",a,v-8,b,9);
      for(let dx=2;dx<b-1;dx+=3) {
        for(let dy=1;dy<=6;dy+=4) if(random(5)<3)
          rect(random(2)?"#fb9f66":"#b35465",a+dx,v-dy,1+random(2),2);
      }
      for(let i=-3;i<b+3;i++) rect("#161839",a+i,v,1,Math.floor(2+5*(1-Math.abs(i-b/2)/(b/2+4))));
    }
    if(spire) rect("#1c1839",x+w/2,y+floors*9-6,1,10);
    x+=w;
  }
  for(let i=0;i<45;i++) {
    const x=random(width), y=150+random(105);
    rect("#ec7f74",x,y,2,2);
    rect("#fff4a4",x,y+1);
  }
  canvas.waterline=waterline;
  return canvas;
}

export function lanternBay() {
  const {cells,dot,fill,hline,vline,line,oval,floweringTree,random}=landscape(1024);
  const {WOOD,BASALT,STONE,MOSS,GLASS}=P;
  const amber=jewel(7),red=jewel(6);
  const coast=profile([[0,184],[62,154],[85,131],[163,131],[196,108],[216,48],
    [310,26],[410,17],[530,32],[588,55],[624,124],[682,146],[767,172]]);
  for(let x=0;x<width;x++) {
    const y=coast(x)+Math.floor(3*Math.sin(x*.15))+random(4);
    vline(BASALT,x,0,y);
    if(y>101) vline(MOSS,x,y-2,y+random(4));
    else vline(P.SAND,x,y-4,y+random(3));
    vline(P.WATER,x,y+1,waterline);
  }

  function lantern(x,y,r=2) {
    oval(red,x,y,r+1,r+1);
    vline(amber,x,y-r,y+r);
    hline(BASALT,x-r,x+r,y+r+1);
    hline(BASALT,x-r,x+r,y-r-1);
    vline(WOOD,x,y-r-4,y-r-2);
  }

  // Four storeys with upswept eaves and backlit paper screens.
  function pagoda(x,y,stories,r) {
    for(let j=0;j<stories;j++) {
      const half=r-j*4;
      const floor=y+j*32;
      fill(BASALT,x-half-2,floor,x+half+2,floor+22);
      fill(GLASS,x-half+2,floor+3,x+half-2,floor+18);
      for(let dx=-half+4;dx<half-2;dx+=6) {
        fill(j%2===0 ? amber : red,x+dx,floor+6,x+dx+2,floor+14);
      }
      for(let i=-1;i<=1;i++) {
        fill(WOOD,x+i*half-2,floor+1,x+i*half+2,floor+23);
      }
      hline(WOOD,x-half,x+half,floor+10);
      for(let a=0;a<3;a++) hline(STONE,x-half-7,x+half+7,floor+a);
      const eaves=half+17;
      for(let dx=-eaves;dx<=eaves;dx++) {
        const t=Math.abs(dx)/eaves;
        const edge=floor+19+Math.floor(t**5*7);
        const roof=edge+4+Math.floor((1-t)**2*(j===stories-1?26:14));
        vline(BASALT,x+dx,edge,roof);
        dot(STONE,x+dx,roof);
        if (dx%4===0) dot(WOOD,x+dx,edge);
        dot(WOOD,x+dx,edge+2);
      }
      for(const dx of [-1,1]) {
        const post=x+dx*(eaves-6);
        vline(WOOD,post,floor+14,floor+22);
        lantern(post,floor+12);
      }
    }
    const top=y+(stories-1)*32+48;
    vline(WOOD,x,top,top+19);
    for(let dx=3;dx>0;dx--) hline(amber,x-dx,x+dx,top+16-dx*4);
    dot(amber,x,top+20);
  }
  fill(STONE,89,125,186,138);
  fill(BASALT,163,112,185,124);
  pagoda(137,137,4,35);
  pagoda(714,163,2,28);

  // Each launch tube is an ordinary dispenser on the promenade.
  for(let x=170;x<=659;x++) {
    const arc=Math.round(22*Math.sin((x-170)*Math.PI/489));
    const y=116+arc;
    vline(BASALT,x,y-7,y);
    vline(WOOD,x,y-2,y+1);
    dot(WOOD,x,y+9);
    if((x-172)%16===0)vline(WOOD,x,y,y+10);
    if((x-172)%64===0) {
      fill(BASALT,x-3,y-16,x+3,y-6);
      const foot=Math.max(10,Math.min(90,coast(x)-1));
      fill(WOOD,x-2,foot,x+2,y-16);
      fill(STONE,x-4,foot-2,x+4,foot+6);
      for(const d of [-1,1])line(WOOD,x,y-27,x+19*d,y-6,1);
      vline(WOOD,x,y+9,y+25);
      hline(WOOD,x-3,x+9,y+25);
      lantern(x+7,y+20,2);
    }
  }
  for(const x of [221,282,345,409,473,537]) {
    const y=126+Math.round(22*Math.sin((x-170)*Math.PI/489));
    fill(BASALT,x-3,y-8,x+3,y+3);
    vline(STONE,x-2,y-6,y+3);
    dot(cell(P.DISPENSER,{data:P.FIREWORK,flags:(55+random(9))*4}),x,y+3);
  }
  // Stagger the first salvo so the show is already in progress at startup.
  for(const [x,y,remaining,hue] of [[263,279,1,1],[372,333,2,2],[475,263,14,7],[536,192,88,5]]) {
    dot(cell(P.FIREWORK,{data:remaining,flags:hue<<5}),x,y);
    for(let i=1;i<18;i++) dot(cell(P.STAR,{data:18-i}),x,y-i);
  }

  const cherry=[MOSS,cell(P.BLOOM,{flags:0}),cell(P.BLOOM,{flags:5}),cell(P.BLOOM,{flags:6})];
  floweringTree(637,127,104,66,cherry);
  floweringTree(14,164,76,48,cherry);
  for(let i=0;i<48;i++) {
    const x=604+random(55);
    const y=164+random(70);
    if(random(3)===0) dot(jewel(3),x,y);
  }
  return cells;
}
