// Real Electron UI and renderer; all Agent events and app opens are isolated QA fixtures.
const {_electron}=require(process.env.TOKI_PLAYWRIGHT || 'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'..');
const output=process.env.TOKI_QA_OUTPUT || fs.mkdtempSync(path.join(os.tmpdir(),'toki-v1-check-'));
fs.mkdirSync(output,{recursive:true});
fs.rmSync(path.join(output,'v1-experience-results.json'),{force:true});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'toki-v1-profile-'));
const index=path.join(profile,'session_index.jsonl');
fs.writeFileSync(index,JSON.stringify({id:'recent-1',thread_name:'整理角色互动细节',updated_at:'2026-12-09T01:00:00Z'})+'\n');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const checks=[],evidence={};
(async()=>{
 const app=await _electron.launch({executablePath:process.env.TOKI_EXECUTABLE || require(path.join(root,'node_modules/electron')),
   args:process.env.TOKI_EXECUTABLE?[]:[root],env:{...process.env,TOKI_TEST:'1',TOKI_NO_PANEL:'1',TOKI_DATA_DIR:profile,TOKI_TITLE_INDEX:index,TOKI_BRIDGE_SOCKET:path.join(profile,'events.sock')},timeout:30000});
 const errors=[];app.on('window',page=>page.on('pageerror',error=>errors.push(error.message)));
 try {
  const pet=await app.firstWindow();pet.on('pageerror',error=>errors.push(error.message));
  await pet.waitForFunction(()=>window.tokiDiagnostics?.ready,{},{timeout:90000});
  const command=value=>pet.evaluate(value=>window.toki.command(value),value);
  const get=()=>pet.evaluate(()=>window.toki.get());
  const action=value=>pet.evaluate(value=>window.tokiDiagnostics.action(value),value);
  const settings=patch=>command({type:'settings',patch});
  const current=()=>pet.evaluate(()=>window.tokiDiagnostics.current.name);
  const waitClip=name=>pet.waitForFunction(name=>window.tokiDiagnostics.current.name===name,name,{timeout:15000});
  const event=(value,agent='codex')=>command({type:'qa-event',agent,event:{sessionId:'qa-codex',turnId:'turn-1',...value}});
  const shot=async(name,bg)=>{
    await pet.evaluate(bg=>{document.body.style.background=bg || 'transparent';window.tokiDiagnostics.render();},bg);
    await pet.screenshot({path:path.join(output,name+'.png'),omitBackground:!bg});
  };
  assert.equal((await get()).version,'1.0.0');assert.equal(app.windows().length,1);
  await settings({autonomous:false,gaze:false,contactShadow:true,formStrategy:'daily',facing:'manual',yaw:0,scale:1,theme:'light',notificationMode:'always'});
  await pet.evaluate(()=>window.tokiDiagnostics.seek(.5));await delay(350);
  const coverage=await pet.evaluate(()=>{
    window.tokiDiagnostics.render();const canvas=document.createElement('canvas');canvas.width=96;canvas.height=112;
    const ctx=canvas.getContext('2d');ctx.drawImage(document.querySelector('#scene'),0,0,96,112);
    const data=ctx.getImageData(0,0,96,112).data;
    return Array.from({length:96*112},(_,i)=>data[i*4+3]>128?1:0).reduce((a,b)=>a+b,0);
  });
  assert.ok(coverage>500,'must actually render a character');
  await shot('01-toon-dark','#17232f');await shot('02-toon-light','#f4f7fa');
  await settings({preset:'night'});await delay(150);await shot('03-toon-night','#17232f');await settings({preset:'bright'});
  checks.push('quiet startup, visible toon render on dark/light backgrounds and night preset');

  await settings({formStrategy:'maid',gaze:true});await waitClip('Formation_Idle');
  await pet.evaluate(()=>window.tokiDiagnostics.seek(.5));
  for(const [name,x,y] of [['left',-1,0],['right',1,0],['up',0,-1],['down',0,1]]) {
    await action({type:'gaze',x,y});await delay(1100);
    const data=await pet.evaluate(()=>window.tokiDiagnostics.gaze);evidence[name]=data;
    assert.ok(data.weight>.95);assert.ok(Math.abs(data.x-x)<.03);assert.ok(Math.abs(data.y-y)<.03,JSON.stringify({name,y,data}));
    for(const bone of data.bones)assert.deepEqual(bone.restored,bone.base,'gaze offsets must restore after every render');
    await shot(`04-gaze-${name}`,'#eaf2f7');
  }
  await settings({facing:'right'});await action({type:'gaze',x:-1,y:0});await delay(700);await shot('05-gaze-facing-center','#eaf2f7');
  await settings({gaze:false,facing:'manual',yaw:0});
  await pet.evaluate(()=>window.tokiDiagnostics.seek(.5));
  const zones=await pet.evaluate(()=>{
    const d=window.tokiDiagnostics;
    return {halo:d.touchZone(d.projectBone('bone_Halo')),cheek:d.touchZone(d.projectHead()),foot:d.touchZone(d.projectBone('Bip001 L Foot'))};
  });
  assert.deepEqual(zones,{halo:'halo',cheek:'cheek',foot:'touch'});
  checks.push('four-direction gaze, camera-facing gaze, quaternion restoration');

  const catalog=await pet.evaluate(()=>window.tokiDiagnostics.catalog);
  const play=name=>command({type:'play',id:catalog.find(clip=>clip.name===name).id,loop:true});
  await play('Normal_Idle01');await delay(300);await play('Normal_Callsign');await delay(70);
  const blend=await pet.evaluate(()=>window.tokiDiagnostics.blending);
  assert.ok(blend);assert.ok(Math.abs(blend.oldWeight+blend.newWeight-1)<.001);
  await delay(250);assert.equal(await pet.evaluate(()=>window.tokiDiagnostics.blending),null);
  await settings({stage:true});await action({type:'pickup'});
  await settings({theme:'dark'});await delay(600);
  assert.equal(await pet.evaluate(()=>window.tokiDiagnostics.stageVisible),false);
  assert.equal(await pet.evaluate(()=>window.tokiDiagnostics.shadowVisible),false);
  await shot('06-pickup','#eaf2f7');await action({type:'release'});await delay(400);
  assert.equal(await pet.evaluate(()=>window.tokiDiagnostics.shadowVisible),true);
  await settings({stage:false,theme:'light'});await command({type:'auto'});
  checks.push('weighted skeletal crossfade, pickup hides stage and contact shadow');

  await settings({formStrategy:'smart'});
  await event({state:'working',eventKind:'turn_start',titleHint:'整理桌面交互体验',project:'toki-companion',model:'Codex',toolName:'read_file',activity:'查阅代码'});
  await waitClip('Normal_Idle01');
  for(let i=0;i<4;i++)await event({state:'working',eventKind:'tool_start',toolCategory:'read',toolCallId:`heavy-${i}`});
  await waitClip('Exs01');await delay(950);await shot('07-auto-mecha-transform','#17232f');
  await waitClip('Normal_Idle02');
  await event({state:'completed',eventKind:'completed'});await waitClip('Victory_End_Random');await delay(400);await shot('08-mecha-victory','#17232f');
  await waitClip('Cafe_Idle');await delay(1300);assert.equal(await current(),'Cafe_Idle','completion must not replay after release');
  await command({type:'clear-session',agent:'codex',sessionId:'qa-codex'});
  await settings({formStrategy:'maid'});
  await event({state:'working',eventKind:'turn_start',turnId:'tool-turn'});
  await event({state:'working',eventKind:'tool_error',turnId:'tool-turn',toolCategory:'command'});
  assert.equal((await get()).state,'working');
  checks.push('automatic heavy-task transform, mecha settlement/release, tool errors stay working');

  const heights=[];
  for(const state of ['idle','working','waiting','completed']) {
    await command({type:'demo',state});await delay(700);
    heights.push({state,...await pet.evaluate(()=>window.tokiDiagnostics.bounds)});
  }
  assert.ok(Math.max(...heights.map(x=>x.goalHeight))-Math.min(...heights.map(x=>x.goalHeight))<1e-8);
  evidence.heights=heights;await command({type:'auto'});
  await command({type:'clear-session',agent:'codex',sessionId:'qa-codex'});
  checks.push('constant humanoid framing across idle/working/waiting/completed');

  await settings({formStrategy:'daily'});
  await event({state:'working',eventKind:'turn_start',sessionId:'fixture-codex',turnId:'cx-1',titleHint:'调整悬浮任务卡的位置',project:'toki-companion',activity:'运行验证',toolName:'exec_command',model:'Codex'});
  await event({state:'working',eventKind:'turn_start',sessionId:'fixture-agy',turnId:'ag-1',titleHint:'核对页面的视觉细节',project:'companion-ui',activity:'修改文件',toolName:'edit_file',model:'Gemini'},'antigravity');
  await event({state:'waiting',eventKind:'waiting',sessionId:'fixture-codex',turnId:'cx-1'});
  await shot('09-bubble-waiting');
  await pet.locator('.bubble-open').click();
  assert.equal((await command({type:'qa-state'})).qaOpenedAgent.url,'codex://threads/fixture-codex');
  await pet.locator('.bubble-close').click();await delay(250);assert.equal(await pet.locator('#bubble').isVisible(),false);
  await command({type:'react'});await shot('10-bubble-touch');
  await event({state:'completed',eventKind:'completed',sessionId:'fixture-codex',turnId:'cx-1'});
  // Working Antigravity retains priority; isolate a completed bubble for evidence.
  await command({type:'clear-session',agent:'antigravity',sessionId:'fixture-agy'});await shot('11-bubble-completed');
  await event({state:'working',eventKind:'turn_start',sessionId:'fixture-agy',turnId:'ag-2',titleHint:'核对页面的视觉细节',project:'companion-ui',activity:'修改文件'},'antigravity');
  await event({state:'waiting',eventKind:'waiting',sessionId:'fixture-codex',turnId:'cx-1'});
  const area=await app.evaluate(({screen})=>screen.getPrimaryDisplay().workArea);
  await command({type:'qa-position',x:area.x+area.width-390,y:area.y+140});
  const opened=app.waitForEvent('window');await command({type:'tray'});const tray=await opened;
  await tray.waitForSelector('.task');await delay(200);
  assert.equal(await tray.locator('.task').count(),2);
  assert.equal((await command({type:'qa-state'})).traySide,'left');
  await tray.waitForFunction(()=>Math.abs(innerHeight-document.querySelector('.activity-card').getBoundingClientRect().height-12)<2);
  await tray.screenshot({path:path.join(output,'12-tray-right-desktop.png'),omitBackground:true,fullPage:true});
  await shot('12-pet-right-desktop');
  evidence.rightPlacement={pet:await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('pet.html')).getBounds()),tray:(await command({type:'qa-state'})).trayBounds};
  await command({type:'qa-position',x:area.x+5,y:area.y+5});await delay(150);
  const placement=await command({type:'qa-state'});assert.equal(placement.traySide,'right');
  assert.ok(placement.trayBounds.y>=area.y && placement.trayBounds.x>=area.x);
  await tray.waitForFunction(()=>Math.abs(innerHeight-document.querySelector('.activity-card').getBoundingClientRect().height-12)<2);
  await tray.screenshot({path:path.join(output,'13-tray-left-top-desktop.png'),omitBackground:true,fullPage:true});
  await shot('13-pet-left-top-desktop');
  evidence.leftPlacement={pet:await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('pet.html')).getBounds()),tray:placement.trayBounds};
  await tray.getByRole('button',{name:'固定任务卡',exact:true}).click();assert.equal((await get()).settings.trayPinned,true);
  await tray.getByRole('button',{name:'打开 antigravity 核对页面的视觉细节',exact:true}).click();
  assert.equal((await command({type:'qa-state'})).qaOpenedAgent.agent,'antigravity');
  await settings({notificationMode:'background'});await command({type:'qa-foreground',id:'com.openai.codex'});
  await delay(230);assert.equal(await pet.locator('#bubble').isVisible(),false);
  await command({type:'qa-foreground',id:'dev.zed.Zed'});await pet.waitForSelector('#bubble:not([hidden])');
  await settings({notificationMode:'quiet'});await delay(230);assert.equal(await pet.locator('#bubble').isVisible(),false);
  for(let i=0;i<7;i++)await event({state:'working',sessionId:`overflow-${i}`,turnId:'overflow',titleHint:`并发任务 ${i+1}`,project:'task-fixture'});
  await tray.locator('#recent-section summary').click();await delay(200);
  assert.ok((await command({type:'qa-state'})).trayBounds.height<=420);
  assert.ok(await tray.evaluate(()=>{
    const card=document.querySelector('.activity-card').getBoundingClientRect();
    const footer=document.querySelector('footer').getBoundingClientRect();
    const body=document.querySelector('.card-scroll');
    return footer.bottom<=card.bottom && body.scrollHeight>body.clientHeight;
  }));
  await tray.screenshot({path:path.join(output,'18-task-overflow.png'),omitBackground:true});
  for(let i=0;i<7;i++)await command({type:'clear-session',agent:'codex',sessionId:`overflow-${i}`});
  await tray.locator('#recent-section summary').click();
  await settings({notificationMode:'always',trayPinned:false});
  await pet.evaluate(()=>window.tokiDiagnostics.pointer({x:190,y:240}));
  await pet.locator('#scene').dispatchEvent('pointermove',{clientX:190,clientY:240});
  // Locate an opaque point, so the hover test follows the alpha hit-test path.
  await pet.evaluate(()=>{
    window.tokiDiagnostics.render();const canvas=document.createElement('canvas');canvas.width=96;canvas.height=112;
    const ctx=canvas.getContext('2d');ctx.drawImage(document.querySelector('#scene'),0,0,96,112);const p=ctx.getImageData(0,0,96,112).data;
    for(let y=30;y<85;y++)for(let x=25;x<70;x++)if(p[(y*96+x)*4+3]>240){window.tokiDiagnostics.pointer({x:(x+.5)*380/96,y:(y+.5)*450/112});return;}
  });
  await pet.waitForSelector('#quick-dock:not([hidden])');await shot('14-quick-dock');
  checks.push('two-line clickable/dismissible bubbles, mixed Agent tray, edge flip, pin, notification policy, quick dock');

  const panelOpened=app.waitForEvent('window');await command({type:'panel'});const panel=await panelOpened;
  await panel.waitForFunction(()=>window.tokiDiagnostics?.ready,{},{timeout:90000});
  await panel.screenshot({path:path.join(output,'15-settings-light.png')});
  await settings({theme:'dark'});await panel.screenshot({path:path.join(output,'16-settings-dark.png')});await settings({theme:'light'});
  const checkbox=panel.getByRole('checkbox',{name:'状态气泡',exact:true});await checkbox.scrollIntoViewIfNeeded();await checkbox.uncheck();assert.equal(await checkbox.isVisible(),true);await checkbox.check();
  await panel.getByRole('checkbox',{name:'严格隐私：仅保留状态和标识',exact:true}).check();
  const privateSnapshot=await get();assert.equal(privateSnapshot.recent.length,0);assert.ok(fs.existsSync(path.join(profile,'strict-privacy')));
  assert.ok(!JSON.stringify(privateSnapshot.sessions).includes('视觉细节'));
  assert.ok(!(await pet.locator('#bubble').textContent()).includes('toki-companion'));
  assert.ok(!(await tray.locator('.activity-card').textContent()).includes('exec_command'));
  await panel.getByRole('checkbox',{name:'严格隐私：仅保留状态和标识',exact:true}).uncheck();assert.equal(fs.existsSync(path.join(profile,'strict-privacy')),false);
  await panel.getByRole('tab',{name:'动作鉴赏室',exact:true}).click();await panel.selectOption('#form-filter','mecha');
  await panel.getByRole('searchbox',{name:'搜索动作'}).fill('Normal_Attack');
  assert.deepEqual(await panel.locator('.clip .technical').allTextContents(),['Normal_Attack_Start02','Normal_Attack_Ing02','Normal_Attack_Delay02','Normal_Attack_End02']);
  await panel.locator('.favorite').first().click();assert.equal((await get()).settings.favorites.length,1);
  await panel.locator('.clip').first().click();await panel.waitForFunction(()=>window.tokiDiagnostics.current.name==='Normal_Attack_Start02');
  const petClip=await current();await panel.getByRole('button',{name:'暂停预览',exact:true}).click();assert.equal((await get()).settings.paused,false);
  await panel.getByRole('button',{name:'继续预览',exact:true}).click();await settings({paused:true});
  const frame=await panel.evaluate(()=>window.tokiDiagnostics.sample().frame);await delay(350);assert.notEqual(await panel.evaluate(()=>window.tokiDiagnostics.sample().frame),frame);
  await settings({paused:false});assert.equal(await current(),petClip);
  await panel.getByRole('button',{name:'完整攻击连招 ↗',exact:true}).click();await panel.waitForFunction(()=>window.tokiDiagnostics.current.name==='Normal_Attack_Ing02');
  await panel.waitForFunction(()=>window.tokiDiagnostics.current.name==='Normal_Attack_End02');
  await panel.getByRole('searchbox',{name:'搜索动作'}).fill('');await panel.screenshot({path:path.join(output,'17-motion-room.png')});
  await panel.getByRole('button',{name:'让桌宠临时播放此动作',exact:true}).click();await panel.close();
  assert.equal((await get()).manual,null);assert.equal((await get()).preview,null);
  checks.push('light/dark settings, stable checkbox, live privacy purge, isolated preview/pause, favorites and attack sequence');

  await command({type:'clear-session',agent:'codex',sessionId:'fixture-codex'});await command({type:'clear-session',agent:'antigravity',sessionId:'fixture-agy'});
  await settings({fps:60,batterySaver:true});await command({type:'qa-power',onBattery:true});await delay(2500);
  const fps=await pet.evaluate(()=>window.tokiDiagnostics.fps);assert.ok(fps>=12 && fps<=18);assert.equal((await get()).settings.fps,60);
  await command({type:'qa-power',onBattery:false});assert.equal((await get()).effectiveFPS,60);
  await settings({hideInFullscreen:false});assert.equal((await command({type:'qa-state'})).fullscreenPolicy,true);await settings({hideInFullscreen:true});
  await pet.evaluate(()=>window.dispatchEvent(new WheelEvent('wheel',{deltaY:-60,altKey:true,cancelable:true})));
  await pet.waitForFunction(()=>window.tokiDiagnostics.settings.scale>1);
  await settings({scale:1,paused:true});await pet.evaluate(()=>window.tokiDiagnostics.pointer(null));await delay(800);
  const before=await pet.evaluate(()=>window.tokiDiagnostics.counters);await delay(1600);const after=await pet.evaluate(()=>window.tokiDiagnostics.counters);
  assert.equal(before.renders,after.renders);assert.equal(before.alphaReads,after.alphaReads);
  await settings({paused:false});await command({type:'hide'});await delay(250);const hidden=await pet.evaluate(()=>window.tokiDiagnostics.counters.renders);
  await delay(400);assert.equal(await pet.evaluate(()=>window.tokiDiagnostics.counters.renders),hidden);
  await command({type:'show'});await settings({fps:30});
  checks.push('battery cap/restoration, fullscreen policy, modifier wheel, zero paused/hidden renders');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,'v1-experience-results.json'),JSON.stringify({version:'1.0.0',checks,errors,evidence},null,2));
  console.log('PASS',checks.join('; '));
 } finally {await app.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
