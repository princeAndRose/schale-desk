'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {readGlb}=require('./glb.cjs');
const {validateCharacterPack}=require('./characters.cjs');

// Presets only supply text and styling. Nothing is registered without an
// actual local model, and motion references always come from that file.
const profiles={
  hikari:{
    name:'橘光',nativeName:'橘 ヒカリ',school:'海兰德',club:'CCC',bubbleStyle:'sharp',
    stagePreset:'sky',colors:['#158c91','#56ddd4','#11616b','#ffdb56','#ff8155'],
    portrait:[.9,.124,0],exTitle:'出发信号',gesture:'旗语确认',
    halo:[{tag:'circle',attrs:{cx:60,cy:60,r:37}},{tag:'circle',attrs:{cx:60,cy:60,r:13}},
      {tag:'path',attrs:{d:'M 2 60 L 24 53 L 24 67 Z M 72 60 L 94 50 L 118 60 L 94 70 Z'}}],
    activity:['信号确认，前方畅通','老师，帽子戴正了吗','下一班列车快到啦'],
    rare:['特别列车，今天只停老师这一站','检票完毕，老师请上车'],
    piano:['听，像不像到站的铃声','这一站叫作休息时间'],
    error:['前方临时停车，请老师检查一下','信号不对，我先停在这里'],
    companionNote:'下一站是老师的桌面，发车时间由你决定',
    touch:['嗯？到站了吗','检票完毕，老师可以上车啦'],
    working:['出发，按时刻表前进','信号正常，正在运行'],
    waiting:['老师，等你给通行信号','先在这里停靠一下，好吗'],
    completed:['准点到站，辛苦啦','到终点了，老师别忘了拿行李'],
    tea:['餐车来了，老师想吃哪一个','先停靠五分钟，喝杯茶吧'],
  },
  mika:{
    name:'圣园未花',nativeName:'聖園 ミカ',school:'三一',club:'茶话会',bubbleStyle:'cloud',
    stagePreset:'pastel',colors:['#bf5083','#ff9ec5','#914577','#ffe293','#8973ce'],
    portrait:[.84,.161,3],exTitle:'星光约定',gesture:'轻盈转身',
    halo:[{tag:'ellipse',attrs:{cx:60,cy:60,rx:51,ry:36}},{tag:'ellipse',attrs:{cx:60,cy:65,rx:32,ry:26}},
      {tag:'path',attrs:{d:'M 60 6 L 68 44 L 85 56 L 68 68 L 60 105 L 52 68 L 35 56 L 52 44 Z'}}],
    activity:['老师，窗边的风很舒服哦','今天的蝴蝶结怎么样','猜猜我在想什么呀'],
    rare:['老师，刚才有看到吗☆','这个笑容，只给老师看哦'],
    piano:['老师，下一首选什么好呢','好像回到了茶话会的午后呢'],
    error:['哎呀，好像有点不顺利','老师，陪我一起想想办法吧'],
    companionNote:'给老师留了靠窗的位置，茶也刚刚好',
    touch:['老师，发夹都要歪啦','再靠近一点点，好不好'],
    working:['交给我吧，老师去喝点茶','这次想让老师大吃一惊呢'],
    waiting:['这里想听听老师的意见','选哪一个呢？我等你呀'],
    completed:['完成啦，今天的点心归我选吧','老师快看，全部做完了'],
    tea:['今天有草莓蛋糕哦','这块留给老师，一起吃吧'],
  },
  ako:{
    name:'天雨亚子',nativeName:'天雨 アコ',school:'格黑娜',club:'风纪委员会',bubbleStyle:'soft',
    stagePreset:'spotlight',colors:['#516cd8','#95ccff','#394598','#ffd196','#b3a5ff'],
    portrait:[.84,.157,3],exTitle:'执勤指令',gesture:'核对日程',
    halo:[{tag:'ellipse',attrs:{cx:60,cy:60,rx:22,ry:15}},
      {tag:'path',attrs:{d:'M 9 61 A 51 37 0 1 1 33 92 M 91 32 L 116 19 L 102 44'}}],
    activity:['我再核对一下今天的安排','文件都放在右边了，老师','下一个时间段还空着'],
    rare:['难得提前完成了，喝杯咖啡吧','老师，今天可以准时下班了'],
    piano:['乐谱已经按顺序整理好了','这首曲子，倒是很适合休息时听'],
    error:['有一项执行异常，请老师过目','记录已整理好，等您确认'],
    companionNote:'日程核对完毕，有需要确认的事我会提醒老师',
    touch:['老师，工作时间请专心一点','……就这一次哦'],
    working:['收到，正在逐项核对','日程已经排好，请稍等'],
    waiting:['请老师确认这项安排','这里需要您的决定'],
    completed:['事项已办妥，请过目','本轮核对结束，辛苦了'],
    tea:['休息也列在日程里了','趁茶还热，放下手头的事吧'],
  }
};

