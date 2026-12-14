// Electron integration regressions. Set TOKI_PLAYWRIGHT to an installed Playwright
// module and TOKI_QA_OUTPUT to a scratch directory. Never uses the live pet profile.
const {_electron:electron}=require(process.env.TOKI_PLAYWRIGHT || 'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const root=path.resolve(__dirname,'..');
const output=process.env.TOKI_QA_OUTPUT || fs.mkdtempSync(path.join(os.tmpdir(),'toki-render-'));
fs.mkdirSync(output,{recursive:true});
const socketDir=fs.mkdtempSync('/tmp/toki-render-');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
  const app=await electron.launch({executablePath:require(path.join(root,'node_modules/electron')),
    args:[root],env:{...process.env,TOKI_TEST:'1',TOKI_OPEN_PANEL:'1',TOKI_DATA_DIR:path.join(output,'profile'),
      TOKI_BRIDGE_SOCKET:path.join(socketDir,'events.sock')},timeout:30000});
  const errors=[];app.on('window',p=>p.on('pageerror',e=>errors.push(e.message)));
  try {
    await app.firstWindow();await delay(1000);
    const pet=app.windows().find(p=>p.url().includes('pet.html'));
    const panel=app.windows().find(p=>p.url().includes('panel.html'));
    await Promise.all([pet,panel].map(p=>p.waitForFunction(()=>window.tokiDiagnostics?.ready,{},{timeout:90000})));
    const command=c=>pet.evaluate(c=>window.toki.command(c),c);
    await command({type:'settings',patch:{autonomous:false,gaze:false,contactShadow:false,yaw:0,facing:'manual',scale:1,paused:false,reducedMotion:false,stage:false,fps:30,residentForm:'daily',mechaEasterEggs:false}});
    await app.evaluate(({BrowserWindow,screen})=>{
      const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('pet.html'));
      const p=screen.getCursorScreenPoint(),a=screen.getPrimaryDisplay().workArea;
      w.setPosition(p.x<a.x+a.width/2?a.x+a.width-400:a.x,p.y<a.y+a.height/2?a.y+a.height-460:a.y);
    });
    const catalog=await pet.evaluate(()=>window.tokiDiagnostics.catalog.filter(c=>!c.auxiliary));
    assert.equal(catalog.length,41);
    const play=async name=>{
      const clip=catalog.find(c=>c.name===name);assert.ok(clip,name);
      const before=await pet.evaluate(()=>window.tokiDiagnostics.counters.plays);
      await command({type:'play',id:clip.id,loop:true});
      await pet.waitForFunction(({id,before})=>window.tokiDiagnostics.current?.id===id && window.tokiDiagnostics.counters.plays>before,{id:clip.id,before});
    };
    await play('Cafe_Idle');await pet.evaluate(()=>window.tokiDiagnostics.seek(.5));
    const mask=()=>pet.evaluate(()=>{
      window.tokiDiagnostics.render();const c=document.createElement('canvas');c.width=96;c.height=112;
      const ctx=c.getContext('2d');ctx.drawImage(document.querySelector('#scene'),0,0,96,112);
      const rgba=ctx.getImageData(0,0,96,112).data;
      return Array.from({length:96*112},(_,i)=>rgba[i*4+3]>30?1:0);
    });
    // WebGL shader compilation can finish after the first ready status.
    await delay(350);await pet.evaluate(()=>window.tokiDiagnostics.seek(.5));
    const initialMask=await mask();
    assert.ok(initialMask.reduce((a,b)=>a+b,0)>100,'initial pose must be rendered');
    const initial=await pet.evaluate(()=>window.tokiDiagnostics.bounds);
    await pet.screenshot({path:path.join(output,'initial-idle.png'),omitBackground:true});
    const results=[];
    const shots=new Set(['Formation_Idle','Formation_Pickup','Vital_Death01','Exs01','Exs02','Normal_Idle01','Normal_Idle02','Normal_Callsign','Victory_Start','Victory_End_Random','Normal_Reload01','Cafe_Idle']);
    for(const clip of catalog) {
      await play(clip.name);
      for(const fraction of [0,.15,.5,.85,1]) {
        const sample=await pet.evaluate(fraction=>{
          const d=window.tokiDiagnostics;d.seek(fraction);
          const canvas=document.querySelector('#scene');
          const small=document.createElement('canvas');small.width=200;small.height=240;
          const ctx=small.getContext('2d');ctx.drawImage(canvas,0,0,200,240);
          const pixels=ctx.getImageData(0,0,200,240).data;
          let minX=200,minY=240,maxX=-1,maxY=-1,count=0;
          for(let y=0;y<240;y++)for(let x=0;x<200;x++)if(pixels[(y*200+x)*4+3]>30){
            count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
          }
          return {minX,minY,maxX,maxY,count,camera:d.bounds,visibility:d.visibility,drawn:d.drawnMeshes};
        },fraction);
        assert.ok(Math.abs(sample.camera.beta-Math.PI/2.28)<1e-10,`${clip.name}: beta drift`);
        assert.equal(sample.camera.radius,3);
        for(const m of sample.visibility.filter(m=>m.morph>=.99)) {
          assert.equal(m.visible,false,`${clip.name}: collapsed ${m.name} visible`);
          assert.ok(!sample.drawn.includes(m.name),`${clip.name}: collapsed ${m.name} submitted`);
        }
        for(const m of sample.visibility.filter(m=>m.visible))assert.ok(sample.drawn.includes(m.name),`${clip.name}: visible ${m.name} wrongly culled`);
        if(['Normal_Idle01','Vital_Death01','Formation_Idle'].includes(clip.name)) {
          assert.equal(sample.visibility.find(m=>m.name==='CH0187_B_Body').visible,false);
          assert.equal(sample.visibility.find(m=>m.name==='CH0187_A_Body').visible,true);
          assert.equal(sample.visibility.find(m=>m.name==='CH0187_Machine').visible,false);
        }
        if(clip.name==='Normal_Idle02') {
          assert.equal(sample.visibility.find(m=>m.name==='CH0187_A_Body').visible,false);
          assert.equal(sample.visibility.find(m=>m.name==='CH0187_B_Body').visible,true);
          assert.equal(sample.visibility.find(m=>m.name==='CH0187_Machine').visible,true);
        }
        const framingIssue=sample.count<70 || sample.minX<2 || sample.minY<2 || sample.maxX>197 || sample.maxY>237;
        results.push({name:clip.name,fraction,framingIssue,...sample});
        if(framingIssue || (shots.has(clip.name) && fraction===.5))
          await pet.screenshot({path:path.join(output,`${clip.name}-${fraction}.png`),omitBackground:true});
      }
    }
    for(const yaw of [-180,-145,-90,-30,0,30,90,145,180,0])await command({type:'settings',patch:{yaw}});
    for(const scale of [.65,1.8,1]){await command({type:'settings',patch:{scale}});await delay(100);}
    await play('Cafe_Idle');await pet.evaluate(()=>window.tokiDiagnostics.seek(.5));
    const final=await pet.evaluate(()=>window.tokiDiagnostics.bounds);
    const finalMask=await mask();
    const changedPixels=initialMask.reduce((count,v,i)=>count+(v!==finalMask[i]?1:0),0);
    await pet.screenshot({path:path.join(output,'after-41-clips-idle.png'),omitBackground:true});
    fs.writeFileSync(path.join(output,'silhouette-debug.json'),JSON.stringify({initial:initialMask.reduce((a,b)=>a+b,0),final:finalMask.reduce((a,b)=>a+b,0),changedPixels}));
    assert.ok(changedPixels<initialMask.length*.005,`same-pose silhouette changed at ${changedPixels} pixels`);
    for(const key of ['alpha','beta','radius','height'])assert.ok(Math.abs(final[key]-initial[key])<1e-8,`camera ${key} drift`);
    initial.target.forEach((v,i)=>assert.ok(Math.abs(v-final.target[i])<1e-8));
    await pet.screenshot({path:path.join(output,'after-41-clips-idle.png'),omitBackground:true});
    const pixelPoint=await pet.evaluate(()=>{
      window.tokiDiagnostics.render();const s=document.querySelector('#scene'),c=document.createElement('canvas');
      c.width=96;c.height=112;const ctx=c.getContext('2d');ctx.drawImage(s,0,0,96,112);
      const a=ctx.getImageData(0,0,96,112).data;
      for(let y=35;y<85;y++)for(let x=25;x<70;x++)if(a[(y*96+x)*4+3]>240)return {x:(x+.5)*s.clientWidth/96,y:(y+.5)*s.clientHeight/112};
    });
    await pet.evaluate(p=>window.tokiDiagnostics.pointer(p),pixelPoint);await delay(150);
    assert.equal(await pet.evaluate(()=>window.tokiDiagnostics.pointerHit),true,'alpha hit test');
    await pet.evaluate(()=>window.tokiDiagnostics.pointer(null));
    await command({type:'settings',patch:{paused:true}});await delay(350);
    const before=await pet.evaluate(()=>window.tokiDiagnostics.counters);await delay(2100);
    const after=await pet.evaluate(()=>window.tokiDiagnostics.counters);
    assert.equal(after.alphaReads,before.alphaReads,'pointer outside must not read GPU');
    assert.equal(after.renders,before.renders,'paused scene must not keep rendering');
    assert.equal(after.resizes,before.resizes,'telemetry must not resize canvas');
    await command({type:'settings',patch:{paused:false}});
    await command({type:'auto'});await command({type:'qa-wander'});await delay(100);
    const plays=await pet.evaluate(()=>window.tokiDiagnostics.counters.plays);
    await play('Formation_Idle');await delay(150);
    assert.equal(await pet.evaluate(()=>window.tokiDiagnostics.counters.plays),plays+1,'wander → manual should play once');
    assert.equal((await command({type:'qa-state'})).walking,false);
    await pet.evaluate(()=>{window.toki.drag('start');window.dispatchEvent(new Event('blur'));});
    // Native blur path also terminates drags initiated outside a DOM pointer event.
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('pet.html')).emit('blur'));
    assert.equal((await command({type:'qa-state'})).dragging,false);
    await panel.getByRole('tab',{name:'联动与设置',exact:true}).click();
    await command({type:'settings',patch:{residentForm:'maid'}});
    await panel.getByRole('button',{name:'异常',exact:true}).click();
    await pet.waitForFunction(()=>window.tokiDiagnostics.current.name==='Vital_Panic01');
    await new Promise((resolve,reject)=>{
      const req=http.request({socketPath:path.join(socketDir,'events.sock'),path:'/event/generic',method:'POST'},res=>{res.resume();res.on('end',()=>res.statusCode===200?resolve():reject(new Error(`HTTP ${res.statusCode}`)));});
      req.on('error',reject);req.end(JSON.stringify({state:'error',sessionId:'clear-test'}));
    });
    await panel.getByRole('button',{name:'清除 generic clear-te 的显示状态'}).click();
    await pet.waitForFunction(()=>window.tokiDiagnostics.current.name==='Formation_Idle');
    assert.equal((await pet.evaluate(()=>window.toki.get())).sessions.length,0);
    for(const yaw of [10,20,0])await command({type:'settings',patch:{yaw}});
    assert.equal((await command({type:'qa-state'})).pendingSave,true);
    await delay(400);assert.equal((await command({type:'qa-state'})).pendingSave,false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(output,'profile','settings.json'),'utf8')).yaw,0);
    await panel.getByRole('button',{name:'异常',exact:true}).click();
    await pet.waitForFunction(()=>window.tokiDiagnostics.current.name==='Vital_Panic01');
    await panel.screenshot({path:path.join(output,'panel-settings.png')});
    await command({type:'settings',patch:{stage:true}});await play('Victory_End_Random');
    await pet.evaluate(()=>window.tokiDiagnostics.seek(.5));
    await pet.screenshot({path:path.join(output,'stage-offset.png'),omitBackground:true});
    await command({type:'settings',patch:{stage:false,residentForm:'daily'}});await command({type:'auto'});await delay(500);
    await panel.getByRole('tab',{name:'动作鉴赏室',exact:true}).click();
    await panel.screenshot({path:path.join(output,'preview.png')});
    const issues=results.filter(r=>r.framingIssue);
    fs.writeFileSync(path.join(output,'render-audit.json'),JSON.stringify({initial,final,changedPixels,samples:results.length,issues,errors,results},null,2));
    assert.deepEqual(errors,[]);assert.equal(issues.length,0,`framing issues: ${issues.map(r=>`${r.name}@${r.fraction}`).join(', ')}`);
    console.log(`PASS: ${results.length} poses, hidden geometry, camera stability, alpha hit-testing, static rendering, wander/manual, blur cleanup, error UI; ${errors.length} JS errors.`);
  } finally {
    // Ask the app to flush settings and close its socket before teardown.
    const page=app.windows().find(p=>p.url().includes('pet.html'));
    if(page)await page.evaluate(()=>window.toki.command({type:'quit'})).catch(()=>{});
    await app.close();fs.rmSync(socketDir,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
