const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const {spawn} = require('node:child_process');
const {SessionStore, normalizeEvent, stripRich} = require('../src/state.cjs');
const {mergeAntigravity,installAntigravity} = require('../src/antigravity.cjs');
const {TitleIndex,displayTitle,threadURL} = require('../src/titles.cjs');
const {createBridge} = require('../src/bridge.cjs');

function relay(input, agent, env) {
  return new Promise(resolve => {
    const child=spawn('/usr/bin/python3',[path.resolve(__dirname,'../scripts/hook-relay.py'),agent],{env:{...process.env,...env}});
    let stdout='',stderr='';
    child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
    child.on('close',code=>resolve({stdout,stderr,code}));
    child.stdin.end(typeof input==='string' ? input : JSON.stringify(input));
  });
}
test('Antigravity named configuration uses flat lifecycle handlers and grouped tool handlers',()=>{
  const existing={other:{PreInvocation:[{command:'keep'}]}};
  const result=mergeAntigravity(existing,'relay antigravity');
  const own=result['toki-companion'];
  assert.equal(own.PreToolUse,undefined);
  for (const name of ['SessionStart','PreInvocation','PostInvocation','Stop']) assert.equal(own[name][0].command,'relay antigravity');
  assert.equal(own.PostToolUse[0].matcher,'*');assert.equal(own.PostToolUse[0].hooks[0].command,'relay antigravity');
  assert.deepEqual(mergeAntigravity(result,'relay antigravity'),result);
  assert.deepEqual(mergeAntigravity(result,'relay antigravity',true),existing);
  for(const bad of [null,[],0])assert.throws(()=>mergeAntigravity(bad,'x'));
});
test('Antigravity installer is explicit, idempotent and preserves unrelated bytes on no-op',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'toki-agy-'));
  const old=process.env.TOKI_GEMINI_CONFIG;process.env.TOKI_GEMINI_CONFIG=temp;
  try {
    const file=path.join(temp,'hooks.json'),data=path.join(temp,'Toki Companion');
    fs.writeFileSync(file,JSON.stringify({keep:{enabled:false}}));
    const source=path.resolve(__dirname,'../scripts/hook-relay.py');
    installAntigravity(data,source);const bytes=fs.readFileSync(file);const count=fs.readdirSync(temp).length;
    installAntigravity(data,source);assert.deepEqual(fs.readFileSync(file),bytes);assert.equal(fs.readdirSync(temp).length,count);
    installAntigravity(data,source,true);assert.deepEqual(JSON.parse(fs.readFileSync(file)),{keep:{enabled:false}});
  } finally {
    if(old===undefined)delete process.env.TOKI_GEMINI_CONFIG;else process.env.TOKI_GEMINI_CONFIG=old;
    fs.rmSync(temp,{recursive:true,force:true});
  }
});
test('rich relay maps camelCase, never forwards commands, returns passive JSON even on failure',async()=>{
  const dir=fs.mkdtempSync('/tmp/toki-rich-'),socket=path.join(dir,'events.sock'),events=[];
  const env={TOKI_BRIDGE_SOCKET:socket,TOKI_DATA_DIR:dir};
  const bridge=await createBridge(e=>events.push(e),socket);
  try {
    const base={conversationId:'agy',hookEventName:'PostToolUse',workspacePaths:['/local/my-app'],lastUserInput:'<b>修复布局</b>\nDO NOT FORWARD',modelName:'gemini',toolCall:{id:'tool-1',name:'run_command',args:{CommandLine:'SECRET COMMAND',toolSummary:'运行验证'}},error:'SECRET ERROR'};
    assert.deepEqual(await relay(base,'antigravity',env),{stdout:'{}\n',stderr:'',code:0});
    const e=events[0];assert.equal(e.project,'my-app');assert.equal(e.titleHint,'修复布局');assert.equal(e.activity,'工具执行失败');
    assert.equal(e.state,'working');assert.equal(e.eventKind,'tool_error');assert.equal(e.toolCategory,'command');
    assert.ok(!JSON.stringify(e).includes('SECRET'));assert.ok(!JSON.stringify(e).includes('DO NOT FORWARD'));
    fs.writeFileSync(path.join(dir,'strict-privacy'),'');
    await relay({...base,error:''},'antigravity',env);
    for (const key of ['project','titleHint','toolName','model'])assert.equal(events[1][key],undefined);
    assert.deepEqual(await relay('not json','antigravity',env),{stdout:'{}\n',stderr:'',code:0});
    assert.deepEqual(await relay(base,'antigravity',{...env,TOKI_BRIDGE_SOCKET:socket+'missing'}),{stdout:'{}\n',stderr:'',code:0});
    assert.deepEqual(await relay({session_id:'codex',hook_event_name:'UserPromptSubmit',prompt:'ignored'},'codex',env),{stdout:'',stderr:'',code:0});
  } finally {await bridge.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('Antigravity slow listener times out without blocking the execution loop',async()=>{
  const dir=fs.mkdtempSync('/tmp/toki-timeout-'),socket=path.join(dir,'events.sock');
  const sockets=new Set();const server=net.createServer(s=>{sockets.add(s);s.on('data',()=>{});s.on('close',()=>sockets.delete(s));});
  await new Promise(r=>server.listen(socket,r));
  try {
    const start=Date.now();const result=await relay({conversationId:'x',hookEventName:'SessionStart'},'antigravity',{TOKI_BRIDGE_SOCKET:socket,TOKI_DATA_DIR:dir});
    assert.equal(result.stdout,'{}\n');assert.equal(result.code,0);assert.ok(Date.now()-start<700);
  } finally {for(const s of sockets)s.destroy();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
test('heavy escalation starts only on turn_start, at 25 seconds or four tools, and resets',()=>{
  let now=1000;const store=new SessionStore(()=>now);
  const send=patch=>store.accept(normalizeEvent({sessionId:'s',state:'working',...patch},'antigravity'));
  send({eventKind:'tool_end'});now+=30000;assert.equal(store.snapshot().sessions[0].heavy,false);
  send({eventKind:'turn_start'});now+=24999;assert.equal(store.snapshot().sessions[0].heavy,false);
  now++;assert.equal(store.snapshot().sessions[0].heavy,true);
  send({state:'completed'});assert.equal(store.snapshot().sessions[0].heavy,false);
  send({eventKind:'turn_start'});
  for(let i=0;i<4;i++)send({eventKind:'tool_end',toolCallId:`t${i}`});
  assert.equal(store.snapshot().sessions[0].heavy,true);
  send({eventKind:'tool_end',toolCallId:'t3'});assert.equal(store.snapshot().sessions[0].toolCount,4);
  send({eventKind:'tool_error'});assert.equal(store.snapshot().state,'working');
  send({state:'idle'});assert.equal(store.snapshot().sessions[0].heavy,false);
});
test('titles are read-only, incrementally refreshed, and fall back safely; deep links reject unsafe IDs',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'toki-titles-')),file=path.join(dir,'session_index.jsonl');
  try {
    const line=(id,title,date)=>JSON.stringify({id,thread_name:title,updated_at:date})+'\n';
    fs.writeFileSync(file,line('s','项目标题','2026-12-08T00:00:00Z'));
    const index=new TitleIndex(file);await index.refresh(true);
    const session={agent:'codex',sessionId:'s',titleHint:'hint',project:'project'};
    assert.equal(displayTitle(session,index.entries),'项目标题');
    assert.equal(displayTitle({...session,sessionId:'new'},index.entries),'hint');
    assert.equal(displayTitle({agent:'codex',sessionId:'new',project:'project'},index.entries),'project');
    assert.equal(displayTitle(session,index.entries,true),'codex · s');
    fs.appendFileSync(file,line('other','最新标题','2026-12-09T00:00:00Z'));await index.refresh(true);
    assert.equal(index.recent()[0].title,'最新标题');assert.equal(index.entries.size,2);
    for(const bad of ['../x','https://x','a?x=y','a/b',''])assert.equal(threadURL(bad),null);
    assert.equal(threadURL('abc-123'),'codex://threads/abc-123');
    assert.deepEqual(stripRich({...session,model:'private',toolName:'secret',activity:'x'}),{agent:'codex',sessionId:'s'});
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
