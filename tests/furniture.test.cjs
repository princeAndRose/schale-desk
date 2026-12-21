'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {validSettings}=require('../src/state.cjs');
const F=require('../src/furniture.js');
const {validateCharacterPack,loadCharacterRegistry}=require('../src/characters.cjs');
const {readGlb}=require('../src/glb.cjs');
const {createPack,presetId,installStudents}=require('../src/students.cjs');
const {forCharacter}=require('../src/choreography.js');
const fixture=require('./fixture-glb.cjs');
const hina=require('../characters/hina-dress/character.json');
const toki=require('../characters/toki/character.json');

function scratch(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'schale-props-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('furniture defaults and preferences stay independent across seats and invalid options',()=>{
  assert.equal(F.choice(toki,{}).prop.builtin,'tea-cart');
  const def=F.choice(hina,{});
  assert.equal(def.display,'auto');assert.equal(def.side,'left');
  assert.equal(def.prop.characterClip,'Public01');
  const prefs=validSettings({furniture:{
    'hina-dress':{id:'tea-cart',side:'right',display:'pinned',scope:'desktop',url:'https://invalid'},
    '../bad':{display:'pinned'},toki:{side:'r',display:'never',scope:'unknown',id:'../bad'},
  }});
  assert.deepEqual(prefs.furniture,{'hina-dress':{id:'tea-cart',side:'right',display:'pinned',scope:'desktop'}});
  assert.equal(F.choice(toki,prefs).display,'auto');
  assert.equal(F.choice(hina,prefs).id,'tea-cart');
  assert.equal(F.choice(hina,{furniture:{'hina-dress':{id:'absent'}}}).id,'grand-piano');
  assert.equal(F.choice({props:[{id:'future',status:'reserved'}]},{}).prop,undefined);
});
test('surface, time and task gates refuse distracting furniture',()=>{
  const pref=F.choice(hina,{});
  for(const state of ['working','error','waiting','completed'])assert.equal(F.allowed(pref,'desktop',state,false),false);
  for(const surface of ['stage','desktop']){
    assert.ok(F.allowed(pref,surface,'idle',false));
    assert.ok(!F.allowed({...pref,display:'off'},surface,'idle',true));
    assert.ok(!F.allowed({...pref,scope:surface==='stage'?'desktop':'stage'},surface,'idle',true));
  }
  const night={...pref,prop:{mode:'night'}};
  assert.ok(F.allowed(night,'stage','idle',true));
  assert.ok(!F.allowed(night,'stage','idle',false));
  const focus={...pref,prop:{mode:'focus'}};
  assert.ok(F.allowed(focus,'desktop','working',true));
  assert.ok(!F.allowed(focus,'desktop','waiting',true));
});
test('manual furniture controls respect form, time, pause and agent state',()=>{
  const pref=F.choice(toki,{});
  for(const formStrategy of ['special','mecha'])assert.match(F.interactionBlock(toki,{formStrategy},pref,'idle'),/大型形态/);
  assert.match(F.interactionBlock(hina,{formStrategy:'special'},F.choice(hina,{}),'idle'),/大型形态/);
  assert.equal(F.interactionBlock(hina,{formStrategy:'daily'},F.choice(hina,{}),'idle'),'');
  assert.ok(F.interactionBlock(toki,{paused:true},pref,'idle'));
  assert.ok(F.interactionBlock(toki,{reducedMotion:true},pref,'idle'));
  assert.equal(F.interactionBlock(toki,{autonomous:false},pref,'idle'),'');
  for(const mode of ['idle-long','night','focus'])for(const state of ['idle','waiting','working'])for(const night of [true,false]){
    const p={...pref,prop:{mode}};
    assert.equal(!F.interactionBlock(toki,{},p,state,night),F.allowed(p,'stage',state,night));
  }
});
test('ready props accept exactly one source and reject unsafe or ambiguous placement',()=>{
  const p={id:'test',label:'Test',mode:'idle-long',status:'ready',file:'props/object.glb'};
  assert.deepEqual(F.validate([p]),[]);
  assert.deepEqual(F.validate([{...p,status:'reserved',file:null}]),[]);
  assert.ok(F.validate([p,p]).length);
  for(const change of [{file:'../model.glb'},{file:'https://bad/test.glb'},{file:'a%2fb.glb'},
    {file:'props/x.json'},{builtin:'piano'},{file:null,builtin:'module'}, {scale:0},{scale:Infinity},
    {anchorOffset:[0,1]},{anchorOffset:[0,0,NaN]},{side:'top'},{propClip:[]},{characterClip:' '},{status:'other'}]) {
    assert.ok(F.validate([{...p,...change}]).length,JSON.stringify(change));
  }
});
test('import keeps original outfits and both variants in five independent local packs',async t=>{
  const root=scratch(t),dest=path.join(root,'characters');
  const files=['Mika.glb','Ako.glb','Hikari.glb','Mika (Swimsuit).glb','Ako (Dress).glb'].map(name=>path.join(root,name));
  const bytes=fixture();files.forEach(file=>fs.writeFileSync(file,bytes));
  const result=await installStudents(files,dest);
  assert.deepEqual(result,{added:['圣园未花','天雨亚子','橘光','泳装未花','礼服亚子'],errors:[]});
  const reg=loadCharacterRegistry(root,null);
  assert.deepEqual(reg.errors,[]);assert.equal(reg.list.length,5);
  for(const file of files) {
    const id=presetId(file),pack=reg.get(id),C=forCharacter(pack);
    assert.equal(pack.meta.id,id);
    assert.equal(C.idle(C.dailyKey),'Cafe_Idle');
    assert.equal(C.working(C.combatKey),'Normal_Idle01');
    assert.equal(C.pickup(C.dailyKey),'Formation_Pickup');
    assert.equal(F.choice(pack,{}).prop.characterClip,'Cafe_Reaction');
    assert.deepEqual(C.combo(C.combatKey),['Normal_Idle01']);
    const asset=reg.resolveAsset(id,'models/'+id+'.glb');
    assert.deepEqual(fs.readFileSync(asset.file),bytes);
    assert.equal(fs.existsSync(file),true);
    assert.ok(!JSON.stringify(pack).includes(root));
  }
  const again=await installStudents(files,dest);
  assert.equal(again.added.length,0);assert.equal(again.errors.length,5);
  assert.equal(presetId('Mika (Cut-in).glb'),undefined);
  assert.equal(presetId('Ako (Dress).glb'),'ako-dress');
  assert.equal(presetId('MIKA (SWIMSUIT).GLB'),'mika-swimsuit');
  assert.equal(presetId('泳装未花.glb'),'mika-swimsuit');
  assert.equal(presetId('礼服亚子.glb'),'ako-dress');
  assert.equal(presetId('橘光.glb'),'hikari');
});
test('student presets use distinct favorites, props and available sequences',t=>{
  const file=path.join(scratch(t),'sample.glb');
  const sample=(id,body,extra,extraNodes=[])=>{
    fs.writeFileSync(file,fixture(d=>{
      d.nodes[1].name=body;
      d.nodes.push(...extraNodes);
      d.animations=extra.map(name=>({...d.animations[0],name}));
    }));
    return createPack(id,readGlb(file)).manifest;
  };
  const base=['Cafe_Idle','Cafe_Reaction','Cafe_Walk','Formation_Idle','Formation_Pickup','Exs'];
  const combo=['Normal_Attack_Start','Normal_Attack_Ing','Normal_Attack_Delay','Normal_Attack_End'];
  const hikari=sample('hikari','CH0242_Body',[...base,...combo,'Public01','Exs_Cutin_03'],[
    {name:'CH0242_Ticket_Outline',mesh:0},{name:'bone_ticket_main'},{name:'CH0242_Punch_Outline',mesh:0}]);
  assert.deepEqual(hikari.motions.combat.combo,combo);
  assert.equal(hikari.models[0].scaleSwitches[0].node,'bone_ticket_main');
  assert.deepEqual(hikari.formRules.clipOverrides.Exs_Cutin_03.hideMeshes,['CH0242_Punch_Outline']);
  assert.ok(!hikari.formRules.clipOverrides.Public01?.hideMeshes);
  const alt=['Victory_Start_Random','Victory_End_Random'];
  const mika=sample('mika','CH0069_Body',[...base,...alt]);
  assert.deepEqual(mika.motions.daily.victory,alt);
  assert.equal(mika.props.find(p=>p.builtin==='piano').characterClip,alt[1]);
  const ako=sample('ako','Ako_Original_Body',[...base,'Tactical_Start','Exs_Cutin']);
  assert.deepEqual(ako.motions.combat.enter,['Tactical_Start']);
  assert.deepEqual(ako.motions.combat.combo,['Tactical_Start','Exs']);
  assert.deepEqual(ako.motions.combat.victory,['Exs']);
  assert.throws(()=>createPack('mika',readGlb(file)),/模型不符/);
  const summer=sample('mika-swimsuit','CH0294_Body',[...base,...alt,'Exs01','Exs02','Exs03','Mesh'],[
    {name:'CH0294_Prop_Outline',mesh:0},{name:'bone_conch'},{name:'CH0294_Cutin_Prop_Outline',mesh:0}]);
  assert.throws(()=>createPack('mika',readGlb(file)),/模型不符/);
  assert.equal(summer.models[0].scaleSwitches[0].node,'bone_conch');
  assert.deepEqual(summer.formRules.clipOverrides.Cafe_Idle.hideMeshes,['CH0294_Cutin_Prop_Outline']);
  assert.ok(forCharacter(summer).isAuxiliary('Mesh'));
  assert.equal(summer.cinematics.ex.Exs02.code,'EX SKILL');
  const dress=sample('ako-dress','CH0231_Body',[...base,'Cutin']);
  assert.throws(()=>createPack('ako',readGlb(file)),/模型不符/);
  assert.equal(dress.cinematics.ex.Cutin.code,'EX CUT-IN');
  for(const p of [hikari,mika,ako,summer,dress]){
    assert.equal(p.models[0].key,p.meta.id);
    assert.ok(p.forms.every(f=>f.model===p.meta.id));
    assert.ok(p.cinematics.ex.Exs);
    assert.ok(validateCharacterPack(p).ok);
  }
});
test('file import fails closed on truncated, externally linked, unrigged and unreadable files',async t=>{
  const dir=scratch(t),file=path.join(dir,'Mika.glb'),out=path.join(dir,'characters');
  for(const bad of [Buffer.from('unrecognized'),fixture().subarray(0,60),
    fixture(d=>d.images=[{uri:'https://invalid.example/texture.png'}]),fixture(d=>d.buffers[0].uri='../data'),
    fixture(d=>d.bufferViews[0].byteLength=900),fixture(d=>d.images=[{bufferView:99}]),
    fixture(d=>d.animations[0].samplers[0].output=999),fixture(d=>d.animations[0].channels[0].target.node=999),
    fixture(d=>d.meshes[0].primitives[0].attributes.POSITION=999),
    fixture(d=>d.animations=[]),fixture(d=>d.nodes[2].name='missing')]){
    fs.writeFileSync(file,bad);
    const r=await installStudents([file],out);
    assert.equal(r.added.length,0);assert.equal(r.errors.length,1);
    assert.deepEqual(fs.readdirSync(out),[]);
  }
  const link=path.join(dir,'Ako.glb');
  fs.symlinkSync(file,link);
  assert.throws(()=>readGlb(link));
  assert.deepEqual((await installStudents([link],out)).added,[]);
});
test('external props must stay in their pack and reference an existing animation',t=>{
  const root=scratch(t),packDir=path.join(root,'pack');
  fs.mkdirSync(path.join(packDir,'models'),{recursive:true});
  const file=path.join(packDir,'models','ako.glb');
  fs.writeFileSync(file,fixture());
  const {manifest,dialogue}=createPack('ako',readGlb(file));
  const prop={id:'flag',label:'旗帜',status:'ready',mode:'idle-long',file:'flag.glb',propClip:'Cafe_Reaction'};
  manifest.props=[prop];
  const check=()=>validateCharacterPack(manifest,{packDir,dialogue}).ok;
  assert.equal(check(),false);
  const flag=path.join(packDir,'flag.glb');
  fs.writeFileSync(flag,fixture());
  assert.equal(check(),true);
  prop.propClip='missing';assert.equal(check(),false);
  prop.propClip=null;fs.unlinkSync(flag);fs.symlinkSync(path.join(root,'outside.glb'),flag);
  fs.writeFileSync(path.join(root,'outside.glb'),fixture());
  assert.equal(check(),false);
});

