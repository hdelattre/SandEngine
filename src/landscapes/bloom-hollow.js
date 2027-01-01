import { Particle as P } from "../particles.js";
import { cell } from "../cells.js";
import { landscape, sky, width, profile, jewel } from "./art.js";

export function forestSky() {
  const {canvas,haze,rect,random,ctx}=sky(3307,[
    [0,"#092035"],[.23,"#215667"],[.46,"#60a38e"],[.64,"#23665c"],[1,"#091427"],
  ]);
  haze(350,299,167,"#fff7b9");
  // Three depths of silhouettes around a clearing.
  for(let layer=0;layer<3;layer++) {
    const shade=["#22605f66","#164152bb","#101e34ee"][layer];
    for(let x=-20;x<width+10;x+=20+random(32)) {
      const r=2+layer*4+random(9);
      const reach=Math.abs(x-355);
      const h=Math.floor(80+reach*.63+random(194)-layer*53);
      const lean=random(16)-8;
      for(let y=0;y<h;y+=3) {
        const dx=Math.floor(y*.009*lean+Math.cos(y*.032+x)*3);
        rect(shade,x+dx-r,y,2*r+1,3);
        if(y>h-88 && random(8)===0) {
          const dir=random(2)*2-1;
          for(let j=0;j<34;j++)rect(shade,x+dx+dir*j,y+j*.74,3,4);
        }
      }
      for(let i=0;i<47;i++) {
        const dx=random(97)-48;
        const y=h+random(32)-Math.floor(Math.abs(dx)*.39);
        const span=4+random(13);
        for(let j=-span;j<=span;j+=2) {
          const dy=Math.round(.53*Math.sqrt(span*span-j*j));
          rect(shade,x+dx+j,y-dy,2,dy*2+1);
        }
      }
    }
  }
  for(let i=0;i<8;i++) {
    const x=295+random(227);
    const breadth=random(31)+5;
    for(let y=119;y<432;y++) {
      ctx.globalAlpha=Math.max(0,.035+.07*(y-119)/313);
      rect("#f8ffbf",x+(y-432)*.52,y,breadth);
    }
  }
  ctx.globalAlpha=1;
  for(let i=0;i<380;i++) {
    const x=random(width),y=96+random(320);
    rect(i%3===0?"#fdffb9aa":"#9effb177",x,y,1,1);
  }
  return canvas;
}

