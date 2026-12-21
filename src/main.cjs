'use strict';
const {app,BrowserWindow,ipcMain,Menu,Tray,nativeImage,screen,shell,powerMonitor,globalShortcut,nativeTheme,clipboard,protocol,dialog}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {DEFAULTS,validSettings,SessionStore,STATES,effectiveFPS,facingYaw,normalizeEvent,stripRich,cleanString}=require('./state.cjs');
const {createBridge,defaultSocket}=require('./bridge.cjs');
const {installHooks,hookStatus}=require('./hooks.cjs');
const {antigravityStatus,installAntigravity}=require('./antigravity.cjs');
const {TitleIndex,displayTitle,threadURL}=require('./titles.cjs');
const {stackBounds,speechBounds,cutinBounds,agentForBundle,startForegroundMonitor,notificationAllowed}=require('./desktop.cjs');
const {ID_RE,normalizeStrategy,loadCharacterRegistry,resolveDuty,dutyPatch,localDateKey}=require('./characters.cjs');
const {profileFor,ambientDelay,AttentionQueue}=require('./rhythm.js');
const Furniture=require('./furniture.js');
const {installStudents,supportedNames}=require('./students.cjs');
const {timePeriod,idlePhase,LifeStore,pickActivity,pickWanderTarget}=require('./life.cjs');

protocol.registerSchemesAsPrivileged([{
  scheme:'toki-char',
  privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true},
}]);

app.setName('SCHALE Desk');
const appDataRoot=app.getPath('appData');
const brandedDataDir=path.join(appDataRoot,'SCHALE Desk');
const legacyDataDir=path.join(appDataRoot,'Toki Companion');
const resolvedDataDir=process.env.TOKI_DATA_DIR
  ? path.resolve(process.env.TOKI_DATA_DIR)
  : (!fs.existsSync(brandedDataDir) && fs.existsSync(legacyDataDir)?legacyDataDir:brandedDataDir);
app.setPath('userData',resolvedDataDir);
const dataDir=app.getPath('userData');
const extraCharacterRoots=process.env.TOKI_DATA_DIR?[]:[brandedDataDir,legacyDataDir].filter(d=>d!==dataDir);
const root=path.resolve(__dirname,'..');
const settingsFile=path.join(dataDir,'settings.json');
const life=new LifeStore(path.join(dataDir,'life.json'));
life.recordDay();
const userCharactersDir=path.join(dataDir,'characters');
const store=new SessionStore();
const SHORTCUT='CommandOrControl+Alt+Shift+T';

let settings={...DEFAULTS},savedPosition=null,savedSecondaryPosition=null;
try {
  const saved=JSON.parse(fs.readFileSync(settingsFile,'utf8'));
  settings={...settings,...validSettings(saved)};
  savedPosition=saved.position;
  savedSecondaryPosition=saved.secondaryPosition;
} catch {}
if(process.env.TOKI_TEST==='1' && process.env.TOKI_CHARACTER && ID_RE.test(process.env.TOKI_CHARACTER)) {
  settings.activeCharacter=process.env.TOKI_CHARACTER;
}
if(process.env.TOKI_TEST==='1' && ['single','rotate','dual'].includes(process.env.TOKI_DUTY_MODE)) {
  settings.dutyMode=process.env.TOKI_DUTY_MODE;
}

let registry=loadCharacterRegistry(root,dataDir,extraCharacterRoots);
let registryVersion=1;
let currentDateKey=localDateKey();
if(settings.dutyOverride?.date!==currentDateKey)settings.dutyOverride=null;
let lastResolvedPrimary='';

const seats={primary:null,secondary:null};
let panel,tray,bridge,bridgeError='',rendererError='';
const attention=new AttentionQueue();
let nextCelebrationAt=0;
let quitting=false,demonstration=null,preview=null,manual=null,playbackRequest=0;
let hookInfo={installed:false},saveTimer=null;
let panelLastStatusKey='',lastTrayState='',onBattery=false,systemSleeping=false;
let shortcutRegistered=false,fullscreenPolicy=null,qaOpenedCodex=0;
let foreground='',foregroundMonitor=null,lastCursorPoint=null,lastCursorMoveAt=0;
let crossGlanceTimer=null,wakeGreetTimer=null;
const banterTimers=[];
const startedAt=Date.now();
let lastWakeGreetAt=0,lastBatteryCueAt=0,lastBanterAt=0,lastPeerCheerAt=0,lastSystemIdleSec=0;
let agyInfo={installed:false},qaOpenedAgent=null;
const foregroundTimers=new Map();
const titleFile=process.env.TOKI_TEST==='1' ? process.env.TOKI_TITLE_INDEX :
  path.join(process.env.CODEX_HOME || path.join(app.getPath('home'),'.codex'),'session_index.jsonl');
const titleIndex=new TitleIndex(titleFile);
const privacyMarker=path.join(dataDir,'strict-privacy');
if(fs.existsSync(privacyMarker))settings.strictPrivacy=true;
const sentCatalog=new WeakMap();

const isVisible=win=>!!win && !win.isDestroyed() && win.isVisible();
const activeSeats=()=>[seats.primary,seats.secondary].filter(Boolean);
const seatOverlayWindows=seat=>seat?[seat.stackWin,seat.speechWin,seat.cutinWin].filter(w=>w && !w.isDestroyed()):[];
const allOverlayWindows=()=>activeSeats().flatMap(seatOverlayWindows);
const allPetWindows=()=>activeSeats().map(s=>s.pet).filter(w=>w && !w.isDestroyed());
const allWindows=()=>[panel,...allPetWindows(),...allOverlayWindows()].filter(w=>w && !w.isDestroyed());
const primarySeat=()=>seats.primary;

function resolvedSeatCharacters() {
  return resolveDuty(registry.summaries.map(c=>c.id),settings,currentDateKey);
}
function seatPack(slot) {
  const resolved=resolvedSeatCharacters();
  const id=slot==='secondary'?resolved.secondary:resolved.primary;
  return registry.get(id);
}
function compactPack(pack) {
  if(!pack)return null;
  return {meta:pack.meta,theme:pack.theme,forms:pack.forms,avatarUrl:pack.avatarUrl || null};
}
function seatAgentBinding(slot) {
  if(settings.dutyMode!=='dual')return 'all';
  return slot==='secondary'?settings.secondaryAgent:settings.primaryAgent;
}
function snapshotForSeat(slot) {
  const live=store.snapshot();
  const titled=live.sessions.map(session=>({...session,title:displayTitle(session,titleIndex.entries,settings.strictPrivacy)}));
  const binding=seatAgentBinding(slot);
  const sessions=binding==='all'?titled:titled.filter(s=>s.agent===binding);
  const state=sessions[0]?.state || 'idle';
  const agent=sessions[0]?.agent || (binding!=='all'?binding:null);
  return {state,agent,sessions,lastEvent:live.lastEvent,allSessions:titled,globalState:live.state,globalAgent:live.agent};
}
function activeCapsuleCount(seat) {
  if(!seat)return 0;
  return snapshotForSeat(seat.slot).sessions.filter(s=>!!s.capsuleState).length;
}
function seatForWebContents(wc) {
  for(const seat of activeSeats()) {
    if([seat.pet,seat.stackWin,seat.speechWin,seat.cutinWin].some(w=>w && !w.isDestroyed() && w.webContents===wc))return seat;
  }
  return seats.primary;
}
function isAnyPetWebContents(wc) {
  return activeSeats().some(s=>s.pet && !s.pet.isDestroyed() && s.pet.webContents===wc);
}
function validCoord(pair) {
  return Array.isArray(pair) && pair.length===2 && pair.every(Number.isFinite);
}

function saveSettings(immediate=false) {
  clearTimeout(saveTimer);
  if(!immediate){saveTimer=setTimeout(()=>saveSettings(true),300);return;}
  saveTimer=null;
  fs.mkdirSync(dataDir,{recursive:true});
  const p=seats.primary?.pet;
  const s=seats.secondary?.pet;
  const position=p && !p.isDestroyed()?p.getPosition():savedPosition;
  const secondaryPosition=s && !s.isDestroyed()?s.getPosition():savedSecondaryPosition;
  if(validCoord(position))savedPosition=position;
  if(validCoord(secondaryPosition))savedSecondaryPosition=secondaryPosition;
  const temp=settingsFile+'.tmp';
  fs.writeFileSync(temp,JSON.stringify({...settings,position,secondaryPosition},null,2));
  fs.renameSync(temp,settingsFile);
}

function desiredStackHeight(count,expanded) {
  if(count<=1)return 66;
  if(expanded) {
    const visible=Math.min(count,6);
    return visible*48+(visible-1)*6+18;
  }
  return 48+Math.min(count-1,2)*7+18;
}
function effectiveStackOffset(seat) {
  return seat.stackSide==='bottom' && (seat.dockOpen || seat.stackHoldOffset)?seat.stackDockShift:0;
}

function status(win=seats.primary?.pet) {
  const isPanel=!!panel && !panel.isDestroyed() && win===panel;
  const seat=(win && !isPanel)?seatForWebContents(win.webContents):seats.primary;
  const slot=seat?.slot || 'primary';
  const pack=seatPack(slot);
  const fullCharacter=isPanel || win===seat?.pet;
  const live=snapshotForSeat(slot);
  if(demonstration && Date.now()>demonstration.until)demonstration=null;
  const state=demonstration?.state || live.state;
  const completionKey=state==='completed'?`${pack?.meta?.id}:${live.agent}:${live.sessions[0]?.sessionId}:${live.sessions[0]?.turnId}:${!!demonstration}`:'';
  if(seat && completionKey!==seat.completionKey) {
    seat.completionKey=completionKey;
    seat.celebrationAt=completionKey?Math.max(Date.now()+profileFor(pack).completionPauseMs,
      settings.dutyMode==='dual'?Math.min(nextCelebrationAt,Date.now()+2600):0):0;
    if(completionKey)nextCelebrationAt=seat.celebrationAt+2100;
  }
  const resolved=resolvedSeatCharacters();
  const base={
    state,
    agent:live.agent,
    sessions:isPanel?live.allSessions:live.sessions,
    lastEvent:live.lastEvent,
    demo:!!demonstration,
    seat:slot,
    agentBinding:seatAgentBinding(slot),
    celebrationAt:seat?.celebrationAt || 0,
    character:fullCharacter?pack:compactPack(pack),
    characters:isPanel?registry.summaries:undefined,
    characterErrors:isPanel?registry.errors:undefined,
    resolvedCharacters:resolved,
    registryVersion,
    userCharactersDir:isPanel?userCharactersDir:undefined,
    settings,
    manual:slot==='primary'?manual:null,
    preview:isPanel || slot==='primary'?preview:null,
    catalog:seat?.catalog || [],
    runtime:seat?.runtime || null,
    bridgeError,
    rendererError,
    hooks:hookInfo,
    socketPath:bridge?.socketPath || defaultSocket(),
    version:app.getVersion(),
    antigravity:agyInfo,
    recent:settings.strictPrivacy?[]:titleIndex.recent(),
    stackExpanded:!!seat?.stackExpanded,
    stackSide:seat?.stackSide || 'bottom',
    stackOffset:seat?effectiveStackOffset(seat):0,
    speechSide:seat?.speechSide || 'right',
    pendingSpeech:win && win===seat?.speechWin?seat.pendingSpeech:undefined,
    pendingCutin:win && win===seat?.cutinWin?seat.pendingCutin:undefined,
    theme:settings.theme==='system'?(nativeTheme.shouldUseDarkColors?'dark':'light'):settings.theme,
    notificationsAllowed:notificationAllowed(settings,live.agent,foreground),
    petVisible:isVisible(seats.primary?.pet),
    visible:isVisible(win) && !systemSleeping,
    onBattery,
    effectiveFPS:effectiveFPS(settings,onBattery),
    facingYaw:seat?.currentYaw ?? settings.yaw,
    life:life.summary(pack?.meta?.id),
    shortcut:{label:process.platform==='darwin'?'⌘⌥⇧T':'Ctrl+Alt+Shift+T',registered:shortcutRegistered},
  };
  return base;
}

