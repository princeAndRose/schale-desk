'use strict';
const nodeFs = require('node:fs');
const path = require('node:path');
const { ID_RE, localDateKey } = require('./characters.cjs');

const RARE_DAILY_CAP = 2;
const RARE_MIN_GAP_MS = 18 * 60 * 1000;
const MAX_STORED_DAYS = 365;
const PERIODS = Object.freeze(['morning', 'day', 'afternoon', 'evening', 'night']);

function timePeriod(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const h = d.getHours();
  if (h >= 6 && h < 12) return 'morning';
  if (h >= 12 && h < 14) return 'day';
  if (h >= 14 && h < 18) return 'afternoon';
  if (h >= 18 && h < 23) return 'evening';
  return 'night';
}

function idlePhase(idleSec, period = 'day') {
  if (!Number.isFinite(idleSec) || idleSec < 0) return 'fresh';
  const napThreshold = (period === 'afternoon' || period === 'night') ? 540 : 720;
  if (idleSec >= napThreshold) return 'napping';
  if (idleSec >= 180) return 'relaxed';
  return 'fresh';
}

function bondTier(stats = {}) {
  const days = Math.max(0, Math.floor(Number(stats.days) || (Array.isArray(stats.daysMet) ? stats.daysMet.length : 0)));
  const pats = Math.max(0, Math.floor(Number(stats.pats) || 0));
  const rubs = Math.max(0, Math.floor(Number(stats.rubs) || 0));
  const tasks = Math.max(0, Math.floor(Number(stats.tasks) || 0));
  const score = days * 3 + pats + rubs * 2 + tasks;
  const tier = (score >= 50 || days >= 7) ? 3 : ((score >= 15 || days >= 3) ? 2 : 1);
  const label = tier === 3 ? '默契' : (tier === 2 ? '熟络' : '初见');
  return { tier, label, score, days };
}

function emptyCharacterEntry() {
  return { pats: 0, rubs: 0, tasks: 0, lastGreetDate: '', rareDate: '', rareCount: 0, lastRareAt: 0 };
}

function sanitizeData(raw) {
  const clean = { version: 1, firstMetDate: '', totalDays: 0, daysMet: [], characters: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  if (typeof raw.firstMetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.firstMetDate)) {
    clean.firstMetDate = raw.firstMetDate;
  }
  if (Array.isArray(raw.daysMet)) {
    const uniq = [];
    const seen = new Set();
    for (const d of raw.daysMet) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !seen.has(d)) {
        seen.add(d);
        uniq.push(d);
      }
    }
    clean.daysMet = uniq.slice(-MAX_STORED_DAYS);
  }
  const rawTotal = Number.isFinite(raw.totalDays) ? Math.floor(raw.totalDays) : 0;
  clean.totalDays = Math.max(rawTotal, clean.daysMet.length);
  if (raw.characters && typeof raw.characters === 'object' && !Array.isArray(raw.characters)) {
    for (const [id, entry] of Object.entries(raw.characters)) {
      if (!ID_RE.test(id) || !entry || typeof entry !== 'object') continue;
      clean.characters[id] = {
        pats: Math.max(0, Math.floor(Number(entry.pats) || 0)),
        rubs: Math.max(0, Math.floor(Number(entry.rubs) || 0)),
        tasks: Math.max(0, Math.floor(Number(entry.tasks) || 0)),
        lastGreetDate: typeof entry.lastGreetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.lastGreetDate) ? entry.lastGreetDate : '',
        rareDate: typeof entry.rareDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.rareDate) ? entry.rareDate : '',
        rareCount: Math.max(0, Math.min(10, Math.floor(Number(entry.rareCount) || 0))),
        lastRareAt: Number.isFinite(entry.lastRareAt) ? Math.max(0, Math.floor(entry.lastRareAt)) : 0,
      };
    }
  }
  return clean;
}

class LifeStore {
  constructor(filePath, { now = () => Date.now(), fs = nodeFs } = {}) {
    this.filePath = filePath || null;
    this.now = now;
    this.fs = fs;
    this.saveTimer = null;
    this.dirty = false;
    this.data = this._load();
  }

