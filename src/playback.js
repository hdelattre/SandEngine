// Keep a small fixed-step accumulator. Don't enqueue unbounded GPU work
// after a hidden tab or busy frame. Adapt the ceiling, never the requested rate.
export class Playback {
  constructor() {
    this.running=true;
    this.mode="sps";
    this.rate=60;
    this.adaptive=true;
    this.reset();
  }

  reset() {
    this.acc=0;
    this.previous=0;
    this.ceiling=Infinity;
    this.fps=60;
    this.sps=0;
    this.lastTune=0;
    this.slowFrames=0;
  }

  target() {
    return this.mode==="spf"?this.rate*this.fps:this.rate;
  }

  advance(now) {
    const dt=this.previous?Math.max(0,Math.min(0.1,(now-this.previous)/1000)):0;
    this.previous=now;
    if (!dt || !this.running) {
      this.acc=0;
      this.sps=0;
      return 0;
    }
    const weight=1-Math.exp(-dt*3.5);
    this.fps+=(1/dt-this.fps)*weight;
    const requested=this.target();
    if(this.adaptive) {
      this.slowFrames=dt>0.0336?this.slowFrames+1:0;
      if (now-this.lastTune>500) {
        if(this.slowFrames>=3 || this.fps<29) {
          this.ceiling=Math.max(2,Math.min(requested,this.ceiling)*.76);
          this.lastTune=now;
        } else if (this.fps>47 && this.ceiling<requested) {
          this.ceiling=Math.min(requested,this.ceiling*1.12+1);
          this.lastTune=now;
        }
      }
    }
    let n=this.mode==="spf"?this.rate:this.rate*dt;
    if(this.adaptive)n=Math.min(n,dt*this.ceiling);
    this.acc+=n;
    const whole=Math.floor(this.acc);
    this.acc-=whole;
    const steps=Math.min(12,whole);
    this.sps+=(steps/dt-this.sps)*weight;
    return steps;
  }
}
