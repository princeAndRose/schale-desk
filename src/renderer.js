/* global BABYLON, TokiBehavior, TokiChoreography, TokiRhythm, TokiToon, TokiGaze */
'use strict';
(() => {
  const B=BABYLON;
  let C=TokiChoreography;
  let pack=null;
  let loadedCharacterId='';
  let loadingCharacterId='';
  let loadedRegistryVersion=0;
  let loadGeneration=0;
  const MAX_CACHED_CHARS=2;
  const characterCache=new Map();
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  const canvas=document.querySelector('#scene');
  const isPet=document.body.dataset.surface==='pet';
  const loading=document.querySelector('#loading');
  const bubble=isPet?new window.TokiBubble():null;
  const shell=isPet?new window.TokiPetShell():null;
  const engine=new B.Engine(canvas,true,{alpha:true,premultipliedAlpha:false,
    preserveDrawingBuffer:false,stencil:true,powerPreference:'low-power'},true);
  const scene=new B.Scene(engine);
  scene.clearColor=new B.Color4(0,0,0,0);
  scene.imageProcessingConfiguration.toneMappingEnabled=false;
  const camera=new B.ArcRotateCamera('camera',Math.PI/2,Math.PI/2.28,3,new B.Vector3(0,.5,0),scene);
  camera.mode=B.Camera.ORTHOGRAPHIC_CAMERA;camera.minZ=.01;camera.maxZ=100;camera.inputs.clear();
  const light=new B.HemisphericLight('ambient',new B.Vector3(-.3,1,1),scene);
  light.groundColor=new B.Color3(.72,.76,.88);light.intensity=1;
  const models=new Map(),framing=new Map();
  const gaze=new TokiGaze(scene,camera);
  const shadow=TokiToon.contactShadow(scene);
  const stage=new B.TransformNode('mini-stage',scene);
  function solid(name,color) {
    const material=new B.StandardMaterial(name,scene);
    material.diffuseColor=B.Color3.FromHexString(color);material.specularColor=B.Color3.Black();
    return material;
  }
  const stageTopTex=new B.DynamicTexture('stage-top-tex',256,scene,true);
  stageTopTex.hasAlpha=true;
  const stageAuraTex=new B.DynamicTexture('stage-aura-tex',256,scene,true);
  stageAuraTex.hasAlpha=true;
  const stageSideMat=new B.StandardMaterial('stage-side',scene);
  stageSideMat.specularColor=B.Color3.White();stageSideMat.specularPower=64;
  stageSideMat.backFaceCulling=false;stageSideMat.alpha=.82;
  const stageTopMat=new B.StandardMaterial('stage-top',scene);
  stageTopMat.diffuseTexture=stageTopTex;stageTopMat.useAlphaFromDiffuseTexture=true;
  stageTopMat.emissiveTexture=stageTopTex;stageTopMat.specularColor=B.Color3.Black();
  stageTopMat.disableLighting=true;stageTopMat.backFaceCulling=false;
  const stageAuraMat=new B.StandardMaterial('stage-aura',scene);
  stageAuraMat.diffuseTexture=stageAuraTex;stageAuraMat.useAlphaFromDiffuseTexture=true;
  stageAuraMat.emissiveTexture=stageAuraTex;stageAuraMat.specularColor=B.Color3.Black();
  stageAuraMat.disableLighting=true;stageAuraMat.backFaceCulling=false;
  const stageMesh=B.MeshBuilder.CreateCylinder('display-base',{diameter:1.12,height:.058,tessellation:64,hasRings:false},scene);
  stageMesh.material=stageSideMat;stageMesh.parent=stage;stageMesh.position.y=-.032;
  const stageTop=B.MeshBuilder.CreateDisc('display-top',{radius:.558,tessellation:64},scene);
  stageTop.rotation.x=Math.PI/2;stageTop.material=stageTopMat;stageTop.parent=stage;stageTop.position.y=-.0015;
  const stageAura=B.MeshBuilder.CreateDisc('display-aura',{radius:.84,tessellation:64},scene);
  stageAura.rotation.x=Math.PI/2;stageAura.material=stageAuraMat;stageAura.parent=stage;stageAura.position.y=-.060;
  const ring=B.MeshBuilder.CreateTorus('display-ring',{diameter:1.11,thickness:.012,tessellation:64},scene);
  const ringMat=solid('ring','#75ddff');ringMat.emissiveColor=B.Color3.FromHexString('#49cbf8');ringMat.disableLighting=true;
  ring.material=ringMat;ring.parent=stage;ring.position.y=-.001;
  const innerRing=B.MeshBuilder.CreateTorus('display-ring-inner',{diameter:.95,thickness:.0045,tessellation:64},scene);
  const innerRingMat=solid('ring-inner','#ffffff');innerRingMat.emissiveColor=B.Color3.White();innerRingMat.disableLighting=true;innerRingMat.alpha=.62;
  innerRing.material=innerRingMat;innerRing.parent=stage;innerRing.position.y=.0002;
  const bottomRing=B.MeshBuilder.CreateTorus('display-ring-bottom',{diameter:1.12,thickness:.0065,tessellation:64},scene);
  const bottomRingMat=solid('ring-bottom','#b9ecff');bottomRingMat.emissiveColor=B.Color3.FromHexString('#7cdbff');bottomRingMat.disableLighting=true;bottomRingMat.alpha=.55;
  bottomRing.material=bottomRingMat;bottomRing.parent=stage;bottomRing.position.y=-.059;
  const stageParts=[stageMesh,stageTop,stageAura,ring,innerRing,bottomRing];
  const DARK_DEFAULT_PRESETS=new Set(['spotlight','tactical','magical']);
  function styleStage(theme,uiTheme='light',settingsTheme='system') {
    const preset=theme?.stagePreset || 'sky';
    const isDark=isPet
      ? uiTheme==='dark'
      : (settingsTheme==='light'?false:(settingsTheme==='dark'?true:DARK_DEFAULT_PRESETS.has(preset)));
    const accent=theme?.accentBright || '#49cbf8';
    const secondary=theme?.secondary || accent;
    const cta=theme?.cta || '#ffe273';
    const halo=theme?.haloColor || accent;
    const tctx=stageTopTex.getContext();
    tctx.clearRect(0,0,256,256);
    const tg=tctx.createRadialGradient(108,96,12,128,128,126);
    const rgbAccent=B.Color3.FromHexString(accent);
    const rgbSec=B.Color3.FromHexString(secondary);
    const rgbCta=B.Color3.FromHexString(cta);
    const ar=Math.round(rgbAccent.r*255),agC=Math.round(rgbAccent.g*255),ab=Math.round(rgbAccent.b*255);
    const secR=Math.round(rgbSec.r*255),secG=Math.round(rgbSec.g*255),secB=Math.round(rgbSec.b*255);
    const ctaR=Math.round(rgbCta.r*255),ctaG=Math.round(rgbCta.g*255),ctaB=Math.round(rgbCta.b*255);
    if(isDark && preset==='spotlight') {
      tg.addColorStop(0,'rgba(246,236,255,0.48)');
      tg.addColorStop(.52,'rgba(116,94,160,0.44)');
      tg.addColorStop(.86,'rgba(202,158,255,0.36)');
      tg.addColorStop(1,'rgba(255,244,255,0.82)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#2f2a4a');
      stageSideMat.emissiveColor=B.Color3.FromHexString(theme?.accentDeep || '#4c2c7a').scale(.44);
      stageSideMat.alpha=.78;
    } else if(isDark && preset==='tactical') {
      tg.addColorStop(0,`rgba(${Math.round(145+ar*.42)},${Math.round(160+agC*.36)},${Math.round(178+ab*.30)},0.34)`);
      tg.addColorStop(.50,'rgba(14,34,62,0.72)');
      tg.addColorStop(.84,`rgba(${ar},${agC},${ab},0.34)`);
      tg.addColorStop(1,`rgba(${Math.round(175+ar*.3)},${Math.round(188+agC*.25)},${Math.round(202+ab*.2)},0.84)`);
      stageSideMat.diffuseColor=B.Color3.FromHexString('#0d223d');
      stageSideMat.emissiveColor=rgbAccent.scale(.34);
      stageSideMat.alpha=.82;
    } else if(isDark && preset==='magical') {
      tg.addColorStop(0,'rgba(255,242,255,0.46)');
      tg.addColorStop(.48,`rgba(${Math.round(46+ar*.28)},${Math.round(26+agC*.22)},${Math.round(92+ab*.28)},0.56)`);
      tg.addColorStop(.82,`rgba(${secR},${secG},${secB},0.36)`);
      tg.addColorStop(1,`rgba(${Math.round(200+ctaR*.2)},${Math.round(190+ctaG*.24)},${Math.round(215+ctaB*.15)},0.86)`);
      stageSideMat.diffuseColor=B.Color3.FromHexString('#2e1c54');
      stageSideMat.emissiveColor=B.Color3.Lerp(rgbAccent,rgbSec,.45).scale(.42);
      stageSideMat.alpha=.80;
    } else if(isDark && preset==='track') {
      tg.addColorStop(0,'rgba(222,244,255,0.44)');
      tg.addColorStop(.52,'rgba(32,58,98,0.58)');
      tg.addColorStop(.84,'rgba(128,186,238,0.40)');
      tg.addColorStop(1,'rgba(248,244,232,0.86)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#1e375e');
      stageSideMat.emissiveColor=B.Color3.FromHexString('#3b7cb8').scale(.40);
      stageSideMat.alpha=.80;
    } else if(isDark && preset==='beach') {
      tg.addColorStop(0,'rgba(196,248,255,0.46)');
      tg.addColorStop(.50,'rgba(28,116,148,0.52)');
      tg.addColorStop(.84,'rgba(98,224,244,0.42)');
      tg.addColorStop(1,'rgba(220,252,255,0.86)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#144862');
      stageSideMat.emissiveColor=B.Color3.FromHexString('#1a8fb0').scale(.48);
      stageSideMat.alpha=.80;
    } else if(isDark) {
      tg.addColorStop(0,'rgba(232,248,255,0.44)');
      tg.addColorStop(.54,`rgba(${Math.round(ar*.42)},${Math.round(agC*.52)},${Math.round(ab*.62)},0.44)`);
      tg.addColorStop(.86,`rgba(${ar},${agC},${ab},0.38)`);
      tg.addColorStop(1,'rgba(236,251,255,0.86)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#1b3650');
      stageSideMat.emissiveColor=B.Color3.FromHexString(theme?.accentDeep || '#1378a6').scale(.48);
      stageSideMat.alpha=.78;
    } else if(preset==='beach') {
      tg.addColorStop(0,'rgba(255,253,245,0.92)');
      tg.addColorStop(.46,'rgba(164,244,252,0.82)');
      tg.addColorStop(.80,'rgba(82,216,238,0.72)');
      tg.addColorStop(1,'rgba(255,248,228,0.98)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#94e4f0');
      stageSideMat.emissiveColor=B.Color3.FromHexString('#48d4ea').scale(.34);
      stageSideMat.alpha=.80;
    } else if(preset==='track') {
      tg.addColorStop(0,'rgba(255,254,252,0.96)');
      tg.addColorStop(.52,'rgba(236,248,255,0.90)');
      tg.addColorStop(.82,'rgba(244,186,168,0.80)');
      tg.addColorStop(1,'rgba(255,252,244,0.98)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#f0b6a2');
      stageSideMat.emissiveColor=B.Color3.FromHexString('#e48876').scale(.24);
      stageSideMat.alpha=.82;
    } else if(preset==='tactical') {
      tg.addColorStop(0,'rgba(255,255,255,0.96)');
      tg.addColorStop(.56,'rgba(234,245,254,0.90)');
      tg.addColorStop(.86,`rgba(${Math.round(150+ar*.38)},${Math.round(166+agC*.34)},${Math.round(180+ab*.30)},0.74)`);
      tg.addColorStop(1,'rgba(255,255,255,0.98)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#bedcf0');
      stageSideMat.emissiveColor=rgbAccent.scale(.32);
      stageSideMat.alpha=.80;
    } else if(preset==='magical') {
      tg.addColorStop(0,'rgba(255,252,255,0.96)');
      tg.addColorStop(.50,`rgba(${Math.round(212+ar*.16)},${Math.round(196+agC*.20)},${Math.round(220+ab*.14)},0.88)`);
      tg.addColorStop(.84,`rgba(${Math.round(180+secR*.28)},${Math.round(170+secG*.28)},${Math.round(202+secB*.20)},0.78)`);
      tg.addColorStop(1,'rgba(255,250,236,0.98)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#ebd2f6');
      stageSideMat.emissiveColor=B.Color3.Lerp(rgbAccent,rgbSec,.45).scale(.30);
      stageSideMat.alpha=.80;
    } else {
      tg.addColorStop(0,'rgba(255,255,255,0.95)');
      tg.addColorStop(.60,'rgba(234,248,255,0.89)');
      tg.addColorStop(.88,`rgba(${Math.round(140+ar*.42)},${Math.round(150+agC*.4)},${Math.round(156+ab*.38)},0.76)`);
      tg.addColorStop(1,'rgba(255,255,255,0.98)');
      stageSideMat.diffuseColor=B.Color3.FromHexString('#c7e6f7');
      stageSideMat.emissiveColor=rgbAccent.scale(.38);
      stageSideMat.alpha=.78;
    }
    tctx.fillStyle=tg;tctx.beginPath();tctx.arc(128,128,126,0,Math.PI*2);tctx.fill();
    if(preset==='beach') {
      // Subtle translucent sea-foam caustic water ripple rings on the acrylic cap.
      tctx.save();tctx.beginPath();tctx.arc(128,128,122,0,Math.PI*2);tctx.clip();
      tctx.strokeStyle=isDark?'rgba(164,246,255,0.22)':'rgba(255,255,255,0.52)';
      tctx.lineWidth=3.2;
      tctx.beginPath();tctx.arc(128,128,74,0.3,2.35);tctx.stroke();
      tctx.beginPath();tctx.arc(128,128,98,3.25,5.35);tctx.stroke();
      tctx.restore();
    } else if(preset==='track') {
      // Athletic running-lane arc lines & crisp starting-line dashes on the acrylic cap.
      tctx.save();tctx.beginPath();tctx.arc(128,128,122,0,Math.PI*2);tctx.clip();
      tctx.strokeStyle=isDark?'rgba(255,244,218,0.36)':'rgba(255,255,255,0.82)';
      tctx.lineWidth=2.6;
      for(const rad of [74,90,106]) {
        tctx.beginPath();tctx.arc(128,128,rad,0.18,Math.PI-0.18);tctx.stroke();
        tctx.beginPath();tctx.arc(128,128,rad,Math.PI+0.18,Math.PI*2-0.18);tctx.stroke();
      }
      tctx.strokeStyle=isDark?'rgba(255,226,147,0.45)':'rgba(239,135,150,0.42)';
      tctx.lineWidth=2;
      tctx.beginPath();tctx.moveTo(128,16);tctx.lineTo(128,56);tctx.moveTo(128,200);tctx.lineTo(128,240);tctx.stroke();
      tctx.restore();
    } else if(preset==='tactical') {
      // Precision holographic telemetry reticle, segmented arcs & cardinal ticks.
      tctx.save();tctx.beginPath();tctx.arc(128,128,122,0,Math.PI*2);tctx.clip();
      tctx.strokeStyle=isDark?`rgba(${ar},${agC},${ab},0.48)`:`rgba(${ar},${agC},${ab},0.55)`;
      tctx.lineWidth=2;
      tctx.setLineDash([14,8]);
      tctx.beginPath();tctx.arc(128,128,98,0,Math.PI*2);tctx.stroke();
      tctx.setLineDash([]);
      tctx.lineWidth=1.5;
      tctx.beginPath();tctx.arc(128,128,74,0,Math.PI*2);tctx.stroke();
      for(let i=0;i<12;i++) {
        const a=i*Math.PI/6;
        const r0=i%3===0?82:92,r1=114;
        tctx.beginPath();
        tctx.moveTo(128+Math.cos(a)*r0,128+Math.sin(a)*r0);
        tctx.lineTo(128+Math.cos(a)*r1,128+Math.sin(a)*r1);
        tctx.stroke();
      }
      tctx.restore();
    } else if(preset==='magical') {
      // Delicate 8-point celestial star filigree & perimeter star-nodes.
      tctx.save();tctx.beginPath();tctx.arc(128,128,122,0,Math.PI*2);tctx.clip();
      tctx.strokeStyle=isDark?`rgba(${ctaR},${ctaG},${ctaB},0.48)`:`rgba(${ar},${agC},${ab},0.44)`;
      tctx.lineWidth=1.8;
      tctx.beginPath();tctx.arc(128,128,104,0,Math.PI*2);tctx.stroke();
      tctx.beginPath();tctx.arc(128,128,92,0,Math.PI*2);tctx.stroke();
      for(let k=0;k<2;k++) {
        const rot=k*Math.PI/4;
        tctx.beginPath();
        for(let i=0;i<4;i++) {
          const a=rot+i*Math.PI/2;
          const x=128+Math.cos(a)*92,y=128+Math.sin(a)*92;
          if(i===0)tctx.moveTo(x,y);else tctx.lineTo(x,y);
        }
        tctx.closePath();tctx.stroke();
      }
      tctx.fillStyle=isDark?'rgba(255,246,196,0.68)':`rgba(${secR},${secG},${secB},0.55)`;
      for(let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        tctx.beginPath();tctx.arc(128+Math.cos(a)*104,128+Math.sin(a)*104,2.8,0,Math.PI*2);tctx.fill();
      }
      tctx.restore();
    }
    // Subtle glossy diagonal acrylic sweep across top cap.
    tctx.save();tctx.beginPath();tctx.arc(128,128,122,0,Math.PI*2);tctx.clip();
    const sg=tctx.createLinearGradient(32,20,210,196);
    sg.addColorStop(0,'rgba(255,255,255,0)');
    sg.addColorStop(.42,isDark?'rgba(255,245,255,0.18)':'rgba(255,255,255,0.42)');
    sg.addColorStop(.56,'rgba(255,255,255,0)');
    tctx.fillStyle=sg;tctx.fillRect(0,0,256,256);tctx.restore();
    stageTopTex.update();

    const actx=stageAuraTex.getContext();
    actx.clearRect(0,0,256,256);
    const ag=actx.createRadialGradient(128,128,46,128,128,126);
    const rgb=B.Color3.FromHexString(halo);
    const r=Math.round(rgb.r*255),g=Math.round(rgb.g*255),b=Math.round(rgb.b*255);
    ag.addColorStop(0,`rgba(${r},${g},${b},${isDark?.42:.28})`);
    ag.addColorStop(.62,`rgba(${r},${g},${b},${isDark?.16:.10})`);
    ag.addColorStop(1,`rgba(${r},${g},${b},0)`);
    actx.fillStyle=ag;actx.fillRect(0,0,256,256);
    stageAuraTex.update();

    const ringCol=B.Color3.FromHexString(isDark?'#efe4ff':accent);
    ringMat.diffuseColor=ringCol;ringMat.emissiveColor=isDark?B.Color3.Lerp(B.Color3.FromHexString(accent),B.Color3.White(),.45):ringCol;
    innerRingMat.alpha=isDark?.46:.72;
    bottomRingMat.emissiveColor=B.Color3.FromHexString(halo);
    bottomRingMat.alpha=isDark?.62:.48;
  }
  const wantsStage=()=>!isPet || !!settings.stage;
  styleStage(null,'light');
  stage.setEnabled(false);
  const persistentMeshes=new Set(scene.meshes);
  const persistentNodes=new Set(scene.transformNodes);
  const persistentSkeletons=new Set(scene.skeletons);
  const persistentGroups=new Set(scene.animationGroups);

  let active=null,current=null,catalog=[],snapshot=null,settings={fps:30,yaw:0,stage:false};
  let ready=false,mode='auto',held=false,sequence=0,timer=null,behaviorKey='';
  let completedTurn='',completedForm='daily',pickupOriginForm='daily';
  let currentForm='daily',lastRevision=0,microAt=0,busyScript=false,lastNight=0;
  let napping=false,idleActivity=null;
  let dirty=true,surfaceVisible=true,pointerId=null,pointerDown=null,previewYaw=null;
  let lastPointer=null,lastHit=false,alphaPixels=null,alphaAt=0,alphaDirty=true,lastReport=0;
  let zoomTimer=null,zoomDelta=0,fade=null,blend=null,haloPulse=0;
  let lastTime=performance.now(),shadowAmount=1,headingGoal=Math.PI/2,configuredFPS=30,activeUntil=0;
  let swingAngle=0,swingVel=0,swingGoal=0,lastDragVx=0,dragVelAt=0,landPhase=0,savedRoot=null,exZoom=null;
  let bustOverride=null;
  const rub={lastX:null,dir:0,turns:[],cooldownAt:-6000,lastAt:0};
  const tmpAxis=new B.Vector3(),tmpPivot=new B.Vector3(),tmpOffset=new B.Vector3(),tmpQuat=new B.Quaternion(),tmpMat=new B.Matrix();
  let viewHeight=1.5,goalHeight=1.5,humanMetrics=null,largeMetrics=null,humanViewHeight=1.5,groundY=0;
  let stageInsetR=!isPet?Math.max(0,Number(document.documentElement.dataset.stageInsetR) || 0):0;
  let goalStageInsetR=stageInsetR;
  let scaleDiag={};
  let shadowBaseScale=1,stageBaseScale=1;
  const target=new B.Vector3(0,.5,0),goalTarget=target.clone();
  const screenPoint=new B.Vector3(),identity=B.Matrix.Identity(),projectViewport=new B.Viewport(0,0,1,1);
  const counters={renders:0,alphaReads:0,resizes:0,plays:0,fades:0,crossfades:0,wrapBlends:0,exitBlends:0,gazeMessages:0,stickers:0,rubs:0,cutins:0,characterLoads:0,activities:0,rares:0,naps:0,wakes:0,skits:0,shyReactions:0};
  const alphaCanvas=document.createElement('canvas');alphaCanvas.width=96;alphaCanvas.height=112;
  const alphaContext=alphaCanvas.getContext('2d',{willReadFrequently:true});
  const touchTimes=[],gentleTouches=[];
  const motionGate=new TokiRhythm.MotionGate({apply:()=>applyBehavior(true)});
  const F=window.SchaleFurniture;
  let preference=null,displayFor=0,nextVisit=75,walking=false,interactions=0;
  function refitFurniture() {
    if(current && ready)fit(framing.get(current.clip.id));
    dirty=true;alphaDirty=true;
  }
  const furniture=new window.SchaleFurnitureView(scene,shadow,refitFurniture,label=>{
    refitFurniture();
    window.dispatchEvent(new CustomEvent('furniture-error',{detail:label+' 加载失败，请检查家具包'}));
  });
  function stageTrial() {return !isPet && document.body.dataset.panelTab==='furniture';}
  function canFurnish() {
    return ready && !held && !walking && !bustOverride && mode==='auto' && !C.isLargeForm(current?.clip.form) &&
      F.allowed(preference,isPet?'desktop':'stage',snapshot.state);
  }
  function refreshFurniture() {
    if(!ready || !pack)return;
    const pref=F.choice(pack,settings);
    if(!preference || ['id','display','side','scope'].some(k=>pref[k]!==preference[k])) {
      displayFor=0;nextVisit=75;
    }
    preference=pref;
    const available=canFurnish();
    if(!available || settings.reducedMotion)displayFor=0;
    if(available && (stageTrial() || pref.display==='pinned' || displayFor>0 || pref.prop.mode==='focus')) {
      furniture.show(pack,pref);
    } else if(furniture.key) {
      furniture.clear();refitFurniture();
    }
  }
  function interactFurniture(automatic=false) {
    if(!preference || !canFurnish() || paused() || settings.reducedMotion || busyScript)return false;
    if(automatic && (idleActivity || napping || !settings.autonomous))return false;
    const p=preference.prop;
    displayFor=16;nextVisit=180+Math.random()*90;
    furniture.show(pack,preference);
    const token=sequence;
    furniture.trigger(()=>{
      interactions++;markActive(4600);dirty=true;
      if(snapshot.state!=='idle' || token!==sequence || paused() || settings.reducedMotion)return;
      const clip=catalog.some(c=>!c.auxiliary && c.name===p.characterClip)?p.characterClip:C.reaction('touch',currentForm)[0];
      if(clip)runActivity({id:'furniture-'+p.id,clips:[clip],quietSwap:true});
      if(settings.gaze)gaze.point({x:preference.side==='left'?-.64:.64,y:.28,source:'script',durationMs:2200});
      emitSticker(p.builtin==='piano'?'note':'heart',!automatic);
      if(!automatic)bubble?.say(p.builtin==='piano'?'piano':p.builtin==='tea-cart'?'tea':'activity',3200,true);
    });
    return true;
  }
  function tickFurniture(dt) {
    if(!preference?.prop || bustOverride)return false;
    if(!paused() && !settings.reducedMotion) {
      if(displayFor>0){
        displayFor=Math.max(0,displayFor-dt);
        if(!displayFor)refreshFurniture();
      } else if(settings.autonomous && preference.display!=='off' && !stageTrial() && snapshot.state==='idle') {
        nextVisit-=dt;
        if(nextVisit<=0) {
          nextVisit=10;
          if(!lastHit)interactFurniture(true);
        }
      }
    }
    return furniture.tick(dt,paused(),settings.reducedMotion);
  }
  if(!isPet) {
    window.addEventListener('furniture-tab',refreshFurniture);
    window.addEventListener('furniture-interact',()=>{
      if(!interactFurniture())window.dispatchEvent(new CustomEvent('furniture-error',{detail:'待机时可以互动，请先恢复跟随并开启动作'}));
    });
  }
  const celebrated=new Set(),motionHistory=[];
  let lastTouchMotion=-Infinity;

  function categoryFor(adapter,name,formKey) {
    if(adapter.isDaily(formKey) || /^Cafe_/.test(name))return '日常';
    if(/Formation|Public/.test(name))return '互动';
    if(/Victory/.test(name))return '胜利';
    if(/Move/.test(name))return '移动';
    if(/Vital/.test(name))return '特殊';
    return '战斗';
  }
  function clipOrderFor(adapter,clip) {
    const n=clip.name;
    const families=['Cafe_Idle','Cafe_Reaction','Cafe_Walk','Formation','Normal_Idle','Normal_Callsign',
      'Public','Exs','Normal_Attack','Normal_Reload','Move','Victory','Vital_Panic','Vital_Retreat','Vital_Dying','Vital_Death','FormRelease'];
    let family=families.findIndex(f=>n.startsWith(f));if(family<0)family=99;
    const phase=/Start/i.test(n)?0:/Ing/i.test(n)?1:/Delay/i.test(n)?2:/End/i.test(n)?3:/Idle/i.test(n)?1:/Release/i.test(n)?4:0;
    const formIdx=Math.max(0,adapter.forms.findIndex(f=>f.key===clip.form));
    return (clip.auxiliary?100000:0)+family*100+formIdx*10+phase;
  }
  function restPose(container) {
    const transforms=[...container.transformNodes,...container.meshes].map(node=>({node,
      position:node.position.clone(),scale:node.scaling.clone(),rotation:node.rotation.clone(),quaternion:node.rotationQuaternion?.clone()}));
    const morphs=[];
    for(const manager of container.morphTargetManagers)for(let i=0;i<manager.numTargets;i++) {
      const target=manager.getTarget(i);morphs.push([target,target.influence]);
    }
    return () => {
      for(const item of transforms) {
        item.node.position.copyFrom(item.position);item.node.scaling.copyFrom(item.scale);item.node.rotation.copyFrom(item.rotation);
        if(item.quaternion)item.node.rotationQuaternion.copyFrom(item.quaternion);
      }
      for(const [target,value] of morphs)target.influence=value;
    };
  }
  function findGeometryMeshes(container,name) {
    // Babylon splits glTF meshes with multiple materials into primitive children.
    return container.meshes.filter(mesh=>mesh.getTotalVertices()>0 && !mesh.metadata?.decoration &&
      (mesh.name===name || (mesh.parent?.name===name && mesh.name.startsWith(name+'_primitive'))));
  }
  async function loadModel(modelSpec,toonSpec,adapter,gen) {
    const container=await B.SceneLoader.LoadAssetContainerAsync(modelSpec.rootUrl,modelSpec.fileName,scene);
    if(gen!==loadGeneration) {
      container.removeAllFromScene();
      container.dispose();
      return null;
    }
    container.animationGroups.forEach(group=>group.stop(true));
    // Fill omitted constant tracks so weighted crossfading always drives a full pose.
    const animatedProperties=new Map();
    for(const group of container.animationGroups)for(const track of group.targetedAnimations) {
      let properties=animatedProperties.get(track.target);
      if(!properties){properties=new Map();animatedProperties.set(track.target,properties);}
      const property=track.animation.targetProperty;
      if(!properties.has(property)) {
        const value=track.target[property];
        if(value!==undefined)properties.set(property,{value:value?.clone?value.clone():value,type:track.animation.dataType});
      }
    }
    for(const group of container.animationGroups) {
      group.tokiRest=[];
      const existing=new Map();
      for(const track of group.targetedAnimations) {
        if(!existing.has(track.target))existing.set(track.target,new Set());
        existing.get(track.target).add(track.animation.targetProperty);
      }
      const rate=group.targetedAnimations[0]?.animation.framePerSecond || 60;
      for(const [target,properties] of animatedProperties)for(const [property,rest] of properties) {
        if(existing.get(target)?.has(property))continue;
        const animation=new B.Animation(`rest-${property}`,property,rate,rest.type,B.Animation.ANIMATIONLOOPMODE_CYCLE);
        animation.setKeys([{frame:group.from,value:rest.value},{frame:group.to,value:rest.value}]);
        group.tokiRest.push({animation,target,property,value:rest.value});
      }
    }
    const plugins=TokiToon.apply(container,toonSpec);
    const excludeRe=new RegExp(modelSpec.outlineExcludePattern || 'Eye|Mouth|Eyebrow|Halo|Frill','i');
    const outlineColor=B.Color3.FromHexString(toonSpec?.outlineColor || '#1c2638');
    const baseOutlineWidth=Number.isFinite(toonSpec?.outlineWidth)?toonSpec.outlineWidth:.0011;
    const outlineMeshes=[];
    for(const mesh of container.meshes) {
      mesh.alwaysSelectAsActiveMesh=true;mesh.isPickable=false;
      const mat=mesh.material;
      const isAlphaBlend=mat && mat.transparencyMode===B.Material.MATERIAL_ALPHABLEND;
      if(mesh.getTotalVertices()>0 && !isAlphaBlend && !excludeRe.test(mat?.name || '')) {
        mesh.renderOutline=true;mesh.outlineColor=outlineColor;mesh.outlineWidth=baseOutlineWidth;
        mesh.metadata={...(mesh.metadata || {}),baseOutline:baseOutlineWidth};
        outlineMeshes.push(mesh);
      }
    }
    const root=container.rootNodes[0] || container.meshes[0];
    if(Number.isFinite(modelSpec.scaleBias) && modelSpec.scaleBias!==1) {
      root.scaling.scaleInPlace(modelSpec.scaleBias);
      root.computeWorldMatrix(true);
      const inv=1/Math.abs(root.scaling.y || 1);
      for(const mesh of outlineMeshes)mesh.metadata.baseOutline=baseOutlineWidth*inv;
    }
    const morphSet=new Set(modelSpec.morphSwitches || []);
    const hiddenForms=[...morphSet].flatMap(name=>findGeometryMeshes(container,name))
      .filter(mesh=>mesh.morphTargetManager?.numTargets===1);
    const scaleSwitches=(modelSpec.scaleSwitches || []).map(sw=>({
      meshName:sw.mesh,
      meshes:findGeometryMeshes(container,sw.mesh),
      node:container.transformNodes.find(n=>n.name===sw.node) || null,
      threshold:Number.isFinite(sw.threshold)?sw.threshold:.01,
    })).filter(sw=>sw.meshes.length && sw.node);
    for(const sw of scaleSwitches)sw.defaultScale=sw.node.scaling.clone();

    const model={
      container,key:modelSpec.key,spec:modelSpec,root,plugins,outlineMeshes,reset:restPose(container),
      hiddenForms,scaleSwitches,
      bodyRe:new RegExp(modelSpec.bodyMeshPattern || 'Body'),
      topRe:new RegExp(modelSpec.topMeshPattern || 'Body|Hair'),
    };
    const formTargets=new Set(hiddenForms.map(mesh=>mesh.morphTargetManager.getTarget(0)));
    const switchNodes=new Set(scaleSwitches.map(sw=>sw.node));
    model.visibilityDefaults=new Map([...formTargets].map(target=>[target,target.influence]));
    const modelClips=[];
    container.animationGroups.forEach((group,index)=>{
      group.tokiSwitches=[...group.targetedAnimations,...group.tokiRest].filter(a=>
        formTargets.has(a.target) || (switchNodes.has(a.target) && a.animation.targetProperty==='scaling'));
      group.tokiFPS=group.targetedAnimations[0]?.animation.framePerSecond || 60;
      let maxRotDeg=0;
      for(const track of group.targetedAnimations) {
        if(track.animation.targetProperty!=='rotationQuaternion')continue;
        const keys=track.animation.getKeys();
        if(keys.length<2)continue;
        const q0=keys[0].value,q1=keys[keys.length-1].value;
        if(!q0?.length || !q1?.length)continue;
        const l0=q0.length() || 1,l1=q1.length() || 1;
        const dot=Math.min(1,Math.abs(B.Quaternion.Dot(q0,q1)/(l0*l1)));
        const deg=2*Math.acos(dot)*180/Math.PI;
        if(deg>maxRotDeg)maxRotDeg=deg;
      }
      const duration=Math.round(group.getLength()*1000)/1000;
      group.tokiSeamDeg=Math.round(maxRotDeg*10)/10;
      group.tokiNeedsWrap=maxRotDeg>=8 && duration>=0.55;
      const formKey=adapter.clipForm(group.name,modelSpec.key);
      const auxiliary=adapter.isAuxiliary(group.name);
      modelClips.push({
        id:`${modelSpec.key}:${index}`,name:group.name,label:adapter.clipLabel(group.name,modelSpec.key),
        model:modelSpec.key,form:formKey,category:categoryFor(adapter,group.name,formKey),
        duration,seamDeg:group.tokiSeamDeg,auxiliary,
      });
    });
    model.haloGlow=TokiToon.haloGlow(scene,container,modelSpec,toonSpec);
    model.halo=modelSpec.haloNode?container.transformNodes.find(node=>node.name===modelSpec.haloNode):null;
    model.head=container.transformNodes.find(node=>node.name===(modelSpec.headBone || 'Bip001 Head'));
    const footNames=new Set(modelSpec.footBones || ['Bip001 L Foot','Bip001 R Foot']);
    model.feet=container.transformNodes.filter(node=>footNames.has(node.name));
    model.weaponMeshes=(modelSpec.weaponMeshes || []).flatMap(name=>findGeometryMeshes(container,name));
    container.removeAllFromScene();
    return {model,clips:modelClips};
  }
  function hiddenOverrideSet() {
    if(!current)return null;
    const override=C.clipOverride(current.clip.name);
    const formKey=held?pickupOriginForm:currentForm;
    const names=[
      ...(override?.hideMeshes || []),
      ...(override?.hideMeshesWhenForm?.[formKey] || []),
      ...(idleActivity?.hideMeshes || []),
    ];
    return names.length?new Set(names):null;
  }
  function updateVisibility() {
    if(!active)return;
    if(current && blend) {
      // Visibility tracks (morph shrink & tiny-scale switches) snap cleanly instead of half-shrinking.
      for(const [target,value] of active.visibilityDefaults)target.influence=value;
      for(const sw of active.scaleSwitches)sw.node.scaling.copyFrom(sw.defaultScale);
      const frame=current.group.getCurrentFrame();
      for(const track of current.group.tokiSwitches) {
        if(track.animation.targetProperty==='influence')track.target.influence=track.animation.evaluate(frame);
        else {
          const keys=track.animation.getKeys();
          let next=1;
          while(next<keys.length-1 && keys[next].frame<frame)next++;
          const a=keys[next-1],b=keys[next];
          const amount=a.interpolation===B.AnimationKeyInterpolation.STEP?0:Math.max(0,Math.min(1,(frame-a.frame)/(b.frame-a.frame || 1)));
          B.Vector3.LerpToRef(a.value,b.value,amount,track.target.scaling);
        }
      }
    }
    const forcedHide=hiddenOverrideSet();
    if(active.overridden) {
      for(const [mesh,visible] of active.overridden)mesh.isVisible=visible;
      active.overridden.clear();
    }
    for(const mesh of active.hiddenForms) {
      mesh.isVisible=(!forcedHide?.has(mesh.name)) && mesh.morphTargetManager.getTarget(0).influence<.5;
    }
    for(const sw of active.scaleSwitches) {
      const s=sw.node.scaling;
      const shown=(!forcedHide?.has(sw.meshName)) && Math.max(Math.abs(s.x),Math.abs(s.y),Math.abs(s.z))>=sw.threshold;
      for(const mesh of sw.meshes)mesh.isVisible=shown;
    }
    if(forcedHide) {
      for(const name of forcedHide) {
        if(active.scaleSwitches.some(sw=>sw.meshName===name))continue;
        for(const mesh of findGeometryMeshes(active.container,name)) {
          active.overridden??=new Map();
          if(!active.overridden.has(mesh))active.overridden.set(mesh,mesh.isVisible);
          mesh.isVisible=false;
        }
      }
    }
  }
  function applyBodyMotion() {
    savedRoot=null;
    const root=active?.root;
    if(!root || !ready || settings.reducedMotion || bustOverride)return;
    const bounce=landPhase>0?Math.sin(landPhase*Math.PI*2.2)*Math.exp(-landPhase*9.2):0;
    if(Math.abs(swingAngle)<.0005 && Math.abs(bounce)<.0005)return;
    savedRoot={
      pos:root.position.clone(),
      scale:root.scaling.clone(),
      rot:root.rotation.clone(),
      quat:root.rotationQuaternion?.clone() || null,
    };
    if(!root.rotationQuaternion)root.rotationQuaternion=B.Quaternion.FromEulerVector(root.rotation);
    if(Math.abs(swingAngle)>=.0005) {
      target.subtractToRef(camera.position,tmpAxis);
      tmpAxis.y=0;
      if(tmpAxis.lengthSquared()>.0001)tmpAxis.normalize();
      else tmpAxis.set(0,0,-1);
      B.Quaternion.RotationAxisToRef(tmpAxis,swingAngle,tmpQuat);
      tmpPivot.set(stage.position.x,groundY+(active.pivotHeight || .80),stage.position.z);
      root.position.subtractToRef(tmpPivot,tmpOffset);
      B.Matrix.FromQuaternionToRef(tmpQuat,tmpMat);
      B.Vector3.TransformCoordinatesToRef(tmpOffset,tmpMat,tmpOffset);
      tmpPivot.addToRef(tmpOffset,root.position);
      tmpQuat.multiplyToRef(root.rotationQuaternion,root.rotationQuaternion);
    }
    if(Math.abs(bounce)>=.0005) {
      const sy=1-bounce*.068,sx=1+bounce*.038;
      root.scaling.multiplyInPlace(new B.Vector3(sx,sy,sx));
      root.position.y=groundY+(root.position.y-groundY)*sy;
    }
  }
  function restoreBodyMotion() {
    if(!savedRoot || !active?.root)return;
    const root=active.root;
    root.position.copyFrom(savedRoot.pos);
    root.scaling.copyFrom(savedRoot.scale);
    root.rotation.copyFrom(savedRoot.rot);
    if(savedRoot.quat)root.rotationQuaternion.copyFrom(savedRoot.quat);
    else root.rotationQuaternion=null;
    savedRoot=null;
  }
  scene.onAfterAnimationsObservable.add(()=>{updateVisibility();if(ready && !bustOverride){gaze.apply(active);applyBodyMotion();}});
  scene.onAfterRenderObservable.add(()=>{restoreBodyMotion();gaze.restore();});
  function render() {scene.render();counters.renders++;dirty=false;alphaDirty=true;}
  // This in-memory thumbnail samples only the model canvas, never the desktop.
  function announceReady() {
    let portrait=null;
    if(!isPet && !pack.avatarUrl && active?.head && !furniture.entry && canvas.width && canvas.clientWidth) {
      const point=projectNode(active.head);
      const side=Math.max(1,Math.round(canvas.height*(active.bodyHeight>0?active.bodyHeight:1)*.98/viewHeight));
      const x=point.x*canvas.width/canvas.clientWidth-side*.5;
      const y=point.y*canvas.height/canvas.clientHeight-side*.68;
      const thumb=document.createElement('canvas');thumb.width=thumb.height=180;
      const ctx=thumb.getContext('2d');
      if(ctx && Number.isFinite(x+y+side)) {
        ctx.drawImage(canvas,x,y,side,side,0,0,180,180);
        portrait=thumb.toDataURL('image/png');
      }
    }
    window.dispatchEvent(new CustomEvent('toki-ready',{detail:{catalog,character:pack,portrait}}));
  }
  function indexedBounds(model,excluded=null) {
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    const local=new B.Vector3(),world=new B.Vector3();
    model.container.skeletons.forEach(s=>s.prepare());
    for(const mesh of model.container.meshes) {
      if(!mesh.getTotalVertices() || !mesh.isVisible || mesh.metadata?.decoration || excluded?.has(mesh))continue;
      mesh.computeWorldMatrix(true);
      const positions=mesh.getPositionData(true,true),rawIdx=mesh.getIndices();
      if(!positions || !rawIdx?.length)continue;
      const seen=new Uint8Array(positions.length/3);
      const wm=mesh.getWorldMatrix();
      for(let i=0;i<rawIdx.length;i++) {
        const idx=rawIdx[i];
        if(seen[idx])continue;
        seen[idx]=1;
        B.Vector3.FromArrayToRef(positions,idx*3,local);
        B.Vector3.TransformCoordinatesToRef(local,wm,world);
        if(world.x<minX)minX=world.x;if(world.x>maxX)maxX=world.x;
        if(world.y<minY)minY=world.y;if(world.y>maxY)maxY=world.y;
        if(world.z<minZ)minZ=world.z;if(world.z>maxZ)maxZ=world.z;
      }
    }
    if(!Number.isFinite(minY))return {min:new B.Vector3(-.3,0,-.3),max:new B.Vector3(.3,1,.3)};
    return {min:new B.Vector3(minX,minY,minZ),max:new B.Vector3(maxX,maxY,maxZ)};
  }
  function stopAll() {
    blend=null;
    for(const model of models.values())for(const group of model.container.animationGroups) {
      group.tokiRestGroup?.stop(true);
      group.tokiAlt?.onAnimationGroupEndObservable.clear();
      group.tokiAlt?.stop(true);
      if(group.tokiAlt)group.tokiAlt.weight=-1;
      group.onAnimationGroupEndObservable.clear();group.stop(true);group.weight=-1;
    }
  }
  function getWrapClone(baseGroup) {
    if(!baseGroup.tokiAlt) {
      const alt=baseGroup.clone(`${baseGroup.name}-wrap`,target=>target);
      alt.stop(true);alt.weight=-1;
      alt.tokiRest=baseGroup.tokiRest;
      alt.tokiSwitches=baseGroup.tokiSwitches;
      alt.tokiFPS=baseGroup.tokiFPS;
      alt.tokiSeamDeg=baseGroup.tokiSeamDeg;
      alt.tokiNeedsWrap=baseGroup.tokiNeedsWrap;
      baseGroup.tokiAlt=alt;
    }
    return baseGroup.tokiAlt;
  }
  function markActive(ms=2400) {activeUntil=Math.max(activeUntil,performance.now()+ms);}
  function remainingSeconds(group) {
    if(!group)return Infinity;
    return (group.to-group.getCurrentFrame())/(group.tokiFPS || 60);
  }
  function applyRest(group) {
    for(const {target,property,value} of group.tokiRest) {
      if(target[property]?.copyFrom)target[property].copyFrom(value);
      else target[property]=value;
    }
  }
  function blendRest(group) {
    if(!group.tokiRest.length)return null;
    if(!group.tokiRestGroup) {
      group.tokiRestGroup=new B.AnimationGroup(`${group.name}-transition-rest`,scene);
      for(const {animation,target} of group.tokiRest)group.tokiRestGroup.addTargetedAnimation(animation,target);
    }
    const rest=group.tokiRestGroup;rest.stop(true);rest.weight=0;rest.start(true,1,group.from,group.to);
    return rest;
  }
  function finishBlend() {
    if(!blend)return;
    blend.old.stop(true);blend.rest?.stop(true);applyRest(blend.next);
    blend.next.weight=-1;blend=null;
  }
  function chooseModel(key) {
    const model=models.get(key);
    if(active!==model) {
      active?.container.removeAllFromScene();model.container.addAllToScene();active=model;
    }
    return model;
  }
  function sampleStand(model) {
    const clip=catalog.find(item=>item.model===model.key && item.name===model.spec.standClip && !item.auxiliary) ||
      catalog.find(item=>item.model===model.key && /Cafe_Idle|Formation_Idle|Normal_Idle/.test(item.name) && !item.auxiliary) ||
      catalog.find(item=>item.model===model.key && !item.auxiliary);
    if(!clip)return null;
    stopAll();chooseModel(model.key);model.reset();
    const group=model.container.animationGroups[Number(clip.id.split(':')[1])];
    group.start(false);group.pause();
    group.goToFrame(group.from+(group.to-group.from)*.5);render();
    let sole=Infinity,top=-Infinity;
    const local=new B.Vector3(),world=new B.Vector3();
    for(const mesh of model.container.meshes) {
      if(!mesh.isVisible || !mesh.getTotalVertices() || mesh.metadata?.decoration)continue;
      const isBody=model.bodyRe.test(mesh.name),isTop=model.topRe.test(mesh.name);
      if(!isBody && !isTop)continue;
      const positions=mesh.getPositionData(true,true),rawIdx=mesh.getIndices();
      if(!positions || !rawIdx?.length)continue;
      const seen=new Uint8Array(positions.length/3),wm=mesh.getWorldMatrix();
      for(let i=0;i<rawIdx.length;i++) {
        const idx=rawIdx[i];
        if(seen[idx])continue;
        seen[idx]=1;
        B.Vector3.FromArrayToRef(positions,idx*3,local);
        B.Vector3.TransformCoordinatesToRef(local,wm,world);
        if(isBody && world.y<sole)sole=world.y;
        if(isTop && world.y>top)top=world.y;
      }
    }
    if(!Number.isFinite(sole))sole=0;
    const headY=model.head?.getAbsolutePosition().y ?? top;
    const feet=model.feet;
    const groundCenter=feet.length?feet.reduce((sum,node)=>sum.addInPlace(node.getAbsolutePosition()),new B.Vector3()).scaleInPlace(1/feet.length):new B.Vector3();
    return {sole,top,headY,headH:headY-sole,bodyH:top-sole,groundCenter,clipName:clip.name};
  }
  function cylinderMetrics(boxes,anchor=null) {
    let min=boxes[0].min.clone(),max=boxes[0].max.clone();
    for(const box of boxes) {
      min=B.Vector3.Minimize(min,box.min);
      max=B.Vector3.Maximize(max,box.max);
    }
    const cx=anchor?anchor.x:(min.x+max.x)/2;
    const cz=anchor?anchor.z:(min.z+max.z)/2;
    const rXZ=Math.max(Math.abs(min.x-cx),Math.abs(max.x-cx),Math.abs(min.z-cz),Math.abs(max.z-cz),.2);
    return {min,max,minY:min.y,maxY:max.y,h:max.y-min.y,cx,cz,rXZ};
  }
  function projectedHeight(metrics,vMargin,hMargin,aspect,extraBottom=0) {
    const beta=Math.PI/2.28;
    const h=metrics.h+extraBottom,r=metrics.rXZ;
    const vert=h*Math.sin(beta)+2*r*Math.abs(Math.cos(beta));
    return Math.max(vert*vMargin,2*r*hMargin/Math.max(aspect,.35),.6);
  }
  function isDynamicFramedClip(clip) {
    if(!clip || !pack)return false;
    const fSpec=C.formSpec(clip.form);
    const isLarge=!!fSpec?.large;
    if(isLarge)return true;
    const humanOutRe=new RegExp(pack?.formRules?.humanOutlierPattern || '^Vital_(Death|Retreat|Dying)');
    return humanOutRe.test(clip.name);
  }
  function sampleClipBounds(clip) {
    const cached=framing.get(clip.id);
    if(cached)return cached;
    stopAll();const model=chooseModel(clip.model);model.reset();
    const group=model.container.animationGroups[Number(clip.id.split(':')[1])];
    group.start(false);group.pause();
    let min=new B.Vector3(Infinity,Infinity,Infinity),max=new B.Vector3(-Infinity,-Infinity,-Infinity);
    // During pre-sampling the current clip may still be the previous one.
    const override=C.clipOverride(clip.name);
    const ignored=[override?.hideMeshes,override?.excludeFromFraming].filter(Array.isArray).flat();
    const excluded=ignored.length?new Set(ignored.flatMap(name=>findGeometryMeshes(model.container,name))):null;
    // Sample 3 evenly spaced indexed poses (start, mid, end) to stay accurate without blocking load.
    const steps=2;
    for(let i=0;i<=steps;i++) {
      group.goToFrame(group.from+(group.to-group.from)*i/steps);render();
      const box=indexedBounds(model,excluded);
      min=B.Vector3.Minimize(min,box.min);max=B.Vector3.Maximize(max,box.max);
    }
    const box={min,max};
    framing.set(clip.id,box);
    return box;
  }
  function warmBounds() {
    scaleDiag={};
    const modelList=[...models.values()];
    const refModel=modelList.find(m=>m.spec.referenceHeight) || modelList[0];
    const refPose=refModel?sampleStand(refModel):null;
    if(refModel && refPose) {
      scaleDiag[refModel.key]={sole:refPose.sole,headH:refPose.headH,bodyH:refPose.bodyH};
      for(const model of modelList) {
        if(model===refModel)continue;
        const pose=sampleStand(model);
        if(!pose || pose.headH<=.05 || refPose.headH<=.05)continue;
        const ratio=refPose.headH/pose.headH;
        if(Number.isFinite(ratio) && ratio>.6 && ratio<1.6 && Math.abs(ratio-1)>.002) {
          model.root.scaling.scaleInPlace(ratio);
          model.root.computeWorldMatrix(true);
          model.reset=restPose(model.container);
          const scaled=sampleStand(model);
          if(scaled) {
            model.root.position.y+=refPose.sole-scaled.sole;
            model.root.computeWorldMatrix(true);
            model.reset=restPose(model.container);
          }
          const inv=1/Math.abs(model.root.scaling.y || 1);
          const baseW=Number.isFinite(pack?.toon?.outlineWidth)?pack.toon.outlineWidth:.0011;
          for(const mesh of model.outlineMeshes)mesh.metadata.baseOutline=baseW*inv;
        }
        scaleDiag[model.key]=sampleStand(model);
      }
    }
    const playable=catalog.filter(c=>!c.auxiliary);
    const stableNames=new Set(pack?.formRules?.stableFraming || []);
    const largeNames=new Set(pack?.formRules?.largeFraming || []);
    const anchorClips=playable.filter(c=>stableNames.has(c.name) || largeNames.has(c.name));
    if(!anchorClips.length) {
      for(const model of modelList) {
        const fallback=playable.find(c=>c.model===model.key && c.name===model.spec.standClip) || playable.find(c=>c.model===model.key);
        if(fallback)anchorClips.push(fallback);
      }
    }
    for(const clip of anchorClips)sampleClipBounds(clip);
    const soleHeights=[];
    for(const model of modelList) {
      const pose=sampleStand(model);
      if(pose) {
        soleHeights.push(pose.sole);
        model.groundCenter=pose.groundCenter;
        model.headHeight=pose.headH;
        model.bodyHeight=pose.bodyH;
        model.pivotHeight=Math.max(.55,Math.min(1.15,pose.headH*1.08));
      }
    }
    let humanBoxes=playable.filter(c=>stableNames.has(c.name)).map(c=>framing.get(c.id)).filter(Boolean);
    if(!humanBoxes.length)humanBoxes=anchorClips.filter(c=>!C.isLargeForm(c.form)).map(c=>framing.get(c.id)).filter(Boolean);
    if(!humanBoxes.length)humanBoxes=[...framing.values()];
    humanMetrics=cylinderMetrics(humanBoxes,refModel?.groundCenter || null);
    const largeBoxes=playable.filter(c=>largeNames.has(c.name)).map(c=>framing.get(c.id)).filter(Boolean);
    largeMetrics=largeBoxes.length?cylinderMetrics(largeBoxes):humanMetrics;
    groundY=soleHeights.length?Math.min(...soleHeights):0;
    scaleDiag.human={h:humanMetrics.h,rXZ:humanMetrics.rXZ,minY:humanMetrics.minY,maxY:humanMetrics.maxY};
    scaleDiag.large={h:largeMetrics.h,rXZ:largeMetrics.rXZ,minY:largeMetrics.minY,maxY:largeMetrics.maxY};
    scaleDiag.groundY=groundY;
    stopAll();
    active?.container.removeAllFromScene();
    active=null;
  }
  function releaseTransientGroups(modelMap) {
    for(const model of modelMap.values()) {
      for(const group of model.container.animationGroups) {
        group.stop(true);
        if(group.tokiAlt){group.tokiAlt.stop(true);group.tokiAlt.dispose();group.tokiAlt=null;}
        if(group.tokiRestGroup){group.tokiRestGroup.stop(true);group.tokiRestGroup.dispose();group.tokiRestGroup=null;}
      }
    }
  }
  function disposeModels(modelMap) {
    releaseTransientGroups(modelMap);
    for(const model of modelMap.values()) {
      model.container.removeAllFromScene();
      model.container.dispose();
    }
    modelMap.clear();
  }
  function purgeUnownedSceneObjects() {
    const ownedMeshes=new Set(persistentMeshes);
    const ownedNodes=new Set(persistentNodes);
    const ownedSkeletons=new Set(persistentSkeletons);
    const ownedGroups=new Set(persistentGroups);
    for(const entry of characterCache.values()) {
      for(const model of entry.models.values()) {
        model.container.removeAllFromScene();
        for(const m of model.container.meshes)ownedMeshes.add(m);
        for(const n of model.container.transformNodes)ownedNodes.add(n);
        for(const s of model.container.skeletons)ownedSkeletons.add(s);
        for(const g of model.container.animationGroups)ownedGroups.add(g);
      }
    }
    for(const g of [...scene.animationGroups])if(!ownedGroups.has(g)){g.stop(true);g.dispose();}
    for(const m of [...scene.meshes])if(!ownedMeshes.has(m))m.dispose(false,true);
    for(const n of [...scene.transformNodes])if(!ownedNodes.has(n))n.dispose();
    for(const s of [...scene.skeletons])if(!ownedSkeletons.has(s))s.dispose();
  }
  function detachCurrentCharacter(cacheCurrent=true) {
    furniture.clear();preference=null;displayFor=0;walking=false;held=false;mode='auto';
    cancelSequence();
    finishBlend();
    fade?.cancel();exZoom=null;swingAngle=0;swingVel=0;swingGoal=0;landPhase=0;
    stopAll();
    const prevId=loadedCharacterId;
    if(cacheCurrent && prevId && models.size && humanMetrics) {
      releaseTransientGroups(models);
      for(const model of models.values())model.container.removeAllFromScene();
      characterCache.delete(prevId);
      characterCache.set(prevId,{
        pack,C,models:new Map(models),catalog:[...catalog],framing:new Map(framing),
        humanMetrics,largeMetrics,groundY,scaleDiag:{...scaleDiag},
      });
      while(characterCache.size>MAX_CACHED_CHARS) {
        const oldestKey=characterCache.keys().next().value;
        const oldest=characterCache.get(oldestKey);
        characterCache.delete(oldestKey);
        if(oldest)disposeModels(oldest.models);
      }
      models.clear();
    } else {
      disposeModels(models);
    }
    active=null;current=null;catalog=[];framing.clear();gaze.clear();
    humanMetrics=null;largeMetrics=null;loadedCharacterId='';
    behaviorKey='';completedTurn='';alphaPixels=null;alphaDirty=true;
    purgeUnownedSceneObjects();
  }
  function disposeAllCharacters() {
    detachCurrentCharacter(false);
    for(const entry of characterCache.values())disposeModels(entry.models);
    characterCache.clear();
    purgeUnownedSceneObjects();
  }
  async function loadCharacter(nextPack,regVer=1) {
    const targetId=nextPack.meta.id;
    const gen=++loadGeneration;
    loadingCharacterId=targetId;
    loadedRegistryVersion=regVer;
    ready=false;
    document.body.dataset.ready='false';
    const hadPrevious=!!loadedCharacterId;
    const cached=characterCache.get(targetId);
    if(cached) {
      characterCache.delete(targetId);
      detachCurrentCharacter(true);
      pack=nextPack;
      C=cached.C;
      for(const [k,m] of cached.models){models.set(k,m);gaze.register(m);}
      catalog=cached.catalog;
      for(const [k,v] of cached.framing)framing.set(k,v);
      humanMetrics=cached.humanMetrics;
      largeMetrics=cached.largeMetrics;
      groundY=cached.groundY;
      scaleDiag=cached.scaleDiag;
      bubble?.setAdapter(C);
      currentForm=C.dailyKey;
      completedForm=C.combatKey;
      pickupOriginForm=C.dailyKey;
      styleStage(pack.theme,snapshot?.theme || 'light',settings.theme || 'system');
      for(const model of models.values())for(const plugin of model.plugins)plugin.night=settings.preset==='night';
      loadedCharacterId=targetId;
      loadingCharacterId='';
      counters.characterLoads++;
      if(isPet)window.toki.report({catalog,characterId:loadedCharacterId});
      ready=true;loading.hidden=true;restoreHeading(true);
      if(isPet)window.toki.visibility(!document.hidden);
      const selected=selection();
      if(selected && catalog.some(c=>c.id===selected.id))action({type:'play',...selected});
      else applyBehavior(true);
      settleCamera();resize();render();
      if(hadPrevious && !settings.reducedMotion) {
        fade?.cancel();
        fade=canvas.animate([{opacity:.32,transform:'scale(.985)'},{opacity:1,transform:'scale(1)'}],{duration:160,easing:'cubic-bezier(.22,1,.36,1)'});
      }
      document.body.dataset.ready='true';bubble?.update(snapshot);document.body.dataset.character=loadedCharacterId;
      announceReady();
      return;
    }

    loading.hidden=false;
    loading.textContent=`正在载入 ${nextPack.meta.displayName}…`;
    detachCurrentCharacter(true);
    styleStage(nextPack.theme,snapshot?.theme || 'light',settings.theme || 'system');
    scene.render();
    await nextFrame();
    if(gen!==loadGeneration)return;

    const nextAdapter=TokiChoreography.forCharacter(nextPack);
    const localModels=new Map();
    const localClips=[];
    try {
      for(const modelSpec of nextPack.models) {
        const loaded=await loadModel(modelSpec,nextPack.toon,nextAdapter,gen);
        if(!loaded || gen!==loadGeneration) {
          if(loaded){loaded.model.container.removeAllFromScene();loaded.model.container.dispose();}
          disposeModels(localModels);
          return;
        }
        localModels.set(modelSpec.key,loaded.model);
        localClips.push(...loaded.clips);
      }
      await nextFrame();
      if(gen!==loadGeneration){disposeModels(localModels);return;}

      purgeUnownedSceneObjects();
      pack=nextPack;
      C=nextAdapter;
      bubble?.setAdapter(C);
      currentForm=C.dailyKey;
      completedForm=C.combatKey;
      pickupOriginForm=C.dailyKey;
      for(const [k,m] of localModels){models.set(k,m);gaze.register(m);}
      localModels.clear();
      catalog=localClips.sort((a,b)=>clipOrderFor(C,a)-clipOrderFor(C,b));
      warmBounds();
      if(gen!==loadGeneration)return;
      for(const model of models.values())for(const plugin of model.plugins)plugin.night=settings.preset==='night';
      loadedCharacterId=targetId;
      loadingCharacterId='';
      counters.characterLoads++;
      if(isPet)window.toki.report({catalog,characterId:loadedCharacterId});
      ready=true;loading.hidden=true;restoreHeading(true);
      if(isPet)window.toki.visibility(!document.hidden);
      const selected=selection();
      if(selected && catalog.some(c=>c.id===selected.id))action({type:'play',...selected});
      else applyBehavior(true);
      settleCamera();resize();render();
      await scene.whenReadyAsync();
      if(gen!==loadGeneration)return;
      render();
      if(hadPrevious && !settings.reducedMotion) {
        fade?.cancel();
        fade=canvas.animate([{opacity:.28,transform:'scale(.982)'},{opacity:1,transform:'scale(1)'}],{duration:180,easing:'cubic-bezier(.22,1,.36,1)'});
      }
      document.body.dataset.ready='true';bubble?.update(snapshot);document.body.dataset.character=loadedCharacterId;
      announceReady();
    } catch(error) {
      disposeModels(localModels);
      if(gen===loadGeneration)loadingCharacterId='';
      throw error;
    }
  }
  function projection() {
    const aspect=engine.getRenderWidth()/engine.getRenderHeight();
    if(bustOverride) {
      const h=bustOverride.height;
      camera.orthoTop=h/2;camera.orthoBottom=-h/2;
      camera.orthoLeft=-h*aspect/2;camera.orthoRight=h*aspect/2;
      return;
    }
    let zoomMul=1;
    if(exZoom && !settings.reducedMotion) {
      const elapsed=performance.now()-exZoom.start;
      if(elapsed>=exZoom.duration)exZoom=null;
      else {
        const t=elapsed/exZoom.duration;
        const env=t<.24?(t/.24)*(t/.24)*(3-2*(t/.24)):1-((t-.24)/.76)*((t-.24)/.76)*(3-2*((t-.24)/.76));
        zoomMul=1-(1-exZoom.peak)*env;
      }
    }
    const h=viewHeight*zoomMul;
    const worldPerPx=h/Math.max(1,canvas.clientHeight || 450);
    const shiftWorld=(!isPet && !bustOverride)?(stageInsetR*0.5)*worldPerPx:0;
    camera.orthoTop=h/2;camera.orthoBottom=-h/2;
    camera.orthoLeft=-h*aspect/2+shiftWorld;camera.orthoRight=h*aspect/2+shiftWorld;
  }
  function resize() {engine.resize();counters.resizes++;projection();dirty=true;}
  let resizeRaf=0,lastCanvasW=0,lastCanvasH=0;
  function scheduleResize(instantFit=true) {
    if(resizeRaf)return;
    resizeRaf=requestAnimationFrame(()=>{
      resizeRaf=0;
      const cw=canvas.clientWidth,ch=canvas.clientHeight;
      if(cw<=0 || ch<=0)return;
      if(cw!==lastCanvasW || ch!==lastCanvasH) {
        lastCanvasW=cw;lastCanvasH=ch;
        resize();
      }
      if(current)fit(framing.get(current.clip.id),instantFit);
    });
  }
  function fit(box,instant=false) {
    if(!active || !current || !humanMetrics)return;
    const name=current.clip.name;
    const fSpec=C.formSpec(current.clip.form);
    const isLarge=!!fSpec?.large;
    const humanOutRe=new RegExp(pack?.formRules?.humanOutlierPattern || '^Vital_(Death|Retreat|Dying)');
    const largeOutRe=new RegExp(pack?.formRules?.largeOutlierPattern || '^(Exs_Cutin|Exs|FormRelease|Public02|Move_|Vital_Death|Vital_Retreat)');
    const isOutlier=isLarge?largeOutRe.test(name):humanOutRe.test(name);
    const base=isLarge?(largeMetrics || humanMetrics):humanMetrics;
    const clipMetrics=box?cylinderMetrics([box]):base;
    const h=base.h;
    const diameter=Math.max(.6,base.rXZ*1.7);
    const stageX=isLarge?clipMetrics.cx:(active.groundCenter?.x ?? base.cx);
    const stageZ=isLarge?clipMetrics.cz:(active.groundCenter?.z ?? base.cz);
    stage.position.set(stageX,groundY,stageZ);
    stageBaseScale=diameter/1.05;stage.scaling.set(stageBaseScale,1,stageBaseScale);
    shadow.position.set(stageX,groundY+.002,stageZ);
    shadowBaseScale=Math.max(.5,diameter*.7);shadow.scaling.set(shadowBaseScale,1,shadowBaseScale);
    const extraBottom=(wantsStage() && !held)?Math.max(0,base.minY-(groundY-.085))+.085:0;
    const openWidth=isPet?(canvas.clientWidth || 380):Math.max(240,(canvas.clientWidth || 800)-goalStageInsetR);
    const aspect=openWidth/(canvas.clientHeight || 450);
    const vMargin=isLarge?(fSpec.vMargin || 1.20):(isPet?1.24:1.18);
    const hMargin=isLarge?(fSpec.hMargin || 1.08):(isPet?1.16:1.14);
    humanViewHeight=projectedHeight(humanMetrics,1.24,1.16,aspect,0);
    let nextHeight=projectedHeight(base,vMargin,hMargin,aspect,extraBottom);
    const yLift=isLarge?h*(fSpec.yLift ?? .055):h*.04;
    goalTarget.set(stageX,(base.minY-extraBottom+base.maxY)/2+yLift,stageZ);
    if(isOutlier) {
      const outlierHeight=projectedHeight(clipMetrics,isLarge?1.22:1.24,isLarge?1.12:1.16,aspect,extraBottom);
      if(outlierHeight>nextHeight) {
        nextHeight=outlierHeight;
        goalTarget.set(clipMetrics.cx,(clipMetrics.minY-extraBottom+clipMetrics.maxY)/2+(isLarge?clipMetrics.h*.06:clipMetrics.h*.04),clipMetrics.cz);
      }
    }
    const prop=!bustOverride && furniture.layout(stageX,groundY,stageZ,
      Math.max(.4,active.bodyHeight || humanMetrics.h*.82),settings.reducedMotion || paused());
    if(prop) {
      // Fit the two footprints around a single rotating centre, keeping the
      // character's contact shadow under its feet when the pedestal expands.
      const dist=Math.hypot(prop.x-stageX,prop.z-stageZ);
      const actorR=Math.max(base.rXZ,.31);
      const shift=Math.max(0,(dist+prop.r-actorR)/2);
      const radius=Math.max(actorR,shift+actorR,dist-shift+prop.r);
      const x=stageX+(prop.x-stageX)*shift/(dist||1),z=stageZ+(prop.z-stageZ)*shift/(dist||1);
      const top=Math.max(base.maxY,prop.top),bottom=Math.min(base.minY,prop.bottom)-extraBottom;
      stage.position.set(x,groundY,z);
      stageBaseScale=radius*1.86;
      stage.scaling.set(stageBaseScale,1,stageBaseScale);
      goalTarget.set(x,(top+bottom)/2+h*.025,z);
      nextHeight=Math.max(nextHeight,projectedHeight({h:top-bottom,rXZ:radius},1.09,1.07,aspect));
    }
    goalHeight=nextHeight;
    const outlineFactor=Math.max(.9,Math.min(1.65,goalHeight/Math.max(humanViewHeight,.4)));
    for(const mesh of active.outlineMeshes || [])mesh.outlineWidth=(mesh.metadata?.baseOutline || .0011)*outlineFactor;
    if(instant || !ready || settings.reducedMotion)settleCamera();
    dirty=true;
  }
  function settleCamera() {
    viewHeight=goalHeight;stageInsetR=goalStageInsetR;target.copyFrom(goalTarget);
    camera.setTarget(target,false,false,true);camera.beta=Math.PI/2.28;camera.radius=3;projection();
  }
  function selection(value=snapshot) {return isPet?value?.manual:(value?.preview || value?.manual);}
  function paused() {return !isPet && snapshot?.preview?!!snapshot.preview.paused:!!settings.paused;}
  function yaw() {return isPet?(snapshot?.facingYaw ?? settings.yaw):(previewYaw ?? settings.yaw);}
  function restoreHeading(instant=false) {
    headingGoal=Math.PI/2+yaw()*Math.PI/180;
    if(instant || settings.reducedMotion)camera.alpha=headingGoal;
  }
  function play(id,loop=true,onEnd,options=false) {
    const opts=typeof options==='boolean'?{instant:options}:(options || {});
    const instant=!!opts.instant;
    const clip=catalog.find(clip=>clip.id===id);if(!clip || clip.auxiliary)return false;
    const previous=current;
    finishBlend();
    const needsSample=isDynamicFramedClip(clip) && !framing.has(id);
    if(needsSample)sampleClipBounds(clip);
    const sameModel=active?.key===clip.model;
    const model=models.get(clip.model);
    const baseGroup=model.container.animationGroups[Number(id.split(':')[1])];
    const group=(sameModel && previous?.group===baseGroup && baseGroup.tokiNeedsWrap)?getWrapClone(baseGroup):baseGroup;
    const canBlend=!needsSample && sameModel && previous && previous.group!==group && !paused() && !settings.reducedMotion && ready;
    const blendMs=opts.blendMs ?? C.blendDuration(previous?.clip.name,clip.name,opts.intent);
    const speed=(napping && mode==='auto' && !held && !opts.normalSpeed)?0.58:1;
    if(canBlend) {
      previous.group.onAnimationGroupEndObservable.clear();
      previous.group.weight=1;
      group.onAnimationGroupEndObservable.clear();group.stop(true);
      group.weight=0;group.start(loop,speed,group.from,group.to);
      blend={old:previous.group,next:group,rest:blendRest(baseGroup),start:performance.now(),duration:Math.max(60,blendMs)};
      counters.crossfades++;
    } else {
      stopAll();chooseModel(clip.model);model.reset();
      group.weight=-1;group.start(loop,speed,group.from,group.to);group.goToFrame(group.from);
    }
    const lead=!loop && onEnd && !settings.reducedMotion?C.exitLead(clip.name,clip.duration):0;
    const entry={clip,baseGroup,group,loop,onEnd:onEnd || null,endFired:false,exitLead:lead,wrapCooldownUntil:0};
    current=entry;
    motionHistory.push(clip.name);if(motionHistory.length>40)motionHistory.shift();
    if(onEnd)group.onAnimationGroupEndObservable.addOnce(()=>{
      if(current===entry && !entry.endFired){entry.endFired=true;queueMicrotask(onEnd);}
    });
    if(paused() || (settings.reducedMotion && mode==='auto' && !held))group.pause();
    refreshFurniture();
    fit(framing.get(id),instant);
    const formSwapped=previous && (!sameModel || previous.clip.form!==clip.form);
    if(previous && (!sameModel || (opts.flash && formSwapped))) {
      fade?.cancel();
      if(settings.reducedMotion) {
        if(!sameModel)fade=canvas.animate([{opacity:.28},{opacity:1}],{duration:110,easing:'cubic-bezier(.22,1,.36,1)'});
      } else {
        if(!sameModel)fade=canvas.animate([
          {opacity:.24,transform:'scale(1.03,.955)'},
          {opacity:1,offset:.58,transform:'scale(.992,1.012)'},
          {opacity:1,transform:'scale(1,1)'},
        ],{duration:260,easing:'cubic-bezier(.22,1,.36,1)'});
        if(!opts.quietSwap)shell?.swapFlash(pack?.theme);
      }
      if(!sameModel)counters.fades++;
    }
    const cutin=isPet && ready && !opts.noCutin && settings.exCutin!==false && !settings.reducedMotion?C.exCutinMeta(clip.name):null;
    if(cutin && previous?.clip.name!==clip.name) {
      exZoom={start:performance.now(),peak:cutin.zoom,duration:980};
      counters.cutins++;
      window.toki.command({type:'cutin-show',code:cutin.code,title:cutin.title}).catch(()=>{});
    }
    markActive(Math.max(2400,blendMs+600));
    counters.plays++;dirty=true;report();return true;
  }
  function named(name,loop=true,onEnd,options=false) {
    if(!name)return false;
    const clip=catalog.find(clip=>clip.name===name && !clip.auxiliary);
    return clip && play(clip.id,loop,onEnd,options);
  }
  function clearIdleStates() {
    idleActivity=null;
    if(napping) {
      napping=false;gaze.nap=false;
      if(current?.group)current.group.speedRatio=1;
      if(blend?.old)blend.old.speedRatio=1;
      if(blend?.next)blend.next.speedRatio=1;
      dirty=true;
    }
  }
  function cancelSequence() {sequence++;clearTimeout(timer);timer=null;busyScript=false;walking=false;clearIdleStates();motionGate.reset();}
  function runActivity(act,isRare=false) {
    if(!act || !Array.isArray(act.clips))return false;
    const valid=act.clips.filter(n=>n && catalog.some(c=>c.name===n && !c.auxiliary));
    if(!valid.length)return false;
    cancelSequence();
    if(settings.reducedMotion && mode==='auto')return false;
    const token=sequence;
    idleActivity=act;
    counters.activities++;
    if(isRare)counters.rares++;
    const holdMs=Number.isFinite(act.holdMs) && act.holdMs>0?act.holdMs:0;
    const holdIdx=holdMs>0?Math.max(0,Math.min(valid.length-1,Number.isInteger(act.holdClipIndex)?act.holdClipIndex:valid.length-1)):-1;
    const noCutin=act.noCutin!==false;
    const quietSwap=act.quietSwap!==undefined?!!act.quietSwap:!isRare;
    if(act.sticker)emitSticker(act.sticker);
    if(act.lineKind && (isRare || Math.random()<.55)) {
      bubble?.say(act.lineKind,isRare?4200:3400,false,{bypassCooldown:isRare});
    }
    function step(index) {
      if(token!==sequence)return;
      if(index>=valid.length) {
        idleActivity=null;timer=null;
        restore();
        return;
      }
      const isHold=index===holdIdx;
      const playOpts={noCutin,quietSwap,normalSpeed:true,intent:isHold?'idle':''};
      if(isHold) {
        named(valid[index],true,null,playOpts);
        timer=setTimeout(()=>step(index+1),holdMs);
      } else {
        named(valid[index],false,()=>step(index+1),playOpts);
      }
    }
    step(0);
    return true;
  }
  function setNap(activeState,opts={}) {
    const next=!!activeState;
    if(next) {
      if(!ready || held || mode!=='auto' || (snapshot?.state || 'idle')!=='idle' || busyScript || idleActivity || settings.reducedMotion)return;
      if(!napping) {
        napping=true;gaze.nap=true;counters.naps++;
        if(current?.group)current.group.speedRatio=0.58;
        dirty=true;
      }
      emitSticker('sleep');
      if(opts.say)bubble?.say('nap',3600,false,{bypassCooldown:!!opts.bypassCooldown});
    } else if(napping) {
      clearIdleStates();
    }
  }
  function wakeUp(opts={}) {
    const wasNap=napping;
    clearIdleStates();
    if(!ready || held || mode!=='auto')return;
    counters.wakes++;
    haloPulse=.65;
    emitSticker(opts.sticker || 'sparkle',!!opts.interactive);
    if(!opts.silent)bubble?.say(opts.lineKind || 'welcomeBack',4200,!!opts.interactive,{bypassCooldown:true});
    if((wasNap || opts.motion) && !paused() && !busyScript && (snapshot?.state || 'idle')==='idle' && !settings.reducedMotion) {
      runSequence(C.reaction('touch',currentForm),restore,'reactive');
    }
  }
  function runSequence(names,after,intent='',firstOpts={}) {
    const valid=(names || []).filter(n=>n && catalog.some(c=>c.name===n && !c.auxiliary));
    cancelSequence();
    if(!valid.length){after?.();return;}
    if(settings.reducedMotion && mode==='auto'){firstOpts.onStart?.();after?.();return;}
    const token=sequence;busyScript=true;motionGate.hold();
    function finish() {
      if(token!==sequence)return;
      busyScript=false;timer=null;
      if(!motionGate.release())after?.();
    }
    function step(index) {
      if(token!==sequence)return;
      if(index>=valid.length) {
        if(firstOpts.holdMs && !settings.reducedMotion)timer=setTimeout(finish,firstOpts.holdMs);
        else finish();
        return;
      }
      if(index===0)firstOpts.onStart?.();
      named(valid[index],false,()=>step(index+1),index===0?{intent,...firstOpts}:{});
    }
    if(firstOpts.delayMs && !settings.reducedMotion)timer=setTimeout(()=>step(0),firstOpts.delayMs);
    else step(0);
  }
  function stickerPos() {
    if(!active?.head)return {x:canvas.clientWidth*.34,y:canvas.clientHeight*.20};
    const head=projectNode(active.head);
    const radius=canvas.clientHeight/Math.max(viewHeight,.4)*.14;
    return {
      x:Math.max(26,Math.min(canvas.clientWidth-26,head.x-radius*1.32)),
      y:Math.max(26,Math.min(canvas.clientHeight-64,head.y-radius*1.58)),
    };
  }
  function emitSticker(kind,interactive=false) {
    if(!isPet || !kind || !settings.bubble)return;
    if(!interactive && snapshot?.notificationsAllowed===false)return;
    shell?.sticker(kind,stickerPos());
    counters.stickers++;
    markActive(1500);
  }
  function trackHeadRub(point) {
    if(!isPet || held || paused() || !active?.head || !point){rub.lastX=null;return;}
    const now=performance.now();
    const head=projectNode(active.head);
    const radius=canvas.clientHeight/Math.max(viewHeight,.4)*.14;
    const crownY=head.y-radius*.58;
    const inHead=Math.abs(point.x-head.x)<=radius*1.38 && Math.abs(point.y-crownY)<=radius*1.18;
    if(!inHead){if(now-rub.lastAt>260){rub.lastX=null;rub.dir=0;}return;}
    rub.lastAt=now;
    if(rub.lastX===null){rub.lastX=point.x;return;}
    const dx=point.x-rub.lastX;
    if(Math.abs(dx)<8)return;
    const dir=dx>0?1:-1;
    rub.lastX=point.x;
    if(rub.dir && dir!==rub.dir) {
      rub.turns.push(now);
      while(rub.turns.length && now-rub.turns[0]>1350)rub.turns.shift();
      if(rub.turns.length>=4 && now-rub.cooldownAt>6000) {
        rub.cooldownAt=now;rub.turns.length=0;counters.rubs++;
        if(napping)clearIdleStates();
        if(isPet)window.toki.command({type:'life-interaction',kind:'rub'}).catch(()=>{});
        const tNow=Date.now();
        gentleTouches.push(tNow);
        while(gentleTouches.length && tNow-gentleTouches[0]>14000)gentleTouches.shift();
        const isShy=gentleTouches.length>=3;
        if(isShy){gentleTouches.length=0;counters.shyReactions++;}
        gaze.cheek=1;haloPulse=isShy?.95:.85;
        emitSticker('heart',true);
        if(!maybeNight(true))bubble?.say(isShy?'shy':'rub',isShy?4400:3800,true);
        if(mode==='auto' && (snapshot?.state || 'idle')==='idle' && !busyScript && C.isDaily(currentForm)) {
          runSequence(C.reaction('touch',currentForm),restore,'reactive');
        }
      }
    }
    rub.dir=dir;
  }
  function syncStage() {stage.setEnabled(wantsStage() && shadowAmount>.005);dirty=true;}
  function restore() {
    held=false;walking=false;syncStage();
    const selected=selection();mode=selected && catalog.some(c=>c.id===selected.id)?'manual':'auto';
    if(mode==='manual') {
      if(selected.combo)named(C.idle(C.resolveFormKey(selected.form)),true,null,{intent:'idle'});
      else play(selected.id,selected.loop);
    }
    else applyBehavior(true);
  }
  function maybeNight(interactive=false) {
    const hour=new Date().getHours();
    if((hour>=23 || hour<5) && Date.now()-lastNight>45*60*1000 && Math.random()<.35) {
      lastNight=Date.now();emitSticker('sleep',interactive);bubble?.say('night',4600,interactive);return true;
    }
    return false;
  }
  function applyBehavior(force=false) {
    if(!ready || held || mode!=='auto')return;
    const state=snapshot?.state || 'idle',session=snapshot?.sessions[0];
    const isSmart=TokiChoreography.normalizeSlot(settings.formStrategy)==='smart';
    const formSession=state==='working' && snapshot?.sessions.some(s=>s.state==='working' && s.heavy)?{...session,heavy:true}:session;
    let form=C.form(settings,formSession,state);
    if(isSmart && ['waiting','error'].includes(state) && !C.isDaily(currentForm))form=currentForm;
    if(state==='completed' && isSmart) {
      const turn=`${session?.agent}:${session?.sessionId}:${session?.turnId}`;
      if(completedTurn!==turn){completedTurn=turn;completedForm=C.isDaily(currentForm)?C.combatKey:currentForm;}
      form=completedForm;
    } else if(state!=='completed')completedTurn='';
    // Working tasks can exchange the foreground slot without restarting the pose.
    const turnKey=['waiting','error','completed'].includes(state)?`${session?.agent}:${session?.sessionId}:${session?.turnId}`:'';
    const key=`${loadedCharacterId}:${state}:${settings.formStrategy}:${form}:${turnKey}`;
    const toolError=state==='working' && session?.eventKind==='tool_error' && session?.eventRevision!==lastRevision;
    if((force || key!==behaviorKey || toolError) && !motionGate.request({force,urgent:['waiting','error'].includes(state) || toolError,waitMs:C.rhythm.maxDeferralMs}))return;
    if(!force && key===behaviorKey) {
      if(state==='working' && session?.eventRevision!==lastRevision && (toolError || (!busyScript && performance.now()-microAt>C.rhythm.microCooldownMs))) {
        const clips=C.micro(session,form);
        if(clips.length && ['tool_start','tool_end','tool_error','compact'].includes(session.eventKind)) {
          microAt=performance.now();
          if(session.eventKind==='tool_error'){emitSticker('question');bubble?.say('error',4600);}
          if(session.eventKind==='compact')bubble?.say('compact',4000);
          runSequence(clips,()=>named(C.working(form),true,null,{intent:'idle'}));
        }
      }
      lastRevision=session?.eventRevision || 0;return;
    }
    behaviorKey=key;lastRevision=session?.eventRevision || 0;
    const previousForm=currentForm;currentForm=form;
    cancelSequence();restoreHeading();syncStage();
    const exitClips=C.exit(previousForm);
    const enterClips=C.enter(form);
    if(state==='idle') {
      maybeNight();
      if(isSmart && previousForm!==form && exitClips.length)runSequence(exitClips,()=>named(C.idle(C.dailyKey),true,null,{intent:'idle'}));
      else named(C.idle(form),true,null,{intent:'idle'});
    } else if(state==='working') {
      if(isSmart && previousForm!==form && enterClips.length) {
        emitSticker('sparkle');bubble?.say('transform',5000);
        runSequence(enterClips,()=>named(C.working(form),true,null,{intent:'idle'}));
        microAt=performance.now();
      } else named(C.working(form),true,null,{flash:previousForm!==form && isSmart});
    } else if(state==='waiting') {
      emitSticker('alert');
      runSequence(C.callsign(form),()=>named(C.idle(form),true,null,{intent:'idle'}),'reactive');
    } else if(state==='completed') {
      if(celebrated.has(key)) {
        currentForm=isSmart?C.dailyKey:form;
        named(C.idle(currentForm),true,null,{intent:'idle'});return;
      }
      celebrated.add(key);if(celebrated.size>32)celebrated.delete(celebrated.values().next().value);
      const plan=C.completionPlan(session,form);
      const clips=[...plan.clips];
      if(isSmart && C.exit(form).length)clips.push(...C.exit(form));
      runSequence(clips,()=>{
        if(isSmart){currentForm=C.dailyKey;named(C.idle(C.dailyKey),true,null,{intent:'idle'});}
        else named(C.idle(form),true,null,{intent:'idle'});
      },'',{delayMs:Math.max(C.rhythm.completionPauseMs,(snapshot?.celebrationAt || 0)-Date.now()),
        holdMs:C.rhythm.completionHoldMs,onStart:()=>{if(plan.sticker)emitSticker(plan.sticker);}});
    } else if(state==='error') {
      emitSticker('question');
      named(C.panic(form),true,null,{intent:'reactive'});
    }
  }
  function projectNode(node) {
    const viewport=projectViewport.toGlobal(canvas.clientWidth,canvas.clientHeight);
    B.Vector3.ProjectToRef(node.getAbsolutePosition(),identity,scene.getTransformMatrix(),viewport,screenPoint);
    return {x:screenPoint.x,y:screenPoint.y};
  }
  function touchZone(point) {
    if(!point || !active?.head)return 'touch';
    const head=projectNode(active.head);
    const radius=canvas.clientHeight/Math.max(viewHeight,.4)*.14;
    const halo=active.halo?projectNode(active.halo):null;
    if(halo && Math.hypot(point.x-halo.x,point.y-halo.y)<radius*.6)return 'halo';
    const crownY=head.y-radius*.45;
    if(Math.hypot(point.x-head.x,point.y-crownY)<radius*1.08)return point.y<head.y-radius*.15?'touch':'cheek';
    for(const mesh of active.weaponMeshes || []) {
      if(!mesh?.isVisible)continue;
      mesh.computeWorldMatrix(true);mesh.refreshBoundingInfo({applySkeleton:true,applyMorph:true});
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      const viewport=projectViewport.toGlobal(canvas.clientWidth,canvas.clientHeight);
      for(const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld) {
        B.Vector3.ProjectToRef(corner,identity,scene.getTransformMatrix(),viewport,screenPoint);
        left=Math.min(left,screenPoint.x);right=Math.max(right,screenPoint.x);
        top=Math.min(top,screenPoint.y);bottom=Math.max(bottom,screenPoint.y);
      }
      if(point.x>=left && point.x<=right && point.y>=top && point.y<=bottom)return 'weapon';
    }
    return 'touch';
  }
  function react(zone='touch') {
    if(held || !ready)return;
    if(napping)clearIdleStates();
    const now=Date.now();touchTimes.push(now);
    while(touchTimes.length && now-touchTimes[0]>4000)touchTimes.shift();
    if(touchTimes.length>=5){zone='rapid';touchTimes.length=0;gentleTouches.length=0;}
    let speechKind=zone;
    if(zone==='touch' || zone==='cheek') {
      if(isPet)window.toki.command({type:'life-interaction',kind:'pat'}).catch(()=>{});
      gentleTouches.push(now);
      while(gentleTouches.length && now-gentleTouches[0]>14000)gentleTouches.shift();
      if(gentleTouches.length>=3) {
        gentleTouches.length=0;counters.shyReactions++;
        speechKind='shy';gaze.cheek=1;haloPulse=.92;
      }
    }
    const zoneSticker={touch:'heart',cheek:'heart',halo:'sparkle',weapon:'sparkle',rapid:'question'}[zone];
    if(zoneSticker)emitSticker(zoneSticker,true);
    if(!maybeNight(true))bubble?.say(speechKind,speechKind==='shy'?4400:4200,true);
    if(zone==='halo')haloPulse=1;
    if(zone==='cheek')gaze.cheek=1;
    const form=current?.clip.form || currentForm;
    if(paused())return;
    if(performance.now()-lastTouchMotion<C.rhythm.touchCooldownMs)return;
    lastTouchMotion=performance.now();
    runSequence(C.reaction(zone,form),restore,'reactive');
  }
  function action(value) {
    if(value.type==='cancel-zoom'){clearTimeout(zoomTimer);zoomTimer=null;zoomDelta=0;return;}
    if(value.type==='drag-velocity') {
      if(held && !settings.reducedMotion && Number.isFinite(value.vx)) {
        const vx=Math.max(-1800,Math.min(1800,value.vx));
        swingGoal=Math.max(-0.26,Math.min(0.26,-vx*.00022));
        swingVel=Math.max(-2.6,Math.min(2.6,swingVel-(vx-lastDragVx)*.00042));
        lastDragVx=vx;dragVelAt=performance.now();markActive(1500);dirty=true;
      }
      return;
    }
    if(value.type==='gaze'){gaze.point(value);counters.gazeMessages++;dirty=true;return;}
    if(!ready)return;
    if(['ambient','wander','activity','nap','skit-line','peer-glance'].includes(value.type) && (document.hidden || !surfaceVisible))return;
    if(!['wander','nap','peer-glance'].includes(value.type))restoreHeading();
    if(value.type==='play') {cancelSequence();mode='manual';held=false;syncStage();play(value.id,value.loop);}
    if(value.type==='combo') {
      const targetForm=C.resolveFormKey(value.form || C.combatKey);
      mode='manual';
      runSequence(C.combo(targetForm),()=>{
        named(C.idle(targetForm),true,null,{intent:'idle'});
        if(isPet && value.requestId)window.toki.command({type:'playback-finished',requestId:value.requestId}).catch(()=>{});
      });
    }
    if(value.type==='auto') {mode='auto';held=false;syncStage();cancelSequence();applyBehavior(true);}
    if(value.type==='pickup') {
      cancelSequence();held=true;pickupOriginForm=currentForm;swingGoal=0;lastDragVx=0;
      named(C.pickup(currentForm),true,null,{intent:'reactive'});
      shell?.hideDock();
    }
    if(value.type==='wander') {
      cancelSequence();walking=true;const token=sequence;const walkForm=currentForm;
      headingGoal=Math.PI/2+(value.direction>0?1:-1)*Math.PI*.4;
      named(C.moveIng(walkForm));
      timer=setTimeout(()=>{
        if(token!==sequence)return;
        restoreHeading();
        const afterWalk=()=>{
          if(token!==sequence)return;
          restore();
          if(!settings.reducedMotion && settings.gaze) {
            gaze.point({x:(value.direction || 1)*0.48,y:-0.08,source:'script',durationMs:1750});
          }
          if(value.curiousSticker)emitSticker(value.curiousSticker);
          if(value.curiousLine)bubble?.say('activity',3400,false);
        };
        const endClip=C.moveEnd(walkForm);
        if(endClip)runSequence([endClip],afterWalk);
        else afterWalk();
      },value.duration);
    }
    if(value.type==='release') {swingGoal=0;lastDragVx=0;if(!settings.reducedMotion)landPhase=0.001;restore();}
    if(value.type==='furniture')interactFurniture();
    if(value.type==='touch') {
      if(furniture.hit(value.point))interactFurniture();
      else react(touchZone(value.point));
    }
    if(value.type==='react')react();
    if(value.type==='ambient' && !held && !busyScript && !idleActivity && !napping && mode==='auto' && snapshot?.state==='idle') {
      const clipName=value.name && catalog.some(c=>c.name===value.name && !c.auxiliary)
        ? value.name
        : C.ambient(C.strategyToForm(settings.formStrategy,C.dailyKey),!!settings.randomVariants);
      if(Math.random()<.45)emitSticker('note');
      runSequence([clipName],restore);
    }
    if(value.type==='activity' && !held && !busyScript && mode==='auto' && snapshot?.state==='idle') {
      runActivity(value.activity,!!value.rare);
    }
    if(value.type==='nap')setNap(value.active,value);
    if(value.type==='wake')wakeUp(value);
    if(value.type==='life-cue' && !held && mode==='auto') {
      if(value.sticker)emitSticker(value.sticker,!!value.interactive);
      if(value.lineKind)bubble?.say(value.lineKind,value.duration || 4200,!!value.interactive,{bypassCooldown:true});
    }
    if(value.type==='skit-line' && !held && !napping && mode==='auto' && snapshot?.state==='idle') {
      counters.skits++;
      if(settings.gaze && !settings.reducedMotion) {
        gaze.point({x:(value.dir || 1)*0.68,y:0.04,source:'script',durationMs:value.glanceMs || 2600});
      }
      if(value.sticker)emitSticker(value.sticker);
      if(value.lineKind)bubble?.say(value.lineKind,value.duration || 3600,false,{bypassCooldown:true});
      if(value.motion && !busyScript && !idleActivity && !settings.reducedMotion) {
        runSequence(C.reaction('touch',currentForm),restore,'reactive');
      }
    }
    if(value.type==='peer-glance' && !held && !napping && mode==='auto' && snapshot?.state==='idle') {
      if(settings.gaze && !settings.reducedMotion) {
        gaze.point({x:(value.dir || 1)*0.64,y:0.02,source:'script',durationMs:1900});
      }
      if(value.sticker)emitSticker(value.sticker);
    }
    if(value.type==='sticker')emitSticker(value.kind,true);
  }
  function onStatus(value) {
    if(scene.isDisposed)return;
    const old=settings,oldYaw=yaw(),oldSelection=selection();
    snapshot=value;settings=value.settings;
    document.body.dataset.reducedMotion=String(settings.reducedMotion);
    document.documentElement.dataset.theme=value.theme || 'light';
    configuredFPS=value.effectiveFPS || settings.fps;
    engine.maxFPS=configuredFPS;
    markActive(1800);
    if(settings.reducedMotion){fade?.cancel();finishBlend();}
    if(old.yaw!==settings.yaw)previewYaw=null;
    const quality=1/Math.min(window.devicePixelRatio || 1,2);
    if(engine.getHardwareScalingLevel()!==quality){engine.setHardwareScalingLevel(quality);resize();}
    shell?.update(value);
    const nextRegVer=value.registryVersion || 1;
    if(loadedRegistryVersion && nextRegVer!==loadedRegistryVersion) {
      disposeAllCharacters();
      loadingCharacterId='';
    }
    const targetCharId=value.character?.meta?.id;
    if(targetCharId && targetCharId!==loadedCharacterId && targetCharId!==loadingCharacterId) {
      loadCharacter(value.character,nextRegVer).catch(showLoadError);
      return;
    }
    if(!ready)return;
    bubble?.update(value);
    if(oldYaw!==yaw()){restoreHeading(true);if(current)fit(framing.get(current.clip.id));}
    if(pack)styleStage(pack.theme,value.theme || 'light',settings.theme || 'system');
    if(old.stage!==settings.stage){syncStage();if(current)fit(framing.get(current.clip.id));}
    if(old.contactShadow!==settings.contactShadow)dirty=true;
    if(old.preset!==settings.preset) {
      for(const model of models.values())for(const plugin of model.plugins)plugin.night=settings.preset==='night';
      dirty=true;
    }
    if(value.visible!==undefined && value.visible!==surfaceVisible){surfaceVisible=value.visible;dirty=true;}
    if(current && old.paused!==settings.paused && (isPet || !value.preview)) {
      if(settings.paused){current.group.pause();blend?.old.pause();}
      else if(!settings.reducedMotion || mode==='manual')current.group.play(current.loop);
      dirty=true;report();
    }
    if(!held) {
      const selected=selection();
      const validSel=selected && catalog.some(c=>c.id===selected.id);
      if(validSel && (mode!=='manual' || (selected.combo && selected.requestId!==oldSelection?.requestId) || (!selected.combo && (current?.clip.id!==selected.id || current?.loop!==selected.loop)))) {
        if(selected.combo)action({type:'combo',form:selected.form || catalog.find(clip=>clip.id===selected.id)?.form,requestId:selected.requestId});
        else action({type:'play',...selected});
      } else if(!validSel && mode==='manual'){mode='auto';applyBehavior(true);}
      if(!isPet && value.preview && current) {
        if(value.preview.paused)current.group.pause();else if(oldSelection?.paused)current.group.play(current.loop);
        if(oldSelection?.paused!==value.preview.paused){dirty=true;report();}
      }
    }
    const changed=['reducedMotion','formStrategy','residentForm','mechaEasterEggs','autonomous'].some(key=>old[key]!==settings[key]);
    applyBehavior(changed);
    refreshFurniture();
  }
  function report() {
    const value={animation:current?.clip.name || '',model:active?.key,characterId:loadedCharacterId,
      fps:current?.group.isPlaying && !paused()?engine.getFps():0};
    if(isPet)window.toki.report(value);
    else window.dispatchEvent(new CustomEvent('toki-render-info',{detail:value}));
  }
  function hitTest(point) {
    lastPointer=point;
    if(!point){lastHit=false;window.toki.hit(false);shell?.hover(false);return;}
    if(held)return;
    if(alphaDirty && performance.now()-alphaAt>90)dirty=true;
    let hit=!!bubble?.hit(point) || !!shell?.hit(point);
    const x=Math.floor(point.x/canvas.clientWidth*96),y=Math.floor(point.y/canvas.clientHeight*112);
    if(alphaPixels && x>=0 && y>=0 && x<96 && y<112) {
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
        const px=x+dx,py=y+dy;
        if(px>=0 && py>=0 && px<96 && py<112 && alphaPixels[(py*96+px)*4+3]>32)hit=true;
      }
    }
    lastHit=hit;window.toki.hit(hit);shell?.hover(hit);
    if(hit){markActive(1600);trackHeadRub(point);}
    else if(performance.now()-rub.lastAt>260){rub.lastX=null;rub.dir=0;}
  }
  if(isPet) {
    window.toki.onPointer(hitTest);
    canvas.addEventListener('pointermove',event=>hitTest({x:event.clientX,y:event.clientY}));
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      pointerId=event.pointerId;pointerDown={x:event.clientX,y:event.clientY};
      canvas.setPointerCapture(event.pointerId);window.toki.drag('start',pointerDown);
    });
    function endPointer(cancel=false) {
      if(pointerId===null)return;
      const id=pointerId;pointerId=null;window.toki.drag(cancel?'cancel':'end');
      if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    }
    canvas.addEventListener('pointerup',event=>{if(event.button===0)endPointer();});
    canvas.addEventListener('pointercancel',()=>endPointer(true));
    canvas.addEventListener('lostpointercapture',()=>endPointer(true));
    window.addEventListener('blur',()=>endPointer(true));
    canvas.addEventListener('contextmenu',event=>{event.preventDefault();window.toki.command({type:'menu'});});
    window.addEventListener('wheel',event=>{
      if(!event.altKey)return;event.preventDefault();
      zoomDelta+=Math.max(-100,Math.min(100,event.deltaY*(event.deltaMode===1?16:1)));
      if(zoomTimer)return;
      zoomTimer=setTimeout(()=>{
        const factor=Math.exp(-zoomDelta*.002);zoomTimer=null;zoomDelta=0;
        window.toki.command({type:'zoom',factor});
      },50);
    },{passive:false});
  } else {
    let turn=null;
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      turn={x:event.clientX,y:event.clientY,yaw:yaw(),moved:false};canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove',event=>{
      if(!turn)return;
      if(Math.hypot(event.clientX-turn.x,event.clientY-turn.y)>4)turn.moved=true;
      if(!turn.moved)return;
      previewYaw=Math.max(-180,Math.min(180,turn.yaw+(event.clientX-turn.x)*.6));restoreHeading(true);
      if(current)fit(framing.get(current.clip.id),true);
    });
    canvas.addEventListener('pointerup',event=>{
      if(turn && !turn.moved && furniture.hit({x:event.offsetX,y:event.offsetY}))interactFurniture();
      turn=null;
    });
    for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,()=>turn=null);
    window.addEventListener('blur',()=>turn=null);
  }
  document.addEventListener('visibilitychange',()=>{dirty=true;if(isPet)window.toki.visibility(!document.hidden);});
  window.addEventListener('resize',()=>scheduleResize(true));
  if(!isPet && typeof ResizeObserver!=='undefined') {
    new ResizeObserver(()=>scheduleResize(true)).observe(canvas);
  }
  if(!isPet) {
    window.addEventListener('schale-stage-layout',event=>{
      const next=Math.max(0,Number(event.detail?.rightInset) || 0);
      const instant=!!event.detail?.instant || !ready || settings.reducedMotion;
      goalStageInsetR=next;
      if(instant)stageInsetR=next;
      if(current)fit(framing.get(current.clip.id),instant);
      else projection();
      dirty=true;
    });
  }
  window.addEventListener('beforeunload',()=>{
    // Invalidate pending character loads before releasing the stage textures.
    ++loadGeneration;ready=false;
    engine.stopRenderLoop();disposeAllCharacters();scene.dispose();engine.dispose();
  });
  window.toki.onStatus(onStatus);window.toki.onAction(action);
  window.toki.onVisibility(visible=>{surfaceVisible=visible;dirty=true;lastTime=performance.now();});
  engine.runRenderLoop(()=>{
    const now=performance.now(),dt=Math.min(.1,(now-lastTime)/1000);lastTime=now;
    if(!surfaceVisible || document.hidden || !ready)return;
    if(tickFurniture(dt))dirty=true;
    gaze.enabled=isPet && settings.gaze && !paused() && !held && !settings.reducedMotion && C.gazeAllowed(current?.clip.name || '');
    gaze.autonomous=gaze.enabled && settings.autonomous && mode==='auto' && (snapshot?.state || 'idle')==='idle' && !napping;
    const stageMoving=!isPet && Math.abs(stageInsetR-goalStageInsetR)>.15;
    const cameraMoving=stageMoving || Math.abs(viewHeight-goalHeight)>.0001 || B.Vector3.DistanceSquared(target,goalTarget)>.00000001 || Math.abs(camera.alpha-headingGoal)>.0001;
    const targetShadow=held?0:1;
    const shadowMoving=Math.abs(shadowAmount-targetShadow)>.002;
    if(held && now-dragVelAt>95){swingGoal*=Math.exp(-dt/.07);lastDragVx=0;}
    const springActive=Math.abs(swingAngle)>.0005 || Math.abs(swingVel)>.0008 || Math.abs(swingGoal)>.0005;
    if(springActive) {
      const stepDt=Math.min(.04,dt);
      const accel=(swingGoal-swingAngle)*145-swingVel*10.5;
      swingVel+=accel*stepDt;
      swingAngle=Math.max(-0.28,Math.min(0.28,swingAngle+swingVel*stepDt));
      if(!held && Math.abs(swingAngle)<.0004 && Math.abs(swingVel)<.0008){swingAngle=0;swingVel=0;}
    }
    if(landPhase>0){landPhase+=dt;if(landPhase>=.44)landPhase=0;}
    const effects=gaze.moving || cameraMoving || shadowMoving || haloPulse>.002 || !!blend || springActive || landPhase>0 || !!exZoom;
    const moving=current?.group.isPlaying && !paused() && !(settings.reducedMotion && mode==='auto' && !held);
    if(isPet) {
      const idleThrift=configuredFPS>30 && (snapshot?.state || 'idle')==='idle' && mode==='auto' && !held && !lastHit && !effects && !busyScript && now>activeUntil;
      const desiredFPS=idleThrift?30:configuredFPS;
      if(engine.maxFPS!==desiredFPS)engine.maxFPS=desiredFPS;
    }
    if(!dirty && !moving && !effects)return;
    gaze.step(dt);
    const damping=settings.reducedMotion?1:1-Math.exp(-dt/.08);
    if((cameraMoving || exZoom) && !bustOverride) {
      if(stageMoving) {
        const stageDamp=settings.reducedMotion?1:1-Math.exp(-dt/.068);
        stageInsetR+=(goalStageInsetR-stageInsetR)*stageDamp;
        if(Math.abs(stageInsetR-goalStageInsetR)<=.15)stageInsetR=goalStageInsetR;
      }
      if(cameraMoving) {
        viewHeight+=(goalHeight-viewHeight)*damping;B.Vector3.LerpToRef(target,goalTarget,damping,target);
        camera.alpha+=(headingGoal-camera.alpha)*damping;
        camera.setTarget(target,false,false,true);camera.beta=Math.PI/2.28;camera.radius=3;
      }
      projection();
    }
    if(shadowMoving || dirty) {
      shadowAmount=shadowMoving?shadowAmount+(targetShadow-shadowAmount)*(settings.reducedMotion?1:1-Math.exp(-dt/.07)):targetShadow;
      shadow.setEnabled(!bustOverride && settings.contactShadow!==false && shadowAmount>.002);
      shadow.visibility=shadowAmount;
      const contactScale=.85+.15*shadowAmount;
      shadow.scaling.set(shadowBaseScale*contactScale,1,shadowBaseScale*contactScale);
      stage.scaling.set(stageBaseScale*contactScale,1,stageBaseScale*contactScale);
      stage.setEnabled(!bustOverride && wantsStage() && shadowAmount>.002);
      for(const part of stageParts)part.visibility=shadowAmount;
    }
    haloPulse*=Math.exp(-dt/.3);
    for(const plugin of active?.plugins || [])plugin.pulse=haloPulse;
    for(const layer of active?.haloGlow || []) {
      layer.material.alpha=Math.min(.85,layer.alpha*(1+haloPulse*1.45));
      layer.mesh.scaling.copyFrom(layer.baseScale).scaleInPlace(layer.scale+haloPulse*.055);
    }
    if(blend && !paused()) {
      const raw=Math.min(1,(now-blend.start)/(blend.duration || 220));
      const progress=raw*raw*(3-2*raw);
      blend.old.weight=1-progress;blend.next.weight=progress;
      if(blend.rest)blend.rest.weight=progress;
      if(raw===1)finishBlend();
    } else if(current && !paused() && !settings.reducedMotion && ready) {
      const rem=remainingSeconds(current.group);
      if(!current.loop && current.onEnd && !current.endFired && current.exitLead>0 && rem<=current.exitLead && current.group.getCurrentFrame()>current.group.from) {
        current.endFired=true;counters.exitBlends++;queueMicrotask(current.onEnd);
      } else if(current.loop && current.baseGroup?.tokiNeedsWrap && now>=current.wrapCooldownUntil) {
        const wrapSec=Math.min(.24,Math.max(.12,current.clip.duration*.22));
        if(rem<=wrapSec && rem>0) {
          const oldGroup=current.group;
          const nextGroup=oldGroup===current.baseGroup?getWrapClone(current.baseGroup):current.baseGroup;
          oldGroup.weight=1;
          const wrapSpeed=(napping && mode==='auto' && !held)?0.58:1;
          nextGroup.stop(true);nextGroup.weight=0;nextGroup.start(true,wrapSpeed,nextGroup.from,nextGroup.to);
          current.group=nextGroup;
          current.wrapCooldownUntil=now+wrapSec*1200;
          blend={old:oldGroup,next:nextGroup,rest:blendRest(current.baseGroup),start:now,duration:wrapSec*1000};
          counters.wrapBlends++;
        }
      }
    }
    render();
    if(isPet && lastPointer && !held && now-alphaAt>90) {
      alphaAt=now;alphaContext.clearRect(0,0,96,112);alphaContext.drawImage(canvas,0,0,96,112);
      alphaPixels=alphaContext.getImageData(0,0,96,112).data;counters.alphaReads++;alphaDirty=false;
      hitTest(lastPointer);
    }
    if(now-lastReport>1800){lastReport=now;report();}
  });
  function showLoadError(error) {
    loading.hidden=false;loading.textContent=`模型载入失败：${error.message}`;
    if(isPet)window.toki.report({error:error.message});
    console.error(error);
  }
  async function init() {
    const initial=await window.toki.get();
    onStatus(initial);
    if(!initial.character)throw new Error('未找到可用角色包');
  }
  init().catch(showLoadError);
  if(new URLSearchParams(location.search).get('qa')==='1')window.tokiDiagnostics={
    get ready(){return ready && document.body.dataset.ready==='true';},
    get characterId(){return loadedCharacterId;},
    get sceneMeshCount(){return scene.meshes.length;},
    get furniture(){const e=furniture.entry;return {id:e?.prop.id||null,interactions,
      key:furniture.key,playing:e?.elapsed>=0,progress:e?.progress,remaining:displayFor,
      point:e?projectNode(e.root):null,position:e?.root.position.asArray()};},
    furnitureHit:point=>furniture.hit(point),
    furnitureVisit(){nextVisit=0;},
    get cacheKeys(){return [...characterCache.keys()];},
    get catalog(){return catalog;},get current(){return current?.clip;},get fps(){return engine.getFps();},
    get size(){return [engine.getRenderWidth(),engine.getRenderHeight()];},
    get bounds(){return {target:camera.target.asArray(),height:viewHeight,goalHeight,alpha:camera.alpha,beta:camera.beta,radius:camera.radius};},
    get counters(){return {...counters};},get pointerHit(){return lastHit;},get stageVisible(){return stage.isEnabled();},
    get shadowVisible(){return shadow.isEnabled();},
    get materials(){return active?active.container.materials.map(m=>({name:m.name,transparencyMode:m.transparencyMode,unlit:m.unlit})):[];},
    get outlined(){return active?active.outlineMeshes.map(m=>({name:m.name,mat:m.material?.name,width:m.outlineWidth})):[];},
    get ground(){
      const box=active?indexedBounds(active):{min:new B.Vector3(),max:new B.Vector3()};
      return {groundY,scaleDiag,shadow:shadow.position.asArray(),min:box.min.asArray(),max:box.max.asArray(),
        feet:(active?.feet || []).map(n=>({name:n.name,p:n.getAbsolutePosition().asArray()})),
        halo:active?active.container.meshes.filter(m=>/Halo/i.test(m.name)).map(m=>({name:m.name,skinned:!!m.skeleton,decoration:!!m.metadata?.decoration})):[]};
    },
    get effectiveFPS(){return engine.maxFPS;},get configuredFPS(){return configuredFPS;},get swingAngle(){return swingAngle;},
    get seamClips(){return catalog.filter(c=>!c.auxiliary && c.seamDeg>=8).map(c=>({name:c.name,seamDeg:c.seamDeg}));},get mode(){return mode;},
    get settings(){return {...settings};},get gaze(){return gaze.diagnostics();},get form(){return currentForm;},
    get life(){return {napping,idleActivity:idleActivity?.id || null,speedRatio:current?.group?.speedRatio ?? 1,bondTier:snapshot?.life?.tier || 1};},
    get rhythm(){return {...C.rhythm,pending:motionGate.pending,busy:busyScript};},
    get motionHistory(){return [...motionHistory];},
    get blending(){return blend?{old:blend.old.name,next:blend.next.name,oldWeight:blend.old.weight,newWeight:blend.next.weight}:null;},
    get visibility(){return active?.container.meshes.filter(mesh=>mesh.getTotalVertices() && !mesh.metadata?.decoration).map(mesh=>({name:mesh.name,visible:mesh.isVisible,morph:mesh.morphTargetManager?.getTarget(0)?.influence}));},
    action,pointer:hitTest,render,settle:settleCamera,touchZone,
    projectHead(){return projectNode(active.head);},
    projectBone(name){const n=active.container.transformNodes.find(node=>node.name===name);return n?projectNode(n):null;},
    seek(fraction){
      fade?.cancel();exZoom=null;swingAngle=0;swingVel=0;swingGoal=0;landPhase=0;
      gaze.enabled=false;gaze.weight=0;finishBlend();
      current.group.pause();current.group.goToFrame(current.group.from+(current.group.to-current.group.from)*fraction);
      settleCamera();camera.alpha=headingGoal;render();
    },
    frameBust(clipName,yawDeg=6,fraction=0.25,heightFactor=0.72,yLift=0.16) {
      fade?.cancel();exZoom=null;gaze.enabled=false;gaze.weight=0;finishBlend();
      if(clipName)named(clipName,true,null,{instant:true,noCutin:true});
      current.group.pause();current.group.goToFrame(current.group.from+(current.group.to-current.group.from)*fraction);
      render();
      const head=active.head.getAbsolutePosition();
      const bodyH=active.bodyHeight || 1.02;
      const center=new B.Vector3(head.x,head.y+bodyH*yLift,head.z);
      bustOverride={height:bodyH*heightFactor};
      shadow.setEnabled(false);stage.setEnabled(false);
      camera.alpha=Math.PI/2+yawDeg*Math.PI/180;
      camera.beta=Math.PI/2.12;
      camera.setTarget(center,false,false,true);
      projection();
      render();
      return canvas.toDataURL('image/png');
    },
    clearBust(){bustOverride=null;settleCamera();dirty=true;render();},
  };
})();