  _load() {
    if (!this.filePath) return sanitizeData(null);
    try {
      const raw = JSON.parse(this.fs.readFileSync(this.filePath, 'utf8'));
      return sanitizeData(raw);
    } catch {
      return sanitizeData(null);
    }
  }

  _entry(charId) {
    if (!ID_RE.test(charId || '')) return null;
    if (!this.data.characters[charId]) this.data.characters[charId] = emptyCharacterEntry();
    return this.data.characters[charId];
  }

  recordDay(date = new Date()) {
    const key = typeof date === 'string' ? date : localDateKey(date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    let changed = false;
    if (!this.data.firstMetDate) {
      this.data.firstMetDate = key;
      changed = true;
    }
    if (!this.data.daysMet.includes(key)) {
      this.data.daysMet.push(key);
      if (this.data.daysMet.length > MAX_STORED_DAYS) {
        this.data.daysMet = this.data.daysMet.slice(-MAX_STORED_DAYS);
      }
      this.data.totalDays = Math.max(this.data.totalDays + 1, this.data.daysMet.length);
      changed = true;
    }
    if (changed) this.scheduleSave();
    return changed;
  }

  recordInteraction(charId, kind, date = new Date()) {
    const entry = this._entry(charId);
    if (!entry) return this.summary(charId, date);
    this.recordDay(date);
    if (kind === 'pat') entry.pats++;
    else if (kind === 'rub') entry.rubs++;
    else if (kind === 'task') entry.tasks++;
    else return this.summary(charId, date);
    this.scheduleSave();
    return this.summary(charId, date);
  }

  canGreetMorning(charId, date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    if (timePeriod(d) !== 'morning') return false;
    const entry = this._entry(charId);
    if (!entry) return false;
    return entry.lastGreetDate !== localDateKey(d);
  }

  markMorningGreeted(charId, date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    const entry = this._entry(charId);
    if (!entry) return;
    this.recordDay(d);
    entry.lastGreetDate = localDateKey(d);
    this.scheduleSave();
  }

  canTriggerRare(charId, date = new Date()) {
    const entry = this._entry(charId);
    if (!entry) return false;
    const key = typeof date === 'string' ? date : localDateKey(date);
    if (entry.rareDate !== key) return true;
    if (entry.rareCount >= RARE_DAILY_CAP) return false;
    return this.now() - (entry.lastRareAt || 0) >= RARE_MIN_GAP_MS;
  }

  markRareTriggered(charId, date = new Date()) {
    const entry = this._entry(charId);
    if (!entry) return;
    const key = typeof date === 'string' ? date : localDateKey(date);
    this.recordDay(date);
    if (entry.rareDate !== key) {
      entry.rareDate = key;
      entry.rareCount = 1;
    } else {
      entry.rareCount++;
    }
    entry.lastRareAt = this.now();
    this.scheduleSave();
  }

  summary(charId, date = new Date()) {
    const entry = ID_RE.test(charId || '') ? (this.data.characters[charId] || emptyCharacterEntry()) : emptyCharacterEntry();
    const key = typeof date === 'string' ? date : localDateKey(date);
    const days = Math.max(1, this.data.totalDays, this.data.daysMet.length);
    const tierInfo = bondTier({ days, pats: entry.pats, rubs: entry.rubs, tasks: entry.tasks });
    return {
      firstMetDate: this.data.firstMetDate || key,
      daysMet: days,
      tier: tierInfo.tier,
      label: tierInfo.label,
      score: tierInfo.score,
      pats: entry.pats,
      rubs: entry.rubs,
      tasks: entry.tasks,
      rareToday: entry.rareDate === key ? entry.rareCount : 0,
      rareCap: RARE_DAILY_CAP,
    };
  }

  scheduleSave() {
    this.dirty = true;
    if (!this.filePath) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 400);
    if (typeof this.saveTimer.unref === 'function') this.saveTimer.unref();
  }

  flush() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.filePath || !this.dirty) return;
    this.dirty = false;
    try {
      this.fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      this.fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      this.fs.renameSync(tmp, this.filePath);
    } catch {}
  }
}

