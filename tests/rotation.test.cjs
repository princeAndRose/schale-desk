'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DEFAULTS,validSettings}=require('../src/state.cjs');
const {dutyPatch,resolveDuty,pickDailyCharacter}=require('../src/characters.cjs');
const ids=['toki','hina-dress','hikari','mika','ako','mika-swimsuit','ako-dress'];
const date='2026-12-14';
const base={...DEFAULTS,dutyMode:'rotate',dutyPool:['toki','hina-dress'],activeCharacter:'mika',secondaryCharacter:'ako'};
const update=(s,patch,day=date)=>({...s,...dutyPatch(ids,s,validSettings(patch),day)});

test('selecting a student in daily rotation works even outside the pool and survives a restart',()=>{
  const scheduled=resolveDuty(ids,base,date).primary;
  let s=base;
  for(const id of ids) {
    s=update(s,{activeCharacter:id});
    s=update(s,{bubble:false});
    const reloaded=validSettings(JSON.parse(JSON.stringify(s)));
    assert.deepEqual(resolveDuty(ids,reloaded,date),{primary:id,secondary:'ako',scheduled,substituted:id!==scheduled});
    assert.equal(reloaded.dutyMode,'rotate');
    assert.equal(reloaded.activeCharacter,'mika');
    assert.deepEqual(reloaded.dutyPool,['toki','hina-dress']);
  }
  assert.equal(s.dutyOverride.id,'ako-dress');
  assert.equal(resolveDuty(ids,s,'2026-12-15').primary,pickDailyCharacter(ids,base.dutyPool,'2026-12-15'));
  assert.equal(update(s,{scale:1},'2026-12-15').dutyOverride,null);
  assert.equal(resolveDuty(ids.slice(0,5),s,date).primary,scheduled);
  assert.equal(resolveDuty(ids,update(s,{dutyOverride:null}),date).primary,scheduled);
  assert.equal(update(s,{activeCharacter:scheduled}).dutyOverride,null);
});

test('editing a pool or changing modes ends a substitution without changing fixed seats',()=>{
  const s=update(base,{activeCharacter:'mika-swimsuit'});
  const edited=update(s,{dutyPool:['ako-dress']});
  assert.equal(edited.dutyOverride,null);
  assert.equal(resolveDuty(ids,edited,date).primary,'ako-dress');
  for(const dutyMode of ['single','dual']){
    const fixed=update(s,{dutyMode});
    assert.equal(fixed.dutyOverride,null);
    assert.equal(resolveDuty(ids,fixed,date).primary,'mika');
    assert.equal(resolveDuty(ids,update(fixed,{activeCharacter:'hikari'}),date).primary,'hikari');
    assert.equal(update(fixed,{dutyMode:'rotate'}).dutyOverride,null);
  }
});

test('all-students pool includes new imports and advances once per calendar day across date boundaries',()=>{
  assert.deepEqual(DEFAULTS.dutyPool,[]);
  const s=update(base,{dutyPool:[]});
  assert.deepEqual(s.dutyPool,[]);
  for(const first of ['2026-12-29','2028-02-26','2026-03-07','2026-10-30']){
    const week=Array.from({length:ids.length},(_,i)=>{
      const day=new Date(Date.parse(first+'T00:00:00Z')+i*86400000).toISOString().slice(0,10);
      return resolveDuty(ids,s,day).primary;
    });
    assert.deepEqual(new Set(week),new Set(ids));
    assert.ok(week.slice(1).every((id,i)=>id===ids[(ids.indexOf(week[i])+1)%ids.length]));
  }
  assert.equal(pickDailyCharacter([],[],date),null);
  assert.equal(pickDailyCharacter(ids,['removed','ako'],date),'ako');
  assert.equal(validSettings({dutyOverride:{date,id:'../bad'}}).dutyOverride,undefined);
  assert.equal(validSettings({dutyOverride:{date:'bad',id:'ako'}}).dutyOverride,undefined);
  assert.equal(update(base,{dutyOverride:{date:'2099-12-31',id:'ako'}}).dutyOverride,null);
  assert.equal(update(base,{activeCharacter:'absent'}).dutyOverride,null);
});