profiles['mika-swimsuit']={
  ...profiles.mika,name:'泳装未花',nativeName:'聖園 ミカ（水着）',file:'Mika (Swimsuit).glb',badge:'MIKA',
  stagePreset:'beach',colors:['#1089ac','#74e5f4','#285886','#ffe273','#fa86ad'],
  exTitle:'海边的约定',gesture:'听海螺',companionNote:'老师，等这阵忙完，一起去听海吧',
  activity:['嘘，海螺里还有浪花的声音','老师，猜猜我捡到了什么☆','风把云吹成了蛋糕的形状呢'],
  rare:['今天的海风，分一半给老师','这枚贝壳先替我保管吧☆'],
  tea:['冰茶加一片柠檬，怎么样','老师，西瓜已经切好啦'],
  piano:['能弹出海浪的声音吗','下一首就选夏天的曲子吧'],
  completed:['完成啦，去海边吧☆','老师，今天的任务都做完了哦'],
};
profiles['ako-dress']={
  ...profiles.ako,name:'礼服亚子',nativeName:'天雨 アコ（ドレス）',file:'Ako (Dress).glb',badge:'AKO',
  colors:['#786ac7','#bcbfff','#493880','#f6d79a','#ec95ba'],portrait:[.86,.177,3],
  exTitle:'晚宴序曲',gesture:'晚宴致意',companionNote:'今晚的日程已经核对好，老师的座位也留好了',
  activity:['请柬和席位表都在这里','老师，离开场还有一会儿','稍等，我再确认一下时间'],
  rare:['舞会之前，倒是可以休息一小会儿','今天的安排比预想中还顺利'],
  working:['请稍等，我正在核对流程','已经在处理了，老师先入座吧'],
  piano:['这一曲很适合开场','听完这首再去会场也来得及'],
  completed:['都安排妥当了，老师请入席','任务已经完成，辛苦了'],
};

function presetId(file) {
  const name=path.basename(file).normalize('NFKC').toLowerCase();
  return Object.keys(profiles).find(k=>name===k+'.glb' || name===profiles[k].name+'.glb' ||
    name===profiles[k].file?.toLowerCase());
}

function dialogueFor(p) {
  return {
    touch:p.touch,working:p.working,waiting:p.waiting,completed:p.completed,tea:p.tea,
    cheek:['老师，脸颊有点痒','诶，在叫我吗'],halo:['光环也想摸摸看吗','老师，看这边'],
    weapon:['收到，马上就好','我在这里呢'],rapid:['慢一点，老师','听到了，不用这么急'],
    transform:['集中精神，开始吧','准备好了'],compact:['整理一下记录','我来记下重点'],
    error:p.error,night:['很晚了，记得休息','今天就到这里吧'],piano:p.piano,
    activity:p.activity,rare:p.rare,comeback:p.completed,rub:p.touch,shy:p.touch,bondWarm:p.touch,
    morning:['老师，早安','今天也请多关照'],welcomeBack:['欢迎回来，老师','休息好了吗'],
    nap:['稍微眯一下','困了呢……'],battery:['记得看一下电量','我会安静一点'],
  };
}

