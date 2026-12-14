'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { SessionStore, normalizeEvent, validSettings } = require('../src/state.cjs');
const C = require('../src/choreography.js');
const { cutinBounds } = require('../src/desktop.cjs');

test('hadError tracks failures per turn and resets on new turn; exCutin is validated', () => {
  let now = 1000;
  const store = new SessionStore(() => now);
  store.accept(normalizeEvent({ session_id: 's1', hook_event_name: 'UserPromptSubmit', turn_id: 't1' }, 'codex'));
  assert.equal(store.snapshot().sessions[0].hadError, false);
  now += 2000;
  store.accept(normalizeEvent({ session_id: 's1', state: 'working', eventKind: 'tool_error', turn_id: 't1' }, 'antigravity'));
  store.accept(normalizeEvent({ session_id: 's1', state: 'working', eventKind: 'tool_error', turn_id: 't1' }, 'codex'));
  assert.equal(store.snapshot().sessions.find(s => s.agent === 'codex').hadError, true);
  now += 2000;
  store.accept(normalizeEvent({ session_id: 's1', hook_event_name: 'Stop', turn_id: 't1' }, 'codex'));
  assert.equal(store.snapshot().sessions.find(s => s.agent === 'codex').hadError, true);
  now += 1000;
  store.accept(normalizeEvent({ session_id: 's1', hook_event_name: 'UserPromptSubmit', turn_id: 't2' }, 'codex'));
  assert.equal(store.snapshot().sessions.find(s => s.agent === 'codex').hadError, false);
  assert.deepEqual(validSettings({ exCutin: false }), { exCutin: false });
  assert.deepEqual(validSettings({ exCutin: 'yes' }), {});
});

test('completionPlan separates light, standard, and comeback heavy celebrations', () => {
  const light = C.completionPlan({ startedAt: 1000, elapsedMs: 3200, toolCount: 1, hadError: false }, 'maid');
  assert.equal(light.tier, 'light');
  assert.equal(light.sticker, 'note');
  assert.equal(light.lineKind, null);

  const direct = C.completionPlan({ startedAt: null, elapsedMs: 0, toolCount: 0 }, 'maid');
  assert.equal(direct.tier, 'standard');
  assert.deepEqual(direct.clips, ['Victory_Start', 'Victory_End']);

  const comeback = C.completionPlan({ startedAt: 1000, elapsedMs: 4500, toolCount: 1, hadError: true }, 'maid');
  assert.equal(comeback.tier, 'heavy');
  assert.equal(comeback.lineKind, 'comeback');
  assert.equal(comeback.sticker, 'sparkle');

  assert.equal(C.moveEnd('maid'), 'Move_End_Normal01');
  assert.equal(C.moveEnd('mecha'), 'Move_End_Normal02');
  assert.equal(C.moveEnd('daily'), null);
  assert.deepEqual(C.combo('maid'), ['Normal_Attack_Start01', 'Normal_Attack_Ing01', 'Normal_Attack_Delay01', 'Normal_Attack_End01']);
  assert.ok(C.blendDuration('Cafe_Idle', 'Vital_Panic01', 'reactive') < C.blendDuration('Public01', 'Cafe_Idle', 'idle'));
  assert.equal(C.exCutinMeta('Exs01').code, 'EX SKILL');
});

test('cutinBounds clamps neatly within display work area', () => {
  const area = { x: 0, y: 25, width: 1440, height: 875 };
  const left = cutinBounds({ x: 10, y: 80, width: 285, height: 338 }, area, 500, 106);
  assert.equal(left.x, 10);
  const right = cutinBounds({ x: 1140, y: 80, width: 285, height: 338 }, area, 500, 106);
  assert.equal(right.x + right.width, 1430);
});
