const test=require('node:test');
const assert=require('node:assert/strict');
const B=require('../src/behavior.js');
const {DEFAULTS,validSettings,effectiveFPS,facingYaw}=require('../src/state.cjs');

test('resident forms stay consistent unless the user enables a mecha surprise',()=>{
  for(const residentForm of ['daily','maid','mecha'])for(const state of ['idle','working','waiting','completed','error']) {
    const plan=B.plan(state,{...DEFAULTS,residentForm},()=>0);
    assert.ok(plan.every(name=>B.form(name)===residentForm),`${residentForm} ${state}: ${plan}`);
  }
  assert.deepEqual(B.plan('completed',{...DEFAULTS,residentForm:'maid',mechaEasterEggs:true},()=>0),['Victory_Start_Random','Victory_End_Random']);
});
test('automatic pool includes available display, reload and callsign clips for each form',()=>{
  for(const [residentForm,expected] of [['maid',['Public01','Normal_Reload01','Normal_Callsign']],['mecha',['Public02','Normal_Reload02','Normal_Callsign_Random']]]) {
    assert.deepEqual([.01,.4,.8].map(r=>B.ambient({...DEFAULTS,residentForm},()=>r)),expected);
  }
  assert.equal(B.ambient({...DEFAULTS,residentForm:'mecha',randomVariants:true},()=>.99),'Victory_Start_Random');
  assert.equal(B.form('Victory_Start_Random'),'mecha');
  assert.match(B.label('Public02'),/^机甲/);
});
test('library groups logical attack stages and labels mecha variants correctly',()=>{
  const names=['Normal_Attack_End01','Normal_Attack_Delay01','Normal_Attack_Ing01','Normal_Attack_Start01'];
  names.sort((a,b)=>B.order({name:a})-B.order({name:b}));
  assert.deepEqual(names,['Normal_Attack_Start01','Normal_Attack_Ing01','Normal_Attack_Delay01','Normal_Attack_End01']);
  assert.match(B.label('Victory_End_Random'),/^机甲 · 胜利 · 结束/);
  assert.match(B.label('Normal_Callsign_Random'),/^机甲/);
});
test('battery cap is reversible and does not overwrite the preferred FPS',()=>{
  const settings={...DEFAULTS,fps:60};
  assert.equal(effectiveFPS(settings,true),15);assert.equal(settings.fps,60);
  assert.equal(effectiveFPS(settings,false),60);
  assert.equal(effectiveFPS({...settings,batterySaver:false},true),60);
});
test('center facing uses the current display, including displays with a negative origin',()=>{
  const settings={...DEFAULTS,facing:'center'};const area={x:-1920,width:1920};
  assert.equal(facingYaw(settings,{x:-1850,width:380},area),55);
  assert.equal(facingYaw(settings,{x:-400,width:380},area),-55);
  assert.equal(facingYaw({...settings,facing:'manual',yaw:145},{},{}),145);
});
test('new preferences are bounded; task summaries omit stale and finished work',()=>{
  assert.deepEqual(validSettings({residentForm:'unknown',facing:'bad',batterySaver:'yes',hideInFullscreen:false,startQuiet:true}),{startQuiet:true,hideInFullscreen:false});
  assert.equal(B.summary([{state:'working'},{state:'working'},{state:'waiting'},{state:'error',stale:true},{state:'completed'}]),'2 进行中 · 1 待确认');
});