function send(win,action) {
  if(win && !win.isDestroyed())win.webContents.send('toki:action',action);
}
function emitSeat(seat,action) {
  if(!seat)return;
  send(seat.pet,action);
  if(seat.slot==='primary' && !preview)send(panel,action);
}
function emitAll(action) {
  for(const seat of activeSeats())emitSeat(seat,action);
}

function refreshStackPassthrough(seat,cursor=screen.getCursorScreenPoint()) {
  if(!seat || !isVisible(seat.stackWin))return;
  const sb=seat.stackWin.getBounds();
  const offset=effectiveStackOffset(seat);
  const top=sb.y+(seat.stackSide==='bottom'?offset:0);
  const bottom=top+seat.stackHeight;
  const overPill=cursor.x>=sb.x+8 && cursor.x<=sb.x+sb.width-8 && cursor.y>=top && cursor.y<=bottom;
  if(overPill) {
    clearTimeout(seat.stackHoldTimer);seat.stackHoldTimer=null;
    if(seat.dockOpen && !seat.stackHoldOffset)seat.stackHoldOffset=true;
  } else if(seat.stackHoldOffset && !seat.dockOpen && !seat.stackExpanded && !seat.stackHoldTimer) {
    seat.stackHoldTimer=setTimeout(()=>{
      seat.stackHoldTimer=null;
      if(!seat.dockOpen && !seat.stackExpanded){seat.stackHoldOffset=false;pushStackOffset(seat);}
    },180);
  }
  const ignore=!overPill;
  if(ignore!==seat.stackIgnoreMouse) {
    seat.stackIgnoreMouse=ignore;
    seat.stackWin.setIgnoreMouseEvents(ignore,{forward:true});
  }
}
function pushStackOffset(seat) {
  if(!seat)return;
  const offset=effectiveStackOffset(seat);
  if(offset!==seat.lastStackOffset) {
    seat.lastStackOffset=offset;
    send(seat.stackWin,{type:'stack-state',side:seat.stackSide,expanded:seat.stackExpanded,offset});
  }
  refreshStackPassthrough(seat);
}
function positionStack(seat) {
  if(!seat || !seat.pet || seat.pet.isDestroyed() || !seat.stackWin || seat.stackWin.isDestroyed())return;
  const bounds=seat.pet.getBounds();
  const next=stackBounds(bounds,screen.getDisplayMatching(bounds).workArea,seat.stackWidth,seat.stackHeight);
  const {side,dockShift,...rectangle}=next;
  const changed=side!==seat.stackSide || dockShift!==seat.stackDockShift;
  seat.stackSide=side;
  seat.stackDockShift=dockShift;
  seat.stackWin.setBounds(rectangle);
  if(changed) {
    seat.lastStackOffset=effectiveStackOffset(seat);
    send(seat.stackWin,{type:'stack-state',side:seat.stackSide,expanded:seat.stackExpanded,offset:seat.lastStackOffset});
  }
  refreshStackPassthrough(seat);
}
function syncStack(seat,value) {
  if(!seat)return;
  const count=(value?.sessions || []).filter(s=>!!s.capsuleState).length;
  const canShow=count>0 && isVisible(seat.pet) && !seat.petOccluded && !systemSleeping && !quitting && !seat.closing;
  if(!canShow) {
    clearTimeout(seat.stackShrinkTimer);seat.stackShrinkTimer=null;
    clearTimeout(seat.stackHoldTimer);seat.stackHoldTimer=null;
    seat.stackExpanded=false;seat.stackFocused=false;seat.stackHoldOffset=false;seat.lastStackOffset=0;
    if(isVisible(seat.stackWin)) {
      if(settings.reducedMotion || !isVisible(seat.pet) || seat.petOccluded || systemSleeping) {
        clearTimeout(seat.stackHideTimer);seat.stackHideTimer=null;
        seat.stackWin.hide();
      } else if(!seat.stackHideTimer) {
        send(seat.stackWin,{type:'stack-leave'});
        seat.stackHideTimer=setTimeout(()=>{
          seat.stackHideTimer=null;
          if(isVisible(seat.stackWin) && activeCapsuleCount(seat)===0)seat.stackWin.hide();
        },200);
      }
    }
    return;
  }
  clearTimeout(seat.stackHideTimer);seat.stackHideTimer=null;
  if(count<=1 && seat.stackExpanded) {
    seat.stackExpanded=false;seat.stackFocused=false;
    clearTimeout(seat.stackShrinkTimer);seat.stackShrinkTimer=null;
  }
  if(!seat.stackShrinkTimer)seat.stackHeight=desiredStackHeight(count,seat.stackExpanded);
  if(!seat.stackWin || seat.stackWin.isDestroyed()) {
    const pb=seat.pet.getBounds();
    const initial=stackBounds(pb,screen.getDisplayMatching(pb).workArea,seat.stackWidth,seat.stackHeight);
    seat.stackSide=initial.side;seat.stackDockShift=initial.dockShift;seat.lastStackOffset=effectiveStackOffset(seat);seat.stackIgnoreMouse=false;
    const win=new BrowserWindow({width:initial.width,height:initial.height,x:initial.x,y:initial.y,frame:false,transparent:true,
      backgroundColor:'#00000000',resizable:false,minimizable:false,maximizable:false,
      fullscreenable:false,skipTaskbar:true,show:false,hasShadow:false,acceptFirstMouse:true,
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
    seat.stackWin=win;
    secureWindow(win);
    win.setAlwaysOnTop(settings.alwaysOnTop,'floating');
    win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:!settings.hideInFullscreen});
    win.loadFile(path.join(__dirname,'stack.html'),{query:{slot:seat.slot}});
    win.once('ready-to-show',()=>{
      if(activeCapsuleCount(seat)>0 && isVisible(seat.pet) && !seat.petOccluded && !systemSleeping && !seat.closing) {
        positionStack(seat);
        win.showInactive();
        refreshStackPassthrough(seat);
      }
    });
    win.on('focus',()=>{seat.stackFocused=true;});
    win.on('blur',()=>{
      const hadFocus=seat.stackFocused;seat.stackFocused=false;
      if(!quitting && !seat.closing && seat.stackExpanded && (hadFocus || Date.now()-seat.stackExpandedAt>220) && Date.now()-seat.stackExpandedAt>180)collapseStack(seat);
    });
    win.on('closed',()=>{
      clearTimeout(seat.stackHideTimer);clearTimeout(seat.stackShrinkTimer);clearTimeout(seat.stackHoldTimer);
      seat.stackExpanded=false;seat.stackFocused=false;seat.stackHoldOffset=false;seat.stackIgnoreMouse=false;seat.stackWin=null;
    });
    return;
  }
  positionStack(seat);
  if(!seat.stackWin.isVisible()){seat.stackWin.showInactive();refreshStackPassthrough(seat);}
}
function expandStack(seat) {
  if(!seat)return;
  const count=activeCapsuleCount(seat);
  if(count<=1 || !seat.stackWin || seat.stackWin.isDestroyed() || !isVisible(seat.pet))return;
  clearTimeout(seat.stackHideTimer);seat.stackHideTimer=null;
  clearTimeout(seat.stackShrinkTimer);seat.stackShrinkTimer=null;
  seat.stackExpanded=true;seat.stackFocused=false;seat.stackExpandedAt=Date.now();
  seat.stackHeight=desiredStackHeight(count,true);
  positionStack(seat);
  if(process.platform==='darwin' && process.env.TOKI_TEST!=='1')app.focus({steal:true});
  seat.stackWin.show();seat.stackWin.focus();
  seat.lastStackOffset=effectiveStackOffset(seat);
  send(seat.stackWin,{type:'stack-state',expanded:true,side:seat.stackSide,offset:seat.lastStackOffset});
  refreshStackPassthrough(seat);
  broadcast();
}
function collapseStack(seat,immediate=false) {
  if(!seat || !seat.stackExpanded)return;
  seat.stackExpanded=false;seat.stackFocused=false;
  seat.lastStackOffset=effectiveStackOffset(seat);
  send(seat.stackWin,{type:'stack-state',expanded:false,side:seat.stackSide,offset:seat.lastStackOffset});
  refreshStackPassthrough(seat);
  clearTimeout(seat.stackShrinkTimer);
  const shrink=()=>{
    seat.stackShrinkTimer=null;
    const count=activeCapsuleCount(seat);
    if(count>0 && !seat.stackExpanded && seat.stackWin && !seat.stackWin.isDestroyed()) {
      seat.stackHeight=desiredStackHeight(count,false);
      positionStack(seat);
    }
  };
  if(immediate || settings.reducedMotion)shrink();
  else seat.stackShrinkTimer=setTimeout(shrink,245);
  broadcast();
}

function positionSpeech(seat) {
  if(!seat || !seat.pet || seat.pet.isDestroyed() || !seat.speechWin || seat.speechWin.isDestroyed())return;
  const bounds=seat.pet.getBounds();
  const next=speechBounds(bounds,screen.getDisplayMatching(bounds).workArea,seat.speechWidth,seat.speechHeight);
  const {side,...rectangle}=next;
  const changed=side!==seat.speechSide;
  seat.speechSide=side;
  seat.speechWin.setBounds(rectangle);
  if(changed)send(seat.speechWin,{type:'speech-side',side:seat.speechSide});
}
function speechContext(seat) {
  const live=snapshotForSeat(seat.slot),s=live.sessions[0];
  return `${seatPack(seat.slot)?.meta?.id}:${demonstration?.state || live.state}:${s?.agent}:${s?.sessionId}:${s?.turnId}`;
}
function showSpeech(seat,text,duration=4200,state='idle',interactive=false) {
  if(!seat)return;
  duration=Math.max(1200,Math.min(15000,Number.isFinite(duration)?duration:4200));
  const cleaned=cleanString(text,120),context=speechContext(seat);
  if(!cleaned)return;
  const priority=['waiting','error'].includes(state)?3:interactive?2:1;
  const valid=()=>!seat.closing && !quitting && settings.bubble && !systemSleeping && !seat.petOccluded && isVisible(seat.pet)
    && speechContext(seat)===context && (interactive || notificationAllowed(settings,snapshotForSeat(seat.slot).agent,foreground));
  attention.submit(seat.slot,{priority,duration,earliestAt:state==='completed'?seat.celebrationAt:0,valid,run:()=>{
    if(priority>1)for(const other of activeSeats()) {
      if(other!==seat && other.pendingSpeech && !['waiting','error'].includes(other.pendingSpeech.state))hideSpeech(other,true);
    }
    presentSpeech(seat,cleaned,duration,state);
  }});
}
function presentSpeech(seat,text,duration=4200,state='idle') {
  if(!seat)return;
  const cleaned=cleanString(text,120);
  if(!cleaned || !isVisible(seat.pet) || seat.petOccluded || systemSleeping || quitting || seat.closing)return;
  clearTimeout(seat.speechHideTimer);seat.speechHideTimer=null;
  clearTimeout(seat.speechDurationTimer);seat.speechDurationTimer=null;
  seat.pendingSpeech={text:cleaned,state:STATES.has(state)?state:'idle'};
  const bounds=seat.pet.getBounds();
  seat.speechSide=speechBounds(bounds,screen.getDisplayMatching(bounds).workArea,seat.speechWidth,seat.speechHeight).side;
  if(!seat.speechWin || seat.speechWin.isDestroyed()) {
    const win=new BrowserWindow({width:seat.speechWidth,height:seat.speechHeight,frame:false,transparent:true,
      backgroundColor:'#00000000',resizable:false,minimizable:false,maximizable:false,
      fullscreenable:false,skipTaskbar:true,show:false,hasShadow:false,focusable:false,
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
    seat.speechWin=win;
    secureWindow(win);
    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(settings.alwaysOnTop,'floating');
    win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:!settings.hideInFullscreen});
    positionSpeech(seat);
    win.loadFile(path.join(__dirname,'speech.html'),{query:{slot:seat.slot}});
    win.on('closed',()=>{clearTimeout(seat.speechHideTimer);clearTimeout(seat.speechDurationTimer);seat.speechWin=null;});
  } else {
    send(seat.speechWin,{type:'speech-show',text:cleaned,state:seat.pendingSpeech.state,side:seat.speechSide});
  }
  if(Number.isFinite(duration) && duration>0) {
    seat.speechDurationTimer=setTimeout(()=>hideSpeech(seat,false,false),Math.max(1200,Math.min(15000,duration)));
  }
}
function hideSpeech(seat,immediate=false,dropPending=true) {
  if(!seat)return;
  if(dropPending)attention.cancel(seat.slot);
  clearTimeout(seat.speechDurationTimer);seat.speechDurationTimer=null;
  clearTimeout(seat.speechHideTimer);seat.speechHideTimer=null;
  seat.pendingSpeech=null;
  if(!isVisible(seat.speechWin))return;
  if(immediate || settings.reducedMotion) {
    seat.speechWin.hide();
    return;
  }
  send(seat.speechWin,{type:'speech-hide'});
  seat.speechHideTimer=setTimeout(()=>{
    seat.speechHideTimer=null;
    if(!seat.pendingSpeech && isVisible(seat.speechWin))seat.speechWin.hide();
  },210);
}

