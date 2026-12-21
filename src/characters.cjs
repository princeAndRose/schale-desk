'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {LIMITS:BEHAVIOR_LIMITS}=require('./rhythm.js');
const Furniture=require('./furniture.js');
const {readGlb}=require('./glb.cjs');

const ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const KEY_RE = /^[a-z0-9_-]{1,24}$/;
const ALLOWED_SVG_TAGS = new Set(['circle', 'ellipse', 'rect', 'polygon', 'path', 'line']);
const ALLOWED_SVG_ATTRS = new Set(['cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'd', 'points', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'transform']);
const MIME_TYPES = Object.freeze({
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
});
const REQUIRED_DIALOGUE_KEYS = ['touch', 'cheek', 'halo', 'weapon', 'rapid', 'working', 'transform', 'compact', 'waiting', 'completed', 'error', 'night'];
const STRATEGY_SLOTS = new Set(['smart', 'daily', 'combat', 'special']);

function normalizeStrategy(value) {
  if (value === 'maid') return 'combat';
  if (value === 'mecha') return 'special';
  return STRATEGY_SLOTS.has(value) ? value : 'smart';
}

function resolveInside(baseDir, relPath) {
  if (typeof relPath !== 'string' || !relPath || relPath.startsWith('/') || relPath.startsWith('\\') || relPath.includes('\0')) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolved = path.resolve(resolvedBase, relPath);
  if (resolved !== resolvedBase && !resolved.startsWith(resolvedBase + path.sep)) return null;
  return resolved;
}

function isRgbTuple(value) {
  return Array.isArray(value) && value.length === 3 && value.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 2);
}

function validRegex(pattern) {
  if (typeof pattern !== 'string' || pattern.length > 240) return false;
  try { new RegExp(pattern); return true; } catch { return false; }
}

function sanitizeHaloShapes(shapes) {
  if (!Array.isArray(shapes)) return [];
  const clean = [];
  for (const item of shapes.slice(0, 24)) {
    if (!item || !ALLOWED_SVG_TAGS.has(item.tag) || !item.attrs || typeof item.attrs !== 'object') continue;
    const attrs = {};
    for (const [k, v] of Object.entries(item.attrs)) {
      if (!ALLOWED_SVG_ATTRS.has(k)) continue;
      if (typeof v !== 'string' && typeof v !== 'number') continue;
      const text = String(v);
      if (/url\s*\(|javascript:/i.test(text)) continue;
      attrs[k] = text.slice(0, 240);
    }
    clean.push({ tag: item.tag, attrs });
  }
  return clean;
}

function validateDialogue(dialogue) {
  const errors = [];
  if (!dialogue || typeof dialogue !== 'object' || Array.isArray(dialogue)) {
    return ['dialogue.json must be a plain object'];
  }
  for (const key of REQUIRED_DIALOGUE_KEYS) {
    const pool = dialogue[key];
    if (!Array.isArray(pool) || pool.length < 2 || !pool.every(x => typeof x === 'string' && x.trim().length > 0)) {
      errors.push(`dialogue.${key} must contain at least 2 non-empty strings`);
    }
  }
  return errors;
}

function validateCharacterPack(manifest, { packDir = null, dialogue = null } = {}) {
  const errors = [];
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(manifest)) return { ok: false, errors: ['character.json root must be an object'] };
  if (manifest.schemaVersion !== 1) errors.push('schemaVersion must be 1');

  const meta = manifest.meta;
  if (!isObj(meta)) errors.push('meta is required');
  else {
    if (!ID_RE.test(meta.id || '')) errors.push('meta.id must match /^[a-z0-9][a-z0-9-]{0,47}$/');
    for (const field of ['name', 'displayName', 'nativeName', 'code', 'badge', 'school', 'club']) {
      if (typeof meta[field] !== 'string' || !meta[field].trim()) errors.push(`meta.${field} is required`);
    }
    if (!['cloud', 'soft', 'sharp'].includes(meta.bubbleStyle)) errors.push('meta.bubbleStyle must be cloud, soft, or sharp');
  }

  const theme = manifest.theme;
  if (!isObj(theme)) errors.push('theme is required');
  else {
    if (!['sky', 'spotlight', 'pastel', 'beach', 'track', 'tactical', 'magical'].includes(theme.stagePreset)) errors.push('theme.stagePreset must be sky, spotlight, pastel, beach, track, tactical, or magical');
    for (const field of ['accent', 'accentBright', 'accentDeep', 'cta', 'ctaInk', 'secondary', 'haloColor']) {
      if (!HEX_RE.test(theme[field] || '')) errors.push(`theme.${field} must be a 6-digit hex color`);
    }
    if (typeof theme.watermarkText !== 'string' || !theme.watermarkText.trim()) errors.push('theme.watermarkText is required');
  }

  const toon = manifest.toon;
  if (!isObj(toon)) errors.push('toon is required');
  else {
    for (const field of ['shadowTint', 'rimColor', 'haloLift', 'haloGlowInner', 'haloGlowOuter', 'haloPulseColor']) {
      if (toon[field] !== undefined && !isRgbTuple(toon[field])) errors.push(`toon.${field} must be a 3-number RGB tuple`);
    }
    if (toon.outlineColor !== undefined && !HEX_RE.test(toon.outlineColor)) errors.push('toon.outlineColor must be a 6-digit hex color');
  }

  const modelKeys = new Set();
  if (!Array.isArray(manifest.models) || !manifest.models.length) errors.push('models must be a non-empty array');
  else {
    for (const model of manifest.models) {
      if (!isObj(model) || !KEY_RE.test(model.key || '')) { errors.push('each model needs a valid key'); continue; }
      if (modelKeys.has(model.key)) errors.push(`duplicate model key: ${model.key}`);
      modelKeys.add(model.key);
      if (typeof model.file !== 'string' || !model.file.endsWith('.glb')) errors.push(`model ${model.key}.file must reference a .glb`);
      else if (packDir) {
        const file = resolveInside(packDir, model.file);
        if (!file || !fs.existsSync(file)) errors.push(`model ${model.key} file missing: ${model.file}`);
      }
      if (typeof model.headBone !== 'string' || !model.headBone) errors.push(`model ${model.key}.headBone is required`);
      if (!Array.isArray(model.footBones) || !model.footBones.length) errors.push(`model ${model.key}.footBones must be non-empty`);
      for (const pat of ['bodyMeshPattern', 'topMeshPattern', 'outlineExcludePattern']) {
        if (model[pat] !== undefined && !validRegex(model[pat])) errors.push(`model ${model.key}.${pat} is not a valid regex`);
      }
      if (model.scaleSwitches !== undefined) {
        if (!Array.isArray(model.scaleSwitches)) errors.push(`model ${model.key}.scaleSwitches must be an array`);
        else for (const sw of model.scaleSwitches) {
          if (!isObj(sw) || typeof sw.mesh !== 'string' || typeof sw.node !== 'string') {
            errors.push(`model ${model.key}.scaleSwitches entries require mesh and node`);
          }
        }
      }
    }
  }

  const formKeys = new Set();
  if (!Array.isArray(manifest.forms) || !manifest.forms.length) errors.push('forms must be a non-empty array');
  else {
    for (const form of manifest.forms) {
      if (!isObj(form) || !KEY_RE.test(form.key || '')) { errors.push('each form needs a valid key'); continue; }
      if (!['daily', 'combat', 'special'].includes(form.slot)) errors.push(`form ${form.key}.slot must be daily, combat, or special`);
      if (!modelKeys.has(form.model)) errors.push(`form ${form.key} references unknown model: ${form.model}`);
      formKeys.add(form.key);
    }
  }

  if (isObj(manifest.formRules)) {
    for (const pat of ['auxiliaryPattern', 'gazeBlockedPattern', 'humanOutlierPattern', 'largeOutlierPattern']) {
      if (manifest.formRules[pat] !== undefined && !validRegex(manifest.formRules[pat])) {
        errors.push(`formRules.${pat} is not a valid regex`);
      }
    }
    if (manifest.formRules.matchers !== undefined && !Array.isArray(manifest.formRules.matchers)) {
      errors.push('formRules.matchers must be an array');
    }
    for (const m of Array.isArray(manifest.formRules.matchers) ? manifest.formRules.matchers : []) {
      if (!validRegex(m?.pattern) || !formKeys.has(m?.form)) errors.push(`invalid formRules matcher for form ${m?.form}`);
    }
  } else {
    errors.push('formRules is required');
  }

  if (!isObj(manifest.motions)) errors.push('motions is required');
  else {
    const validPeriods = new Set(['morning', 'day', 'afternoon', 'evening', 'night']);
    const validateActivityList = (list, label) => {
      if (list === undefined) return;
      if (!Array.isArray(list)) { errors.push(`${label} must be an array`); return; }
      for (const act of list) {
        if (!isObj(act) || typeof act.id !== 'string' || !KEY_RE.test(act.id)) {
          errors.push(`${label} entries require a valid id`);
          continue;
        }
        if (!Array.isArray(act.clips) || !act.clips.length || !act.clips.every(c => typeof c === 'string' && c.trim())) {
          errors.push(`${label}.${act.id}.clips must be a non-empty string array`);
        }
        if (act.holdMs !== undefined && (!Number.isFinite(act.holdMs) || act.holdMs < 0 || act.holdMs > 30000)) {
          errors.push(`${label}.${act.id}.holdMs must be between 0 and 30000`);
        }
        if (act.holdClipIndex !== undefined && (!Number.isInteger(act.holdClipIndex) || act.holdClipIndex < 0)) {
          errors.push(`${label}.${act.id}.holdClipIndex must be a non-negative integer`);
        }
        if (act.periods !== undefined && (!Array.isArray(act.periods) || !act.periods.every(p => validPeriods.has(p)))) {
          errors.push(`${label}.${act.id}.periods contains an invalid time period`);
        }
        if (act.hideMeshes !== undefined && (!Array.isArray(act.hideMeshes) || !act.hideMeshes.every(m => typeof m === 'string' && m.trim()))) {
          errors.push(`${label}.${act.id}.hideMeshes must be a string array`);
        }
      }
    };
    for (const formKey of formKeys) {
      const m = manifest.motions[formKey];
      if (!isObj(m) || typeof m.idle !== 'string' || !m.idle) errors.push(`motions.${formKey}.idle is required`);
      else {
        validateActivityList(m.activities, `motions.${formKey}.activities`);
        validateActivityList(m.rareActivities, `motions.${formKey}.rareActivities`);
      }
    }
  }

  const propErrors=Furniture.validate(manifest.props);
  errors.push(...propErrors);
  if (!propErrors.length && packDir) for (const prop of Furniture.props(manifest)) {
    if (!prop.file) continue;
    const file=resolveInside(packDir,prop.file);
    try {
      if (!file || !fs.realpathSync(file).startsWith(fs.realpathSync(packDir)+path.sep)) throw new Error('invalid path');
      const doc=readGlb(file);
      if (prop.propClip && !doc.animations?.some(clip=>clip.name===prop.propClip)) throw new Error('missing clip '+prop.propClip);
    } catch (e) { errors.push('prop '+prop.id+': '+e.message); }
  }

  if (manifest.behavior !== undefined) {
    if (!isObj(manifest.behavior)) errors.push('behavior must be an object');
    else {
      for (const [key,[min,max]] of Object.entries(BEHAVIOR_LIMITS)) {
        const value=manifest.behavior[key];
        if (value !== undefined && (!Number.isFinite(value) || value<min || value>max)) errors.push(`behavior.${key} must be between ${min} and ${max}`);
      }
      if (manifest.behavior.lowKeyVictory !== undefined && typeof manifest.behavior.lowKeyVictory !== 'boolean') errors.push('behavior.lowKeyVictory must be boolean');
      if (manifest.behavior.ambientMaxMs < manifest.behavior.ambientMinMs) errors.push('behavior.ambientMaxMs must be at least ambientMinMs');
    }
  }
  if (dialogue !== null) errors.push(...validateDialogue(dialogue));
  return { ok: errors.length === 0, errors };
}

function loadPackFromDir(packDir, builtin) {
  const manifestFile = path.join(packDir, 'character.json');
  if (!fs.existsSync(manifestFile)) return null;
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); }
  catch (error) { return { error: `${packDir}: invalid character.json (${error.message})` }; }

  const dialogueRel = typeof manifest?.meta?.dialogueFile === 'string' ? manifest.meta.dialogueFile : 'dialogue.json';
  const dialogueFile = resolveInside(packDir, dialogueRel);
  if (!dialogueFile || !fs.existsSync(dialogueFile)) {
    return { error: `${packDir}: missing dialogue file (${dialogueRel})` };
  }
  let dialogue;
  try { dialogue = JSON.parse(fs.readFileSync(dialogueFile, 'utf8')); }
  catch (error) { return { error: `${packDir}: invalid ${dialogueRel} (${error.message})` }; }

  const check = validateCharacterPack(manifest, { packDir, dialogue });
  if (!check.ok) return { error: `${packDir}: ${check.errors.join('; ')}` };

  const id = manifest.meta.id;
  const avatarRel = typeof manifest.meta.avatar === 'string' ? manifest.meta.avatar : 'assets/avatar.png';
  const avatarFile = resolveInside(packDir, avatarRel);
  const hasAvatar = !!(avatarFile && fs.existsSync(avatarFile));
  const pack = {
    ...manifest,
    builtin,
    theme: {
      ...manifest.theme,
      haloShapes: sanitizeHaloShapes(manifest.theme.haloShapes),
    },
    models: manifest.models.map(model => {
      const normalized = model.file.replaceAll('\\', '/');
      const slash = normalized.lastIndexOf('/');
      const dirPart = slash >= 0 ? normalized.slice(0, slash + 1) : '';
      const fileName = slash >= 0 ? normalized.slice(slash + 1) : normalized;
      return { ...model, rootUrl: `toki-char://${id}/${dirPart}`, fileName };
    }),
    avatarUrl: hasAvatar ? `toki-char://${id}/${avatarRel.replaceAll('\\', '/')}` : null,
    dialogue,
  };
  return { id, dir: packDir, pack };
}

