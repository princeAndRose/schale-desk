const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createBridge}=require('../src/bridge.cjs');

test('private local socket validates events and the Python hook discards prompt data',async()=>{
  const directory=fs.mkdtempSync('/tmp/toki-test-');
  const socketPath=path.join(directory,'events.sock');const received=[];
  fs.writeFileSync(path.join(directory,'strict-privacy'),'');
  const bridge=await createBridge(event=>received.push(event),socketPath);
  try {
    assert.equal(fs.statSync(socketPath).mode & 0o777,0o600);
    await assert.rejects(()=>createBridge(()=>{},socketPath),/已有桌宠/);
    const post=(body,origin)=>new Promise((resolve,reject)=>{
      const req=http.request({socketPath,path:'/event/codex',method:'POST',headers:origin?{Origin:origin}:{}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end(JSON.stringify(body));
    });
    assert.equal(await post({state:'working',sessionId:'test'}),200);
    assert.equal(await post({state:'approve-everything',sessionId:'test'}),400);
    assert.equal(await post({state:'working',sessionId:'test'},'https://example.com'),403);
    const result=await new Promise(resolve=>{
      const child=spawn('/usr/bin/python3',[path.resolve(__dirname,'../scripts/hook-relay.py'),'codex'],{env:{...process.env,TOKI_BRIDGE_SOCKET:socketPath,TOKI_DATA_DIR:directory}});
      let stdout='',stderr='';child.stdout.on('data',x=>stdout+=x);child.stderr.on('data',x=>stderr+=x);
      child.on('close',code=>resolve({code,stdout,stderr}));
      child.stdin.end(JSON.stringify({session_id:'real',turn_id:'t',hook_event_name:'PermissionRequest',prompt:'SECRET',tool_input:{command:'SECRET'}}));
    });
    assert.deepEqual(result,{code:0,stdout:'',stderr:''});
    assert.equal(received.length,2);assert.equal(received[1].state,'waiting');assert.equal(JSON.stringify(received).includes('SECRET'),false);
    for(const agent of ['Claude','机器人','a'.repeat(33),'bad/name']) {
      await new Promise(resolve=>{
        const child=spawn('/usr/bin/python3',[path.resolve(__dirname,'../scripts/hook-relay.py'),agent],{env:{...process.env,TOKI_BRIDGE_SOCKET:socketPath,TOKI_DATA_DIR:directory}});
        child.on('close',resolve);child.stdin.end(JSON.stringify({session_id:'agent-case',hook_event_name:'UserPromptSubmit'}));
      });
    }
    assert.equal(received.length,3);assert.equal(received[2].agent,'claude');
  } finally {await bridge.close();fs.rmSync(directory,{recursive:true,force:true});}
});