function positionCutin(seat) {
  if(!seat || !seat.pet || seat.pet.isDestroyed() || !seat.cutinWin || seat.cutinWin.isDestroyed())return;
  const bounds=seat.pet.getBounds();
  seat.cutinWin.setBounds(cutinBounds(bounds,screen.getDisplayMatching(bounds).workArea,500,106));
}
function showCutin(seat,code,title) {
  if(!seat)return;
  const cleanTitle=cleanString(title,48);
  const cleanCode=cleanString(code || 'EX SKILL',24) || 'EX SKILL';
  if(!cleanTitle || settings.exCutin===false || settings.reducedMotion || !isVisible(seat.pet) || seat.petOccluded || systemSleeping || quitting || seat.closing)return;
  clearTimeout(seat.cutinHideTimer);seat.cutinHideTimer=null;
  const theme=seatPack(seat.slot)?.theme || null;
  seat.pendingCutin={code:cleanCode,title:cleanTitle,theme};
  if(!seat.cutinWin || seat.cutinWin.isDestroyed()) {
    const win=new BrowserWindow({width:500,height:106,frame:false,transparent:true,
      backgroundColor:'#00000000',resizable:false,minimizable:false,maximizable:false,
      fullscreenable:false,skipTaskbar:true,show:false,hasShadow:false,focusable:false,
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
    seat.cutinWin=win;
    secureWindow(win);
    win.setIgnoreMouseEvents(true);
    win.setAlwaysOnTop(settings.alwaysOnTop,'floating');
    win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:!settings.hideInFullscreen});
    positionCutin(seat);
    win.loadFile(path.join(__dirname,'cutin.html'),{query:{slot:seat.slot}});
    win.once('ready-to-show',()=>{
      if(seat.pendingCutin && isVisible(seat.pet) && !seat.petOccluded && !systemSleeping && !seat.closing) {
        positionCutin(seat);win.showInactive();
      }
    });
    win.on('closed',()=>{clearTimeout(seat.cutinHideTimer);seat.cutinHideTimer=null;seat.cutinWin=null;});
  } else {
    positionCutin(seat);
    send(seat.cutinWin,{type:'cutin-play',...seat.pendingCutin});
    if(!seat.cutinWin.isVisible())seat.cutinWin.showInactive();
  }
  seat.cutinHideTimer=setTimeout(()=>hideCutin(seat),1120);
}
function hideCutin(seat) {
  if(!seat)return;
  clearTimeout(seat.cutinHideTimer);seat.cutinHideTimer=null;
  seat.pendingCutin=null;
  if(isVisible(seat.cutinWin))seat.cutinWin.hide();
}
function positionOverlays(seat) {
  if(!seat)return;
  positionStack(seat);
  positionSpeech(seat);
  positionCutin(seat);
}

function broadcast(force=false) {
  const nextDate=localDateKey();
  if(nextDate!==currentDateKey) {
    currentDateKey=nextDate;
    if(settings.dutyOverride && settings.dutyOverride.date!==nextDate) {
      settings.dutyOverride=null;
      saveSettings();
    }
    life.recordDay();
    if(settings.dutyMode==='rotate')force=true;
  }
  const resolved=resolvedSeatCharacters();
  if(lastResolvedPrimary && lastResolvedPrimary!==resolved.primary) {
    preview=null;manual=null;force=true;
  }
  lastResolvedPrimary=resolved.primary;

  for(const seat of activeSeats()) {
    const value=status(seat.pet);
    const pack=seatPack(seat.slot);
    if(seat.rhythmCharacterId!==pack?.meta?.id) {
      seat.rhythmCharacterId=pack?.meta?.id;
      seat.napping=false;seat.lastActivityId='';
      seat.nextAmbientAt=Date.now()+ambientDelay(profileFor(pack));
      hideSpeech(seat,true);
    }
    const compact=compactPack(pack);
    const {catalog:clips,runtime:_rt,character:_ch,pendingSpeech:_ps,pendingCutin:_pc,...state}=value;
    const key=JSON.stringify({...state,charId:pack?.meta?.id,avatar:pack?.avatarUrl,catalogRevision:seat.catalogRevision});
    if(force || key!==seat.lastStatusKey) {
      seat.lastStatusKey=key;
      for(const win of [seat.pet,seat.stackWin,seat.speechWin,seat.cutinWin]) {
        if(!win || win.isDestroyed())continue;
        const isPetWin=win===seat.pet;
        const includeCatalog=isPetWin && sentCatalog.get(win)!==seat.catalogRevision;
        win.webContents.send('toki:status',{
          ...value,
          character:isPetWin?pack:compact,
          catalog:includeCatalog?clips:undefined,
          pendingSpeech:undefined,
          pendingCutin:undefined,
          visible:win.isVisible() && !systemSleeping,
        });
        if(isPetWin)sentCatalog.set(win,seat.catalogRevision);
      }
    }
    syncStack(seat,value);
  }

  if(panel && !panel.isDestroyed()) {
    const pSeat=seats.primary;
    const value=status(panel);
    const {catalog:clips,runtime:_rt,character:_ch,pendingSpeech:_ps,pendingCutin:_pc,...state}=value;
    const key=JSON.stringify({...state,charId:value.character?.meta?.id,catalogRevision:pSeat?.catalogRevision || 0,
      charCount:registry.list.length,errCount:registry.errors.length});
    if(force || key!==panelLastStatusKey) {
      panelLastStatusKey=key;
      const rev=pSeat?.catalogRevision || 0;
      const includeCatalog=force || sentCatalog.get(panel)!==rev;
      panel.webContents.send('toki:status',{
        ...value,
        catalog:includeCatalog?clips:undefined,
        pendingSpeech:undefined,
        pendingCutin:undefined,
        visible:panel.isVisible() && !systemSleeping,
      });
      sentCatalog.set(panel,rev);
    }
  }

  const globalState=demonstration?.state || store.snapshot().state;
  if(tray && lastTrayState!==globalState) {
    lastTrayState=globalState;
    tray.setToolTip(`SCHALE Desk · ${{idle:'待机',working:'工作中',waiting:'等待确认',completed:'已完成',error:'需要留意'}[globalState]}`);
  }
}

function cancelWalk(seat,resume=true) {
  if(!seat?.walk)return;
  seat.walk=null;saveSettings();
  if(resume)emitSeat(seat,{type:'auto'});
}
function followAgent() {
  const alreadyFollowing=!manual && !preview && !demonstration;
  for(const seat of activeSeats())cancelWalk(seat,false);
  manual=null;preview=null;demonstration=null;
  broadcast(true);
  if(alreadyFollowing)emitAll({type:'auto'});
}
function refreshFacing(seat) {
  if(!seat?.pet || seat.pet.isDestroyed())return;
  const bounds=seat.pet.getBounds(),area=screen.getDisplayMatching(bounds).workArea;
  const next=facingYaw(settings,bounds,area);
  if(next!==seat.currentYaw){seat.currentYaw=next;broadcast();}
  positionOverlays(seat);
}
function hideSeatOverlays(seat) {
  if(!seat)return;
  hideSpeech(seat,true);hideCutin(seat);
  clearTimeout(seat.stackHideTimer);seat.stackHideTimer=null;
  clearTimeout(seat.stackShrinkTimer);seat.stackShrinkTimer=null;
  clearTimeout(seat.stackHoldTimer);seat.stackHoldTimer=null;
  seat.dockOpen=false;seat.stackExpanded=false;seat.stackFocused=false;seat.stackHoldOffset=false;seat.lastStackOffset=0;
  if(isVisible(seat.stackWin))seat.stackWin.hide();
}
function setPetVisible(visible) {
  if(visible && !registry.list.length)return openPanel();
  for(const seat of activeSeats()) {
    if(!seat.pet || seat.pet.isDestroyed())continue;
    if(visible) {
      seat.pet.showInactive();
      positionOverlays(seat);
    } else {
      cancelWalk(seat,false);finishDrag(seat,true);
      seat.pet.hide();
      hideSeatOverlays(seat);
    }
  }
  broadcast(true);
}
function togglePet() {setPetVisible(!isVisible(seats.primary?.pet));}