function summarizePack(pack) {
  return {
    id: pack.meta.id,
    name: pack.meta.name,
    variant: pack.meta.variant || '',
    displayName: pack.meta.displayName,
    nativeName: pack.meta.nativeName,
    code: pack.meta.code,
    badge: pack.meta.badge,
    school: pack.meta.school,
    club: pack.meta.club,
    bubbleStyle: pack.meta.bubbleStyle,
    builtin: !!pack.builtin,
    avatarUrl: pack.avatarUrl || null,
    theme: pack.theme,
    forms: pack.forms.map(f => ({ key: f.key, slot: f.slot, label: f.label, strategyLabel: f.strategyLabel })),
    propCount: Furniture.props(pack).length,
  };
}

function loadCharacterRegistry(rootDir, userDataDir, extraUserDirs = []) {
  const dirs = new Map();
  const packs = new Map();
  const errors = [];
  const seen = new Set();
  const roots = [[path.join(rootDir, 'characters'), true]];
  for (const dir of [userDataDir, ...(extraUserDirs || [])]) {
    if (!dir) continue;
    const candidate = path.join(dir, 'characters');
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    roots.push([candidate, false]);
  }
  for (const [base, builtin] of roots) {
    if (!fs.existsSync(base)) continue;
    let entries = [];
    try { entries = fs.readdirSync(base, { withFileTypes: true }); }
    catch (error) { errors.push(`${base}: ${error.message}`); continue; }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      // The source distribution ships these templates without the optional model directories.
      // Partially installed models and all user packs still go through normal validation.
      if (builtin && ['toki', 'hina-dress'].includes(entry.name) &&
          !fs.existsSync(path.join(base, entry.name, 'models'))) continue;
      let loaded;
      try { loaded = loadPackFromDir(path.join(base, entry.name), builtin); }
      catch (error) {
        errors.push(`${path.join(base, entry.name)}: ${error.message}`);
        continue;
      }
      if (!loaded) continue;
      if (loaded.error) { errors.push(loaded.error); continue; }
      // Upgrade v2 example slots in memory. Never rewrite existing user packs.
      const oldSlots=loaded.pack.props || [];
      if (!builtin && ((loaded.id==='toki' && !oldSlots.length) ||
          (loaded.id==='hina-dress' && oldSlots.length===1 && oldSlots[0].id==='grand-piano' && oldSlots[0].status==='reserved'))) {
        const example=path.join(rootDir,'characters',loaded.id,'character.json');
        if(fs.existsSync(example)) {
          try {
            const defaults=JSON.parse(fs.readFileSync(example,'utf8')).props;
            if(!Furniture.validate(defaults).length)loaded.pack.props=defaults?.filter(p=>p.builtin) || [];
          } catch { /* Missing or invalid example data never disables the user pack. */ }
        }
      }
      // Upgrade legacy user-dir stage presets to the themed series in memory without rewriting user files.
      const LEGACY_STAGE_UPGRADES = {
        'mika-swimsuit': ['sky', 'beach'],
        'ako': ['spotlight', 'sky'],
        'hasumi-sportswear': ['sky', 'track'],
        'rio': ['spotlight', 'tactical'],
        'rio-battle': ['spotlight', 'tactical'],
        'saori': ['spotlight', 'tactical'],
        'toki-battle': ['sky', 'tactical'],
        'reisa-magical': ['pastel', 'magical'],
        'suzumi-magical': ['spotlight', 'magical'],
      };
      const legacyUpgrade = !builtin ? LEGACY_STAGE_UPGRADES[loaded.id] : null;
      if (legacyUpgrade && loaded.pack.theme?.stagePreset === legacyUpgrade[0]) {
        let targetPreset = packs.get(loaded.id)?.theme?.stagePreset;
        if (!targetPreset) {
          const example = path.join(rootDir, 'characters', loaded.id, 'character.json');
          if (fs.existsSync(example)) {
            try { targetPreset = JSON.parse(fs.readFileSync(example, 'utf8')).theme?.stagePreset; }
            catch { /* Never disable user pack on unreadable template. */ }
          }
        }
        if (targetPreset === legacyUpgrade[1]) loaded.pack.theme = { ...loaded.pack.theme, stagePreset: targetPreset };
      }
      dirs.set(loaded.id, loaded.dir);
      packs.set(loaded.id, loaded.pack);
    }
  }
  const order = id => (id === 'toki' ? 0 : id === 'hina-dress' ? 1 : 2);
  const list = [...packs.values()].sort((a, b) => order(a.meta.id) - order(b.meta.id) || a.meta.id.localeCompare(b.meta.id));
  return {
    list,
    summaries: list.map(summarizePack),
    get: id => packs.get(id) || packs.get('toki') || list[0] || null,
    has: id => packs.has(id),
    resolveAsset(id, relPath) {
      const base = dirs.get(id);
      if (!base) return null;
      let decoded;
      try { decoded = decodeURIComponent(relPath); } catch { return null; }
      const file = resolveInside(base, decoded.replace(/^\/+/, ''));
      if (!file) return null;
      const ext = path.extname(file).toLowerCase();
      if (!MIME_TYPES[ext]) return null;
      if (!fs.existsSync(file)) return null;
      // Reject symlinks escaping the character pack directory.
      try {
        const realBase = fs.realpathSync(base);
        const realFile = fs.realpathSync(file);
        if (!realFile.startsWith(realBase + path.sep)) return null;
      } catch { return null; }
      return { file, mime: MIME_TYPES[ext] };
    },
    errors,
  };
}