export function bloomHollow() {
  const {cells,dot,fill,hline,vline,disk,oval,random,cloud,line,vine}=landscape(1974);
  const {MOSS,WOOD,STONE,BASALT,WATER}=P;
  const pink=cell(P.BLOOM,{flags:5}),red=cell(P.BLOOM),violet=cell(P.BLOOM,{flags:4});
  const rock=profile([[0,151],[79,126],[154,98],[209,113],[234,88],[292,34],
    [385,22],[437,51],[465,50],[515,36],[575,80],[589,92],[664,109],[719,152],[767,183]]);
  for(let x=0;x<width;x++) {
    const y=rock(x)+Math.floor(3*Math.sin(x*.15))+random(4);
    vline(BASALT,x,0,y);
    if(y<79) {
      vline(P.SAND,x,y-3,y);
      vline(WATER,x,y+1,79);
    } else {
      vline(MOSS,x,y-6-random(5),y+random(3));
      if(random(5)===0) vline(P.PLANT,x,y+1,y+random(7));
    }
  }

  function mushroom(x,y,h,r,hue,lean) {
    // A woody stalk with a shaded gill plate and spots of luminous crystal.
    for(let i=Math.min(0,rock(x-lean)-y-4);i<h;i++) {
      const t=Math.max(0,i/h);
      const shift=Math.round((t-1)*lean+Math.sin(t*7)*r*.046);
      const w=Math.ceil((.08+.19*(1-t)**4)*r);
      hline(WOOD,x+shift-w,x+shift+w,y+i);
      if(i%4===0)dot(MOSS,x+shift-w-1,y+i);
      if(i<12 && random(3)>0) hline(MOSS,x+shift-w-1,x+shift-w+random(6),y+i);
    }
    for(let dx=-r;dx<=r;dx++) {
      const t=dx/r;
      const edge=Math.sqrt(1-t*t);
      const k=y+h-Math.floor(r*.086*t);
      const top=k+Math.round(r*.58*edge+Math.sin(t*7)*r*.03);
      const lip=k-Math.floor(edge*r*.025);
      const base=k-Math.round(r*.18*edge);
      vline(WOOD,x+dx,base,lip);
      if(dx%4===0)vline(hue===3?pink:violet,x+dx,base,lip);
      vline(hue===3?red:violet,x+dx,lip,top);
      if(hue===3) vline(pink,x+dx,lip,Math.min(top,lip+random(6)+Math.floor(edge*r*.1)));
      if(random(4)===0)vline(hue===3?pink:violet,x+dx,top-2,top);
      if (dx%6===0) dot(jewel(hue),x+dx,lip);
      if(random(10)===0)vine(x+dx,base,random(Math.max(3,Math.floor(h*.4)))+5);
    }
    for(let i=0;i<r*.29;i++) {
      const dx=random(Math.floor(r*1.68))-Math.round(r*.84);
      const dy=Math.floor(r*(.1+random(29)*.01)*Math.sqrt(1-(dx/r)**2));
      const spot=1+random(1+Math.floor(r*.064));
      oval(i%3===0?jewel(hue):cell(P.BLOOM,{flags:hue===3?6:7}),x+dx,y+h+dy,spot,Math.ceil(spot*.65));
    }
  }
  mushroom(117,119,139,92,3,22);
  mushroom(48,146,53,38,5,-9);
  mushroom(183,95,78,44,5,-16);
  mushroom(699,121,122,57,5,17);
  mushroom(732,152,37,28,3,-8);

  // Moss-covered aqueduct. Each arch and every outlet can be cut or copied.
  function arch(cx,y,r,thickness) {
    for(let i=-r;i<=r;i++) {
      const top=y+Math.round(Math.sqrt(r*r-i*i));
      const foot=y+Math.round(Math.sqrt(Math.max(0,(r-thickness)**2-i*i)));
      vline(STONE,cx+i,foot,top);
      vline(MOSS,cx+i,top,top+random(6));
      if(random(8)===0)vine(cx+i,foot,random(20)+5);
    }
    for(const d of [-1,1]) {
      const x=cx+d*(r-Math.floor(thickness/2));
      fill(STONE,x-5,y-44,x+5,y);
      fill(BASALT,x-8,y-46,x+8,y-40);
      vline(BASALT,x+3,y-39,y-2);
      fill(STONE,x-9,y-2,x+9,y+2);
      vine(x-4,y+3,24);
    }
    disk(jewel(4),cx,y+r-4,3);
  }
  for(const x of [512,582]) {
    fill(BASALT,x-6,rock(x)-7,x+6,153);
    fill(STONE,x-5,rock(x),x+5,141);
    fill(BASALT,x-9,72,x+9,77);
  }
  arch(547,174,40,10);
  for(let x=482;x<=650;x++) {
    vline(BASALT,x,210-random(5),218);
    vline(MOSS,x,217,219+random(3));
    vline(WATER,x,222,227);
    if(random(8)===0)vine(x,209,random(44)+6);
  }
  fill(STONE,640,106,654,223);
  for(let x=475;x<=481;x++) {
    vline(WATER,x,80,225+random(4));
    dot(cell(P.SPRING,{flags:2}),x,228);
  }
  for(let x=451;x<502;x+=2)dot(P.DRAIN,x,66);

  // A suspended nursery with a bed of moist soil. The first crop is
  // already germinating. Rain waters the dry seeds on the outer terraces.
  for(let x=255;x<=433;x++) {
    const y=155-Math.floor((1-Math.abs((x-344)/89))*34)-random(8);
    vline(BASALT,x,y,159);
    vline(MOSS,x,157,162+random(3));
    if(random(6)===0)vine(x,y,9+random(27));
    if(random(10)===0)vline(P.CRYSTAL,x,y-random(7),y+1);
  }
  arch(344,205,65,11);
  fill(BASALT,282,162,405,166);
  fill(P.MUD,284,165,403,166);
  for(let x=289;x<=397;x+=7+random(6))dot(P.SEED,x,167);
  cloud(337,326,54);
  for(const x of [104,610]) {
    for(let j=-4;j<71;j++) {
      const floor=rock(x+j);
      vline(BASALT,x+j,floor-1,127);
      vline(MOSS,x+j,124-random(6),128);
      if(j<0 || j>66) vline(MOSS,x+j,127,130+random(3));
      if(random(6)===0)vine(x+j,124,random(16));
    }
    fill(P.DIRT,x,129,x+66,130);
    for(let i=4;i<=65;i+=10)dot(P.SEED,x+i,131);
  }

  // Hanging vines and a light canopy frame the central opening.
  for(let x=0;x<width;x++) {
    const edge=Math.abs(x-365);
    if(edge<134) continue;
    const y=432-Math.floor((edge-134)*.31+Math.sin(x*.067)*8+random(11));
    vline(BASALT,x,y+17,431);
    vline(MOSS,x,y,y+25);
    if(random(5)===0)vine(x,y,12+random(59));
    if(random(14)===0)disk(violet,x,y,1+random(2));
  }
  for(let i=0;i<62;i++) {
    const x=30+random(701), y=83+random(206);
    if (cells.state[(x+y*width)*4]===P.EMPTY) dot(P.FIREFLY,x,y);
  }
  return cells;
}