function createPack(id,doc) {
  if(!Object.hasOwn(profiles,id))throw new Error('暂不支持这个预设');
  const p=profiles[id];
  const nodes=doc.nodes.filter(n=>typeof n.name==='string' && n.name.length);
  const bone=re=>nodes.find(n=>n.mesh===undefined && re.test(n.name))?.name;
  const meshes=nodes.filter(n=>doc.meshes[n.mesh]);
  const names=meshes.map(n=>n.name);
  const head=bone(/^(Bip001[ _])?Head$/i);
  const feet=nodes.filter(n=>n.mesh===undefined && /[LR][ _]Foot$/i.test(n.name)).map(n=>n.name);
  const body=names.find(n=>/Body/i.test(n));
  const recognized={CH0242_Body:'hikari',CH0069_Body:'mika',Ako_Original_Body:'ako',
    CH0294_Body:'mika-swimsuit',CH0231_Body:'ako-dress'};
  if(Object.hasOwn(recognized,body) && recognized[body]!==id)
    throw new Error('文件名与模型不符，检测到'+profiles[recognized[body]].name);
  const clips=(doc.animations||[]).filter(a=>a.channels?.length && a.samplers?.length)
    .map(a=>a.name).filter(n=>typeof n==='string' && n.length<=160 && !/Rootmotion|_Machine$|Take 001/i.test(n));
  const find=(...re)=>re.map(r=>clips.find(n=>r.test(n))).find(Boolean);
  const stand=find(/^Cafe_Idle\d*$/i,/^Formation_Idle\d*$/i,/^Normal_Idle\d*$/i,/^Idle$/i);
  if(!head || !feet.length || !body || !stand)throw new Error('缺少头部、脚部、身体网格或待机动作，请使用带骨骼动作的 GLB');
  const reaction=find(/^Cafe_Reaction\d*$/i,/^Public01$/i,/^Normal_Callsign\d*$/i)||stand;
  const formation=find(/^Formation_Idle\d*$/i);
  const work=find(/^Normal_Idle\d*$/i)||formation;
  const pickup=find(/^Formation_Pickup\d*$/i)||reaction;
  const walk=find(/^Cafe_Walk\d*$/i,/^Move_Ing\d*$/i);
  const publicClip=find(/^Public01$/i), tactical=find(/^Tactical_Start$/i);
  const panic=find(/^Vital_Panic\d*$/i)||reaction;
  const callsign=find(/^Normal_Callsign\d*$/i)||tactical||reaction;
  const flourish=publicClip||tactical||reaction;
  // Never substitute an incomplete multi-part sequence from a variant export.
  const sequence=(...names)=>names.every(n=>clips.includes(n))?names:[];
  const victory=sequence('Victory_Start','Victory_End');
  const alternate=sequence('Victory_Start_Random','Victory_End_Random');
  const skill=sequence('Exs');
  const unique=arr=>[...new Set(arr.filter(Boolean))];
  const ambient=unique([reaction,publicClip,tactical,find(/^Formation_Idle_Random$/i)]);
  const dailyCombo=alternate.length?alternate:tactical && skill.length?[tactical,...skill]:unique([flourish,reaction]);
  const daily={
    idle:stand,working:stand,pickup,moveIng:walk||stand,callsign:tactical||reaction,panic:reaction,
    touch:[reaction],rapid:[flourish],combo:dailyCombo,
    victory:alternate.length?alternate:[flourish],victoryLight:[flourish],ambient,
    activities:ambient.map((clip,i)=>({id:'daily-'+i,clips:[clip],sticker:i?'sparkle':'note',lineKind:'activity'})),
    rareActivities:dailyCombo.length>1?[{id:'daily-finale',clips:dailyCombo,sticker:'sparkle',lineKind:'rare',noCutin:true}]:[],
  };
  const forms=[{key:'daily',slot:'daily',label:'日常',strategyLabel:'纯日常',model:id}];
  const motions={daily};
  if(work && work!==stand){
    forms.push({key:'combat',slot:'combat',label:'执勤',strategyLabel:'执勤常驻',model:id});
    const combo=sequence('Normal_Attack_Start','Normal_Attack_Ing','Normal_Attack_Delay','Normal_Attack_End');
    const attack=sequence('Normal_Attack_Start','Normal_Attack_Ing','Normal_Attack_End');
    const reload=find(/^Normal_Reload\d*$/i),randomReload=find(/^Normal_Reload_Random$/i);
    const gestures=unique([callsign,publicClip,reload]);
    motions.combat={...daily,idle:formation||work,working:work,callsign,panic,rapid:[panic],
      victory:victory.length?victory:skill.length?skill:[reaction],victoryLight:[flourish],
      ...(tactical?{enter:[tactical]}:{}),ambient:gestures,
      activities:gestures.map((clip,i)=>({id:'duty-'+i,clips:[clip],sticker:i?'sparkle':'note',lineKind:'activity'})),
      moveIng:find(/^Move_Ing\d*$/i)||walk||work,moveEnd:find(/^Move_End_Normal\d*$/i),
      reload:reload?[reload]:[],...(randomReload?{reloadRandom:[randomReload]}:{}),
      attack,combo:combo.length?combo:attack.length?attack:tactical?dailyCombo:[work]};
  }
  const [accent,accentBright,accentDeep,cta,secondary]=p.colors;
  const badge=p.badge||id.toUpperCase(), code=body.match(/CH\d+/i)?.[0]||badge;
  const weaponMeshes=names.filter(n=>/_Weapon\d*$/i.test(n));
  const weaponNode=bone(/^Bip001[ _]Weapon$/i);
  const overrides={};
  if(weaponMeshes.length)for(const clip of unique([stand,walk,pickup,...ambient,...alternate])) {
    overrides[clip]={hideMeshesWhenForm:{daily:weaponMeshes}};
  }
  const scaleSwitches=[];
  for(const mesh of weaponMeshes) {
    const node=/_Weapon001$/i.test(mesh)?(bone(/^bone_magazine_02$/i)||weaponNode):weaponNode;
    if(node)scaleSwitches.push({mesh,node,threshold:.03});
  }
  const ticket=names.find(n=>/_Ticket_Outline$/i.test(n));
  const ticketBone=bone(/^bone_ticket_main$/i);
  if(ticket && ticketBone)scaleSwitches.push({mesh:ticket,node:ticketBone,threshold:.02});
  const conch=names.find(n=>n==='CH0294_Prop_Outline');
  const conchBone=bone(/^bone_conch$/i);
  if(conch && conchBone)scaleSwitches.push({mesh:conch,node:conchBone,threshold:.02});
  // This export contains an extra mesh for a separate cut-in, without its animation.
  const cutinProp=names.find(n=>n==='CH0294_Cutin_Prop_Outline');
  if(cutinProp)for(const clip of clips) {
    if(!/Cutin/i.test(clip))(overrides[clip]??={}).hideMeshes=[cutinProp];
  }
  // The flag and ticket punch share geometry. Only the standalone flag
  // action and ticket scenes carry this prop. Some cut-ins lack their partner.
  const punch=names.find(n=>/_Punch_Outline$/i.test(n));
  if(punch)for(const clip of clips){
    if(!/^(Public01|Exs|Exs_Cutin_0[125])$/.test(clip)) {
      (overrides[clip]??={}).hideMeshes=[punch];
    }
  }
  const model={
    key:id,file:'models/'+id+'.glb',standClip:stand,referenceHeight:true,
    headBone:head,footBones:feet,spineBone:bone(/Spine1$/i)||bone(/Spine$/i),haloNode:bone(/_Halo$/i),
    haloMesh:names.find(n=>/_Halo$/i.test(n))||names.find(n=>/Halo/i.test(n)),bodyMeshPattern:'[Bb]ody|BODY',topMeshPattern:'[Bb]ody|BODY',
    outlineExcludePattern:'Eye|Mouth|Eyebrow|Halo|Frill|Ribbon|Veil|Ticket',
    morphSwitches:meshes.filter(n=>/Mouth/i.test(n.name) && doc.meshes[n.mesh].primitives?.[0]?.targets?.length===1).map(n=>n.name),
    weaponMeshes,scaleSwitches,
  };
  const [avatarHeight,avatarLift,avatarYaw]=p.portrait;
  const labels={Cafe_Walk:'漫步',Formation_Idle:'执勤待机',Normal_Callsign:'回应呼叫',Tactical_Start:'确认指令',
    Public01:p.gesture,Kneel_Idle:'蹲姿待机',Kneel_Reload:'蹲姿整理',Move_Jump:'跃起',
    Move_End_Kneel:'移动 · 蹲下',Move_End_Normal:'移动 · 站定',Formation_Pickup:'提起',Cafe_Reaction:'互动回应'};
  labels[stand]='待机';
  const ex={};
  for(const name of clips) {
    if(/^(?:Exs(?:\d+|_Cutin(?:_\d+)?)?|Cutin)$/.test(name)){
      const part=name.match(/(\d+)$/)?.[1];
      const cut=name.includes('Cutin');
      const title=p.exTitle+(part?' · '+part:'');
      labels[name]=(cut?'演出 · ':'EX · ')+title;
      ex[name]={code:cut?'EX CUT-IN':'EX SKILL',title,zoom:.92};
    }
    if(name.startsWith('Kneel_Attack_'))labels[name]='蹲姿 · '+({Start:'开始',Ing:'持续',Delay:'间隔',End:'结束'}[name.slice(13)] || name);
  }
  const manifest={
    schemaVersion:1,
    meta:{id,name:p.name,displayName:p.name,nativeName:p.nativeName,code,badge,school:p.school,club:p.club,
      companionNote:p.companionNote,bubbleStyle:p.bubbleStyle,dialogueFile:'dialogue.json',avatar:'assets/avatar.png',
      avatarClip:stand,avatarHeight,avatarLift,avatarYaw,avatarFraction:.25},
    theme:{stagePreset:p.stagePreset,accent,accentBright,accentDeep,secondary,cta,ctaInk:'#22213c',haloColor:accentBright,
      watermarkText:badge,sparkColors:[accentBright,cta,secondary,'#ffffff'],cutinBg:[accentDeep,accent,accentBright],
      haloShapes:p.halo.map(({tag,attrs})=>({tag,attrs:{...attrs,fill:'none',stroke:'currentColor','stroke-width':3}}))},
    toon:{faceMaterialPattern:'Face|Eye|Mouth|Eyebrow',outlineColor:'#25273e',
      rimStrength:badge==='MIKA' ? .21 : .32,
      haloGlowInner:badge==='MIKA'?[1,.75,.88]:badge==='AKO'?[.62,.8,1]:[.49,.98,.89]},
    models:[model],forms,motions,formRules:{defaultForm:motions.combat?'combat':'daily',
      matchers:[{pattern:'^Cafe_',form:'daily'}],stableFraming:unique([stand,formation,work]),
      auxiliaryPattern:'Rootmotion|_Machine$|Take 001|^Mesh$',
      humanOutlierPattern:'^Exs|^Cutin$|^Vital_(Death|Retreat|Dying)|^Move_Jump',clipOverrides:overrides,
      labels:Object.fromEntries(Object.entries(labels).filter(([name])=>clips.includes(name)))},
    cinematics:{ex},
    props:[
      {id:'tea-cart',label:'午后茶点车',status:'ready',mode:'idle-long',builtin:'tea-cart',characterClip:reaction},
      {id:'grand-piano',label:'暮光三角钢琴',status:'ready',mode:'idle-long',builtin:'piano',characterClip:alternate[1]||tactical||reaction}
    ],
  };
  // Leave clearance for the wings on either side of the character.
  if(badge==='MIKA')for(const prop of manifest.props)prop.anchorOffset=[.13,0,0];
  return {manifest,dialogue:dialogueFor(p)};
}

