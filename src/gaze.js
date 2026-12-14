/* global BABYLON */
'use strict';
window.TokiGaze = class {
  constructor(scene,camera) {
    this.B=BABYLON;this.scene=scene;this.camera=camera;
    this.models=new Map();this.target={x:0,y:0};this.x=0;this.y=0;this.weight=0;
    this.cursorTarget={x:0,y:0};this.scriptTarget=null;this.scriptUntil=0;
    this.autoTarget={x:0,y:0};this.autoHold=0;this.autoNext=6.5;this.cursorAt=-10000;
    this.autonomous=false;this.nap=false;this.napPhase=0;
    this.enabled=false;this.saved=[];this.current=null;this.cheek=0;
    this.inverse=new BABYLON.Matrix();
    this.up=new BABYLON.Vector3(0,1,0);this.right=new BABYLON.Vector3(1,0,0);
    this.localUp=new BABYLON.Vector3();this.localRight=new BABYLON.Vector3();
    this.yawQ=new BABYLON.Quaternion();this.pitchQ=new BABYLON.Quaternion();
    this.offsetQ=new BABYLON.Quaternion();this.outputQ=new BABYLON.Quaternion();
  }
  clear() {
    this.models.clear();
    this.saved.length=0;
    this.current=null;
  }
  register(model) {
    const nodes=[];
    const spineCandidates=[model.spec?.spineBone,'Bip001 Spine1','Bip001 Spine'].filter(Boolean);
    const spineName=spineCandidates.find(name=>model.container.transformNodes.some(n=>n.name===name && n.rotationQuaternion));
    const headName=model.spec?.headBone || 'Bip001 Head';
    for(const [name,yaw,pitch] of [[spineName,7,4],[headName,24,14]]) {
      if(!name)continue;
      const node=model.container.transformNodes.find(n=>n.name===name);
      if(node?.rotationQuaternion)nodes.push({node,yaw:yaw*Math.PI/180,pitch:pitch*Math.PI/180,base:new this.B.Quaternion()});
    }
    this.models.set(model.key,nodes);
  }
  point(value) {
    const x=Math.abs(value?.x || 0)<.05?0:Math.max(-1,Math.min(1,value.x));
    const y=Math.abs(value?.y || 0)<.05?0:Math.max(-1,Math.min(1,value.y));
    if(value?.source==='script') {
      if(x===0 && y===0){this.scriptTarget=null;this.scriptUntil=0;}
      else {this.scriptTarget={x,y};this.scriptUntil=performance.now()+(value.durationMs || 1800);}
      this.target.x=x;this.target.y=y;
      return;
    }
    this.cursorAt=performance.now();
    this.autoHold=0;this.autoTarget.x=0;this.autoTarget.y=0;
    this.scriptTarget=null;this.scriptUntil=0;
    this.cursorTarget.x=x;this.cursorTarget.y=y;
    this.target.x=x;this.target.y=y;
  }
  get moving() {
    if(this.nap && this.enabled)return true;
    return Math.abs(this.weight-(this.enabled?1:0))>.001 ||
      (this.enabled && (Math.abs(this.x-this.target.x)>.001 || Math.abs(this.y-this.target.y)>.001)) || this.cheek>.001;
  }
  step(dt) {
    const clamped=Math.min(dt,.1);
    const now=performance.now();
    if(this.nap && this.enabled) {
      this.napPhase+=clamped*0.85;
      this.target.x=Math.sin(this.napPhase*0.7)*0.08;
      this.target.y=0.44+Math.sin(this.napPhase)*0.09;
    } else if(this.scriptTarget && now<this.scriptUntil) {
      this.target.x=this.scriptTarget.x;
      this.target.y=this.scriptTarget.y;
    } else {
      if(this.scriptTarget && now>=this.scriptUntil) {
        this.scriptTarget=null;this.scriptUntil=0;
        this.target.x=0;this.target.y=0;
      }
      if(this.autonomous && this.enabled && now-this.cursorAt>4200) {
        if(this.autoHold>0) {
          this.autoHold-=clamped;
          if(this.autoHold<=0) {
            this.autoTarget.x=0;this.autoTarget.y=0;
            this.autoNext=6.5+Math.random()*6.0;
          }
        } else {
          this.autoNext-=clamped;
          if(this.autoNext<=0) {
            const r=Math.random();
            const sign=Math.random()<.5?-1:1;
            if(r<.55){this.autoTarget.x=sign*(.28+Math.random()*.30);this.autoTarget.y=-.06+Math.random()*.18;}
            else if(r<.80){this.autoTarget.x=sign*(.08+Math.random()*.16);this.autoTarget.y=-.34-Math.random()*.14;}
            else {this.autoTarget.x=sign*(.20+Math.random()*.20);this.autoTarget.y=.16+Math.random()*.12;}
            this.autoHold=1.6+Math.random()*1.0;
          }
        }
        this.target.x=this.autoTarget.x;
        this.target.y=this.autoTarget.y;
      } else if(now-this.cursorAt<=4200) {
        this.target.x=this.cursorTarget.x;
        this.target.y=this.cursorTarget.y;
      }
    }
    const tau=this.nap?0.36:0.14;
    const amount=1-Math.exp(-clamped/tau);
    this.weight+=(Number(this.enabled)-this.weight)*amount;
    this.x+=(this.target.x-this.x)*amount;this.y+=(this.target.y-this.y)*amount;
    this.cheek*=Math.exp(-dt/0.6);
  }
  apply(model) {
    this.current=model?.key;this.saved.length=0;
    if(this.weight<.001 && this.cheek<.001)return;
    if((Math.abs(this.x)+Math.abs(this.y))*this.weight+this.cheek<.0001)return;
    const B=this.B,alpha=this.camera.alpha;
    this.right.set(Math.sin(alpha),0,-Math.cos(alpha));
    for(const entry of this.models.get(model?.key) || []) {
      const {node,base}=entry;
      base.copyFrom(node.rotationQuaternion);this.saved.push(entry);
      node.parent.computeWorldMatrix().invertToRef(this.inverse);
      B.Vector3.TransformNormalToRef(this.up,this.inverse,this.localUp);this.localUp.normalize();
      B.Vector3.TransformNormalToRef(this.right,this.inverse,this.localRight);this.localRight.normalize();
      const yaw=(this.x*entry.yaw*this.weight+this.cheek*.07)*Math.cos(alpha-Math.PI/2);
      const pitch=-this.y*entry.pitch*this.weight;
      B.Quaternion.RotationAxisToRef(this.localUp,yaw,this.yawQ);
      B.Quaternion.RotationAxisToRef(this.localRight,pitch,this.pitchQ);
      this.yawQ.multiplyToRef(this.pitchQ,this.offsetQ);
      this.offsetQ.multiplyToRef(base,this.outputQ);
      node.rotationQuaternion.copyFrom(this.outputQ);
    }
  }
  restore() {
    for(const {node,base} of this.saved)node.rotationQuaternion.copyFrom(base);
  }
  diagnostics() {
    return {x:this.x,y:this.y,weight:this.weight,moving:this.moving,nap:this.nap,autonomous:this.autonomous,autoActive:this.autoHold>0,
      bones:(this.models.get(this.current)||[]).map(({node,base})=>({name:node.name,base:base.asArray(),restored:node.rotationQuaternion.asArray()}))};
  }
};
