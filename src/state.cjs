'use strict';
const Furniture=require('./furniture.js');

const STATES = new Set(['idle', 'working', 'waiting', 'completed', 'error', 'closed']);
const KINDS = new Set(['turn_start', 'tool_start', 'tool_end', 'tool_error', 'compact', 'waiting', 'completed', 'error', 'idle']);
const CATEGORIES = new Set(['command', 'edit', 'read', 'search', 'agent', 'ask', 'other']);
const RICH_FIELDS = ['project', 'titleHint', 'title', 'toolName', 'activity', 'model'];
const HOOK_STATES = {
  SessionStart:'idle', SessionEnd:'closed', UserPromptSubmit:'working',
  PreToolUse:'working', PostToolUse:'working', PreModelRequest:'working',
  PreCompact:'working', PostCompact:'working', PermissionRequest:'waiting',
  Stop:'completed', Interrupt:'idle', PostToolUseFailure:'error',
};
const DEFAULTS = Object.freeze({
  scale:1, yaw:0, fps:30, autonomous:true, reducedMotion:false, stage:false,
  bubble:true, alwaysOnTop:true, paused:false, startQuiet:true,
  hideInFullscreen:true, batterySaver:true, residentForm:'daily',
  randomVariants:false, mechaEasterEggs:false, facing:'center',
  formStrategy:'smart', preset:'bright', theme:'system', strictPrivacy:false,
  gaze:true, contactShadow:true, exCutin:true, notificationMode:'background', trayPinned:false,
  doubleClickAgent:'auto', favorites:[], onboardingSeen:false,
  activeCharacter:'toki', dutyMode:'single', dutyPool:[], dutyOverride:null,
  furniture:{},
  secondaryCharacter:'hina-dress', primaryAgent:'all', secondaryAgent:'antigravity',
});

function cleanString(value, max=160) {
  return typeof value === 'string'
    ? value.replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0,max)
    : '';
}
function stripRich(event) {
  const copy = {...event};
  for (const key of RICH_FIELDS) delete copy[key];
  return copy;
}
function toolCategory(name) {
  const text = (name || '').toLowerCase();
  if (/ask|question|permission|user_input/.test(text)) return 'ask';
  if (/bash|command|terminal|stdin|test/.test(text)) return 'command';
  if (/patch|write|edit|replace|create_file/.test(text)) return 'edit';
  if (/search|find|browse|web/.test(text)) return 'search';
  if (/read|view|list|open|glob/.test(text)) return 'read';
  if (/agent|collaboration|task/.test(text)) return 'agent';
  return 'other';
}
const ACTIVITIES = {command:'运行命令', edit:'修改文件', read:'查阅代码', search:'检索资料', agent:'协作执行', ask:'等待回复', other:'处理任务'};
function normalizeEvent(input, source='generic', strict=false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const hook = cleanString(input.hook || input.hook_event_name,64);
  let state = STATES.has(input.state) ? input.state : HOOK_STATES[hook];
  if (hook === 'Notification' && input.notification_type === 'permission_prompt') state = 'waiting';
  if (!state) return null;
  const sessionId = cleanString(input.session_id || input.sessionId);
  if (!sessionId) return null;
  const event = {agent:cleanString(source,32) || 'generic',sessionId,
    turnId:cleanString(input.turn_id || input.turnId),hook,state};
  const inferred = {UserPromptSubmit:'turn_start',PreToolUse:'tool_start',PostToolUse:'tool_end',
    PreCompact:'compact',PermissionRequest:'waiting',Stop:'completed',Interrupt:'idle',SessionStart:'idle'};
  event.eventKind = KINDS.has(input.eventKind) ? input.eventKind : inferred[hook] || (KINDS.has(state) ? state : 'idle');
  event.toolCategory = CATEGORIES.has(input.toolCategory) ? input.toolCategory : toolCategory(input.toolName);
  for (const [key,max] of Object.entries({project:48,titleHint:60,toolName:48,activity:60,model:48,toolCallId:160})) {
    const value = cleanString(input[key],max);
    if (value) event[key] = value;
  }
  if (Number.isInteger(input.invocationNum) && input.invocationNum >= 0) event.invocationNum = input.invocationNum;
  if (input.fullyIdle === false) event.fullyIdle = false;
  if (input.demo === true) event.demo = true;
  if (!event.activity && ['tool_start','tool_end'].includes(event.eventKind)) event.activity = ACTIVITIES[event.toolCategory];
  if (event.eventKind === 'compact') event.activity = '整理上下文';
  if (event.eventKind === 'tool_error') event.activity = '工具执行失败';
  return strict ? stripRich(event) : event;
}

