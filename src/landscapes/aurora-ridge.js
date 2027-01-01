import { Particle as P } from "../particles.js";
import { cell } from "../cells.js";
import { landscape, profile, sky, width, jewel } from "./art.js";

export function auroraSky() {
  const {canvas,rect,ctx,stars,mountains,random,haze}=sky(428,[
    [0,"#070a23"],[.26,"#112953"],[.44,"#2d6492"],[.62,"#fa9b95"],[1,"#343068"],
  ]);
  haze(225,268,189,"#406cba");
  stars(750,209);
  // Vertical curtains with a narrow, scalloped leading edge.
  ctx.globalCompositeOperation="screen";
  for(let j=0;j<3;j++) {
    const hue=["#7a42f6","#36f5bb","#59eed9"][j];
    for(let x=0;x<width;x++) {
      const t=x+j*39;
      const y=294+j*22+43*Math.sin(t*.012+2)+12*Math.sin(t*.037)+5*Math.sin(t*.074);
      const span=45+random(58)+Math.cos(t*.12)*11;
      const curtain=ctx.createLinearGradient(0,432-y+8,0,432-y-span);
      curtain.addColorStop(0,hue+"00");
      curtain.addColorStop(.09,hue+"cc");
      curtain.addColorStop(.27,hue+"68");
      curtain.addColorStop(1,hue+"00");
      ctx.globalAlpha=(.48+random(36)*.01)*(.61+.39*Math.cos(t*.016+1));
      rect(curtain,x,y-8,1,span+8);
    }
  }
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation="source-over";
  mountains([[0,247],[92,213],[157,257],[234,197],[312,245],[357,224],[412,259],
    [471,193],[545,242],[611,220],[675,269],[767,253]],"#5f78ac","#383464",0,198);
  mountains([[0,222],[126,231],[220,156],[325,187],[386,164],[466,230],
    [496,192],[523,203],[599,159],[692,233],[767,199]],"#384777","#23264b",0,187);
  mountains([[0,192],[113,162],[231,137],[376,110],[441,127],[539,142],
    [599,132],[767,209]],"#162844","#121d39",29);
  return canvas;
}

