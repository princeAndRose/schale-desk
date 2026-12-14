const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeEvent,SessionStore,validSettings}=require('../src/state.cjs');
const {mergeHooks,EVENTS}=require('../src/hooks.cjs');

test('relay accepts only lifecycle metadata and rejects unknown events',()=>{
  const event=normalizeEvent({hook_event_name:'UserPromptSubmit',session_id:'s1',turn_id:'t1',prompt:'private',cwd:'/private'},'codex');
  assert.deepEqual(event,{agent:'codex',sessionId:'s1',turnId:'t1',hook:'UserPromptSubmit',state:'working',eventKind:'turn_start',toolCategory:'other'});
  assert.equal(normalizeEvent({hook_event_name:'Unrecognized',session_id:'s1'}),null);
  assert.equal(normalizeEvent({state:'working'}),null);
});
test('waiting outranks working; completing one session does not hide another active session',()=>{
  let now=1000;const store=new SessionStore(()=>now);
  const accept=(session_id,hook_event_name,turn_id='')=>store.accept(normalizeEvent({session_id,hook_event_name,turn_id},'codex'));
  accept('a','UserPromptSubmit','a1');now++;accept('b','UserPromptSubmit','b1');
  accept('a','PermissionRequest','a1');assert.equal(store.snapshot().state,'waiting');
  accept('a','PostToolUse','a1');assert.equal(store.snapshot().state,'working');
  accept('a','Stop','a1');assert.equal(store.snapshot().state,'working');
  accept('b','Stop','b1');assert.equal(store.snapshot().state,'completed');
  now+=14001;assert.equal(store.snapshot().state,'idle');
});
test('old-turn completion cannot finish a newer turn and session end removes it',()=>{
  const store=new SessionStore();
  const send=(hook,turn)=>store.accept(normalizeEvent({session_id:'s',hook_event_name:hook,turn_id:turn},'codex'));
  send('UserPromptSubmit','one');send('UserPromptSubmit','two');
  assert.equal(send('Stop','one'),false);assert.equal(store.snapshot().state,'working');
  send('SessionEnd','two');assert.equal(store.snapshot().sessions.length,0);
});
test('stale sessions expire without inventing successful completion',()=>{
  let now=0;const store=new SessionStore(()=>now);
  store.accept(normalizeEvent({sessionId:'lost',state:'working'},'generic'));
  now=20*60*1000+1;assert.equal(store.snapshot().state,'idle');assert.equal(store.snapshot().sessions[0].stale,true);
});
test('hook install is idempotent, removable and preserves unrelated hooks',()=>{
  const other={type:'command',command:'echo other',timeout:10};
  const original={description:'existing',hooks:{Stop:[{matcher:'*',hooks:[other]}],UnknownEvent:[{hooks:[other]}]}};
  const command="/usr/bin/python3 '/Library/Toki Companion/hook-relay.py' codex";
  const first=mergeHooks(original,command),second=mergeHooks(first,command);
  assert.deepEqual(first,second);assert.deepEqual(first.hooks.Stop[0].hooks,[other]);
  assert.equal(EVENTS.every(event=>first.hooks[event].some(g=>g.hooks.some(h=>h.command===command))),true);
  assert.deepEqual(mergeHooks(second,command,true),original);
});
test('settings reject unknown fields and bound window dimensions',()=>{
  assert.deepEqual(validSettings({scale:100,yaw:-900,fps:100,paused:'yes',alwaysOnTop:false,command:'bad'}),{alwaysOnTop:false,scale:1.8,yaw:-180});
});
test('missed prompt events allow unseen turn completion; known superseded turns stay ignored',()=>{
  const store=new SessionStore();
  const send=(hook,turn)=>store.accept(normalizeEvent({session_id:'s',hook_event_name:hook,turn_id:turn},'codex'));
  send('UserPromptSubmit','one');
  assert.equal(send('Stop','two'),true);assert.equal(store.snapshot().state,'completed');
  assert.equal(send('PreToolUse','one'),false);
  assert.equal(send('Interrupt','three'),true);assert.equal(store.snapshot().state,'idle');
  assert.equal(send('Stop','two'),false);
  send('PostToolUseFailure','three');assert.equal(store.snapshot().state,'error');
  assert.equal(store.clear('codex','s'),true);assert.equal(store.snapshot().state,'idle');
});
test('invalid hook configuration is rejected without TypeErrors',()=>{
  for(const config of [null,[],{hooks:null},{hooks:[]},{hooks:{Stop:{}}},{hooks:{Stop:[null]}},{hooks:{Stop:[{hooks:[null]}]}}]) {
    assert.throws(()=>mergeHooks(config,'test'),/hooks.json 格式无效/);
  }
});
test('installing identical hooks preserves original bytes and creates no extra backup',()=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const {installHooks}=require('../src/hooks.cjs');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'toki-hooks-'));
  const old=process.env.CODEX_HOME;process.env.CODEX_HOME=path.join(temp,'codex');
  try {
    const data=path.join(temp,'Toki Companion'),relay=path.resolve(__dirname,'../scripts/hook-relay.py');
    installHooks(data,relay);
    const file=path.join(process.env.CODEX_HOME,'hooks.json');
    const first=fs.readFileSync(file);const time=fs.statSync(file).mtimeMs;
    installHooks(data,relay);
    assert.deepEqual(fs.readFileSync(file),first);assert.equal(fs.statSync(file).mtimeMs,time);
    assert.deepEqual(fs.readdirSync(process.env.CODEX_HOME),['hooks.json']);
    fs.writeFileSync(file,'null');
    assert.throws(()=>installHooks(data,relay),/格式无效/);assert.equal(fs.readFileSync(file,'utf8'),'null');
  } finally {
    if(old===undefined)delete process.env.CODEX_HOME;else process.env.CODEX_HOME=old;
    fs.rmSync(temp,{recursive:true,force:true});
  }
});