function secureWindow(win) {
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',event=>event.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
  win.webContents.on('render-process-gone',(_event,details)=>{
    rendererError=`渲染进程中断：${details.reason}`;broadcast(true);
  });
}
function dimensions() {return {width:Math.round(380*settings.scale),height:Math.round(450*settings.scale)};}
function clampBounds(x,y,width,height) {
  const area=screen.getDisplayNearestPoint({x:Math.round(x+width/2),y:Math.round(y+height/2)}).workArea;
  return {x:Math.round(Math.max(area.x,Math.min(x,area.x+area.width-width))),
    y:Math.round(Math.max(area.y,Math.min(y,area.y+area.height-height)))};
}
function defaultSecondaryOrigin(size) {
  const p=seats.primary?.pet;
  if(p && !p.isDestroyed()) {
    const pb=p.getBounds();
    const area=screen.getDisplayMatching(pb).workArea;
    const gap=Math.round(16*settings.scale);
    const leftX=pb.x-size.width-gap;
    const rightX=pb.x+pb.width+gap;
    const x=leftX>=area.x?leftX:(rightX+size.width<=area.x+area.width?rightX:area.x+16);
    return [x,pb.y];
  }
  const area=screen.getPrimaryDisplay().workArea;
  return [area.x+area.width-size.width*2-48,area.y+area.height-size.height-76];
}
function createSeat(slot) {
  const size=dimensions(),area=screen.getPrimaryDisplay().workArea;
  const saved=slot==='secondary'?savedSecondaryPosition:savedPosition;
  const [x,y]=validCoord(saved)?saved:(slot==='secondary'
    ? defaultSecondaryOrigin(size)
    : [area.x+area.width-size.width-28,area.y+area.height-size.height-76]);
  const seat={
    slot,closing:false,
    pet:null,stackWin:null,speechWin:null,cutinWin:null,
    drag:null,walk:null,clickTimer:null,pendingClick:null,
    catalog:[],catalogRevision:0,runtime:null,lastStatusKey:'',
    currentYaw:settings.yaw,petOccluded:false,pointerInside:false,ignoreMouse:true,
    lastGaze:null,gazeAt:0,
    nextAmbientAt:Date.now()+ambientDelay(profileFor(seatPack(slot))),lastAttentionAt:Date.now(),wasAway:false,
    napping:false,lastNapStickerAt:0,lastActivityId:'',lastActivityAt:0,
    completionKey:'',celebrationAt:0,rhythmCharacterId:null,
    stackWidth:278,stackHeight:66,stackSide:'bottom',stackDockShift:0,
    stackExpanded:false,stackFocused:false,stackExpandedAt:0,
    dockOpen:false,stackHoldOffset:false,lastStackOffset:0,stackIgnoreMouse:false,
    stackHideTimer:null,stackShrinkTimer:null,stackHoldTimer:null,
    speechWidth:220,speechHeight:104,speechSide:'right',pendingSpeech:null,
    speechHideTimer:null,speechDurationTimer:null,
    pendingCutin:null,cutinHideTimer:null,
  };
  const win=new BrowserWindow({...clampBounds(x,y,size.width,size.height),...size,
    frame:false,transparent:true,backgroundColor:'#00000000',hasShadow:false,
    resizable:false,maximizable:false,minimizable:false,fullscreenable:false,
    skipTaskbar:true,show:false,focusable:true,acceptFirstMouse:true,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,
      sandbox:true,backgroundThrottling:true}});
  seat.pet=win;
  seats[slot]=seat;
  secureWindow(win);
  win.setAlwaysOnTop(settings.alwaysOnTop,'floating');
  fullscreenPolicy=!settings.hideInFullscreen;
  win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:fullscreenPolicy});
  refreshFacing(seat);
  win.setIgnoreMouseEvents(true,{forward:true});
  win.loadFile(path.join(__dirname,'pet.html'),{query:{qa:process.env.TOKI_TEST || '0',slot}});
  win.once('ready-to-show',()=>{
    if(seat.closing)return;
    if(slot==='secondary' && seats.primary?.pet && !seats.primary.pet.isVisible())return;
    win.showInactive();
    if(slot==='primary' && seats.secondary?.pet && !seats.secondary.pet.isDestroyed() && !seats.secondary.pet.isVisible() && !seats.secondary.closing) {
      seats.secondary.pet.showInactive();
    }
  });
  win.on('blur',()=>finishDrag(seat,true));
  win.on('move',()=>refreshFacing(seat));
  win.on('hide',()=>{
    finishDrag(seat,true);hideSeatOverlays(seat);
    if(!win.isDestroyed())win.webContents.send('toki:visibility',false);
    broadcast();
  });
  win.on('show',()=>{
    if(!win.isDestroyed())win.webContents.send('toki:visibility',!systemSleeping);
    positionOverlays(seat);broadcast();
  });
  win.on('close',event=>{
    if(!quitting && !seat.closing){event.preventDefault();setPetVisible(false);}
  });
  win.on('closed',()=>{
    clearSeatTimers(seat);
    if(seats[slot]===seat)seats[slot]=null;
  });
  return seat;
}
function clearSeatTimers(seat) {
  if(!seat)return;
  attention.cancel(seat.slot);
  clearTimeout(seat.clickTimer);seat.clickTimer=null;
  clearTimeout(seat.stackHideTimer);seat.stackHideTimer=null;
  clearTimeout(seat.stackShrinkTimer);seat.stackShrinkTimer=null;
  clearTimeout(seat.stackHoldTimer);seat.stackHoldTimer=null;
  clearTimeout(seat.speechHideTimer);seat.speechHideTimer=null;
  clearTimeout(seat.speechDurationTimer);seat.speechDurationTimer=null;
  clearTimeout(seat.cutinHideTimer);seat.cutinHideTimer=null;
}
function destroySeat(seat) {
  if(!seat)return;
  clearBanterTimers();
  seat.closing=true;
  if(seat.slot==='secondary' && seat.pet && !seat.pet.isDestroyed()) {
    savedSecondaryPosition=seat.pet.getPosition();
  }
  clearSeatTimers(seat);
  for(const win of [seat.stackWin,seat.speechWin,seat.cutinWin,seat.pet]) {
    if(win && !win.isDestroyed())win.destroy();
  }
  if(seats[seat.slot]===seat)seats[seat.slot]=null;
}
function syncSeats() {
  if(!registry.list.length) {
    for(const seat of activeSeats())destroySeat(seat);
    return;
  }
  if(!seats.primary || seats.primary.pet?.isDestroyed())createSeat('primary');
  if(settings.dutyMode==='dual') {
    if(!seats.secondary || seats.secondary.pet?.isDestroyed())createSeat('secondary');
  } else if(seats.secondary) {
    destroySeat(seats.secondary);
  }
}

