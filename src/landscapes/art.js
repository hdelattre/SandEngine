// Pixel-art helpers shared by the authored landscapes. Both the backdrop
// and the foreground use bottom-left coordinates in simulation cells.
import { grid, cell } from "../cells.js";
import { Particle as P } from "../particles.js";

export const width=768, height=432;
export const jewel = hue=>cell(P.CRYSTAL,{flags:hue});

export function dice(seed) {
  return n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor((seed/4294967296)*n);
  };
}

export function profile(points) {
  return x=>{
    for(let i=1;i<points.length;i++) {
      const [a,b]=points[i-1], [c,d]=points[i];
      if (x<=c) return Math.round(b+(x-a)*(d-b)/(c-a));
    }
    return points.at(-1)[1];
  };
}

export function sky(seed,stops) {
  const random=dice(seed);
  const canvas=document.createElement("canvas");
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext("2d",{alpha:false});
  const rect=(color,x,y,w=1,h=1)=>{
    ctx.fillStyle=color;
    ctx.fillRect(Math.round(x),height-Math.round(y)-Math.ceil(h),Math.ceil(w),Math.ceil(h));
  };
  const gradient=ctx.createLinearGradient(0,0,0,height);
  for(const [k,c] of stops) gradient.addColorStop(k,c);
  rect(gradient,0,0,width,height);
  function haze(x,y,r,color) {
    const light=ctx.createRadialGradient(x,height-y,0,x,height-y,r);
    light.addColorStop(0,color+"e0");
    light.addColorStop(.42,color+"4b");
    light.addColorStop(1,color+"00");
    rect(light,x-r,y-r,r*2,r*2);
  }
  function stars(n,low) {
    for(let i=0;i<n;i++) {
      const x=random(width), y=low+random(height-low);
      rect(["#fff9dfbb","#d8e4ff66","#f4f8ff44"][i%3],x,y);
      if (i%43===0) {
        rect("#c4f1ff66",x-1,y,3);
        rect("#c4f1ff66",x,y-2,1,5);
      }
    }
  }
  function sun(x,y,r,colors) {
    for(let i=-r;i<=r;i++) {
      const dx=Math.round(Math.sqrt(r*r-i*i));
      rect(colors[Math.floor((i+r)/(r*2+1)*colors.length)],x-dx,y+i,dx*2+1);
    }
  }
  // Broken ridgelines with a lit face on the western slope.
  function mountains(points,face,shade,trees=0,snowLine=Infinity) {
    const base=profile(points);
    let rough=0;
    for(let x=0;x<width;x++) {
      rough=rough*.88+(random(7)-3)*.75;
      const y=base(x)+Math.round(rough);
      const lit=base(x+3)>base(x-3);
      rect(shade,x,0,1,y+1);
      const length=lit ? 3+random(17) : random(6);
      for(let j=0;j<length;j++) rect(face,x-j*.52,y-j,2,1);
      if(y+random(9)>snowLine) {
        const vein=1+Math.sin(x*.32)+.5*Math.sin(x*.75);
        const extent=Math.ceil((y-snowLine+6)*(.44+vein*.17)+random(9));
        for(let j=0;j<extent;j++) {
          if(j>extent*.67 && random(10)<4) continue;
          const dark=j>5 && vein<.58;
          rect(lit ? (dark?"#769dc4":"#c1ecec") : (dark?"#525a94":"#7997be"),x-j*.41,y-j,2);
        }
      }
      if (trees && random(6)<2) {
        const h=4+random(trees);
        rect(shade,x,y-2,1,h+2);
        for(let j=2;j<h;j+=2) {
          const d=Math.floor((.09+random(9)*.01)*j);
          rect(shade,x-d,y+h-j,2*d+1,2);
        }
      }
    }
  }
  return {canvas,ctx,random,rect,haze,stars,sun,mountains};
}

export function landscape(seed) {
  const g=grid(width,height);
  const random=dice(seed);
  const {dot,hline,vline,disk}=g;
  function line(id,x0,y0,x1,y1,r=0) {
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0))));
    for(let i=0;i<=n;i++) {
      const x=Math.round(x0+(x1-x0)*i/n),y=Math.round(y0+(y1-y0)*i/n);
      if(r) disk(id,x,y,r);
      else dot(id,x,y);
    }
  }
  function oval(id,x,y,rx,ry) {
    for(let i=-ry;i<=ry;i++) {
      const dx=Math.floor(rx*Math.sqrt(1-i*i/(ry*ry)));
      hline(id,x-dx,x+dx,y+i);
    }
  }
  function cloud(x,y,r,cold=false) {
    const material=cell(P.CLOUD,{initialTemp:cold?70:132});
    oval(material,x,y,r,3);
    for(let i=0;i<12;i++) {
      const dx=random(r*2)-r;
      const h=4+random(5)+Math.floor((r-Math.abs(dx))*.18);
      oval(material,x+dx,y+3,h+random(10),h);
    }
  }
  function vine(x,y,n) {
    for(let j=0;j<n;j++) {
      const dx=Math.round(Math.sin(j*.22+x)*1.5);
      dot(P.MOSS,x+dx,y-j);
      if(random(6)===0) hline(P.MOSS,x+dx-1,x+dx+1,y-j);
    }
  }
  function pine(x,y,h,snow=false) {
    const r=Math.floor(h/38);
    for(let i=-r;i<=r;i++) vline(P.WOOD,x+i,y,y+h-4);
    for(let j=h-7;j>0;j--) {
      const span=Math.round(j*.24*(.6+(j%11)*.05));
      for(let k=-span;k<=span;k++) {
        const py=y+h-j-Math.floor(Math.abs(k)*.52)+random(2);
        if (Math.abs(k)<span-1 || random(5)>0) dot(P.MOSS,x+k,py);
        if (snow && (j%11>=9 || j<4) && random(6)>0) dot(P.SNOW,x+k,py+1);
      }
    }
  }
  // Bent branches and irregular overlapping clusters of live petals.
  function floweringTree(x,y,h,spread,palette) {
    const branch=(x0,y0,x1,y1,r)=>line(P.WOOD,x0,y0,x1,y1,r);
    branch(x,y,x-4,y+h*.34,Math.ceil(h*.054));
    branch(x-4,y+h*.34,x+6,y+h*.66,Math.ceil(h*.039));
    for(const [dx,dy,scale] of [[-1,.47,.62],[-.63,.66,.83],[-.26,.83,.91],[.08,.98,1],
      [.54,.80,.92],[.91,.63,.8],[.42,.51,.58],[-.09,.62,.7]]) {
      const bx=x+Math.round(spread*dx);
      const by=y+Math.round(h*dy);
      const joint=dy>.68 ? .61 : .34;
      branch(x+(joint>.5?4:-4),y+h*joint,(x+bx)/2,by-h*.18,Math.ceil(h*.022));
      branch((x+bx)/2,by-h*.18,bx,by,Math.ceil(h*.015));
      for(let j=0;j<60;j++) {
        const a=random(628)/100, r=random(Math.ceil(spread*.43*scale));
        const ox=Math.round(Math.cos(a)*r);
        const oy=Math.round(Math.sin(a)*r*.52);
        const color=palette[Math.min(palette.length-1,Math.max(0,
          Math.floor(palette.length*(.35+oy/(spread*.45)+random(25)*.01))))];
        const radius=2+random(Math.ceil(h*.06));
        oval(color,bx+ox,by+oy,radius,Math.ceil(radius*.72));
      }
    }
  }
  return {...g,line,oval,cloud,vine,pine,floweringTree,random};
}
