'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {MotionGate,AttentionQueue,profileFor,ambientDelay}=require('../src/rhythm.js');
const {loadCharacterRegistry,validateCharacterPack}=require('../src/characters.cjs');
const C=require('../src/choreography.js');
const ROOT=require('./pack-fixture.cjs');
function clock(){let now=0,id=0;const jobs=new Map();return {now:()=>now,setTimer:(fn,ms)=>{jobs.set(++id,{at:now+ms,fn});return id;},clearTimer:key=>jobs.delete(key),tick(ms){const end=now+ms;for(;;){const next=[...jobs].filter(([,j])=>j.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;now=next[1].at;jobs.delete(next[0]);next[1].fn();}now=end;}};}

test('malformed user pack cannot prevent valid built-ins from loading',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'schale-pack-test-'));
 try {
  const dir=path.join(tmp,'characters','bad-pack');fs.cpSync(path.join(ROOT,'characters/hina-dress'),dir,{recursive:true});
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'character.json')));manifest.meta.id='bad-pack';
  assert.equal(validateCharacterPack(manifest,{packDir:dir}).ok,true);
  manifest.formRules.matchers={pattern:'^Cafe_',form:'daily'};
  assert.equal(validateCharacterPack(manifest,{packDir:dir}).ok,false);
  fs.writeFileSync(path.join(dir,'character.json'),JSON.stringify(manifest));
  const reg=loadCharacterRegistry(ROOT,tmp);
  assert.deepEqual(reg.list.map(p=>p.meta.id),['toki','hina-dress']);
  assert.match(reg.errors.join('\n'),/matchers must be an array/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});

test('ordinary intent coalesces without extending its deadline; urgent intent bypasses it',()=>{
 const time=clock();let current='working',applied=[];
 const gate=new MotionGate({...time,apply:()=>applied.push(current)});
 gate.hold();assert.equal(gate.request({waitMs:2000}),false);
 time.tick(1000);current='completed';assert.equal(gate.request({waitMs:2000}),false);
 time.tick(999);assert.deepEqual(applied,[]);time.tick(1);assert.deepEqual(applied,['completed']);
 gate.hold();gate.request();assert.equal(gate.request({urgent:true}),true);time.tick(3000);assert.equal(applied.length,1);
});

test('short action releases its latest intent immediately and cancellation cannot resurrect old work',()=>{
 const time=clock();let n=0;const gate=new MotionGate({...time,apply:()=>n++});
 gate.hold();gate.request();assert.equal(gate.release(),true);assert.equal(n,1);
 gate.hold();gate.request();gate.reset();time.tick(5000);assert.equal(n,1);
});

test('ordinary speech is spaced across seats and only the latest queued message survives',()=>{
 const time=clock(),seen=[];const q=new AttentionQueue({...time,gapMs:300});
 const msg=text=>({duration:1500,valid:()=>true,run:()=>seen.push([text,time.now()])});
 q.submit('primary',msg('one'));q.submit('secondary',msg('old'));q.submit('secondary',msg('latest'));
 time.tick(1799);assert.deepEqual(seen,[['one',0]]);time.tick(1);assert.deepEqual(seen,[['one',0],['latest',1800]]);
});

test('urgent speech preempts normal queue and stale contexts are never presented',()=>{
 const time=clock(),seen=[];const q=new AttentionQueue(time);let valid=true;
 const msg=text=>({duration:1500,valid:()=>valid,run:()=>seen.push(text)});
 q.submit('a',msg('one'));q.submit('b',msg('stale'));valid=false;time.tick(2000);assert.deepEqual(seen,['one']);
 valid=true;q.submit('a',msg('ordinary'));q.submit('b',msg('queued'));q.submit('b',{...msg('urgent'),priority:3});
 assert.deepEqual(seen,['one','ordinary','urgent']);time.tick(5000);assert.equal(seen.length,3);
});

test('character rhythm changes cadence and ordinary celebration, while heavy work keeps full celebration',()=>{
 const registry=loadCharacterRegistry(ROOT,null),t=registry.get('toki'),h=registry.get('hina-dress');
 const tp=profileFor(t),hp=profileFor(h);
 assert.ok(hp.microCooldownMs>tp.microCooldownMs);assert.ok(hp.wanderChance<tp.wanderChance);
 assert.ok(ambientDelay(hp,true,()=>.5)>ambientDelay(hp,false,()=>.5));
 const session={startedAt:1,elapsedMs:12000,toolCount:2};
 assert.deepEqual(C.forCharacter(h).completionPlan(session,'combat').clips,['Public01']);
 assert.deepEqual(C.forCharacter(t).completionPlan(session,'maid').clips,['Victory_Start','Victory_End']);
 assert.deepEqual(C.forCharacter(h).completionPlan({...session,hadError:true},'combat').clips,['Victory_Start','Victory_End']);
 assert.ok(profileFor({}).ambientMinMs>0);
});