function resizePets() {
  const size=dimensions();
  for(const seat of activeSeats()) {
    if(!seat.pet || seat.pet.isDestroyed())continue;
    const old=seat.pet.getBounds();
    const location=clampBounds(old.x+(old.width-size.width)/2,old.y+old.height-size.height,size.width,size.height);
    seat.pet.setBounds({...location,...size});
    refreshFacing(seat);
  }
}
function resetPosition() {
  const area=screen.getPrimaryDisplay().workArea,size=dimensions();
  if(seats.primary?.pet && !seats.primary.pet.isDestroyed()) {
    seats.primary.pet.setBounds({x:area.x+area.width-size.width-28,y:area.y+area.height-size.height-76,...size});
  }
  if(seats.secondary?.pet && !seats.secondary.pet.isDestroyed()) {
    const [sx,sy]=defaultSecondaryOrigin(size);
    seats.secondary.pet.setBounds({...clampBounds(sx,sy,size.width,size.height),...size});
  } else {
    savedSecondaryPosition=null;
  }
  setPetVisible(true);
  for(const seat of activeSeats())refreshFacing(seat);
  saveSettings();
}
function loadPanelPage(tab='overview') {
  const page=registry.list.length?'panel.html':'welcome.html';
  panel.loadFile(path.join(__dirname,page),{query:{qa:process.env.TOKI_TEST || '0',tab}});
}
function openPanel(tab='overview') {
  if(panel && !panel.isDestroyed()){panel.show();panel.focus();send(panel,{type:'tab',tab});return;}
  preview=null;
  const preset=seatPack('primary')?.theme?.stagePreset || 'sky';
  const darkDefaults=new Set(['spotlight','tactical','magical']);
  const tone=settings.theme==='light'?'light':settings.theme==='dark'?'dark':(darkDefaults.has(preset)?'dark':'light');
  const darkBgs={spotlight:'#15182b',beach:'#0d2238',track:'#10213b',tactical:'#081120',magical:'#171030'};
  const lightBgs={beach:'#d8f4ff',track:'#e6f4ff',tactical:'#eef6fc',magical:'#fdf2fa',spotlight:'#f5efff'};
  const bg=tone==='dark'?(darkBgs[preset] || '#111e2d'):(lightBgs[preset] || '#eef7fd');
  panel=new BrowserWindow({width:1120,height:760,minWidth:940,minHeight:660,
    title:'SCHALE Desk',backgroundColor:bg,titleBarStyle:'hiddenInset',
    trafficLightPosition:{x:18,y:15},show:false,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  secureWindow(panel);
  loadPanelPage(tab);
  panel.once('ready-to-show',()=>panel.show());
  panel.on('show',()=>{panel.webContents.send('toki:visibility',!systemSleeping);broadcast(true);});
  panel.on('hide',()=>panel.webContents.send('toki:visibility',false));
  panel.on('closed',()=>{panel=null;panelLastStatusKey='';if(!quitting)followAgent();});
}
function syncPrivacy() {
  fs.mkdirSync(dataDir,{recursive:true});
  if(settings.strictPrivacy) {
    fs.writeFileSync(privacyMarker,'',{mode:0o600});
    store.redact();titleIndex.clear();
  } else if(fs.existsSync(privacyMarker))fs.unlinkSync(privacyMarker);
}
async function refreshTitles() {
  if(settings.strictPrivacy)return;
  await titleIndex.refresh();
  if(settings.strictPrivacy)titleIndex.clear();
  else broadcast();
}
async function openAgent(agent,sessionId='') {
  if(!['codex','antigravity'].includes(agent))throw new Error('这个 Agent 尚未配置应用跳转，请从原应用打开');
  if(process.env.TOKI_TEST==='1') {
    qaOpenedCodex++;qaOpenedAgent={agent,sessionId:sessionId || '',url:agent==='codex' && sessionId?threadURL(sessionId):null};return;
  }
  if(agent==='codex' && sessionId) {
    const url=threadURL(sessionId);
    if(url) {
      try {await shell.openExternal(url);return;} catch {}
    }
  }
  const names=agent==='antigravity'?['Antigravity.app']:['ChatGPT.app','Codex.app'];
  const candidate=names.flatMap(name=>[
    path.join('/Applications',name),path.join(app.getPath('home'),'Applications',name),
  ]).find(file=>fs.existsSync(file));
  if(!candidate)throw new Error('没有找到对应的桌面应用');
  const error=await shell.openPath(candidate);
  if(error)throw new Error(error);
}
function resolvePrimaryAgent(seat=seats.primary) {
  const binding=seat?seatAgentBinding(seat.slot):'all';
  const live=store.snapshot();
  const realSessions=live.sessions.filter(s=>!s.demo && ['codex','antigravity'].includes(s.agent));
  const actionable=realSessions.filter(s=>!!s.capsuleState);
  const preferred=['codex','antigravity'].includes(binding)
    ? binding
    : (['codex','antigravity'].includes(settings.doubleClickAgent)?settings.doubleClickAgent:null);
  if(preferred) {
    const match=actionable.find(s=>s.agent===preferred) || realSessions.find(s=>s.agent===preferred);
    return {agent:preferred,sessionId:preferred==='codex'?(match?.sessionId || ''):''};
  }
  if(actionable.length) {
    const top=actionable[0];
    return {agent:top.agent,sessionId:top.agent==='codex'?top.sessionId:''};
  }
  if(live.lastEvent && !live.lastEvent.demo && ['codex','antigravity'].includes(live.lastEvent.agent)) {
    return {agent:live.lastEvent.agent,sessionId:''};
  }
  if(hookInfo.installed)return {agent:'codex',sessionId:''};
  if(agyInfo.installed)return {agent:'antigravity',sessionId:''};
  return null;
}
async function openPrimaryAgent(seat=seats.primary) {
  const target=resolvePrimaryAgent(seat);
  if(!target) {
    showSpeech(seat || seats.primary,'还没连上 Agent，先去设置里连接吧',4000,'idle');
    return {opened:false};
  }
  await openAgent(target.agent,target.sessionId);
  if(target.sessionId)store.markRead(target.agent,target.sessionId);
  else store.markAgentRead(target.agent,Date.now());
  for(const s of activeSeats())collapseStack(s);
  broadcast();
  return {opened:true,...target};
}
function scheduleAgentRead(agent,delayMs,cutoffAt) {
  if(!agent)return;
  clearTimeout(foregroundTimers.get(agent));
  const timer=setTimeout(()=>{
    foregroundTimers.delete(agent);
    if(agentForBundle(foreground)!==agent)return;
    if(store.markAgentRead(agent,cutoffAt))broadcast();
  },delayMs);
  timer.unref();
  foregroundTimers.set(agent,timer);
}
function onForegroundChange(nextBundle) {
  if(nextBundle===foreground)return;
  const prevAgent=agentForBundle(foreground);
  foreground=nextBundle;
  const nextAgent=agentForBundle(foreground);
  if(prevAgent && prevAgent!==nextAgent) {
    clearTimeout(foregroundTimers.get(prevAgent));
    foregroundTimers.delete(prevAgent);
  }
  if(nextAgent)scheduleAgentRead(nextAgent,process.env.TOKI_TEST==='1'?250:1500,Date.now());
  broadcast();
}
function acceptEvent(event) {
  if(!event)return;
  if(settings.strictPrivacy)event=stripRich(event);
  if(!store.accept(event))return;
  const wasManual=!!manual;
  manual=null;demonstration=null;
  clearBanterTimers();
  let activeSeat=null;
  for(const seat of activeSeats()) {
    const seatState=snapshotForSeat(seat.slot).state;
    if(seatState!=='idle'){seat.napping=false;activeSeat=seat;}
    if(wasManual || seatState!=='idle')cancelWalk(seat,false);
  }
  if(!event.demo && event.state==='completed') {
    const creditSeat=activeSeats().find(s=>{
      const bind=seatAgentBinding(s.slot);
      return bind==='all' || bind===event.agent;
    }) || seats.primary;
    if(creditSeat)life.recordInteraction(seatPack(creditSeat.slot)?.meta?.id,'task');
  }
  if(settings.dutyMode==='dual' && ['completed','error'].includes(event.state) && settings.autonomous && !settings.paused && !settings.reducedMotion && Date.now()-lastPeerCheerAt>=90000) {
    const peer=activeSeats().find(s=>s!==activeSeat && snapshotForSeat(s.slot).state==='idle' && isVisible(s.pet) && !s.petOccluded && !s.drag && !s.walk && !s.napping);
    if(peer && activeSeat?.pet && !activeSeat.pet.isDestroyed() && peer.pet && !peer.pet.isDestroyed()) {
      const ab=activeSeat.pet.getBounds(),pb=peer.pet.getBounds();
      const dir=Math.sign((ab.x+ab.width/2)-(pb.x+pb.width/2)) || 1;
      lastPeerCheerAt=Date.now();
      send(peer.pet,{type:'peer-glance',dir,sticker:event.state==='completed'?'sparkle':'question'});
    }
  }
  if(!event.demo && ['completed','error'].includes(event.state) && agentForBundle(foreground)===event.agent) {
    scheduleAgentRead(event.agent,process.env.TOKI_TEST==='1'?400:3500,Date.now());
  }
  refreshTitles();broadcast();
}
function reloadCharacters() {
  const hadPacks=registry.list.length>0;
  registry=loadCharacterRegistry(root,dataDir,extraCharacterRoots);
  registryVersion++;
  if(hadPacks!==Boolean(registry.list.length)) {
    preview=null;manual=null;demonstration=null;rendererError='';
    syncSeats();
    if(panel && !panel.isDestroyed())loadPanelPage();
    else if(!registry.list.length)openPanel();
  }
  if(seats.primary)sentCatalog.delete(seats.primary.pet);
  if(seats.secondary)sentCatalog.delete(seats.secondary.pet);
  if(panel)sentCatalog.delete(panel);
  broadcast(true);
}

function petMenuTemplate(seat=seats.primary) {
  const slot=seat?.slot || 'primary';
  const pack=seatPack(slot);
  const forms=pack?.forms || [];
  const labelOf=(s,fallback)=>forms.find(f=>f.slot===s)?.strategyLabel || fallback;
  const currentStrategy=normalizeStrategy(settings.formStrategy);
  const strategyItems=[
    ['smart','智能换装'],
    ['daily',labelOf('daily','纯日常')],
    ...(forms.some(f=>f.slot==='combat')?[['combat',labelOf('combat','战斗常驻')]]:[]),
    ...(forms.some(f=>f.slot==='special')?[['special',labelOf('special','特殊形态')]]:[]),
  ];
  const charField=slot==='secondary'?'secondaryCharacter':'activeCharacter';
  const currentCharId=pack?.meta?.id;
  const furniture=Furniture.choice(pack,settings);
  const setFurniture=change=>applySettings({furniture:{[currentCharId]:{...furniture,...change}}});
  return [
    {label:'打开 Agent',click:()=>{openPrimaryAgent(seat).catch(err=>showSpeech(seat,err.message,3600,'error'));}},
    {label:'打开舞台面板',click:()=>openPanel('overview')},
    {label:slot==='primary' && settings.dutyMode==='rotate'?'切换今日值班':'切换角色',submenu:[
      ...registry.summaries.map(c=>({
        label:c.displayName,type:'radio',checked:c.id===currentCharId,
        click:()=>applySettings({[charField]:c.id}),
      })),
      {type:'separator'},
      ...(slot==='primary' && settings.dutyMode==='rotate'?[{
        label:'恢复今日排班',enabled:resolvedSeatCharacters().substituted,click:()=>applySettings({dutyOverride:null}),
      }]:[]),
      {label:'重新扫描角色包',click:reloadCharacters},
    ]},
    {label:'值班模式',submenu:[['single','单人固定'],['rotate','每日轮换'],['dual','双席并行']].map(([dutyMode,label])=>({
      label,type:'radio',checked:settings.dutyMode===dutyMode,click:()=>applySettings({dutyMode})}))},
    {label:'隐藏桌宠',click:()=>setPetVisible(false)},
    ...(furniture.prop?[{label:'家具',submenu:[
      {label:'打开家具面板',click:()=>openPanel('furniture')},
      {label:'互动一次',enabled:furniture.scope!=='stage' && !seat?.walk && !seat?.drag &&
        !Furniture.interactionBlock(pack,settings,furniture,snapshotForSeat(slot).state) &&
        !(slot==='primary'&&(manual || demonstration)),
        click:()=>send(seat?.pet,{type:'furniture'})},
      {type:'separator'},
      ...Object.entries(Furniture.displays).map(([display,label])=>({label,type:'radio',checked:display===furniture.display,
        click:()=>setFurniture({display})})),
      {type:'separator'},
      ...Furniture.props(pack).map(p=>({label:p.label,type:'radio',checked:p.id===furniture.id,
        click:()=>setFurniture({id:p.id})})),
    ]}]:[]),
    {label:'形态策略',submenu:strategyItems.map(([formStrategy,label])=>({
      label,type:'radio',checked:currentStrategy===formStrategy,click:()=>applySettings({formStrategy})}))},
    {label:'朝向',submenu:[['center','自动朝向屏幕中央'],['left','朝左'],['right','朝右'],['manual','自定义角度']].map(([facing,label])=>({
      label,type:'radio',checked:settings.facing===facing,click:()=>applySettings({facing})}))},
    {label:'摸摸头',click:()=>emitSeat(seat,{type:'react'})},
    {label:settings.paused?'继续动作':'暂停动作',click:()=>applySettings({paused:!settings.paused})},
    {label:'恢复跟随 Agent',click:followAgent},
    {type:'separator'},
    {label:'调整大小 · ⌥ + 滚轮',submenu:[.75,1,1.3,1.6].map(scale=>({label:`${Math.round(scale*100)}%`,type:'radio',checked:Math.abs(settings.scale-scale)<.01,click:()=>applySettings({scale})}))},
    {label:'重置位置',click:resetPosition},
    {type:'separator'},{label:'退出桌宠',click:()=>app.quit()},
  ];
}
function contextMenu(seat=seats.primary) {
  if(!seat?.pet || seat.pet.isDestroyed())return;
  Menu.buildFromTemplate(petMenuTemplate(seat)).popup({window:seat.pet});
}
function applyFullscreenPolicy() {
  fullscreenPolicy=!settings.hideInFullscreen;
  for(const win of [...allPetWindows(),...allOverlayWindows()]) {
    win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:fullscreenPolicy});
  }
}
function applySettings(patch) {
  const old=settings;
  const clean=dutyPatch(registry.summaries.map(c=>c.id),old,validSettings(patch));
  if(clean.furniture)clean.furniture={...old.furniture,...clean.furniture};
  settings={...settings,...clean};
  if(patch?.residentForm && !patch.formStrategy)settings.formStrategy=settings.residentForm;
  if(old.dutyMode!=='dual' && settings.dutyMode==='dual' && !clean.primaryAgent && settings.primaryAgent==='all') {
    if(settings.secondaryAgent==='antigravity')settings.primaryAgent='codex';
    else if(settings.secondaryAgent==='codex')settings.primaryAgent='antigravity';
    else if(!clean.secondaryAgent){settings.primaryAgent='codex';settings.secondaryAgent='antigravity';}
  }
  if(old.strictPrivacy!==settings.strictPrivacy) {
    syncPrivacy();
    if(!settings.strictPrivacy)refreshTitles();
  }
  if(!settings.bubble && old.bubble)for(const seat of activeSeats())hideSpeech(seat,true);
  if(!settings.exCutin || settings.reducedMotion)for(const seat of activeSeats())hideCutin(seat);
  if(settings.paused || settings.reducedMotion || !settings.autonomous || old.residentForm!==settings.residentForm) {
    for(const seat of activeSeats())cancelWalk(seat);
  }
  syncSeats();
  if(old.alwaysOnTop!==settings.alwaysOnTop) {
    for(const win of [...allPetWindows(),...allOverlayWindows()])win.setAlwaysOnTop(settings.alwaysOnTop,'floating');
  }
  if(old.hideInFullscreen!==settings.hideInFullscreen)applyFullscreenPolicy();
  if(old.scale!==settings.scale)resizePets();
  for(const seat of activeSeats())refreshFacing(seat);
  saveSettings();broadcast(true);
}
function clearBanterTimers() {
  while(banterTimers.length)clearTimeout(banterTimers.pop());
}
function resolveFormKeyForPack(pack,strategy) {
  const forms=pack?.forms || [];
  if(forms.some(f=>f.key===strategy))return strategy;
  const slot=normalizeStrategy(strategy);
  const targetSlot=slot==='smart'?'daily':slot;
  return forms.find(f=>f.slot===targetSlot)?.key || forms.find(f=>f.slot==='daily')?.key || forms[0]?.key || 'daily';
}
function triggerActivity(seat,{rare=false,forceId='',bypassCap=false}={}) {
  if(!seat || seat.closing || !isVisible(seat.pet) || seat.petOccluded)return null;
  const pack=seatPack(seat.slot);
  if(!pack)return null;
  const charId=pack.meta.id;
  if(rare && !bypassCap && !life.canTriggerRare(charId))return null;
  const formKey=resolveFormKeyForPack(pack,settings.formStrategy);
  const act=pickActivity(pack,formKey,{settings,period:timePeriod(),rare,lastId:seat.lastActivityId,forceId});
  if(!act)return null;
  if(rare)life.markRareTriggered(charId);
  seat.lastActivityId=act.id;
  seat.lastActivityAt=Date.now();
  seat.napping=false;
  emitSeat(seat,{type:'activity',activity:act,rare});
  return act;
}
function triggerBanter({force=false}={}) {
  if(settings.dutyMode!=='dual' || !settings.autonomous || settings.reducedMotion || settings.paused || systemSleeping)return false;
  const a=seats.primary,b=seats.secondary;
  if(!a || !b || !isVisible(a.pet) || !isVisible(b.pet) || a.petOccluded || b.petOccluded)return false;
  if(a.drag || b.drag || a.walk || b.walk || a.napping || b.napping)return false;
  if(snapshotForSeat('primary').state!=='idle' || snapshotForSeat('secondary').state!=='idle')return false;
  const now=Date.now();
  if(!force && now-lastBanterAt<75000)return false;
  clearBanterTimers();
  lastBanterAt=now;
  const initiator=force?a:(Math.random()<.5?a:b);
  const responder=initiator===a?b:a;
  const ib=initiator.pet.getBounds(),rb=responder.pet.getBounds();
  const dir=Math.sign((rb.x+rb.width/2)-(ib.x+ib.width/2)) || 1;
  emitSeat(initiator,{type:'skit-line',dir,lineKind:'banterSend',sticker:'note',motion:true,duration:2600,glanceMs:3200});
  const tListen=setTimeout(()=>{
    if(!responder.closing && isVisible(responder.pet) && !responder.petOccluded && !responder.drag && !responder.walk && !responder.napping && snapshotForSeat(responder.slot).state==='idle') {
      send(responder.pet,{type:'peer-glance',dir:-dir});
    }
  },850);
  const tReply=setTimeout(()=>{
    if(!responder.closing && isVisible(responder.pet) && !responder.petOccluded && !responder.drag && !responder.walk && !responder.napping && snapshotForSeat(responder.slot).state==='idle') {
      emitSeat(responder,{type:'skit-line',dir:-dir,lineKind:'banterReply',sticker:'sparkle',motion:true,duration:2800,glanceMs:2600});
    }
  },2950);
  tListen.unref();tReply.unref();
  banterTimers.push(tListen,tReply);
  return true;
}
function triggerWakeGreeting(seat,lineKind='welcomeBack',interactive=false) {
  if(!seat || seat.closing || !isVisible(seat.pet) || seat.petOccluded || settings.paused)return false;
  if(!interactive && !notificationAllowed(settings,snapshotForSeat(seat.slot).agent,foreground))return false;
  const pack=seatPack(seat.slot);
  if(lineKind==='morning' && pack)life.markMorningGreeted(pack.meta.id);
  seat.napping=false;
  hideSpeech(seat,true);
  emitSeat(seat,{type:'wake',lineKind,sticker:'sparkle',motion:true,interactive:true});
  return true;
}
function setPower(battery,{forceCue=false}={}) {
  const prev=onBattery;
  onBattery=!!battery;
  broadcast();
  const now=Date.now();
  const allowCue=forceCue || (!prev && onBattery && !systemSleeping && !settings.paused && settings.autonomous &&
    now-startedAt>15000 && now-lastBatteryCueAt>=30*60*1000);
  if(allowCue && seats.primary && isVisible(seats.primary.pet) && !seats.primary.petOccluded && snapshotForSeat('primary').state==='idle') {
    lastBatteryCueAt=now;
    emitSeat(seats.primary,{type:'life-cue',lineKind:'battery',sticker:'note',duration:3800});
  }
}
function setSleeping(value) {
  const wasSleeping=systemSleeping;
  systemSleeping=value;
  clearTimeout(wakeGreetTimer);wakeGreetTimer=null;
  if(value) {
    clearBanterTimers();
    for(const seat of activeSeats()){seat.napping=false;finishDrag(seat,true);cancelWalk(seat,false);hideSpeech(seat,true);hideCutin(seat);}
  } else if(wasSleeping && !settings.paused && settings.autonomous && Date.now()-lastWakeGreetAt>=20*60*1000) {
    lastWakeGreetAt=Date.now();
    wakeGreetTimer=setTimeout(()=>{
      wakeGreetTimer=null;
      const p=seats.primary;
      if(!p || systemSleeping || quitting || snapshotForSeat('primary').state!=='idle')return;
      const pack=seatPack('primary');
      const kind=pack && life.canGreetMorning(pack.meta.id)?'morning':'welcomeBack';
      triggerWakeGreeting(p,kind,false);
    },1400);
    wakeGreetTimer.unref();
  }
  for(const win of allWindows())win.webContents.send('toki:visibility',!value && win.isVisible());
  broadcast();
}
function startAmbient() {
  if(!settings.autonomous || settings.reducedMotion || settings.paused || manual || demonstration || systemSleeping)return;
  const now=Date.now();
  const period=timePeriod();
  const idleSec=process.env.TOKI_TEST==='1'?lastSystemIdleSec:powerMonitor.getSystemIdleTime();
  const phase=idlePhase(idleSec,period);

  if(idleSec<8) {
    for(const seat of activeSeats()) {
      if(seat.napping && !seat.closing && isVisible(seat.pet) && !seat.petOccluded && snapshotForSeat(seat.slot).state==='idle') {
        const pack=seatPack(seat.slot);
        const kind=pack && life.canGreetMorning(pack.meta.id)?'morning':'welcomeBack';
        triggerWakeGreeting(seat,kind,false);
        seat.nextAmbientAt=now+ambientDelay(profileFor(pack),false);
      }
    }
  }

  if(process.env.TOKI_TEST!=='1' && now-startedAt>=6000 && idleSec<60 && seats.primary && isVisible(seats.primary.pet) && !seats.primary.petOccluded && !seats.primary.drag && snapshotForSeat('primary').state==='idle') {
    const pPack=seatPack('primary');
    if(pPack && life.canGreetMorning(pPack.meta.id)) {
      triggerWakeGreeting(seats.primary,'morning',false);
      seats.primary.nextAmbientAt=now+ambientDelay(profileFor(pPack),false);
    }
  }

  for(const seat of activeSeats()) {
    if(seat.drag || seat.petOccluded || !isVisible(seat.pet))continue;
    if(snapshotForSeat(seat.slot).state!=='idle')continue;
    const pack=seatPack(seat.slot),profile=profileFor(pack);
    if(phase==='napping') {
      if(!seat.napping) {
        seat.napping=true;seat.lastNapStickerAt=now;
        emitSeat(seat,{type:'nap',active:true,say:Math.random()<.45});
      } else if(now-seat.lastNapStickerAt>=42000) {
        seat.lastNapStickerAt=now;
        emitSeat(seat,{type:'nap',active:true,say:false});
      }
      continue;
    }
    const away=now-seat.lastAttentionAt>60000;
    if(away && !seat.wasAway)seat.nextAmbientAt=Math.max(seat.nextAmbientAt,now+ambientDelay(profile,true));
    seat.wasAway=away;
    if(now<seat.nextAmbientAt)continue;
    seat.nextAmbientAt=now+ambientDelay(profile,away);

    if(settings.dutyMode==='dual' && now-lastBanterAt>=90000 && Math.random()<0.18 && triggerBanter()) {
      for(const other of activeSeats())if(other!==seat)other.nextAmbientAt=Math.max(other.nextAmbientAt,now+15000);
      continue;
    }
    if(Math.random()<0.10 && triggerActivity(seat,{rare:true}))continue;
    if(Math.random()<profile.wanderChance) {
      const bounds=seat.pet.getBounds();
      const area=screen.getDisplayMatching(bounds).workArea;
      const peer=activeSeats().find(s=>s!==seat && isVisible(s.pet));
      const peerBounds=peer?peer.pet.getBounds():null;
      const target=pickWanderTarget(bounds,area,peerBounds,settings.scale);
      if(target) {
        seat.walk={x:bounds.x,y:bounds.y,to:target.x,at:now,duration:target.duration};
        emitSeat(seat,{type:'wander',direction:target.direction,duration:target.duration,
          curiousSticker:Math.random()<0.65?'note':null,curiousLine:Math.random()<0.35});
        continue;
      }
    }
    const activityChance=phase==='relaxed'?0.78:0.62;
    if(Math.random()<activityChance && triggerActivity(seat,{rare:false}))continue;
    emitSeat(seat,{type:'ambient'});
  }
}
function maybeCrossGlance() {
  if(process.env.TOKI_TEST==='1' || settings.dutyMode!=='dual' || !settings.gaze || settings.paused || settings.reducedMotion || systemSleeping)return;
  const a=seats.primary,b=seats.secondary;
  if(!a || !b || !isVisible(a.pet) || !isVisible(b.pet) || a.petOccluded || b.petOccluded)return;
  if(a.drag || b.drag || a.walk || b.walk || a.pointerInside || b.pointerInside || a.napping || b.napping)return;
  if(Date.now()-lastCursorMoveAt<2200)return;
  if(snapshotForSeat('primary').state!=='idle' || snapshotForSeat('secondary').state!=='idle')return;
  if(Math.random()>0.55)return;
  const ab=a.pet.getBounds(),bb=b.pet.getBounds();
  const dir=Math.sign((bb.x+bb.width/2)-(ab.x+ab.width/2)) || 1;
  send(a.pet,{type:'gaze',x:dir*0.65,y:0.04,source:'script',durationMs:1500});
  send(b.pet,{type:'gaze',x:-dir*0.65,y:0.04,source:'script',durationMs:1500});
  clearTimeout(crossGlanceTimer);
  crossGlanceTimer=setTimeout(()=>{
    crossGlanceTimer=null;
    if(Date.now()-lastCursorMoveAt<1800)return;
    if(seats.primary && !seats.primary.pointerInside)send(seats.primary.pet,{type:'gaze',x:0,y:0,source:'script'});
    if(seats.secondary && !seats.secondary.pointerInside)send(seats.secondary.pet,{type:'gaze',x:0,y:0,source:'script'});
  },1450);
  crossGlanceTimer.unref();
}
function pollPointer() {
  if(systemSleeping)return;
  const list=activeSeats();
  if(!list.length)return;
  const cursor=screen.getCursorScreenPoint();
  const now=Date.now();
  if(!lastCursorPoint || Math.hypot(cursor.x-lastCursorPoint.x,cursor.y-lastCursorPoint.y)>4) {
    lastCursorPoint=cursor;lastCursorMoveAt=now;
  }
  for(const seat of list) {
    const win=seat.pet;
    if(!win || win.isDestroyed() || !win.isVisible() || seat.petOccluded)continue;
    if(process.env.TOKI_TEST!=='1' && settings.gaze && !settings.paused && !settings.reducedMotion && now-seat.gazeAt>90 &&
       (!seat.lastGaze || Math.hypot(cursor.x-seat.lastGaze.x,cursor.y-seat.lastGaze.y)>4)) {
      const b=win.getBounds();
      seat.gazeAt=now;seat.lastGaze=cursor;
      send(win,{type:'gaze',x:Math.max(-1,Math.min(1,(cursor.x-b.x-b.width/2)/420)),
        y:Math.max(-1,Math.min(1,(cursor.y-b.y-b.height*.4)/300))});
    }
    if(seat.walk && !seat.drag) {
      const progress=Math.min(1,(now-seat.walk.at)/seat.walk.duration);
      win.setPosition(Math.round(seat.walk.x+(seat.walk.to-seat.walk.x)*(progress*progress*(3-2*progress))),seat.walk.y);
      positionOverlays(seat);
      if(progress===1){seat.walk=null;saveSettings();refreshFacing(seat);}
    }
    if(seat.drag) {
      const dx=cursor.x-seat.drag.cursor.x,dy=cursor.y-seat.drag.cursor.y;
      if(!seat.drag.moved && Math.hypot(dx,dy)>4) {
        seat.drag.moved=true;seat.pendingClick=null;clearTimeout(seat.clickTimer);seat.clickTimer=null;
        emitSeat(seat,{type:'pickup'});
      }
      if(seat.drag.moved) {
        const dtSec=Math.max(0.016,(now-(seat.drag.lastAt || seat.drag.at))/1000);
        const vx=(cursor.x-(seat.drag.lastX ?? seat.drag.cursor.x))/dtSec;
        seat.drag.lastX=cursor.x;seat.drag.lastAt=now;
        win.setPosition(Math.round(seat.drag.origin[0]+dx),Math.round(seat.drag.origin[1]+dy));
        positionOverlays(seat);
        send(win,{type:'drag-velocity',vx});
      }
      if(now-seat.drag.at>30000)finishDrag(seat,true);
    } else {
      const bounds=win.getBounds();
      refreshStackPassthrough(seat,cursor);
      if(cursor.x>=bounds.x && cursor.x<bounds.x+bounds.width && cursor.y>=bounds.y && cursor.y<bounds.y+bounds.height) {
        if(!seat.pointerInside && seat.wasAway)seat.nextAmbientAt=Math.min(seat.nextAmbientAt,now+8000);
        seat.lastAttentionAt=now;seat.wasAway=false;
        seat.pointerInside=true;win.webContents.send('toki:pointer',{x:cursor.x-bounds.x,y:cursor.y-bounds.y});
      } else {
        if(seat.pointerInside){seat.pointerInside=false;win.webContents.send('toki:pointer',null);}
        setPassthrough(seat,true);
      }
    }
  }
}
function setPassthrough(seat,value) {
  if(!seat || seat.drag || seat.ignoreMouse===value || !seat.pet || seat.pet.isDestroyed())return;
  seat.ignoreMouse=value;seat.pet.setIgnoreMouseEvents(value,{forward:true});
}
function finishDrag(seat,cancel=false) {
  if(!seat?.drag)return;
  const moved=seat.drag.moved,dragPoint=seat.drag.point;seat.drag=null;
  if(seat.pet && !seat.pet.isDestroyed()) {
    const bounds=seat.pet.getBounds(),location=clampBounds(bounds.x,bounds.y,bounds.width,bounds.height);
    seat.pet.setPosition(location.x,location.y);saveSettings();refreshFacing(seat);
  }
  if(moved) {
    clearTimeout(seat.clickTimer);seat.clickTimer=null;seat.pendingClick=null;
    emitSeat(seat,{type:'release'});
  } else if(cancel) {
    clearTimeout(seat.clickTimer);seat.clickTimer=null;seat.pendingClick=null;
  } else {
    const now=Date.now();
    const sameSpot=seat.pendingClick && now-seat.pendingClick.at<=320 &&
      (!dragPoint || !seat.pendingClick.point || Math.hypot(dragPoint.x-seat.pendingClick.point.x,dragPoint.y-seat.pendingClick.point.y)<=14);
    if(sameSpot) {
      clearTimeout(seat.clickTimer);seat.clickTimer=null;seat.pendingClick=null;
      openPrimaryAgent(seat).catch(err=>showSpeech(seat,err.message || '无法打开对应应用',3600,'error'));
    } else {
      clearTimeout(seat.clickTimer);
      seat.pendingClick={at:now,point:dragPoint};
      seat.clickTimer=setTimeout(()=>{
        const point=seat.pendingClick?.point || null;
        seat.clickTimer=null;seat.pendingClick=null;
        send(seat.pet,{type:'touch',point});
      },235);
    }
  }
}
function authorized(event) {return allWindows().some(w=>w.webContents===event.sender);}
function senderWindow(event) {return BrowserWindow.fromWebContents(event.sender);}
function testOnly() {if(process.env.TOKI_TEST!=='1')throw new Error('Test mode only');}

