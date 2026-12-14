/* global TokiChoreography */
'use strict';
window.TokiBubble=class {
  constructor() {
    this.snapshot=null;
    this.key='';
    this.interactiveUntil=0;
    this.adapter=TokiChoreography;
    this.lastAutoAt=-Infinity;
  }
  setAdapter(adapter) {
    if(adapter && adapter!==this.adapter){this.adapter=adapter;this.key='';this.lastAutoAt=-Infinity;this.hide();}
  }
  hide() {
    window.toki.command({type:'speech-hide'}).catch(()=>{});
  }
  show(text,duration=4200,state='idle',interactive=false) {
    if(!text)return;
    window.toki.command({type:'speech-show',text,duration,state,interactive}).catch(()=>{});
  }
  update(value) {
    const previous=this.snapshot;
    this.snapshot=value;
    const session=value.sessions[0];
    const key=`${value.character?.meta?.id || ''}:${value.state}:${session?.agent}:${session?.sessionId}:${session?.turnId}:${value.demo}`;
    if(!value.settings.bubble || value.notificationsAllowed===false) {
      if(!value.settings.bubble || Date.now()>this.interactiveUntil)this.hide();
      this.key=key;
      return;
    }
    if(key===this.key && previous?.settings.bubble && previous?.notificationsAllowed!==false)return;
    this.key=key;
    if(value.state==='idle')return;
    if(value.state==='working' && Date.now()-this.lastAutoAt<this.adapter.rhythm.speechCooldownMs)return;
    let kind=value.state;
    if(value.state==='completed') {
      const form=this.adapter.form(value.settings,session,'working');
      const plan=this.adapter.completionPlan(session,form);
      if(!plan.lineKind)return;
      kind=plan.lineKind;
    }
    const duration=['waiting','error'].includes(value.state)?5400:this.adapter.rhythm.speechDurationMs;
    this.lastAutoAt=Date.now();
    this.show(this.adapter.line(kind,Math.random,{bondTier:value.life?.tier || 1}),duration,value.state);
  }
  say(kind,duration=4200,interactive=false,opts={}) {
    if(!this.snapshot?.settings.bubble)return;
    if(!interactive && this.snapshot.notificationsAllowed===false)return;
    if(!interactive && !opts.bypassCooldown && !['waiting','error','completed','comeback'].includes(kind) && Date.now()-this.lastAutoAt<this.adapter.rhythm.speechCooldownMs)return;
    if(interactive)this.interactiveUntil=Date.now()+duration;
    else {this.lastAutoAt=Date.now();duration=Math.min(duration,this.adapter.rhythm.speechDurationMs);}
    const text=this.adapter.line(kind,Math.random,{bondTier:this.snapshot?.life?.tier || 1});
    this.show(text,duration,interactive?'idle':(['waiting','error'].includes(kind)?kind:(this.snapshot.state || 'idle')),interactive);
  }
  react() {this.say('touch',4200,true);}
  hit() {return false;}
};