test('seven new profiles import independently from English and Chinese filenames',async t=>{
  const root=scratch(t),dest=path.join(root,'characters');
  const rows=[
    ['Saori','纱织','saori','锭前纱织'],
    ['Saori (Dress)','礼服纱织','saori-dress','礼服纱织'],
    ['Reisa','玲纱','reisa','宇泽玲纱'],
    ['Rio','调月莉音','rio','调月莉音'],
    ['Hiyori','日和','hiyori','槌永日和'],
    ['Rio (Battle)','作战服莉音','rio-battle','作战服莉音'],
    ['Toki (Battle)','作战服小时','toki-battle','作战服小时'],
  ];
  const files=rows.map(([en,cn,id])=>{
    const file=path.join(root,en+'.glb');
    assert.equal(presetId(file),id);
    assert.equal(presetId(cn+'.GLB'),id);
    fs.writeFileSync(file,fixture());
    return file;
  });
  assert.deepEqual(await installStudents(files,dest,['toki']),{added:rows.map(r=>r[3]),errors:[]});
  const registry=loadCharacterRegistry(root,null);
  assert.deepEqual(registry.errors,[]);
  assert.equal(registry.list.length,7);
  for(const [,,id,name] of rows){
    const pack=registry.get(id);
    assert.equal(pack.meta.name,name);
    assert.equal(pack.models[0].file,'models/'+id+'.glb');
    assert.equal(pack.meta.avatarClip,'Cafe_Idle');
    assert.ok(pack.theme.haloShapes.length);
  }
  const repeat=await installStudents(files,dest);
  assert.equal(repeat.added.length,0);
  assert.equal(repeat.errors.length,7);
  assert.ok(repeat.errors.every(e=>e.includes('保留原角色包')));
});
test('rejects partial exports and original Toki renamed as a separate outfit',async t=>{
  for(const stem of ['Toki','Toki (Battle) (Scenario)','Rio (Battle) (Scenario)','Saori (Dress) (Cafe)','Reisa (Magical) (Special)'])
    assert.equal(presetId(stem+'.glb'),undefined);
  assert.equal(presetId('Rio (Armed).glb'),'rio-battle');
  assert.equal(presetId('Toki（Battle）.GLB'),'toki-battle');
  const root=scratch(t),dest=path.join(root,'characters'),file=path.join(root,'作战服小时.glb');
  fs.writeFileSync(file,fixture(doc=>{doc.nodes[1].name='CH0187_B_Body';}));
  const result=await installStudents([file],dest);
  assert.match(result.errors[0],/原版飞鸟马时/);
  assert.deepEqual(fs.readdirSync(dest),[]);
});

