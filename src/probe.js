import { temperature } from "./cells.js";

// One pixel-pack buffer per attachment. A single fence covers both reads.
// The inspector never waits on a fence and keeps at most one sample in flight.
export class Probe {
  constructor(sim) {
    this.sim=sim;
    const {gl}=sim;
    this.buffers=[];
    for (let i=0;i<2;i++) {
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER,4,gl.STREAM_READ);
      this.buffers.push(buffer);
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    this.bytes=new Uint8Array(8);
    this.fence=null;
  }

  request(x,y) {
    if(this.fence) return;
    const sim=this.sim;
    const gl=sim.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,sim._worldFb[sim._front]);
    for(let i=0;i<2;i++) {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.buffers[i]);
      gl.readBuffer(gl.COLOR_ATTACHMENT0+i);
      gl.readPixels(x,y,1,1,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,0);
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
    this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
    this.x=x;
    this.y=y;
  }

  poll() {
    if(!this.fence) return;
    const gl=this.sim.gl;
    const status=gl.clientWaitSync(this.fence,0,0);
    if(status===gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(this.fence);
    this.fence=null;
    if(status===gl.WAIT_FAILED) return;
    for(let i=0;i<2;i++) {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.buffers[i]);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,this.bytes,i*4,4);
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    const [id,pressure,data,flags,lo,hi,dx,dy]=this.bytes;
    const energy=lo+256*hi;
    return {x:this.x,y:this.y,id,pressure,data,flags,energy,
      temp:temperature(id,energy),vx:dx-128,vy:dy-128};
  }
}
