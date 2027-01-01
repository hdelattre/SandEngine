import { drawLabels } from "./annotations.js";
import { clamp, bounds } from "./tools.js";

// Coordinates stay in CSS pixels until the final WebGL/cursor draw. Keep
// camera and pointer math together so zoom cannot displace the brush.
export class Viewport {
  constructor(sim, input) {
    this.sim=sim;
    this.input=input;
    this.canvas=sim.canvas;
    this.overlay=document.getElementById("cursorCanvas");
    this.ctx=this.overlay.getContext("2d");
    this.pointers=new Map();
    this.zoom=1;
    this.cursor=null;
    this.drag=null;
    this.dirty=true;
    this.overlayDirty=true;
    this.resize();
    const observer=new ResizeObserver(()=>this.resize());
    observer.observe(this.canvas);
    this.canvas.addEventListener("pointerdown",e=>this.down(e));
    this.canvas.addEventListener("pointermove",e=>this.move(e));
    this.canvas.addEventListener("pointerup",e=>this.up(e));
    this.canvas.addEventListener("pointercancel",e=>this.up(e,true));
    this.canvas.addEventListener("lostpointercapture",e=>{
      if (this.pointers.has(e.pointerId)) this.up(e,true);
    });
    this.canvas.addEventListener("pointerleave",()=>{
      if (!this.drag) this.hideCursor();
    });
    this.canvas.addEventListener("contextmenu",e=>e.preventDefault());
    this.canvas.addEventListener("wheel",e=>{
      e.preventDefault();
      const delta=clamp(e.deltaY*(e.deltaMode?16:1),-250,250);
      if (e.shiftKey) input.resizeBrush(Math.sign(-delta));
      else this.zoomBy(Math.exp(-delta*(e.ctrlKey ? .009 : .002)),this.local(e));
    },{passive:false});
    document.getElementById("zoomOut").onclick=()=>this.zoomBy(1/1.4);
    document.getElementById("zoomIn").onclick=()=>this.zoomBy(1.4);
    document.getElementById("zoom").onclick=()=>this.reset(this.zoom===1 && !this.cover && Boolean(this.sim.backdrop));
  }

  hideCursor() {
    this.cursor=null;
    this.overlayDirty=true;
  }

