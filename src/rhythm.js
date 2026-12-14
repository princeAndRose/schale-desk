'use strict';
(function(root,factory) {
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.TokiRhythm=factory();
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  // Optional Character Pack settings. Old packs inherit a restrained neutral rhythm.
  const DEFAULTS=Object.freeze({ambientMinMs:50000,ambientMaxMs:85000,awayMultiplier:2,
    wanderChance:.16,microCooldownMs:18000,maxDeferralMs:2200,
    completionPauseMs:240,completionHoldMs:700,touchCooldownMs:900,
    speechCooldownMs:18000,speechDurationMs:3200,lowKeyVictory:false});
  const LIMITS={ambientMinMs:[15000,300000],ambientMaxMs:[15000,600000],awayMultiplier:[1,4],
    wanderChance:[0,.5],microCooldownMs:[8000,120000],maxDeferralMs:[500,4000],
    completionPauseMs:[0,1000],completionHoldMs:[0,2000],touchCooldownMs:[300,3000],
    speechCooldownMs:[5000,120000],speechDurationMs:[1500,6000]};
  function profileFor(pack) {
    const input=pack?.behavior || {},out={...DEFAULTS};
    for(const [key,[min,max]] of Object.entries(LIMITS))if(Number.isFinite(input[key]))out[key]=Math.min(max,Math.max(min,input[key]));
    out.ambientMaxMs=Math.max(out.ambientMinMs,out.ambientMaxMs);
    out.lowKeyVictory=input.lowKeyVictory===true;
    return out;
  }
  function ambientDelay(profile,away=false,rng=Math.random) {
    return Math.round((profile.ambientMinMs+(profile.ambientMaxMs-profile.ambientMinMs)*rng())*(away?profile.awayMultiplier:1));
  }

  // Only the latest ordinary state is retained. A finite deadline prevents a
  // long animation from starving work; urgent states never wait behind it.
  class MotionGate {
    constructor({apply,setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id)}) {
      this.apply=apply;this.setTimer=setTimer;this.clearTimer=clearTimer;
      this.busy=false;this.pending=false;this.timer=null;
    }
    hold(){this.busy=true;}
    request({urgent=false,force=false,waitMs=2200}={}) {
      if(!this.busy || urgent || force){this.clearPending();return true;}
      if(!this.pending) {
        this.pending=true;
        this.timer=this.setTimer(()=>{this.timer=null;this.pending=false;this.apply();},waitMs);
      }
      return false;
    }
    clearPending(){this.clearTimer(this.timer);this.timer=null;this.pending=false;}
    release(){const pending=this.pending;this.busy=false;this.clearPending();if(pending)this.apply();return pending;}
    reset(){this.busy=false;this.clearPending();}
  }

  // Shared by both seats. Holds at most one ordinary message per seat in memory.
  // Interactive and urgent messages preempt; stale queued messages are discarded.
  class AttentionQueue {
    constructor({now=Date.now,setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id),gapMs=300}={}) {
      Object.assign(this,{now,setTimer,clearTimer,gapMs});
      this.jobs=new Map();this.timer=null;this.nextAt=0;
    }
    submit(key,job) {
      this.jobs.delete(key);
      const entry={...job,createdAt:this.now()};
      if((job.priority || 1)>1) {
        if(job.priority>=3)this.jobs.clear();
        if(!job.valid || job.valid())this.run(entry);
      } else this.jobs.set(key,entry);
      this.flush();
    }
    run(job) {
      this.nextAt=this.now()+Math.max(1200,job.duration || 3200)+this.gapMs;
      job.run();
    }
    flush() {
      this.clearTimer(this.timer);this.timer=null;
      const now=this.now();
      for(const [key,job] of this.jobs)if(now-job.createdAt>12000 || (job.valid && !job.valid()))this.jobs.delete(key);
      if(!this.jobs.size)return;
      const candidates=[...this.jobs.entries()].sort((a,b)=>(a[1].earliestAt || 0)-(b[1].earliestAt || 0));
      const [key,job]=candidates[0];
      const at=Math.max(this.nextAt,job.earliestAt || 0);
      if(at>now){this.timer=this.setTimer(()=>this.flush(),at-now);return;}
      this.jobs.delete(key);this.run(job);
      if(this.jobs.size)this.timer=this.setTimer(()=>this.flush(),this.nextAt-this.now());
    }
    cancel(key){this.jobs.delete(key);this.flush();}
    clear(){this.jobs.clear();this.clearTimer(this.timer);this.timer=null;this.nextAt=0;}
  }
  return {DEFAULTS,LIMITS,profileFor,ambientDelay,MotionGate,AttentionQueue};
});