// Called only after a native file selection. The renderer cannot pass paths.
// Validate and write into a hidden staging directory before registering a pack.
async function installStudents(files,dir,installed=[]) {
  const result={added:[],errors:[]};
  await fs.promises.mkdir(dir,{recursive:true});
  for(const file of files) {
    const id=presetId(file);
    if(!id){result.errors.push('仅识别 Hikari.glb、Mika.glb、Mika (Swimsuit).glb、Ako.glb 和 Ako (Dress).glb');continue;}
    const dest=path.join(dir,id);
    let stage;
    try {
      if(installed.includes(id) || fs.existsSync(dest))throw new Error('已存在，保留原角色包');
      const info=await fs.promises.lstat(file);
      if(!info.isFile() || info.size>128*1024*1024)throw new Error('请选择 128 MB 以内的本机文件');
      stage=await fs.promises.mkdtemp(path.join(dir,'.import-'));
      await fs.promises.mkdir(path.join(stage,'models'));
      const copy=path.join(stage,'models',id+'.glb');
      await fs.promises.copyFile(file,copy,fs.constants.COPYFILE_EXCL);
      const {manifest,dialogue}=createPack(id,readGlb(copy));
      const check=validateCharacterPack(manifest,{packDir:stage,dialogue});
      if(!check.ok)throw new Error('角色配置校验未通过');
      for(const [name,obj] of [['character',manifest],['dialogue',dialogue]]) {
        await fs.promises.writeFile(path.join(stage,name+'.json'),JSON.stringify(obj,null,2)+'\n',{mode:0o600});
      }
      if(fs.existsSync(dest))throw new Error('已存在，保留原角色包');
      await fs.promises.rename(stage,dest);
      stage=null;result.added.push(profiles[id].name);
    } catch(e) {
      const message=e.code || e instanceof SyntaxError || e instanceof TypeError?'文件无效或无法读写':e.message;
      result.errors.push(profiles[id].name+' · '+message);
    } finally {
      if(stage)await fs.promises.rm(stage,{recursive:true,force:true});
    }
  }
  return result;
}

module.exports={presetId,createPack,installStudents};