function pickActivity(pack, formKey, { settings = {}, period = 'day', rare = false, rng = Math.random, lastId = '', forceId = '' } = {}) {
  const dailyKey = pack?.forms?.find(f => f.slot === 'daily')?.key || pack?.forms?.[0]?.key || 'daily';
  const formMotions = pack?.motions?.[formKey] || pack?.motions?.[dailyKey] || {};
  const fallbackMotions = pack?.motions?.[dailyKey] || {};

  if (forceId) {
    const all = [
      ...(formMotions.activities || []),
      ...(formMotions.rareActivities || []),
      ...(formMotions !== fallbackMotions ? (fallbackMotions.activities || []) : []),
      ...(formMotions !== fallbackMotions ? (fallbackMotions.rareActivities || []) : []),
    ];
    return all.find(a => a && a.id === forceId && Array.isArray(a.clips) && a.clips.length) || null;
  }

  const source = rare
    ? (Array.isArray(formMotions.rareActivities) ? formMotions.rareActivities : (fallbackMotions.rareActivities || []))
    : (Array.isArray(formMotions.activities) ? formMotions.activities : (fallbackMotions.activities || []));
  if (!Array.isArray(source) || !source.length) return null;

  const eligible = source.filter(item => {
    if (!item || typeof item !== 'object' || !Array.isArray(item.clips) || !item.clips.length) return false;
    if (item.requiresSetting && !settings[item.requiresSetting]) return false;
    if (Array.isArray(item.periods) && item.periods.length && !item.periods.includes(period)) return false;
    return true;
  });
  if (!eligible.length) return null;

  const pool = eligible.length > 1 && lastId ? eligible.filter(item => item.id !== lastId) : eligible;
  const weighted = [];
  for (const item of pool) {
    const matchesPeriod = Array.isArray(item.periods) && item.periods.includes(period);
    weighted.push(item);
    if (matchesPeriod) weighted.push(item);
  }
  return weighted[Math.floor(rng() * weighted.length) % weighted.length] || null;
}

function pickWanderTarget(bounds, area, peerBounds = null, scale = 1, rng = Math.random) {
  if (!bounds || !area) return null;
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const minX = area.x;
  const maxX = area.x + area.width - bounds.width;
  if (maxX - minX < 40) return null;
  const dist = Math.round((120 + rng() * 120) * s);
  const firstDir = rng() < 0.5 ? -1 : 1;
  const pad = Math.round(16 * s);
  const verticallyOverlaps = peerBounds
    ? (bounds.y < peerBounds.y + peerBounds.height - 20 && bounds.y + bounds.height > peerBounds.y + 20)
    : false;

  const clampAvoidPeer = candidateX => {
    let x = Math.round(Math.max(minX, Math.min(maxX, candidateX)));
    if (verticallyOverlaps && peerBounds) {
      const peerLeft = peerBounds.x - pad;
      const peerRight = peerBounds.x + peerBounds.width + pad;
      const overlaps = x < peerRight && x + bounds.width > peerLeft;
      if (overlaps) {
        if (candidateX < bounds.x) x = Math.max(minX, Math.min(maxX, Math.round(peerRight)));
        else x = Math.max(minX, Math.min(maxX, Math.round(peerLeft - bounds.width)));
        if (x < peerRight && x + bounds.width > peerLeft) return null;
      }
    }
    return x;
  };

  for (const dir of [firstDir, -firstDir]) {
    const x = clampAvoidPeer(bounds.x + dir * dist);
    if (x === null) continue;
    const travel = Math.abs(x - bounds.x);
    if (travel < 36) continue;
    const duration = Math.round(Math.max(3600, Math.min(7200, travel * 30)));
    return { x, direction: Math.sign(x - bounds.x), duration };
  }
  return null;
}

module.exports = {
  PERIODS,
  RARE_DAILY_CAP,
  RARE_MIN_GAP_MS,
  timePeriod,
  idlePhase,
  bondTier,
  LifeStore,
  pickActivity,
  pickWanderTarget,
};
