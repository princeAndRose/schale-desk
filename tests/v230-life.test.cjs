'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  RARE_DAILY_CAP,
  RARE_MIN_GAP_MS,
  timePeriod,
  idlePhase,
  bondTier,
  LifeStore,
  pickActivity,
  pickWanderTarget,
} = require('../src/life.cjs');
const { loadCharacterRegistry, validateCharacterPack } = require('../src/characters.cjs');
const { notificationAllowed } = require('../src/desktop.cjs');
const Choreography = require('../src/choreography.js');

const ROOT = require('./pack-fixture.cjs');

test('timePeriod classifies all hours into five periods', () => {
  const at = h => new Date(2026, 11, 14, h, 30, 0);
  assert.equal(timePeriod(at(7)), 'morning');
  assert.equal(timePeriod(at(11)), 'morning');
  assert.equal(timePeriod(at(12)), 'day');
  assert.equal(timePeriod(at(15)), 'afternoon');
  assert.equal(timePeriod(at(20)), 'evening');
  assert.equal(timePeriod(at(23)), 'night');
  assert.equal(timePeriod(at(2)), 'night');
});

test('idlePhase enters nap earlier in afternoon and night than morning/day', () => {
  assert.equal(idlePhase(60, 'day'), 'fresh');
  assert.equal(idlePhase(200, 'day'), 'relaxed');
  assert.equal(idlePhase(600, 'day'), 'relaxed');
  assert.equal(idlePhase(720, 'day'), 'napping');
  assert.equal(idlePhase(540, 'afternoon'), 'napping');
  assert.equal(idlePhase(540, 'night'), 'napping');
  assert.equal(idlePhase(539, 'afternoon'), 'relaxed');
});

test('bondTier transitions cleanly across tiers 1, 2, and 3', () => {
  assert.equal(bondTier({ days: 1, pats: 0, rubs: 0, tasks: 0 }).tier, 1);
  assert.equal(bondTier({ days: 1, pats: 0, rubs: 0, tasks: 0 }).label, '初见');
  assert.equal(bondTier({ days: 3, pats: 0, rubs: 0, tasks: 0 }).tier, 2);
  assert.equal(bondTier({ days: 1, pats: 12, rubs: 0, tasks: 0 }).tier, 2);
  assert.equal(bondTier({ days: 1, pats: 12, rubs: 0, tasks: 0 }).label, '熟络');
  assert.equal(bondTier({ days: 7, pats: 0, rubs: 0, tasks: 0 }).tier, 3);
  assert.equal(bondTier({ days: 2, pats: 10, rubs: 10, tasks: 14 }).tier, 3);
  assert.equal(bondTier({ days: 2, pats: 10, rubs: 10, tasks: 14 }).label, '默契');
});