test('built-in outfit presets match the local meshes, dialogue and solo action catalog',()=>{
  const ids=['saori','saori-dress','reisa','rio','hiyori','rio-battle','toki-battle'];
  for(const id of ids){
    const dir=path.resolve(__dirname,'..','characters',id);
    const doc=readGlb(path.join(dir,'models',id+'.glb'));
    const {manifest,dialogue}=createPack(id,doc);
    assert.deepEqual(JSON.parse(JSON.stringify(manifest)),require(path.join(dir,'character.json')));
    assert.deepEqual(dialogue,require(path.join(dir,'dialogue.json')));
    assert.throws(()=>createPack(id==='rio'?'rio-battle':'rio',doc),/模型不符/);
    const adapter=forCharacter(manifest);
    assert.ok(!adapter.isAuxiliary('Exs'));
    for(const name of Object.keys(manifest.cinematics.ex))assert.ok(!adapter.isAuxiliary(name));
    for(const {mesh,node} of manifest.models[0].scaleSwitches){
      assert.ok(doc.nodes.some(n=>n.mesh!=null && n.name===mesh));
      assert.ok(doc.nodes.some(n=>n.mesh==null && n.name===node));
    }
    assert.ok(fs.existsSync(path.join(dir,manifest.meta.avatar)));
  }
  assert.ok(forCharacter(require('../characters/toki-battle/character.json')).isAuxiliary('Exs_Cutin_02'));
  assert.equal(require('../characters/saori-dress/character.json').motions.daily.idle,'Formation_Idle');
});