class SessionStore {
  constructor(clock=Date.now) {
    this.clock=clock;
    this.sessions=new Map();
    this.turns=new Map();
    this.lastEvent=null;
    this.serial=0;
  }
  clear(agent,sessionId) {
    if (typeof agent !== 'string' || typeof sessionId !== 'string') return false;
    const key=`${agent}:${sessionId}`;
    this.turns.delete(key);
    return this.sessions.delete(key);
  }
  clearCompleted() {
    for (const [key,s] of this.sessions) if (['idle','completed'].includes(s.state)) {
      this.sessions.delete(key); this.turns.delete(key);
    }
  }
  redact() {
    for (const [key,s] of this.sessions) this.sessions.set(key,stripRich(s));
  }
  accept(event) {
    const now=this.clock();
    const key=`${event.agent}:${event.sessionId}`;
    const previous=this.sessions.get(key);
    const history=this.turns.get(key) || {current:'',superseded:[]};
    if (event.turnId && history.superseded.includes(event.turnId)) return false;
    if (event.hook === 'SessionStart' && previous?.state === 'working') return false;
    if (event.turnId && event.turnId !== history.current) {
      if (history.current) history.superseded.push(history.current);
      history.superseded=history.superseded.slice(-32);
      history.current=event.turnId;
      this.turns.set(key,history);
      if (this.turns.size>128) this.turns.delete(this.turns.keys().next().value);
    }
    const newTurn = event.eventKind === 'turn_start' &&
      (!event.turnId || event.turnId !== previous?.turnId || previous?.startedAt == null || !['working','waiting'].includes(previous?.state));
    const terminal = ['idle','completed','error','closed'].includes(event.state);
    const active = ['working','waiting'].includes(event.state);
    const outcome = event.state === 'completed' || event.state === 'error' ? event.state : null;
    const startedAt = newTurn ? now : previous?.startedAt ?? null;
    let toolCount = newTurn ? 0 : previous?.toolCount || 0;
    const ids = newTurn ? [] : [...(previous?.countedTools || [])];
    const counts = event.agent === 'antigravity' ? ['tool_end','tool_error'].includes(event.eventKind) : event.eventKind === 'tool_start';
    if (counts && (!event.toolCallId || !ids.includes(event.toolCallId))) {
      toolCount++;
      if (event.toolCallId) ids.push(event.toolCallId);
    }
    const revision=++this.serial;
    if (event.state === 'closed') this.sessions.delete(key);
    else {
      const merged={...previous,...event,turnId:event.turnId || (newTurn ? `local-${revision}` : previous?.turnId) || '',
        startedAt,toolCount,countedTools:ids.slice(-64),updatedAt:now,eventRevision:revision,
        finishedAt:terminal ? now : null,
        outcome:outcome ?? (event.state === 'idle' || active ? null : previous?.outcome ?? null),
        unread:outcome ? true : event.state === 'idle' ? false : previous?.unread || false,
        acknowledged:event.state === 'idle' ? true : (active || outcome) ? false : !!previous?.acknowledged,
        hadError:newTurn ? false : (event.state === 'error' || event.eventKind === 'tool_error' ? true : !!previous?.hadError),
        turnActive:!terminal && (newTurn || previous?.turnActive || false)};
      if (newTurn) {merged.unread=false;merged.acknowledged=false;merged.outcome=null;if(event.fullyIdle!==false)delete merged.fullyIdle;}
      if (event.state === 'completed' && !event.activity) merged.activity='已完成';
      else if (event.state === 'error' && !event.activity) merged.activity='执行失败';
      else if (event.state === 'waiting' && !event.activity) merged.activity='等待确认';
      else if (newTurn && !event.activity) merged.activity='思考中';
      this.sessions.set(key,merged);
    }
    this.lastEvent={agent:event.agent,hook:event.hook || event.state,at:now,revision,demo:!!event.demo};
    if (this.sessions.size>128) {
      const oldest=[...this.sessions.entries()].sort((a,b)=>a[1].updatedAt-b[1].updatedAt)[0];
      this.sessions.delete(oldest[0]);
    }
    return true;
  }
  markRead(agent,sessionId) {
    const session=this.sessions.get(`${agent}:${sessionId}`);
    if (!session) return false;
    if (!session.unread && session.acknowledged) return false;
    session.unread=false;
    session.acknowledged=true;
    return true;
  }
  markAgentRead(agent,beforeAt=Infinity) {
    let changed=false;
    for (const session of this.sessions.values()) {
      if (session.agent !== agent || session.demo) continue;
      if (!['completed','error','idle'].includes(session.state)) continue;
      if ((session.finishedAt ?? session.updatedAt) > beforeAt) continue;
      if (session.unread || !session.acknowledged) {
        session.unread=false;
        session.acknowledged=true;
        changed=true;
      }
    }
    return changed;
  }
  snapshot() {
    const now=this.clock();
    const sessions=[...this.sessions.values()].map(s=>{
      const stale=now-s.updatedAt>20*60*1000;
      const acknowledged=!!s.acknowledged;
      const state=stale || (s.state==='completed' && (now-s.updatedAt>14000 || acknowledged)) || (s.state==='error' && acknowledged) ? 'idle' : s.state;
      const capsuleState=stale || acknowledged
        ? null
        : ['waiting','working','error','completed'].includes(state)
          ? state
          : (s.unread && (s.outcome==='completed' || s.outcome==='error') ? s.outcome : null);
      const elapsedMs=s.startedAt == null ? 0 : Math.max(0,(s.finishedAt ?? now)-s.startedAt);
      const {countedTools,...publicSession}=s;
      return {...publicSession,state,capsuleState,stale,elapsedMs,
        heavy:!stale && s.turnActive && s.startedAt != null && (elapsedMs>=25000 || s.toolCount>=4)};
    });
    const priority={waiting:5,error:4,working:3,completed:2,idle:1};
    sessions.sort((a,b)=>priority[b.state]-priority[a.state] || b.updatedAt-a.updatedAt);
    return {state:sessions[0]?.state || 'idle',agent:sessions[0]?.agent || null,sessions,lastEvent:this.lastEvent};
  }
}