function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function pickDailyCharacter(availableIds, dutyPool = [], date = new Date()) {
  const pool = dutyPool.filter(id => availableIds.includes(id));
  const candidates = pool.length ? pool : availableIds;
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];
  const key = typeof date === 'string' ? date : localDateKey(date);
  // Convert the local calendar date to a day number, independent of DST.
  // A date-string hash could repeat or skip a turn at a month boundary.
  const day = Date.parse(key + 'T00:00:00Z') / 86400000;
  if (!Number.isInteger(day)) return candidates[0];
  return candidates[((day % candidates.length) + candidates.length) % candidates.length];
}

function resolveDuty(available,settings,date=localDateKey()) {
  const rotating=settings.dutyMode==='rotate';
  const scheduled=rotating?pickDailyCharacter(available,settings.dutyPool,date):null;
  const today=settings.dutyOverride;
  const override=rotating && today?.date===date && available.includes(today.id)?today.id:null;
  const fixed=available.includes(settings.activeCharacter)?settings.activeCharacter:available[0];
  const primary=override || scheduled || fixed || 'toki';
  const secondary=available.includes(settings.secondaryCharacter)?settings.secondaryCharacter:
    available.find(id=>id!==primary) || primary;
  return {primary,secondary,scheduled,substituted:!!override && override!==scheduled};
}