test('LifeStore persists counts, enforces daily rare cap & gap, and resets across days', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'schale-life-'));
  const file = path.join(tmp, 'life.json');
  let clock = 1_700_000_000_000;
  try {
    const day1 = new Date(2026, 11, 14, 9, 0, 0);
    const day2 = new Date(2026, 11, 15, 9, 0, 0);
    const store = new LifeStore(file, { now: () => clock });
    store.recordDay(day1);
    assert.equal(store.canGreetMorning('toki', day1), true);
    store.markMorningGreeted('toki', day1);
    assert.equal(store.canGreetMorning('toki', day1), false);
    assert.equal(store.canGreetMorning('toki', day2), true);

    assert.equal(store.canTriggerRare('toki', day1), true);
    store.markRareTriggered('toki', day1);
    assert.equal(store.canTriggerRare('toki', day1), false, 'min gap blocks immediate repeat');
    clock += RARE_MIN_GAP_MS;
    assert.equal(store.canTriggerRare('toki', day1), true);
    store.markRareTriggered('toki', day1);
    clock += RARE_MIN_GAP_MS * 2;
    assert.equal(store.canTriggerRare('toki', day1), false, 'daily cap of 2 stops 3rd rare trigger');
    assert.equal(store.summary('toki', day1).rareToday, RARE_DAILY_CAP);
    assert.equal(store.canTriggerRare('toki', day2), true, 'new day resets rare allowance');

    store.recordInteraction('toki', 'pat', day1);
    store.recordInteraction('toki', 'rub', day1);
    store.recordInteraction('toki', 'task', day1);
    store.flush();

    const reloaded = new LifeStore(file, { now: () => clock });
    const summary = reloaded.summary('toki', day1);
    assert.equal(summary.pats, 1);
    assert.equal(summary.rubs, 1);
    assert.equal(summary.tasks, 1);
    assert.equal(summary.daysMet, 1);
    assert.equal(summary.rareToday, 2);

    // Corrupt file recovers gracefully
    fs.writeFileSync(file, '{not-valid-json');
    const recovered = new LifeStore(file, { now: () => clock });
    assert.equal(recovered.summary('toki', day1).pats, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('pickActivity respects requiresSetting, periods, and avoids immediate repeats', () => {
  const reg = loadCharacterRegistry(ROOT, null);
  const toki = reg.get('toki');
  const hina = reg.get('hina-dress');

  // Toki rare activity respects mechaEasterEggs
  for (let i = 0; i < 12; i++) {
    const act = pickActivity(toki, 'daily', { settings: { mechaEasterEggs: false }, period: 'day', rare: true, rng: () => i / 12 });
    assert.notEqual(act?.id, 'abi-eshuh-peek');
  }
  const peek = pickActivity(toki, 'daily', { settings: { mechaEasterEggs: true }, period: 'day', rare: true, forceId: 'abi-eshuh-peek' });
  assert.equal(peek?.id, 'abi-eshuh-peek');
  assert.deepEqual(peek?.clips, ['Exs01', 'Normal_Idle02', 'FormRelease']);

  // Dress Hina night-aria only eligible in evening/night
  for (let i = 0; i < 10; i++) {
    const act = pickActivity(hina, 'daily', { settings: {}, period: 'morning', rare: true, rng: () => i / 10 });
    assert.equal(act?.id, 'solo-rehearsal');
  }
  const nightAct = pickActivity(hina, 'daily', { settings: {}, period: 'night', rare: true, lastId: 'solo-rehearsal', rng: () => 0 });
  assert.equal(nightAct?.id, 'night-aria');

  // Avoids repeating lastId when alternatives exist
  const first = pickActivity(hina, 'daily', { settings: {}, period: 'evening', rare: false, lastId: 'sheet-music-hum', rng: () => 0 });
  assert.notEqual(first?.id, 'sheet-music-hum');
});

test('pickWanderTarget stays inside workArea and avoids overlapping peer seat', () => {
  const area = { x: 0, y: 0, width: 1440, height: 900 };
  const seat = { x: 700, y: 400, width: 380, height: 450 };
  const peerRight = { x: 1096, y: 400, width: 380, height: 450 };
  // rng = 0.6 prefers right (+1), which is blocked by peerRight -> should walk left instead!
  const target = pickWanderTarget(seat, area, peerRight, 1, () => 0.6);
  assert.ok(target, 'should find a valid wander target');
  assert.equal(target.direction, -1);
  assert.ok(target.x >= area.x && target.x + seat.width <= area.x + area.width);
  assert.ok(target.x + seat.width <= peerRight.x - 16, 'must not overlap peer');
  assert.ok(target.duration >= 3600 && target.duration <= 7200);
});

test('Choreography mixes bondWarm at higher tiers and falls back for minimal custom packs', () => {
  const reg = loadCharacterRegistry(ROOT, null);
  const hina = reg.get('hina-dress');
  const adapter = Choreography.forCharacter(hina);
  const warmLine = adapter.line('touch', () => 0.05, { bondTier: 3 });
  assert.ok(hina.dialogue.bondWarm.includes(warmLine), 'tier 3 low rng should mix bondWarm line');

  // Minimal pack without v2.3 optional dialogue pools falls back to DEFAULT_LINES instead of working
  const minimal = Choreography.forCharacter({
    ...hina,
    dialogue: {
      touch: ['a', 'b'], cheek: ['a', 'b'], halo: ['a', 'b'], weapon: ['a', 'b'],
      rapid: ['a', 'b'], working: ['WORK1', 'WORK2'], transform: ['a', 'b'],
      compact: ['a', 'b'], waiting: ['a', 'b'], completed: ['a', 'b'],
      error: ['a', 'b'], night: ['a', 'b'],
    },
  });
  const morningFallback = minimal.line('morning', () => 0);
  assert.ok(Choreography.DEFAULT_LINES.morning.includes(morningFallback));
  assert.notEqual(morningFallback, 'WORK1');
});

test('built-in packs validate v2.3 activities and contain zero trailing periods in dialogue', () => {
  const reg = loadCharacterRegistry(ROOT, null);
  assert.equal(reg.errors.length, 0, `registry errors: ${reg.errors.join('; ')}`);
  const requiredNewPools = ['morning', 'welcomeBack', 'nap', 'activity', 'rare', 'battery', 'banterSend', 'banterReply', 'bondWarm', 'shy'];
  for (const id of ['toki', 'hina-dress']) {
    const packDir = path.join(ROOT, 'characters', id);
    const manifest = JSON.parse(fs.readFileSync(path.join(packDir, 'character.json'), 'utf8'));
    const dialogue = JSON.parse(fs.readFileSync(path.join(packDir, 'dialogue.json'), 'utf8'));
    const check = validateCharacterPack(manifest, { packDir, dialogue });
    assert.equal(check.ok, true, `${id} validation failed: ${check.errors.join('; ')}`);
    for (const pool of requiredNewPools) {
      assert.ok(Array.isArray(dialogue[pool]) && dialogue[pool].length >= 4, `${id} missing pool ${pool}`);
    }
    for (const [pool, lines] of Object.entries(dialogue)) {
      for (const line of lines) {
        assert.equal(line.trim().endsWith('。'), false, `${id}.${pool} has trailing period: ${line}`);
      }
    }
  }
});

test('notificationAllowed permits idle companion bubbles when no Agent session is active unless quiet/muted', () => {
  assert.equal(notificationAllowed({ bubble: true, notificationMode: 'background' }, null, ''), true);
  assert.equal(notificationAllowed({ bubble: true, notificationMode: 'background' }, null, 'com.apple.Safari'), true);
  assert.equal(notificationAllowed({ bubble: true, notificationMode: 'quiet' }, null, ''), false);
  assert.equal(notificationAllowed({ bubble: false, notificationMode: 'background' }, null, ''), false);
});