test('sportswear and magical exports import as three packs with a paired Reisa support model',async t=>{
  const root=scratch(t),dest=path.join(root,'characters');
  const files=[
    ['Reisa (Magical) (Special)','reisa-magical','reisa-magical-special'],
    ['Hasumi (Sportswear)','hasumi-sportswear'],
    ['魔法少女玲纱','reisa-magical'],
    ['Suzumi (Magical)','suzumi-magical'],
  ].map(([name,id,model=id])=>{
    const file=path.join(root,name+'.glb');
    fs.copyFileSync(path.join(__dirname,'../characters',id,'models',model+'.glb'),file);
    return file;
  });
  assert.equal(presetId('Reisa (Magical).glb'),'reisa-magical');
  assert.equal(presetId('运动服莲见.glb'),'hasumi-sportswear');
  assert.equal(presetId('魔法少女铃美.glb'),'suzumi-magical');
  assert.deepEqual(await installStudents(files,dest,['reisa']),{
    added:['运动服莲见','魔法少女玲纱','魔法少女铃美'],errors:[],
  });
  const registry=loadCharacterRegistry(root,null);
  assert.deepEqual(registry.errors,[]);
  assert.equal(registry.list.length,3);
  for(const id of ['hasumi-sportswear','reisa-magical','suzumi-magical']){
    const pack=registry.get(id);
    for(const file of ['character.json','dialogue.json'])
      assert.deepEqual(require(path.join(dest,id,file)),require(path.join(__dirname,'../characters',id,file)));
    const clips=pack.models.flatMap(m=>readGlb(path.join(dest,id,m.file)).animations.map(a=>a.name));
    const c=forCharacter(pack);
    assert.equal(clips.filter(n=>!c.isAuxiliary(n)).length,{'hasumi-sportswear':29,'reisa-magical':16,'suzumi-magical':35}[id]);
    for(const form of pack.forms){
      for(const name of [c.idle(form.key),c.working(form.key),...c.enter(form.key),...c.combo(form.key)])
        assert.ok(clips.includes(name) && !c.isAuxiliary(name),name);
    }
  }
  const reisa=registry.get('reisa-magical'),c=forCharacter(reisa);
  assert.equal(reisa.models.length,2);
  assert.equal(c.form({formStrategy:'smart'},{heavy:true},'working'),'support');
  assert.equal(c.form({formStrategy:'special'},null,'idle'),'support');
  assert.equal(c.clipForm('Normal_Idle','support'),'support');
  assert.deepEqual(c.enter('support'),['Appear']);
  assert.equal(c.idle('support'),'Normal_Idle');
  assert.equal(c.idle('daily'),'Cafe_Idle');
});
test('unpaired or mismatched magical support files never leave a partial pack',async t=>{
  const root=scratch(t),dest=path.join(root,'characters');
  const main=path.join(root,'Reisa (Magical).glb');
  const special=path.join(root,'Reisa (Magical) (Special).glb');
  const models=path.join(__dirname,'../characters/reisa-magical/models');
  fs.copyFileSync(path.join(models,'reisa-magical.glb'),main);
  fs.copyFileSync(main,special);
  assert.match((await installStudents([special],dest)).errors[0],/同时选择/);
  assert.match((await installStudents([main,special],dest)).errors[0],/不匹配/);
  assert.deepEqual(fs.readdirSync(dest),[]);
  assert.deepEqual((await installStudents([main],dest)).added,['魔法少女玲纱']);
  assert.equal(loadCharacterRegistry(root,null).get('reisa-magical').models.length,1);
});
