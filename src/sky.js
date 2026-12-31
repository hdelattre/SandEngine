// Decorative sky beyond the editable world. Rendered just once, at pixel-art
// resolution. All terrain and fluids in front of this layer are live cells.
function random(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(1664525,value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function eveningSky() {
  const canvas = document.createElement("canvas");
  const w = canvas.width = 768;
  const h = canvas.height = 432;
  const ctx = canvas.getContext("2d",{alpha:false});
  const rand = random(441);
  const paint = (color,x,y,width=1,height=1) => {
    ctx.fillStyle=color;
    ctx.fillRect(Math.floor(x),Math.floor(y),Math.ceil(width),Math.ceil(height));
  };
  const sky = ctx.createLinearGradient(0,0,0,260);
  for (const [t,c] of [[0,"#10162f"],[.21,"#242752"],[.43,"#5f467a"],[.56,"#b56785"],[.72,"#f5987a"],[1,"#ffbd76"]]) sky.addColorStop(t,c);
  paint(sky,0,0,w,h);
  const cx=359, cy=112, radius=31;
  const halo=ctx.createRadialGradient(cx,cy,12,cx,cy,200);
  halo.addColorStop(0,"#ffb361c0");
  halo.addColorStop(.19,"#ff916581");
  halo.addColorStop(.55,"#ff758835");
  halo.addColorStop(1,"#ff678300");
  paint(halo,0,0,w,h);

  for (let i=0;i<295;i++) {
    const x = rand()*w;
    const y = rand()*rand()*148;
    if (Math.abs(x-cx)<radius+10 && Math.abs(y-cy)<radius+10) continue;
    paint(["#fff8e2ce","#ccd8ff55","#d5f6ff7d"][i%3],x,y);
    if (i%41 === 0) {
      paint("#ffefe86e",x-1,y,3,1);
      paint("#ffefe86e",x,y-2,1,5);
    }
  }
  for(let i=-radius;i<=radius;i++) {
    const chord=Math.round(Math.sqrt(radius*radius-i*i));
    const band = i<3?"#fff1bd":i<13?"#ffdea1":i<20?"#ffc685":"#ffab79";
    if (![15,22,23,27,28].includes(i)) paint(band,cx-chord,cy+i,2*chord+1);
  }

  // Small broken bands of backlit clouds.
  for(let i=0;i<30;i++) {
    const x=rand()*w;
    const y=55+rand()*129;
    const m=(y-55)/129;
    const len=(0.45+rand())*(25+45*m);
    if (x<cx+30 && x+len>cx-30 && y<124) continue;
    ctx.globalAlpha=.13+m*.34;
    const color=m<.30?"#9e729e":"#f89c9d";
    for (let j=0;j<7;j++) {
      const offset=rand();
      const dx=x+offset*len;
      const height=Math.floor(rand()*7*Math.sin(offset*Math.PI));
      paint(color,dx,y-height,len*(.09+.31*rand()),height+1);
    }
    paint("#ffc49c",x+len*.32,y+1,len*.45);
    paint(color,x-len*.1,y+4,len*.53);
    ctx.globalAlpha=1;
  }

  function range(y,shape,base,light,shadow,pines) {
    const profile=[];
    let a=0,b=0;
    for(let x=0;x<w;x++) {
      a=a*.94+(rand()-.5)*4;
      b=b*.65+(rand()-.5)*2;
      const ridge=Math.floor(y+shape(x)+a+b);
      profile[x]=ridge;
      paint(base,x,ridge,1,h-ridge);
      const slope=ridge-(profile[Math.max(0,x-6)]??ridge);
      if (slope>1) {
        for(let k=0;k<Math.floor(slope*2.2+rand()*5);k++) {
          paint(light,x-k*.56,ridge+k,2,1);
        }
      } else if (slope<-1) paint(shadow,x,ridge,1,rand()*17+1);
      if (pines && rand()<.32) {
        const high = 5+rand()*pines;
        paint(base,x,ridge-high,1,high+3);
        for(let j=2;j<high;j+=2) {
          const dx=Math.floor((.15+rand()*.12)*j);
          paint(base,x-dx,ridge-high+j,dx*2+1,2);
        }
      }
    }
  }
  const peak=(x,c,width,height)=>Math.max(0,1-Math.abs(x-c)/width)*height;
  range(213,x=>-peak(x,250,101,67)-peak(x,295,88,33)-peak(x,457,106,59)-peak(x,539,89,41)+5*Math.sin(x*.1),
    "#83597c","#ac7086","#744f73",0);
  range(253,x=>-peak(x,224,144,70)-peak(x,315,71,31)-peak(x,499,130,72)-peak(x,423,89,25)+6*Math.sin(x*.064),
    "#513e68","#735079","#49375e",0);
  range(287,x=>12*Math.sin(x*.019+1.25)-peak(x,235,134,45)-peak(x,518,176,61),
    "#302c50","#40335a","#2c284a",13);
  range(307,x=>12*Math.sin(x*.023)-peak(x,234,118,52)-peak(x,510,134,41),
    "#1b2039","#23243e","#191d32",21);
  // A handful of distant birds fix the scale.
  for (const [x,y] of [[401,132],[414,126],[426,132],[433,123],[445,129],[389,139]]) {
    paint("#4a3451",x-2,y,2,1);
    paint("#4a3451",x,y+1);
    paint("#4a3451",x+1,y,2,1);
  }
  return canvas;
}