// Both the roster and the native menu select a primary through this path.
// A daily substitution never overwrites the fixed seat or the rotation pool.
function dutyPatch(available,settings,patch,date=localDateKey()) {
  const next={...patch};
  const mode=next.dutyMode || settings.dutyMode;
  // Only a validated selection may set the date. The UI can request a reset.
  if(next.dutyOverride)delete next.dutyOverride;
  if(next.dutyPool || mode!=='rotate' || (settings.dutyOverride && settings.dutyOverride.date!==date)) {
    next.dutyOverride=null;
  }
  if(mode==='rotate' && next.activeCharacter) {
    const id=next.activeCharacter;
    delete next.activeCharacter;
    if(available.includes(id)) {
      const scheduled=pickDailyCharacter(available,next.dutyPool || settings.dutyPool,date);
      next.dutyOverride=id===scheduled?null:{id,date};
    }
  }
  return next;
}

module.exports = {
  ID_RE,
  MIME_TYPES,
  REQUIRED_DIALOGUE_KEYS,
  normalizeStrategy,
  resolveInside,
  sanitizeHaloShapes,
  validateCharacterPack,
  loadCharacterRegistry,
  summarizePack,
  pickDailyCharacter,
  resolveDuty,
  dutyPatch,
  localDateKey,
};