ipcMain.handle('toki:get',event=>{if(!authorized(event))throw new Error('Invalid sender');return status(senderWindow(event));});
ipcMain.handle('toki:command',async(event,command)=>{
  if(!authorized(event) || typeof command?.type!=='string')throw new Error('Invalid command');
  const seat=seatForWebContents(event.sender);
  const pSeat=seats.primary;
  switch(command.type) {
    case 'settings':
      if(Number.isFinite(command.patch?.scale))for(const s of activeSeats())send(s.pet,{type:'cancel-zoom'});
      applySettings(command.patch);break;
    case 'zoom':
      if(!isAnyPetWebContents(event.sender) || !Number.isFinite(command.factor) || command.factor<=0)throw new Error('无效缩放');
      applySettings({scale:settings.scale*Math.max(.5,Math.min(2,command.factor))});break;
    case 'play':
    case 'play-pet': {
      const cat=seat?.catalog || [];
      const clip=cat.find(x=>x.id===command.id);
      if(!clip || clip.auxiliary)throw new Error('请选择一个完整动作');
      const selection={id:clip.id,loop:command.loop!==false};
      if(event.sender===panel?.webContents && command.type==='play') {
        preview={...selection,paused:false};send(panel,{type:'play',...preview});
      } else {
        cancelWalk(seat,false);manual=selection;demonstration=null;
        emitSeat(seat,{type:'play',...manual});
      }
      broadcast();break;
    }
    case 'playback-finished':
      if(event.sender===pSeat?.pet?.webContents && manual?.combo && manual.requestId===command.requestId) {manual=null;broadcast();}
      break;
    case 'auto':followAgent();break;
    case 'preview-pause':
      if(event.sender!==panel?.webContents || !preview || typeof command.paused!=='boolean')throw new Error('没有正在预览的动作');
      preview={...preview,paused:command.paused};broadcast();break;
    case 'demo':
      if(!STATES.has(command.state))throw new Error('无效状态');
      for(const s of activeSeats())cancelWalk(s,false);
      manual=null;preview=null;
      demonstration={state:command.state,until:Date.now()+18000};broadcast();break;
    case 'clear-session':store.clear(command.agent,command.sessionId);demonstration=null;broadcast();break;
    case 'furniture':
      if(event.sender!==panel?.webContents || !seat || seat.drag || seat.walk || manual || demonstration)throw new Error('请等待桌宠回到待机');
      send(seat.pet,{type:'furniture'});break;
    case 'react':emitSeat(seat,{type:'react'});break;
    case 'panel':openPanel(['overview','motion','furniture','settings'].includes(command.tab)?command.tab:'overview');break;
    case 'show':setPetVisible(true);break;
    case 'hide':setPetVisible(false);break;
    case 'toggle-visible':togglePet();break;
    case 'reset-position':resetPosition();break;
    case 'menu':contextMenu(seat);break;
    case 'open-codex':await openAgent('codex',command.sessionId);break;
    case 'open-primary-agent':return openPrimaryAgent(seat);
    case 'open-agent': {
      const session=store.snapshot().sessions.find(x=>x.agent===command.agent && x.sessionId===command.sessionId);
      const recent=titleIndex.recent().find(x=>command.agent==='codex' && x.sessionId===command.sessionId);
      if(!session && !recent)throw new Error('该会话已不存在');
      await openAgent(command.agent,session?.demo?'':command.sessionId);
      store.markRead(command.agent,command.sessionId);
      collapseStack(seat);
      broadcast();break;
    }
    case 'copy-session': {
      const session=snapshotForSeat('primary').allSessions.find(x=>x.agent===command.agent && x.sessionId===command.sessionId);
      if(!session)throw new Error('会话已清除');
      clipboard.writeText(command.field==='id'?session.sessionId:session.title);break;
    }
    case 'dock-state':
      if(!isAnyPetWebContents(event.sender) && process.env.TOKI_TEST!=='1')break;
      seat.dockOpen=!!command.open;
      pushStackOffset(seat);
      break;
    case 'stack-expand':expandStack(seat);break;
    case 'stack-collapse':collapseStack(seat);break;
    case 'stack-size':
      if(event.sender!==seat?.stackWin?.webContents)break;
      if(Number.isFinite(command.width))seat.stackWidth=Math.max(220,Math.min(340,Math.ceil(command.width)));
      if(Number.isFinite(command.height) && !seat.stackShrinkTimer)seat.stackHeight=Math.max(62,Math.min(380,Math.ceil(command.height)));
      positionStack(seat);break;
    case 'speech-show':
      if(!isAnyPetWebContents(event.sender) && process.env.TOKI_TEST!=='1')break;
      showSpeech(seat,command.text,command.duration,command.state,command.interactive===true);break;
    case 'speech-hide':
      hideSpeech(seat,false);break;
    case 'cutin-show':
      if(!isAnyPetWebContents(event.sender) && process.env.TOKI_TEST!=='1')break;
      showCutin(seat,command.code,command.title);break;
    case 'life-interaction':
      if(!isAnyPetWebContents(event.sender) && process.env.TOKI_TEST!=='1')break;
      if(['pat','rub'].includes(command.kind)) {
        life.recordInteraction(seatPack(seat.slot)?.meta?.id,command.kind);
        broadcast();
      }
      break;
    case 'speech-size':
      if(event.sender!==seat?.speechWin?.webContents)break;
      if(Number.isFinite(command.width))seat.speechWidth=Math.max(108,Math.min(340,Math.ceil(command.width)));
      if(Number.isFinite(command.height))seat.speechHeight=Math.max(74,Math.min(230,Math.ceil(command.height)));
      positionSpeech(seat);
      if(seat.pendingSpeech && isVisible(seat.pet) && !seat.petOccluded && !systemSleeping && !seat.speechWin.isVisible())seat.speechWin.showInactive();
      break;
    case 'cycle-form': {
      const pack=seatPack(seat?.slot || 'primary');
      const slots=['smart'];
      for(const s of ['combat','special','daily'])if(pack?.forms?.some(f=>f.slot===s))slots.push(s);
      const cur=normalizeStrategy(settings.formStrategy);
      applySettings({formStrategy:slots[(slots.indexOf(cur)+1)%slots.length]});break;
    }
    case 'favorite': {
      const cat=pSeat?.catalog || [];
      if(!cat.some(x=>x.id===command.id && !x.auxiliary))throw new Error('动作不存在');
      applySettings({favorites:settings.favorites.includes(command.id)?settings.favorites.filter(id=>id!==command.id):[...settings.favorites,command.id]});break;
    }
    case 'combo':
    case 'combo-pet': {
      if(event.sender!==panel?.webContents)throw new Error('请在动作库预览');
      const pack=seatPack('primary');
      const cat=pSeat?.catalog || [];
      const targetForm=pack?.forms?.some(f=>f.key===command.form)
        ? command.form
        : (pack?.forms?.find(f=>f.slot==='combat')?.key || pack?.forms?.[0]?.key);
      const firstClip=pack?.motions?.[targetForm]?.combo?.[0] || `Normal_Attack_Start${command.form==='mecha'?'02':'01'}`;
      const id=cat.find(x=>x.name===firstClip)?.id;
      if(!id)throw new Error('这个形态没有可用连招');
      const selection={id,loop:false,paused:false,combo:true,form:targetForm,requestId:++playbackRequest};
      if(command.type==='combo-pet') {
        cancelWalk(pSeat,false);demonstration=null;manual=selection;
        // Do not replay a combo in both the status handler and the action handler.
        broadcast();
      } else {
        preview=selection;broadcast();
      }
      break;
    }
    case 'reload-characters':
      reloadCharacters();break;
    case 'import-students': {
      if(event.sender!==panel?.webContents)throw new Error('只能从角色面板导入');
      const selected=await dialog.showOpenDialog(panel,{
        title:'导入本机角色模型',buttonLabel:'导入本机角色',
        message:`支持${supportedNames}。请选择有权使用的 GLB 文件，可多选。已有角色包会保留。`,
        properties:['openFile','multiSelections'],filters:[{name:'Binary glTF',extensions:['glb']}],
      });
      if(selected.canceled || !selected.filePaths.length)return null;
      const result=await installStudents(selected.filePaths,userCharactersDir,registry.summaries.map(c=>c.id));
      if(result.added.length) {
        // The first successful import replaces the welcome page. Deliver any
        // partial failures to the new page after it has subscribed.
        if(!registry.list.length && panel && !panel.isDestroyed()) {
          const target=panel;
          target.webContents.once('did-finish-load',()=>send(target,{type:'student-import',result}));
        }
        reloadCharacters();
      }
      return result;
    }
    case 'open-characters-dir':
      fs.mkdirSync(userCharactersDir,{recursive:true});
      if(process.env.TOKI_TEST!=='1')await shell.openPath(userCharactersDir);
      break;
    case 'clear-completed':store.clearCompleted();broadcast();break;
    case 'test-agent': {
      const agent=command.agent==='antigravity'?'antigravity':'codex';
      acceptEvent(normalizeEvent({sessionId:`demo-${agent}`,turnId:`demo-${Date.now()}`,state:'working',eventKind:'turn_start',
        project:'示例项目',titleHint:agent==='codex'?'优化桌面交互':'核对页面布局',activity:agent==='codex'?'运行命令':'查阅代码',toolCategory:'read',demo:true},agent));
      break;
    }
    case 'install-antigravity':agyInfo=installAntigravity(dataDir,path.join(root,'scripts','hook-relay.py'));broadcast();break;
    case 'remove-antigravity':agyInfo=installAntigravity(dataDir,path.join(root,'scripts','hook-relay.py'),true);broadcast();break;
    case 'install-hooks':hookInfo=installHooks(dataDir,path.join(root,'scripts','hook-relay.py'));broadcast();break;
    case 'remove-hooks':hookInfo=installHooks(dataDir,path.join(root,'scripts','hook-relay.py'),true);broadcast();break;
    case 'qa-wander': {
      testOnly();const b=seat.pet.getBounds();seat.walk={x:b.x,y:b.y,to:b.x+20,at:Date.now(),duration:4200};
      emitSeat(seat,{type:'wander',direction:1,duration:4200});break;
    }
    case 'qa-event':testOnly();acceptEvent(normalizeEvent(command.event,command.agent || 'codex'));break;
    case 'qa-foreground':testOnly();onForegroundChange(command.id || '');break;
    case 'qa-power':testOnly();setPower(command.onBattery,{forceCue:!!command.forceCue});break;
    case 'qa-life': {
      testOnly();
      const target=command.slot==='secondary' && seats.secondary?seats.secondary:seats.primary;
      if(command.action==='activity')return {activity:triggerActivity(target,{rare:false,forceId:command.id || ''})};
      if(command.action==='rare')return {activity:triggerActivity(target,{rare:true,forceId:command.id || '',bypassCap:!!command.bypassCap}),life:life.summary(seatPack(target.slot)?.meta?.id)};
      if(command.action==='nap') {
        target.napping=command.active!==false;
        emitSeat(target,{type:'nap',active:target.napping,say:command.say!==false,bypassCooldown:true});
        return {napping:target.napping};
      }
      if(command.action==='wake')return {ok:triggerWakeGreeting(target,command.lineKind || 'welcomeBack',!!command.interactive)};
      if(command.action==='morning')return {ok:triggerWakeGreeting(target,'morning',false)};
      if(command.action==='battery'){setPower(true,{forceCue:true});return {onBattery};}
      if(command.action==='banter')return {ok:triggerBanter({force:true})};
      if(command.action==='idle-sec'){lastSystemIdleSec=Number(command.seconds) || 0;startAmbient();return {lastSystemIdleSec,napping:!!target?.napping};}
      return {life:life.summary(seatPack(target?.slot || 'primary')?.meta?.id),napping:!!target?.napping,lastActivityId:target?.lastActivityId || ''};
    }
    case 'qa-position': {
      testOnly();
      const target=command.slot==='secondary' && seats.secondary?seats.secondary:seats.primary;
      target.pet.setPosition(command.x,command.y);refreshFacing(target);break;
    }
    case 'qa-hooks':
      testOnly();
      if(typeof command.codex==='boolean')hookInfo={...hookInfo,installed:command.codex};
      if(typeof command.antigravity==='boolean')agyInfo={...agyInfo,installed:command.antigravity};
      broadcast();break;
    case 'qa-state': {
      testOnly();
      const s1=seats.primary,s2=seats.secondary,res=resolvedSeatCharacters();
      return {
        dragging:!!s1?.drag,walking:!!s1?.walk,pendingSave:!!saveTimer,
        fullscreenPolicy,shortcutRegistered,qaOpenedCodex,qaOpenedAgent,
        dutyMode:settings.dutyMode,primaryCharacter:res.primary,secondaryCharacter:res.secondary,
        characters:registry.summaries.map(c=>c.id),characterErrors:registry.errors,
        stackBounds:s1?.stackWin?.getBounds(),stackSide:s1?.stackSide,stackExpanded:!!s1?.stackExpanded,stackVisible:isVisible(s1?.stackWin),
        stackOffset:s1?effectiveStackOffset(s1):0,stackDockShift:s1?.stackDockShift || 0,dockOpen:!!s1?.dockOpen,stackIgnoreMouse:!!s1?.stackIgnoreMouse,
        speechBounds:s1?.speechWin?.getBounds(),speechSide:s1?.speechSide,speechVisible:isVisible(s1?.speechWin),
        speechText:s1?.pendingSpeech?.text || null,queuedSpeech:[...attention.jobs.keys()],celebrationAt:s1?.celebrationAt,
        cutinBounds:s1?.cutinWin?.getBounds(),cutinVisible:isVisible(s1?.cutinWin),
        petBounds:s1?.pet?.getBounds(),
        secondary:s2?{
          characterId:res.secondary,agentBinding:seatAgentBinding('secondary'),
          petBounds:s2.pet?.getBounds(),petVisible:isVisible(s2.pet),
          stackBounds:s2.stackWin?.getBounds(),stackVisible:isVisible(s2.stackWin),
          speechBounds:s2.speechWin?.getBounds(),speechVisible:isVisible(s2.speechWin),
          speechText:s2.pendingSpeech?.text || null,celebrationAt:s2.celebrationAt,
          cutinBounds:s2.cutinWin?.getBounds(),cutinVisible:isVisible(s2.cutinWin),
        }:null,
        menus:petMenuTemplate(s1).map(x=>({label:x.label,children:x.submenu?.map(s=>s.label)})),
      };
    }
    case 'quit':app.quit();return {quitting:true};
    default:throw new Error('未知操作');
  }
  return status(senderWindow(event));
});

