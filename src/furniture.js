'use strict';
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SchaleFurniture = factory();
})(globalThis, () => {
  const idPattern = /^[a-z0-9][a-z0-9-]{0,47}$/;
  const named = name => typeof name === 'string' && idPattern.test(name);
  const displays = { auto: '空闲偶遇', pinned: '常驻', off: '关闭' };
  const defaults = { display: 'auto', side: 'right', scope: 'both' };
  function sanitize(input) {
    const out = {};
    if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
    for (const [id,v] of Object.entries(input).slice(0,128)) {
      if (!named(id) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
      const entry = {};
      if (named(v.id)) entry.id = v.id;
      if (typeof v.display === 'string' && Object.hasOwn(displays,v.display)) entry.display = v.display;
      if (['left','right'].includes(v.side)) entry.side = v.side;
      if (['stage','desktop','both'].includes(v.scope)) entry.scope = v.scope;
      if (Object.keys(entry).length) out[id] = entry;
    }
    return out;
  }
  function props(pack) { return (pack?.props || []).filter(p => p.status === 'ready'); }
  function choice(pack,settings) {
    const prefs = {...defaults,...settings?.furniture?.[pack?.meta?.id]};
    const available = props(pack);
    const prop = available.find(p => p.id === prefs.id) || available[0];
    const side=settings?.furniture?.[pack?.meta?.id]?.side || prop?.side || defaults.side;
    return {...prefs,side,id:prop?.id,prop};
  }
  function isNight(){const hour=new Date().getHours();return hour>=23 || hour<6;}
  function allowed(pref,surface,state,night=isNight()) {
    if (!pref.prop || pref.display === 'off' || !['both',surface].includes(pref.scope)) return false;
    if (pref.prop.mode === 'focus') return state === 'working';
    return state === 'idle' && (pref.display === 'pinned' || pref.prop.mode !== 'night' || night);
  }
  function interactionBlock(pack,settings,pref,state,night=isNight()) {
    if(!pref.prop || pref.display==='off')return '选择空闲偶遇或常驻即可开启。';
    if(settings.paused || settings.reducedMotion)return '已暂停或减少动态效果。';
    const strategy=settings.formStrategy;
    if(pack?.forms?.some(f=>f.large && (f.slot===strategy || f.key===strategy)))
      return '大型形态会收起家具，请切换到日常形态。';
    if(pref.prop.mode==='focus')return state==='working'?'':'等待工作开始。';
    if(state!=='idle')return '任务结束并回到待机后可互动。';
    return pref.prop.mode==='night' && pref.display==='auto' && !night?'夜间自动出现。':'';
  }
  function validate(list) {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > 32) return ['props must be an array of at most 32 entries'];
    const errors = [], ids = new Set();
    for (const p of list) {
      if (!named(p?.id) || ids.has(p.id) || typeof p.label !== 'string' || !p.label.trim() || p.label.length>48 ||
          !['idle-long','night','focus'].includes(p.mode) || !['reserved','ready',undefined].includes(p.status)) {
        errors.push('each prop needs a unique id, label, valid mode and status');
        continue;
      }
      ids.add(p.id);
      if(p.side!==undefined && !['left','right'].includes(p.side)) errors.push(p.id+' invalid side');
      if (p.status !== 'ready') continue;
      const builtin = ['piano','tea-cart'].includes(p.builtin);
      const file = typeof p.file === 'string' && /^(?:[\w-]+\/)*[\w -]+\.glb$/.test(p.file);
      if (!(builtin && p.file == null || file && p.builtin == null)) errors.push(p.id+' requires one built-in or local GLB');
      if (p.propClip != null && !file) errors.push(p.id+' propClip requires a local GLB');
      for (const key of ['propClip','characterClip']) {
        if (p[key] != null && (typeof p[key] !== 'string' || !p[key].trim() || p[key].length > 160)) errors.push(p.id+' invalid '+key);
      }
      if (p.scale !== undefined && (!Number.isFinite(p.scale) || p.scale < .1 || p.scale > 3)) errors.push(p.id+' invalid scale');
      if (p.anchorOffset !== undefined && (!Array.isArray(p.anchorOffset) || p.anchorOffset.length !== 3 ||
          p.anchorOffset.some(x=>!Number.isFinite(x) || Math.abs(x)>3))) errors.push(p.id+' invalid anchorOffset');
    }
    return errors;
  }
  return {displays, sanitize, props, choice, allowed, interactionBlock, validate};
});
