'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { SessionStore, normalizeEvent, validSettings } = require('../src/state.cjs');
const { stackBounds, speechBounds, agentForBundle } = require('../src/desktop.cjs');

test('capsuleState retains unread completion and error until read or agent focused', () => {
  let now = 1000;
  const store = new SessionStore(() => now);
  store.accept(normalizeEvent({ session_id: 'c1', hook_event_name: 'UserPromptSubmit', turn_id: 't1' }, 'codex'));
  assert.equal(store.snapshot().sessions[0].capsuleState, 'working');

  now += 2000;
  store.accept(normalizeEvent({ session_id: 'c1', hook_event_name: 'Stop', turn_id: 't1' }, 'codex'));
  assert.equal(store.snapshot().sessions[0].capsuleState, 'completed');

  // After the 14s celebration cooldown, pet animation returns to idle while unread capsule remains visible.
  now += 15000;
  const afterCooldown = store.snapshot();
  assert.equal(afterCooldown.state, 'idle');
  assert.equal(afterCooldown.sessions[0].capsuleState, 'completed');

  // Focusing the agent clears handled completion before cutoff without clearing working sessions.
  store.accept(normalizeEvent({ session_id: 'c2', hook_event_name: 'UserPromptSubmit', turn_id: 't2' }, 'codex'));
  assert.equal(store.markAgentRead('codex', now), true);
  const byId = new Map(store.snapshot().sessions.map(s => [s.sessionId, s]));
  assert.equal(byId.get('c1').capsuleState, null);
  assert.equal(byId.get('c2').capsuleState, 'working');

  // Error stays shown until clicked/read, then disappears and clears pet error state.
  store.accept(normalizeEvent({ session_id: 'c2', hook_event_name: 'PostToolUseFailure', turn_id: 't2' }, 'codex'));
  assert.equal(store.snapshot().state, 'error');
  assert.equal(store.snapshot().sessions[0].capsuleState, 'error');
  assert.equal(store.markRead('codex', 'c2'), true);
  assert.equal(store.snapshot().state, 'idle');
  assert.equal(store.snapshot().sessions.find(s => s.sessionId === 'c2').capsuleState, null);
});

test('interrupt hides capsule immediately and doubleClickAgent setting is bounded', () => {
  const store = new SessionStore();
  store.accept(normalizeEvent({ session_id: 'c1', hook_event_name: 'UserPromptSubmit', turn_id: 't1' }, 'codex'));
  store.accept(normalizeEvent({ session_id: 'c1', hook_event_name: 'Interrupt', turn_id: 't1' }, 'codex'));
  assert.equal(store.snapshot().sessions[0].capsuleState, null);
  assert.deepEqual(validSettings({ doubleClickAgent: 'antigravity' }), { doubleClickAgent: 'antigravity' });
  assert.deepEqual(validSettings({ doubleClickAgent: 'invalid' }), {});
});

test('stackBounds and speechBounds flip cleanly near display edges', () => {
  const area = { x: 0, y: 25, width: 1440, height: 875 };
  const topLeftPet = { x: 180, y: 40, width: 285, height: 338 };
  const s1 = stackBounds(topLeftPet, area, 278, 80);
  assert.equal(s1.side, 'bottom');
  assert.equal(s1.y, 40 + Math.round(338 * 0.85));
  assert.ok(s1.dockShift >= 40 && s1.dockShift <= 55);
  assert.equal(s1.height, 80 + s1.dockShift);

  const bottomPet = { x: 180, y: 550, width: 285, height: 338 };
  const s2 = stackBounds(bottomPet, area, 278, 120);
  assert.equal(s2.side, 'top');
  assert.equal(s2.dockShift, 0);
  assert.equal(s2.height, 120);

  const spRight = speechBounds(topLeftPet, area, 210, 98);
  assert.equal(spRight.side, 'right');

  const rightEdgePet = { x: 1130, y: 120, width: 285, height: 338 };
  const spLeft = speechBounds(rightEdgePet, area, 210, 98);
  assert.equal(spLeft.side, 'left');

  assert.equal(agentForBundle('com.openai.codex'), 'codex');
  assert.equal(agentForBundle('com.openai.chat'), 'codex');
  assert.equal(agentForBundle('com.google.antigravity'), 'antigravity');
  assert.equal(agentForBundle('com.apple.Safari'), null);
});