ipcMain.on('toki:hit',(event,hit)=>{
  const seat=seatForWebContents(event.sender);
  if(seat?.pet?.webContents===event.sender)setPassthrough(seat,!hit);
});
ipcMain.on('toki:surface-visibility',(event,visible)=>{
  const seat=seatForWebContents(event.sender);
  if(seat?.pet?.webContents!==event.sender)return;
  seat.petOccluded=!visible;
  if(seat.petOccluded){cancelWalk(seat,false);finishDrag(seat,true);hideSeatOverlays(seat);}
  broadcast();
});
ipcMain.on('toki:drag',(event,payload)=>{
  const seat=seatForWebContents(event.sender);
  if(seat?.pet?.webContents!==event.sender)return;
  const phase=typeof payload==='string'?payload:payload?.phase;
  if(phase==='start') {
    if(seat.stackExpanded)collapseStack(seat);
    clearTimeout(seat.clickTimer);seat.clickTimer=null;
    seat.walk=null;seat.nextAmbientAt=Date.now()+ambientDelay(profileFor(seatPack(seat.slot)));
    seat.ignoreMouse=false;seat.pet.setIgnoreMouseEvents(false);
    seat.drag={cursor:screen.getCursorScreenPoint(),origin:seat.pet.getPosition(),moved:false,at:Date.now(),
      point:payload?.point && Number.isFinite(payload.point.x) && Number.isFinite(payload.point.y)?payload.point:null};
  } else if(phase==='end' || phase==='cancel')finishDrag(seat,phase==='cancel');
});
ipcMain.on('toki:runtime',(event,value)=>{
  const seat=seatForWebContents(event.sender);
  if(seat?.pet?.webContents!==event.sender)return;
  if(Array.isArray(value?.catalog)){seat.catalog=value.catalog;seat.catalogRevision++;}
  if(typeof value?.error==='string')rendererError=value.error.slice(0,300);
  if(value?.animation)seat.runtime={animation:String(value.animation).slice(0,100),fps:Math.round(value.fps || 0),model:value.model,characterId:value.characterId};
  if(seat.slot==='primary' && panel && !panel.isDestroyed() && seat.runtime)panel.webContents.send('toki:telemetry',seat.runtime);
  broadcast();
});