export function auroraRidge() {
  const {cells,dot,hline,vline,fill,line,box,oval,cloud,pine,random}=landscape(971);
  const {SNOW,ICE,BASALT,STONE,WOOD,GLASS,WATER}=P;
  const rock=profile([[0,234],[32,217],[62,207],[125,200],[169,166],[199,131],[236,122],
    [274,136],[303,142],[312,139],[321,81],[381,43],[447,50],[494,68],[533,66],[570,116],
    [590,157],[615,181],[680,186],[705,202],[742,226],[767,235]]);
  for(let x=0;x<width;x++) {
    const y=rock(x)+Math.floor(3*Math.sin(x*.17))+random(4);
    vline(BASALT,x,0,y);
    vline(STONE,x,y-8-random(6),y);
    if(x>140 && x<312 && y<170) {
      vline(WATER,x,y+1,166);
      vline(ICE,x,Math.max(y+1,167),171+random(2));
    } else if(x>=312 && x<580 && y<91) {
      vline(WATER,x,y+1,91);
      if(x<354 || x>549 || (x>=409 && x<=438)) vline(ICE,x,92,94+random(2));
    } else vline(SNOW,x,y+1,y+5+random(4));
  }
  // The blue sluice holds the upper reservoir. Open the glass and carve
  // a channel through the crust to release it down the steps.
  fill(STONE,296,126,316,141);
  fill(GLASS,310,142,313,175);
  fill(WATER,299,142,309,166);
  fill(ICE,299,167,309,172);
  for(let i=0;i<4;i++) fill(STONE,317+i*7,92,325+i*7,134-i*11);
  for(let x=322;x<=346;x+=3) vline(ICE,x,107,111+random(7));

  for(const [x,h] of [[6,50],[29,80],[52,50],[140,55],[168,42],[576,57],[598,88],[701,46],[716,76],[750,98]]) {
    pine(x,rock(x)-2,h,true);
  }
  // The chimney is an interval-controlled smoke dispenser.
  const cx=95,cy=209;
  fill(BASALT,cx-29,192,cx+29,cy+34);
  fill(WOOD,cx-26,cy,cx+26,cy+25);
  for(let y=cy;y<cy+26;y+=5) hline(BASALT,cx-26,cx+26,y);
  for(const dx of [-15,14]) {
    fill(BASALT,cx+dx-6,cy+5,cx+dx+6,cy+17);
    fill(jewel(7),cx+dx-4,cy+7,cx+dx+4,cy+15);
    vline(WOOD,cx+dx,cy+7,cy+15);
    hline(WOOD,cx+dx-4,cx+dx+4,cy+11);
  }
  fill(STONE,111,cy+28,116,cy+53);
  hline(BASALT,110,117,cy+54);
  dot(cell(P.DISPENSER,{data:P.SMOKE,flags:20}),113,cy+54);
  for(let dx=-34;dx<=34;dx++) {
    const x=cx+dx, y=cy+48-Math.floor(Math.abs(dx)*.69);
    vline(BASALT,x,cy+24,y);
    vline(WOOD,x,y-2,y);
    vline(SNOW,x,y+1,y+5+random(3));
  }
  fill(BASALT,cx-4,cy,cx+4,cy+17);
  dot(jewel(6),cx+2,cy+8);

  // Glass observatory, telescope and an illuminated meridian.
  const ox=650, oy=223;
  fill(BASALT,ox-35,173,ox+35,oy);
  for(let x=ox-28;x<=ox+28;x+=8) {
    vline(STONE,x,187,oy);
    fill(jewel(2),x+2,200,x+4,210);
  }
  for(let dx=-37; dx<=37;dx++) {
    const h=Math.round(Math.sqrt(37*37-dx*dx));
    vline(GLASS,ox+dx,oy,oy+h);
    vline(STONE,ox+dx,oy+h-3,oy+h);
    if(Math.abs(dx)<2) vline(BASALT,ox+dx,oy,oy+h);
  }
  for(let y=0;y<=37;y++) {
    const d=Math.round(Math.sqrt(37*37-y*y)*.52);
    for(const side of [1,-1]) hline(BASALT,ox+d*side-1,ox+d*side+1,oy+y);
  }
  fill(STONE,ox-42,oy-2,ox+42,oy+1);
  hline(jewel(2),ox-40,ox+40,oy+2);
  line(BASALT,ox,oy+12,ox-44,oy+53,6);
  line(STONE,ox-14,oy+28,ox-44,oy+56,2);
  line(STONE,ox-49,oy+47,ox-38,oy+58,2);
  line(jewel(2),ox-50,oy+49,ox-40,oy+59,1);

  // A sealed spring-fed boiler vents steam through the hot pool.
  box(487,33,532,63,BASALT);
  fill(P.EMPTY,488,34,531,62);
  fill(WATER,488,36,531,50);
  hline(P.CIRCUIT_POWER,488,531,34);
  hline(P.HEATER,488,531,35);
  fill(P.STEAM,505,51,514,92);
  for(const x of [491,496,519,524]) dot(cell(P.SPRING,{data:12}),x,36);
  vline(STONE,504,63,86);
  vline(STONE,515,63,86);
  // The lava pocket beneath the lake is separated by a thin crust.
  for(let x=133;x<=275;x++) {
    const dy=Math.floor(47*Math.sqrt(1-((x-204)/71)**2));
    const top=67+dy-random(5);
    const bottom=67-dy+random(4);
    vline(P.EMPTY,x,bottom,top);
    vline(P.LAVA,x,bottom,Math.min(67,top));
    if(x%8===0 && bottom<56) dot(P.VENT,x,bottom);
    if(x%6===0 && top>80) vline(jewel(6),x,top-random(8),top);
  }
  // Thin, cold clouds persist long enough to build drifts on the roofs.
  cloud(90,326,64,true);
  cloud(292,273,43,true);
  cloud(557,325,46,true);
  for(let i=0;i<258;i++) {
    const x=random(width-2)+1, y=125+random(218);
    if(y>rock(x)+8 && cells.state[(x+y*width)*4]===P.EMPTY) dot(SNOW,x,y);
  }
  return cells;
}
