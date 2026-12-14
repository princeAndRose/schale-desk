const { _electron } = require(process.env.TOKI_PLAYWRIGHT || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const delay = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const root = path.resolve(process.env.TOKI_SOURCE || path.join(__dirname,'..'));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'toki-perf-v1-'));
  const app = await _electron.launch({executablePath:require(path.resolve(__dirname,'../node_modules/electron')),args:[root],env:{...process.env,TOKI_TEST:'1',TOKI_NO_PANEL:'1',TOKI_DATA_DIR:profile,TOKI_BRIDGE_SOCKET:path.join(profile,'events.sock')}});
  try {
    const pet = await app.firstWindow();
    await pet.waitForFunction(() => window.tokiDiagnostics?.ready);
    await pet.evaluate(() => window.toki.command({type:'settings',patch:{fps:30,autonomous:false,scale:1,yaw:0,residentForm:'daily',formStrategy:'daily',stage:false,paused:false,batterySaver:false}}));
    await app.evaluate(({BrowserWindow,screen}) => {
      const area = screen.getPrimaryDisplay().workArea;
      BrowserWindow.getAllWindows()[0].setPosition(area.x+12,area.y+12);
    });
    await pet.evaluate(() => {window.tokiDiagnostics.pointer(null);if(window.tokiDiagnostics.gaze)window.tokiDiagnostics.action({type:'gaze',x:1,y:0});});
    await delay(20000);
    const before = await pet.evaluate(() => window.tokiDiagnostics.counters);
    await app.evaluate(({app}) => app.getAppMetrics());
    const samples = [];
    for (let i=0;i<12;i++) {
      await delay(1000);
      samples.push(await app.evaluate(({app}) => app.getAppMetrics().map(p => ({type:p.type,cpu:p.cpu.percentCPUUsage,rss:p.memory.workingSetSize}))));
    }
    const after = await pet.evaluate(() => ({counters:window.tokiDiagnostics.counters,fps:window.tokiDiagnostics.fps}));
    const totalCPU = samples.map(s => s.reduce((a,p) => a+p.cpu,0));
    const result = {warmupSeconds:20,sampleSeconds:12,source:path.basename(root),conditions:{fps:30,scale:1,stage:false,autonomous:false,pointerOutside:true,gazeTarget:[1,0],independentProfile:true},version:(await pet.evaluate(()=>window.toki.get())).version,fps:after.fps,meanCPU:totalCPU.reduce((a,b)=>a+b,0)/totalCPU.length,totalCPU,before,after:after.counters,samples};
    fs.writeFileSync(process.argv[2] || path.join(profile,'performance.json'), JSON.stringify(result,null,2));
    console.log(JSON.stringify({version:result.version,fps:result.fps,meanCPU:result.meanCPU,renders:after.counters.renders-before.renders,alphaReads:after.counters.alphaReads-before.alphaReads}));
  } finally {await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
