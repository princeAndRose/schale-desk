const test=require('node:test');
const assert=require('node:assert/strict');
const {trayBounds,notificationAllowed}=require('../src/desktop.cjs');
const C=require('../src/choreography.js');

test('task tray stays in the work area at both edges, including negative display coordinates',()=>{
  for(const area of [{x:0,y:30,width:1440,height:870},{x:-1920,y:-100,width:1920,height:1080}]) {
    for(const x of [area.x+4,area.x+area.width-384]) {
      const bounds=trayBounds({x,y:area.y+4,width:380,height:450},area,420);
      assert.ok(bounds.x>=area.x && bounds.y>=area.y);
      assert.ok(bounds.x+bounds.width<=area.x+area.width);
      assert.ok(bounds.y+bounds.height<=area.y+area.height);
      assert.equal(bounds.side,x===area.x+4?'right':'left');
    }
  }
  assert.equal(trayBounds({x:200,y:450,width:380,height:450},{x:0,y:30,width:800,height:1000},350).side,'top');
});

test('background notifications follow the originating Agent, with explicit always and quiet modes',()=>{
  const settings={bubble:true,notificationMode:'background'};
  assert.equal(notificationAllowed(settings,'codex','com.openai.codex'),false);
  assert.equal(notificationAllowed(settings,'codex','com.openai.chat'),false);
  assert.equal(notificationAllowed(settings,'antigravity','com.google.antigravity'),false);
  assert.equal(notificationAllowed(settings,'antigravity','com.openai.codex'),true);
  assert.equal(notificationAllowed(settings,'other-agent','com.openai.codex'),true);
  assert.equal(notificationAllowed({...settings,notificationMode:'quiet'},'codex','dev.zed.Zed'),false);
  assert.equal(notificationAllowed({...settings,notificationMode:'always'},'codex','com.openai.codex'),true);
  assert.equal(notificationAllowed({...settings,bubble:false},'codex','dev.zed.Zed'),false);
});

test('character dialogue avoids immediate repeats and tool scripts respect the selected form',()=>{
  for(const kind of Object.keys(C.lines)) {
    assert.ok(C.lines[kind].length>=6);
    assert.notEqual(C.line(kind,()=>0),C.line(kind,()=>0));
  }
  assert.deepEqual(C.micro({toolCategory:'command'},'maid'),['Normal_Attack_Start01','Normal_Attack_Ing01','Normal_Attack_End01']);
  assert.deepEqual(C.micro({eventKind:'tool_error'},'mecha'),['Vital_Panic02']);
  assert.deepEqual(C.micro({eventKind:'tool_error'},'daily'),[]);
  assert.deepEqual(C.micro({eventKind:'compact'},'mecha',()=>1),['Normal_Reload02']);
});
