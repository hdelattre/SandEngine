import { Particle as P } from "./particles.js";
import { grid } from "./cells.js";

// Smooth lattice noise. The map is generated once, then all changes come
// from the same physics and edits used in a blank world.
export function caverns(seed, sky) {
  const w=768, h=432;
  const {cells,dot,vline,hline,disk}=grid(w,h);
  let state=seed>>>0;
  function random() {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  const lattice=Float32Array.from({length:256*256},random);
  const get=(x,y)=>lattice[(x&255)+256*(y&255)];
  const smooth=t=>t*t*(3-2*t);
  const mix=(a,b,t)=>a+(b-a)*t;
  function noise(x,y) {
    const i=Math.floor(x),j=Math.floor(y);
    const a=smooth(x-i),b=smooth(y-j);
    return mix(mix(get(i,j),get(i+1,j),a),mix(get(i,j+1),get(i+1,j+1),a),b);
  }

  const waterLine=174;
  const tops=[];
  const valley=260+Math.floor(random()*225);
  for(let x=0;x<w;x++) {
    const flank=Math.min(1,Math.abs(x-valley)/244);
    const base=100+flank*132+noise(x/130,80)*56;
    const top=Math.round(base+noise(x/45,90)*23+noise(x/15,170)*9+random()*2);
    tops[x]=top;
    const rocky=top>waterLine+9;
    const soil=rocky?P.DIRT:P.SAND;
    for(let y=0;y<top-8;y++) {
      const warp=noise(x/61,y/40)*27;
      const density=noise((x+warp)/56,y/30)*.7+noise(x/24,y/13)*.22+noise(x/6,y/7)*.08;
      const cavern=density<.434 && y<top-18 && y>5;
      if(cavern) {
        if(y<48)dot(P.LAVA,x,y);
        else if(y>84 && y<105)dot(P.WATER,x,y);
        else if(random()<.035 && cells.state[(x+(y-1)*w)*4]===P.BASALT) {
          const length=2+Math.floor(random()*6);
          vline(P.CRYSTAL,x,y,y+length);
        }
      } else {
        const band=Math.floor(y+warp+noise(x/100,y/75)*12)%44;
        dot(band<5?P.STONE:P.BASALT,x,y);
      }
    }
    vline(soil,x,top-8,top);
    if(top<waterLine) vline(P.WATER,x,top+1,waterLine);
    if(rocky)vline(P.MOSS,x,top-1,top+Math.floor(random()*4));
  }

  // A distant rock face shows through the holes, behind the real cells.
  if (sky) {
    const ctx=sky.getContext("2d");
    const depths=ctx.createLinearGradient(0,h-280,0,h);
    depths.addColorStop(0,"#1a1831");
    depths.addColorStop(.56,"#080e21");
    depths.addColorStop(1,"#190e19");
    ctx.fillStyle=depths;
    for (let x=0;x<w;x++) {
      ctx.fillRect(x,h-tops[x]+10,1,tops[x]);
    }
  }

  // Conifer silhouettes with occasional exposed roots and small boulders.
  for(let x=6;x<w-6;x++) {
    const y=tops[x];
    if (y<waterLine+9)continue;
    if(random()<.1)disk(P.STONE,x,y+2,1+Math.floor(random()*4));
    if(random()>.115) continue;
    const height=15+Math.floor(random()*37);
    vline(P.WOOD,x,y,y+height);
    for (let k=0;k<height*.78;k++) {
      const r=Math.floor((.45+(k%8)/13)*k*.28);
      hline(P.MOSS,x-r,x+r,y+height-k);
      if(k%4===0)dot(P.PLANT,x+r,y+height-k);
    }
    x+=5;
  }
  return cells;
}