if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>openPanel());
  app.whenReady().then(async()=>{
    protocol.handle('toki-char',async request=>{
      let parsed;
      try {parsed=new URL(request.url);} catch {return new Response('Bad request',{status:400});}
      const hit=registry.resolveAsset(parsed.hostname,parsed.pathname);
      if(!hit)return new Response('Not found',{status:404});
      try {
        const data=await fs.promises.readFile(hit.file);
        return new Response(data,{status:200,headers:{'Content-Type':hit.mime,'Cache-Control':'no-store'}});
      } catch {
        return new Response('Not found',{status:404});
      }
    });
    onBattery=powerMonitor.isOnBatteryPower();
    syncSeats();
    try {
      bridge=await createBridge(acceptEvent,process.env.TOKI_BRIDGE_SOCKET || defaultSocket());
    } catch(error){bridgeError=error.message;}
    hookInfo=hookStatus(dataDir);
    agyInfo=antigravityStatus(dataDir);
    syncPrivacy();
    if(!settings.strictPrivacy)await refreshTitles();
    if(process.env.TOKI_TEST!=='1')foregroundMonitor=startForegroundMonitor(root,onForegroundChange);
    nativeTheme.on('updated',()=>broadcast());
    setInterval(refreshTitles,5000).unref();
    const mark=nativeImage.createFromPath(path.join(root,'assets','tray.png')).resize({width:18,height:18});
    mark.setTemplateImage(true);tray=new Tray(mark);
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'SCHALE Desk',enabled:false},
      {label:'打开 Agent',click:()=>{openPrimaryAgent(seats.primary).catch(err=>showSpeech(seats.primary,err.message,3600,'error'));}},
      {label:'打开舞台面板',click:()=>openPanel('overview')},
      {label:'隐藏 / 显示桌宠 · ⌘⌥⇧T',click:togglePet},
      {label:'显示桌宠',click:()=>setPetVisible(true)},{label:'隐藏桌宠',click:()=>setPetVisible(false)},
      {label:'重置位置',click:resetPosition},{type:'separator'},{label:'退出',click:()=>app.quit()},
    ]));
    if(process.platform!=='darwin')tray.on('click',openPanel);
    if(process.env.TOKI_TEST!=='1')shortcutRegistered=globalShortcut.register(SHORTCUT,togglePet);
    powerMonitor.on('on-battery',()=>setPower(true));
    powerMonitor.on('on-ac',()=>setPower(false));
    powerMonitor.on('suspend',()=>setSleeping(true));
    powerMonitor.on('lock-screen',()=>setSleeping(true));
    powerMonitor.on('resume',()=>{setPower(powerMonitor.isOnBatteryPower());setSleeping(false);});
    powerMonitor.on('unlock-screen',()=>setSleeping(false));
    setInterval(broadcast,1000).unref();
    setInterval(startAmbient,1000).unref();
    setInterval(maybeCrossGlance,3600).unref();
    setInterval(pollPointer,40).unref();
    if(process.env.TOKI_NO_PANEL!=='1' && (!registry.list.length || !settings.startQuiet || process.env.TOKI_OPEN_PANEL==='1' ||
       (!settings.onboardingSeen && !hookInfo.installed && !agyInfo.installed && process.env.TOKI_TEST!=='1')))openPanel();
    if(!settings.onboardingSeen){settings.onboardingSeen=true;saveSettings();}
    broadcast(true);
  }).catch(error=>{console.error(error);app.quit();});
}
app.on('activate',()=>{
  if(!registry.list.length && app.isReady() && !quitting)return openPanel();
  if(seats.primary?.pet && !seats.primary.pet.isDestroyed() && !seats.primary.pet.isVisible())setPetVisible(true);
});
app.on('window-all-closed',()=>{});
app.on('before-quit',()=>{
  quitting=true;
  attention.clear();
  clearTimeout(crossGlanceTimer);
  clearTimeout(wakeGreetTimer);
  clearBanterTimers();
  for(const seat of activeSeats())clearSeatTimers(seat);
  for(const timer of foregroundTimers.values())clearTimeout(timer);
  foregroundTimers.clear();
  life.flush();
  saveSettings(true);bridge?.close();foregroundMonitor?.kill();
});
app.on('will-quit',()=>globalShortcut.unregisterAll());