function validSettings(patch) {
  const result={};
  if (patch?.furniture) result.furniture=Furniture.sanitize(patch.furniture);
  for (const key of ['autonomous','reducedMotion','stage','bubble','alwaysOnTop','paused',
    'startQuiet','hideInFullscreen','batterySaver','randomVariants','mechaEasterEggs',
    'strictPrivacy','gaze','contactShadow','exCutin','trayPinned','onboardingSeen']) {
    if (typeof patch?.[key] === 'boolean') result[key]=patch[key];
  }
  if (Number.isFinite(patch?.scale)) result.scale=Math.max(.65,Math.min(1.8,patch.scale));
  if (Number.isFinite(patch?.yaw)) result.yaw=Math.max(-180,Math.min(180,patch.yaw));
  if ([30,60].includes(patch?.fps)) result.fps=patch.fps;
  for (const [key,values] of Object.entries({
    residentForm:['daily','maid','mecha','combat','special'],facing:['manual','center','left','right'],
    formStrategy:['smart','maid','mecha','daily','combat','special'],preset:['bright','night'],
    theme:['system','light','dark'],notificationMode:['always','background','quiet'],
    doubleClickAgent:['auto','codex','antigravity'],
    dutyMode:['single','rotate','dual'],
    primaryAgent:['all','codex','antigravity'],
    secondaryAgent:['all','codex','antigravity'],
  })) if (values.includes(patch?.[key])) result[key]=patch[key];
  const charId=/^[a-z0-9][a-z0-9-]{0,47}$/;
  if (typeof patch?.activeCharacter==='string' && charId.test(patch.activeCharacter)) result.activeCharacter=patch.activeCharacter;
  if (typeof patch?.secondaryCharacter==='string' && charId.test(patch.secondaryCharacter)) result.secondaryCharacter=patch.secondaryCharacter;
  const today=patch?.dutyOverride;
  if (today===null) result.dutyOverride=null;
  else if (typeof today?.id==='string' && charId.test(today.id) &&
           typeof today.date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(today.date)) {
    result.dutyOverride={id:today.id,date:today.date};
  }
  if (Array.isArray(patch?.dutyPool)) {
    const pool=[...new Set(patch.dutyPool.filter(x=>typeof x==='string' && charId.test(x)))].slice(0,32);
    // An explicitly empty array is the all-students pool, including future imports.
    if (pool.length || !patch.dutyPool.length) result.dutyPool=pool;
  }
  if (Array.isArray(patch?.favorites)) result.favorites=[...new Set(patch.favorites.filter(x=>typeof x==='string' && /^[a-z0-9_-]{1,24}:\d{1,3}$/.test(x)))].slice(0,64);
  return result;
}
function effectiveFPS(settings,onBattery) {return settings.batterySaver && onBattery ? 15 : settings.fps;}
function facingYaw(settings,bounds,area) {
  if (settings.facing==='left') return -55;
  if (settings.facing==='right') return 55;
  if (settings.facing==='center') return bounds.x+bounds.width/2<area.x+area.width/2 ? 55 : -55;
  return settings.yaw;
}
module.exports={STATES,DEFAULTS,normalizeEvent,SessionStore,validSettings,effectiveFPS,facingYaw,cleanString,stripRich,toolCategory};
