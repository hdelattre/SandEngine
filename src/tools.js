import { Particle as P, defaultCellForParticle } from "./particles.js";
import { materials } from "./engine.js";
import { cell, directional, transform } from "./cells.js";
import { readCells, putCells } from "./world.js";

export const tools = [
  ["paint","Brush (D)"],["erase","Eraser"],["line","Line"],["rect","Filled rectangle"],
  ["circle","Filled circle"],["fill","Flood fill"],null,["heat","Heat, cool, wind or pressure"],
  ["pick","Pick material (Alt)"],["inspect","Inspect cells"],null,["copy","Copy region (X)"],
  ["stamp","Stamp image or blueprint"],["hand","Pan (middle drag)"],
];
export const clamp = (x,a,b) => Math.min(b,Math.max(a,x));

export function bounds(a,b) {
  return { x: Math.min(a.x,b.x), y: Math.min(a.y,b.y),
    width: Math.abs(a.x-b.x)+1,height:Math.abs(a.y-b.y)+1 };
}

export function brushCell(id, dir, trail, drill) {
  const value = {id,...defaultCellForParticle(id)};
  if (id===P.BOT || id===P.GLIDER) {
    value.flags = 144 | (dir & 15) | (drill?32:0);
    value.data = trail;
  } else if (directional.has(id)) value.flags = dir & 3;
  else if (id===P.CIRCUIT_CLOCK_E || id===P.CIRCUIT_TOGGLE_E) value.flags |= ((dir+3)%4)<<6;
  return value;
}

// Bounded, non-recursive four-connected fill. Each cell enters the queue once.
export function flood(sim,x,y,brush,filter,add) {
  const cells = readCells(sim);
  const {state,energy,width:w,height:h} = cells;
  const edge=Number(sim.wallsEnabled);
  const source=state[4*(x+y*w)];
  if (x<edge || y<edge || x>=w-edge || source===brush.id ||
      (filter!==-1 && source!==filter) || (add && source!==P.EMPTY)) return;
  const queue=new Uint32Array(w*h);
  const [id,p,data,flags,lo,hi,vx,vy] = cell(brush.id,brush);
  let end=0;
  function visit(i) {
    const pos=i*4;
    if (state[pos]!==source) return;
    state[pos]=id;state[pos+1]=p;state[pos+2]=data;state[pos+3]=flags;
    energy[pos]=lo;energy[pos+1]=hi;energy[pos+2]=vx;energy[pos+3]=vy;
    queue[end++]=i;
  }
  visit(x+y*w);
  for(let next=0;next<end;next++) {
    const i=queue[next];
    const col=i%w;
    if(col>edge) visit(i-1);
    if(col<w-edge-1) visit(i+1);
    if(i>=(1+edge)*w) visit(i-w);
    if(i<(h-1)*w) visit(i+w);
  }
  putCells(sim,cells);
}

export function preview(cells) {
  const {width,height,state}=cells;
  const img=document.createElement("canvas");
  img.width=width;img.height=height;
  const ctx=img.getContext("2d");
  const pixels=ctx.createImageData(width,height);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const id=state[4*(x+y*width)];
    if(id===P.EMPTY) continue;
    const offset=4*(x+(height-1-y)*width);
    pixels.data.set(materials[id].color,offset);
    pixels.data[offset+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  return img;
}

export function copy(sim,from,to) {
  const {x,y,width,height} = bounds(from,to);
  const cells=readCells(sim,x,y,width,height);
  return {cells,base:preview(cells),width,height};
}

export function turnStamp(stamp,mirror=false) {
  const {base,width,height,cells}=stamp;
  const next=document.createElement("canvas");
  next.width=mirror ? base.width : base.height;
  next.height=mirror ? base.height : base.width;
  const ctx=next.getContext("2d");
  ctx.translate(next.width,0);
  if(mirror)ctx.scale(-1,1);
  else ctx.rotate(Math.PI/2);
  ctx.drawImage(base,0,0);
  return {cells:cells?transform(cells,mirror):null,base:next,width:mirror?width:height,height:mirror?height:width};
}

export async function imageStamp(file,sim,fit=false) {
  const image=await createImageBitmap(file);
  const aspect=image.width/image.height;
  const scale=Math.min(1,4096/image.width,4096/image.height);
  const base=document.createElement("canvas");
  base.width=Math.max(1,Math.round(image.width*scale));
  base.height=Math.max(1,Math.round(image.height*scale));
  base.getContext("2d").drawImage(image,0,0,base.width,base.height);
  image.close();
  const width=Math.max(1,Math.round(Math.min(sim.width,sim.height*aspect)*(fit?1:0.48)));
  return {base,width,height:clamp(Math.round(width/aspect),1,sim.height),cells:null};
}

export function placeStamp(sim,stamp,point,opts) {
  const {base,cells,width,height}=stamp;
  const x=point.x-Math.floor(width/2);
  const y=point.y-Math.floor(height/2);
  if(cells) {
    putCells(sim,cells,x,y,opts.addMode,true);
  } else {
    const image=document.createElement("canvas");
    image.width=width;image.height=height;
    const ctx=image.getContext("2d");
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(base,0,0,width,height);
    sim.stampImage(image,width,height,x,y,opts);
  }
}
