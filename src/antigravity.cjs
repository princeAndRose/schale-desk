'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const EVENTS = ['SessionStart', 'PreInvocation', 'PostInvocation', 'PostToolUse', 'Stop'];
const quote = text => `'${text.replaceAll("'", "'\\''")}'`;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function locations(dataDir) {
  return {
    file:path.join(process.env.TOKI_GEMINI_CONFIG || path.join(os.homedir(),'.gemini','config'),'hooks.json'),
    relay:path.join(dataDir,'hook-relay.py'),
  };
}
function mergeAntigravity(existing, command, remove=false) {
  if (!object(existing)) throw new Error('Antigravity hooks.json 根节点必须是对象，未修改原文件');
  const result = structuredClone(existing);
  if (remove) delete result['toki-companion'];
  else {
    const handler = () => ({type:'command',command,timeout:1});
    result['toki-companion'] = Object.fromEntries(EVENTS.map(event => [event,
      event === 'PostToolUse' ? [{matcher:'*',hooks:[handler()]}] : [handler()]]));
  }
  return result;
}
function antigravityStatus(dataDir) {
  const {file,relay} = locations(dataDir);
  try {
    const config = JSON.parse(fs.readFileSync(file,'utf8'));
    const expected = mergeAntigravity({},`/usr/bin/python3 ${quote(relay)} antigravity`)['toki-companion'];
    return {file,installed:JSON.stringify(config['toki-companion']) === JSON.stringify(expected)};
  } catch {return {file,installed:false};}
}
function installAntigravity(dataDir, sourceRelay, remove=false) {
  const {file,relay} = locations(dataDir);
  const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
  const result = mergeAntigravity(existing,`/usr/bin/python3 ${quote(relay)} antigravity`,remove);
  if (!remove) {
    fs.mkdirSync(dataDir,{recursive:true});
    if (!fs.existsSync(relay) || !fs.readFileSync(relay).equals(fs.readFileSync(sourceRelay))) fs.copyFileSync(sourceRelay,relay);
  }
  if (JSON.stringify(result) !== JSON.stringify(existing)) {
    fs.mkdirSync(path.dirname(file),{recursive:true});
    if (fs.existsSync(file)) fs.copyFileSync(file,`${file}.toki-backup-${Date.now()}`);
    const temp = `${file}.toki-${process.pid}.tmp`;
    fs.writeFileSync(temp,JSON.stringify(result,null,2)+'\n',{mode:0o600});
    fs.renameSync(temp,file);
  }
  return antigravityStatus(dataDir);
}
module.exports = {EVENTS,mergeAntigravity,installAntigravity,antigravityStatus};
