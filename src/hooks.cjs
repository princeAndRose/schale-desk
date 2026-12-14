'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const EVENTS = ['SessionStart','SessionEnd','UserPromptSubmit','PreToolUse','PostToolUse',
  'PermissionRequest','Stop','Interrupt','PreCompact','PostCompact'];
const quote = text => `'${text.replaceAll("'", "'\\''")}'`;
function locations(home = os.homedir(), dataDir) {
  return {file: path.join(process.env.CODEX_HOME || path.join(home,'.codex'),'hooks.json'),
    relay: path.join(dataDir,'hook-relay.py')};
}
function owned(handler) { return typeof handler?.command === 'string' &&
  (handler.command.includes('/SCHALE Desk/hook-relay.py') || handler.command.includes('/Toki Companion/hook-relay.py')) &&
  handler.command.endsWith(' codex'); }
function validateHooks(config) {
  const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
  const invalid=()=>{throw new Error('hooks.json 格式无效，未修改；根节点和 hooks 必须是对象，事件必须包含 hooks 数组');};
  if(!object(config))invalid();
  if(config.hooks===undefined)return;
  if(!object(config.hooks))invalid();
  for(const groups of Object.values(config.hooks)) {
    if(!Array.isArray(groups))invalid();
    for(const group of groups) {
      if(!object(group) || !Array.isArray(group.hooks) || !group.hooks.every(object))invalid();
    }
  }
}
function mergeHooks(existing, command, remove = false) {
  validateHooks(existing);
  const result = structuredClone(existing);
  result.hooks ||= {};
  for (const event of EVENTS) {
    const groups = (result.hooks[event] || []).map(group => ({...group,
      hooks: (group.hooks || []).filter(h => !(owned(h) || h.command === command))
    })).filter(group => group.hooks.length);
    if (!remove) groups.push({hooks:[{type:'command', command, timeout:1,
      ...(event === 'SessionEnd' ? {} : {async:true})}]});
    if (groups.length) result.hooks[event] = groups; else delete result.hooks[event];
  }
  return result;
}
function hookStatus(dataDir) {
  const {file,relay} = locations(undefined, dataDir);
  try {
    const config = JSON.parse(fs.readFileSync(file,'utf8'));
    const command = `/usr/bin/python3 ${quote(relay)} codex`;
    const installed = EVENTS.every(event => config.hooks?.[event]?.some(group => group.hooks?.some(h => h.command === command)));
    return {installed, file};
  } catch {return {installed:false, file};}
}
function installHooks(dataDir, sourceRelay, remove = false) {
  const {file,relay} = locations(undefined, dataDir);
  const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
  validateHooks(existing);
  fs.mkdirSync(dataDir,{recursive:true});
  if (!remove && (!fs.existsSync(relay) || !fs.readFileSync(sourceRelay).equals(fs.readFileSync(relay))))fs.copyFileSync(sourceRelay, relay);
  const command = `/usr/bin/python3 ${quote(relay)} codex`;
  const result = mergeHooks(existing, command, remove);
  if(JSON.stringify(result)===JSON.stringify(existing))return hookStatus(dataDir);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.toki-backup-${Date.now()}`);
  const temp = `${file}.toki-${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(result,null,2)+'\n',{mode:0o600});
  fs.renameSync(temp,file);
  return hookStatus(dataDir);
}
module.exports = {EVENTS, mergeHooks, installHooks, hookStatus};