  resize() {
    const {width,height}=this.canvas.getBoundingClientRect();
    this.w=Math.max(1,width);
    this.h=Math.max(1,height);
    const dpr=Math.min(devicePixelRatio||1,2);
    this.overlay.width=Math.round(this.w*dpr);
    this.overlay.height=Math.round(this.h*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    this.ctx.imageSmoothingEnabled=false;
    this.camera();
  }

  reset(cover=false) {
    this.cover=cover;
    this.zoom=1;
    this.sim.camCenterX=0.5;
    this.sim.camCenterY=0.5;
    this.hideCursor();
    this.camera();
  }

  camera() {
    const s=this.sim;
    const aspect=(this.w/this.h)/(s.width/s.height);
    // Reserve the sides for tools on ultrawide screens. A pure cover
    // scale would crop out the lake and mountain tops on short phones.
    const scale=this.cover ? clamp(aspect,1,1.29) : Math.min(1,aspect);
    s.fitX=scale/aspect;
    s.fitY=scale;
    s.camZoom=this.zoom;
    this.px=this.h*scale*this.zoom/s.height;
    const halfX=Math.min(.5,0.5/(s.fitX*this.zoom));
    const halfY=Math.min(.5,0.5/(s.fitY*this.zoom));
    s.camCenterX=clamp(s.camCenterX,halfX,1-halfX);
    s.camCenterY=clamp(s.camCenterY,halfY,1-halfY);
    const ratio=Math.min(devicePixelRatio||1,Math.max(1,2/this.px),2048/this.w,1440/this.h);
    const w=Math.max(1,Math.round(this.w*ratio));
    const h=Math.max(1,Math.round(this.h*ratio));
    // When a large grid hits the drawing-buffer cap the browser scales
    // this image a second time. Smooth that last fractional enlargement.
    const scaling = this.px*ratio<1 ? "auto" : "pixelated";
    if(s.canvas.style.imageRendering!==scaling) s.canvas.style.imageRendering=scaling;
    if(s.canvas.width!==w || s.canvas.height!==h) {
      s.canvas.width=w;
      s.canvas.height=h;
    }
    document.getElementById("zoom").textContent=Math.round(this.zoom*100)+"%";
    this.dirty=this.overlayDirty=true;
  }

  zoomBy(factor,center={x:this.w/2,y:this.h/2}) {
    const old=this.zoom;
    const s=this.sim;
    const floor=this.cover ? 1/Math.max(s.fitX,s.fitY) : 1;
    this.zoom=clamp(old*factor,floor,48);
    const delta=(1-old/this.zoom)/this.px;
    s.camCenterX+=(center.x-this.w/2)*delta/s.width;
    s.camCenterY-=(center.y-this.h/2)*delta/s.height;
    this.camera();
    if(this.pointers.size===0 && this.cursor) this.cursor=this.point(center);
  }

  pan(dx,dy) {
    this.sim.camCenterX-=dx/(this.px*this.sim.width);
    this.sim.camCenterY+=dy/(this.px*this.sim.height);
    this.camera();
  }

  local(e) {
    const rect=this.canvas.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  }

  point(pos,clip=false) {
    const s=this.sim;
    let x=Math.floor(s.camCenterX*s.width+(pos.x-this.w/2)/this.px);
    let y=Math.floor(s.camCenterY*s.height-(pos.y-this.h/2)/this.px);
    if(!clip && (x<0 || y<0 || x>=s.width || y>=s.height)) return null;
    return {x:clamp(x,0,s.width-1),y:clamp(y,0,s.height-1)};
  }

  screen({x,y}) {
    const s=this.sim;
    return {x:this.w/2+(x+.5-s.camCenterX*s.width)*this.px,
      y:this.h/2-(y+.5-s.camCenterY*s.height)*this.px};
  }

  gesture() {
    const [p,q]=this.pointers.values();
    return {x:(p.x+q.x)/2,y:(p.y+q.y)/2,len:Math.max(1,Math.hypot(p.x-q.x,p.y-q.y))};
  }

  cancel() {
    this.drag=null;
    this.pointers.clear();
    this.hideCursor();
  }

  down(e) {
    if(this.input.blocked()) return;
    e.preventDefault();
    this.canvas.focus({preventScroll:true});
    this.canvas.setPointerCapture(e.pointerId);
    const pos=this.local(e);
    this.pointers.set(e.pointerId,pos);
    if (this.pointers.size>1) {
      this.drag=null;
      this.hideCursor();
      return;
    }
    const point=this.point(pos);
    const tool=e.button===1?"hand":e.button===2?"erase":e.altKey?"pick":this.input.tool();
    if (!point && tool!=="hand") return;
    this.cursor=point;
    this.drag={tool,start:point,last:point,pos,started:false};
    this.overlayDirty=true;
    // A second finger may be on its way. Defer the first touch until movement or release.
    if(e.pointerType!=="touch") this.begin();
    else {
      const pending=this.drag;
      setTimeout(()=>{if(this.drag===pending) this.begin()},100);
    }
  }

  begin() {
    const drag=this.drag;
    if (!drag || drag.started) return;
    drag.started=true;
    if(drag.tool!=="hand") this.input.begin(drag.tool,drag.start);
  }

  move(e) {
    const pos=this.local(e);
    if (this.pointers.size>=2 && this.pointers.has(e.pointerId)) {
      const before=this.gesture();
      this.pointers.set(e.pointerId,pos);
      const after=this.gesture();
      this.zoomBy(after.len/before.len,before);
      this.pan(after.x-before.x,after.y-before.y);
      this.hideCursor();
      return;
    }
    if(this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId,pos);
    const d=this.drag;
    if(d?.tool==="hand") {
      this.pan(pos.x-d.pos.x,pos.y-d.pos.y);
      d.pos=pos;
      this.hideCursor();
      return;
    }
    this.cursor=this.point(pos,Boolean(d));
    this.overlayDirty=true;
    if (d && !d.started && Math.hypot(pos.x-d.pos.x,pos.y-d.pos.y)>3) this.begin();
  }

  stroke(held=true) {
    const d=this.drag;
    if (!d?.started || !this.cursor || !["paint","erase","heat"].includes(d.tool)) return;
    const same=d.last.x===this.cursor.x && d.last.y===this.cursor.y;
    if (!same || (held && this.input.continuous())) this.input.stroke(d.tool,d.last,this.cursor);
    d.last=this.cursor;
  }

  up(e,cancelled=false) {
    this.pointers.delete(e.pointerId);
    const d=this.drag;
    if (d && !cancelled && d.tool!=="hand") {
      this.cursor=this.point(this.local(e),true);
      this.begin();
      this.stroke(false);
      this.input.end(d.tool,d.start,this.cursor);
    }
    this.drag=null;
    if(e.pointerType==="touch") this.hideCursor();
    this.overlayDirty=true;
  }

  draw({tool,radius,stamp,grid,goal}) {
    if(!this.overlayDirty)return;
    this.overlayDirty=false;
    const ctx=this.ctx;
    const px=this.px;
    ctx.clearRect(0,0,this.w,this.h);
    if(grid && px>=13) {
      const origin=this.screen({x:-.5,y:-.5});
      ctx.strokeStyle="rgba(230,240,255,.13)";
      ctx.lineWidth=1;
      ctx.beginPath();
      const x0=origin.x, y0=origin.y;
      for(let x=x0+Math.max(0,Math.floor(-x0/px))*px;x<Math.min(this.w,x0+this.sim.width*px);x+=px) {
        ctx.moveTo(x,y0);ctx.lineTo(x,y0-this.sim.height*px);
      }
      for(let y=y0-Math.max(0,Math.floor((y0-this.h)/px))*px;y>Math.max(0,y0-this.sim.height*px);y-=px) {
        ctx.moveTo(x0,y);ctx.lineTo(x0+this.sim.width*px,y);
      }
      ctx.stroke();
    }
    drawLabels(this,this.sim.board);
    if(goal) {
      const {x,y}=this.screen(goal);
      ctx.strokeStyle="#ffd16a";
      ctx.lineWidth=2;
      ctx.strokeRect(x-px*1.5,y-px*1.5,px*3,px*3);
    }
    if (!this.cursor)return;
    const p=this.screen(this.cursor);
    const mode=this.drag?.tool??tool;
    const start=this.drag?.start;
    ctx.save();
    ctx.beginPath();
    if(start && ["rect","copy"].includes(mode)) {
      const b=bounds(start,this.cursor);
      const q=this.screen(b);
      ctx.rect(q.x-px/2,q.y+px/2,b.width*px,-b.height*px);
      ctx.fillStyle="#ffdf7930";
      ctx.fill();
    } else if (start && mode==="circle") {
      const q=this.screen(start);
      ctx.arc(q.x,q.y,Math.hypot(q.x-p.x,q.y-p.y)+px*.5,0,Math.PI*2);
    } else if (start && mode==="line") {
      const q=this.screen(start);
      ctx.lineCap="round";
      ctx.moveTo(q.x,q.y);ctx.lineTo(p.x,p.y);
      ctx.strokeStyle="#fff8";
      ctx.lineWidth=(radius*2+1)*px;
      ctx.stroke();
    } else if(mode==="stamp" && stamp) {
      const left=p.x-(Math.floor(stamp.width/2)+.5)*px;
      const bottom=p.y+(Math.floor(stamp.height/2)+.5)*px;
      const w=stamp.width*px,h=stamp.height*px;
      ctx.globalAlpha=.74;
      ctx.drawImage(stamp.base,left,bottom-h,w,h);
      ctx.globalAlpha=1;
      ctx.rect(left,bottom-h,w,h);
      if (stamp.life && Math.max(w,h)<18) {
        // The target is always true size. Put a separate magnified preview
        // beside it so tiny patterns can be aimed even on a 4K grid.
        const size=stamp.width<=3 ? 24 : 39;
        const x=p.x+size+30<this.w ? p.x+18 : p.x-size-18;
        const y=clamp(p.y-size/2,8,this.h-size-8);
        ctx.fillStyle="#101217ec";
        ctx.fillRect(x-5,y-5,size+10,size+10);
        ctx.drawImage(stamp.base,x,y,size,size);
        for (const [dx,dy] of [[-1,0],[1,0],[0,1],[0,-1]]) {
          ctx.moveTo(p.x+dx*5,p.y+dy*5);
          ctx.lineTo(p.x+dx*11,p.y+dy*11);
        }
      }
    } else if(["paint","erase","heat","line"].includes(mode) && radius>0) {
      ctx.arc(p.x,p.y,(radius+.5)*px,0,Math.PI*2);
    } else {
      ctx.rect(p.x-px/2,p.y-px/2,px,px);
      if(px<9) {
        ctx.moveTo(p.x-9,p.y);ctx.lineTo(p.x+9,p.y);
        ctx.moveTo(p.x,p.y-9);ctx.lineTo(p.x,p.y+9);
      }
    }
    ctx.lineWidth=3;ctx.strokeStyle="#10131ac9";ctx.stroke();
    ctx.lineWidth=1.3;ctx.strokeStyle=mode==="erase"?"#ff847e":"white";ctx.stroke();
    ctx.restore();
  }
}
