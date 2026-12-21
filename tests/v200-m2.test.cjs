'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  normalizeStrategy,
  resolveInside,
  sanitizeHaloShapes,
  validateCharacterPack,
  loadCharacterRegistry,
  pickDailyCharacter,
} = require('../src/characters.cjs');
const C = require('../src/choreography.js');
const { validSettings } = require('../src/state.cjs');

const ROOT = require('./pack-fixture.cjs');

test('model-free templates stay out of the roster, but incomplete user packs are reported', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'schale-templates-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'characters', 'hina-dress');
  fs.mkdirSync(dir, { recursive: true });
  for (const file of ['character.json', 'dialogue.json']) {
    fs.copyFileSync(path.join(ROOT, 'characters', 'hina-dress', file), path.join(dir, file));
  }
  const empty = loadCharacterRegistry(root, null);
  assert.equal(empty.list.length, 0);
  assert.deepEqual(empty.errors, []);
  assert.equal(empty.get('toki'), null);
  const user = path.join(root, 'user');
  const pack = path.join(user, 'characters', 'hina-dress');
  fs.cpSync(dir, pack, { recursive: true });
  assert.match(loadCharacterRegistry(root, user).errors.join(' '), /file missing/);
  fs.mkdirSync(path.join(pack, 'models'));
  fs.writeFileSync(path.join(pack, 'models', 'hina-dress.glb'), '');
  const loaded = loadCharacterRegistry(root, user);
  assert.deepEqual(loaded.errors, []);
  assert.equal(loaded.get('toki').meta.id, 'hina-dress');
  fs.mkdirSync(path.join(dir, 'models'));
  assert.match(loadCharacterRegistry(root, null).errors.join(' '), /file missing/);
});

test('built-in toki and hina-dress character packs load cleanly without errors', () => {
  const reg = loadCharacterRegistry(ROOT, null);
  assert.deepEqual(reg.errors, []);
  const ids = reg.list.map(p => p.meta.id);
  assert.deepEqual(ids.slice(0, 2), ['toki', 'hina-dress']);

  const toki = reg.get('toki');
  assert.equal(toki.models.length, 2);
  assert.equal(toki.models[0].rootUrl, 'toki-char://toki/models/');

  const hina = reg.get('hina-dress');
  assert.equal(hina.models.length, 1);
  assert.equal(hina.models[0].rootUrl, 'toki-char://hina-dress/models/');
  assert.equal(hina.models[0].fileName, 'hina-dress.glb');
  assert.equal(hina.props?.[0]?.id, 'grand-piano');
  assert.equal(hina.props?.[0]?.status, 'ready');
  assert.equal(hina.props?.[0]?.builtin, 'piano');
  assert.equal(hina.props?.[0]?.file, null);

  for (const pack of [toki, hina]) {
    for (const [pool, lines] of Object.entries(pack.dialogue)) {
      assert.ok(lines.length >= 6, `${pack.meta.id}.dialogue.${pool} should have >= 6 lines`);
      for (const line of lines) {
        assert.ok(!line.trim().endsWith('。'), `${pack.meta.id}.dialogue.${pool} has trailing period: ${line}`);
      }
    }
  }
});

test('resolveInside and resolveAsset reject traversal, disallowed MIME types, and escaping symlinks', () => {
  assert.equal(resolveInside('/tmp/pack', '../secret.json'), null);
  assert.equal(resolveInside('/tmp/pack', '/etc/passwd'), null);
  assert.equal(resolveInside('/tmp/pack', 'models/\0bad.glb'), null);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'toki-char-sec-'));
  try {
    const outside = path.join(tmp, 'outside.png');
    fs.writeFileSync(outside, 'secret');
    const packDir = path.join(tmp, 'characters', 'demo');
    fs.mkdirSync(path.join(packDir, 'models'), { recursive: true });
    fs.writeFileSync(path.join(packDir, 'models', 'demo.glb'), 'glb');
    fs.writeFileSync(path.join(packDir, 'models', 'bad.html'), '<script>');
    fs.symlinkSync(outside, path.join(packDir, 'escape.png'));

    const toki = JSON.parse(fs.readFileSync(path.join(ROOT, 'characters/toki/character.json'), 'utf8'));
    const dialogue = JSON.parse(fs.readFileSync(path.join(ROOT, 'characters/toki/dialogue.json'), 'utf8'));
    const manifest = {
      ...toki,
      meta: { ...toki.meta, id: 'demo', displayName: 'Demo' },
      models: [{ ...toki.models[0], key: 'main', file: 'models/demo.glb' }],
      forms: [{ ...toki.forms[0], key: 'daily', model: 'main' }],
      formRules: { matchers: [] },
      motions: { daily: toki.motions.daily },
    };
    fs.writeFileSync(path.join(packDir, 'character.json'), JSON.stringify(manifest));
    fs.writeFileSync(path.join(packDir, 'dialogue.json'), JSON.stringify(dialogue));

    const reg = loadCharacterRegistry(tmp, null);
    assert.equal(reg.has('demo'), true);
    assert.ok(reg.resolveAsset('demo', '/models/demo.glb'));
    assert.equal(reg.resolveAsset('demo', '/../outside.png'), null);
    assert.equal(reg.resolveAsset('demo', '/%2e%2e/outside.png'), null);
    assert.equal(reg.resolveAsset('demo', '/models/bad.html'), null);
    assert.equal(reg.resolveAsset('demo', '/escape.png'), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('sanitizeHaloShapes strips disallowed SVG tags, attributes, and URL/javascript payloads', () => {
  const clean = sanitizeHaloShapes([
    { tag: 'script', attrs: { d: 'alert(1)' } },
    { tag: 'circle', attrs: { cx: 36, cy: 36, r: 20, onclick: 'evil()', fill: 'url(http://x)', stroke: 'currentColor' } },
    { tag: 'path', attrs: { d: 'M0 0L10 10', transform: 'javascript:alert(1)' } },
  ]);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].tag, 'circle');
  assert.equal(clean[0].attrs.cx, '36');
  assert.equal(clean[0].attrs.stroke, 'currentColor');
  assert.equal(clean[0].attrs.onclick, undefined);
  assert.equal(clean[0].attrs.fill, undefined);
  assert.equal(clean[1].attrs.transform, undefined);
});

test('pickDailyCharacter is deterministic per local date and honors dutyPool', () => {
  const first = pickDailyCharacter(['toki', 'hina-dress'], ['toki', 'hina-dress'], '2026-12-10');
  const second = pickDailyCharacter(['toki', 'hina-dress'], ['toki', 'hina-dress'], '2026-12-10');
  assert.equal(first, second);
  assert.ok(['toki', 'hina-dress'].includes(first));
  assert.equal(pickDailyCharacter(['toki', 'hina-dress'], ['hina-dress'], '2026-12-10'), 'hina-dress');
  assert.equal(normalizeStrategy('maid'), 'combat');
  assert.equal(normalizeStrategy('mecha'), 'special');
  assert.equal(normalizeStrategy('unknown'), 'smart');
});

test('TokiChoreography.forCharacter drives Dress Hina motions and EX cut-in metadata', () => {
  const reg = loadCharacterRegistry(ROOT, null);
  const hina = C.forCharacter(reg.get('hina-dress'));
  assert.equal(hina.idle('daily'), 'Cafe_Idle');
  assert.equal(hina.working('combat'), 'Normal_Idle');
  const cutin = hina.exCutinMeta('Exs01');
  assert.ok(cutin && cutin.title && cutin.code);
  const plan = hina.completionPlan({ hadError: true, elapsedMs: 30000, toolCount: 5 }, 'combat');
  assert.equal(plan.tier, 'heavy');
  assert.equal(plan.lineKind, 'comeback');
  assert.ok(plan.clips.length >= 1);
  assert.equal(validateCharacterPack({ schemaVersion: 2 }).ok, false);
});

test('validSettings validates M2 character, dutyMode, agent bindings, and model-agnostic favorites', () => {
  const out = validSettings({
    activeCharacter: 'hina-dress',
    secondaryCharacter: '../bad',
    dutyMode: 'dual',
    dutyPool: ['hina-dress', 'toki', 'hina-dress', 'BAD!'],
    primaryAgent: 'codex',
    secondaryAgent: 'invalid',
    formStrategy: 'combat',
    favorites: ['main:0', 'cafe:2', 'normal:12', '../bad:1', 'toolong:9999'],
  });
  assert.equal(out.activeCharacter, 'hina-dress');
  assert.equal(out.secondaryCharacter, undefined);
  assert.equal(out.dutyMode, 'dual');
  assert.deepEqual(out.dutyPool, ['hina-dress', 'toki']);
  assert.equal(out.primaryAgent, 'codex');
  assert.equal(out.secondaryAgent, undefined);
  assert.equal(out.formStrategy, 'combat');
  assert.deepEqual(out.favorites, ['main:0', 'cafe:2', 'normal:12']);
});

test('summer beach stagePreset validates cleanly and powers Swimsuit Mika', () => {
  const realRoot = path.resolve(__dirname, '..');
  const reg = loadCharacterRegistry(realRoot, null);
  assert.deepEqual(reg.errors, []);
  const summer = reg.get('mika-swimsuit');
  assert.ok(summer, 'mika-swimsuit pack should be loaded');
  assert.equal(summer.theme.stagePreset, 'beach');
  const bad = validateCharacterPack({ ...summer, theme: { ...summer.theme, stagePreset: 'volcano' } });
  assert.equal(bad.ok, false);
});

test('legacy user-dir mika-swimsuit pack (sky) upgrades to beach in memory without rewriting disk files', t => {
  const realRoot = path.resolve(__dirname, '..');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schale-mika-upgrade-'));
  t.after(() => fs.rmSync(userDir, { recursive: true, force: true }));
  const dst = path.join(userDir, 'characters', 'mika-swimsuit');
  fs.mkdirSync(path.join(dst, 'models'), { recursive: true });
  const srcChar = JSON.parse(fs.readFileSync(path.join(realRoot, 'characters', 'mika-swimsuit', 'character.json'), 'utf8'));
  const legacyChar = { ...srcChar, theme: { ...srcChar.theme, stagePreset: 'sky' } };
  fs.writeFileSync(path.join(dst, 'character.json'), JSON.stringify(legacyChar, null, 2));
  fs.copyFileSync(path.join(realRoot, 'characters', 'mika-swimsuit', 'dialogue.json'), path.join(dst, 'dialogue.json'));
  fs.writeFileSync(path.join(dst, 'models', 'mika-swimsuit.glb'), '');

  const reg = loadCharacterRegistry(realRoot, userDir);
  assert.deepEqual(reg.errors, []);
  assert.equal(reg.get('mika-swimsuit').theme.stagePreset, 'beach');
  // Disk file must remain untouched.
  const onDisk = JSON.parse(fs.readFileSync(path.join(dst, 'character.json'), 'utf8'));
  assert.equal(onDisk.theme.stagePreset, 'sky');

  // Custom non-sky user preset (e.g. pastel) is respected as-is.
  fs.writeFileSync(path.join(dst, 'character.json'), JSON.stringify({ ...srcChar, theme: { ...srcChar.theme, stagePreset: 'pastel' } }, null, 2));
  const customReg = loadCharacterRegistry(realRoot, userDir);
  assert.equal(customReg.get('mika-swimsuit').theme.stagePreset, 'pastel');
});

test('themed stage series maps track, tactical, magical cleanly and reserves spotlight for dresses', t => {
  const realRoot = path.resolve(__dirname, '..');
  const reg = loadCharacterRegistry(realRoot, null);
  assert.deepEqual(reg.errors, []);
  const byId = id => reg.get(id)?.theme?.stagePreset;

  // Spotlight is strictly Dress-exclusive across all built-in packs.
  const spotlightIds = reg.list.filter(p => p.theme.stagePreset === 'spotlight').map(p => p.meta.id).sort();
  assert.deepEqual(spotlightIds, ['ako-dress', 'hina-dress', 'saori-dress']);

  // New series assignments + uniform reclassification.
  assert.equal(byId('ako'), 'sky');
  assert.equal(byId('hasumi-sportswear'), 'track');
  assert.equal(byId('rio'), 'tactical');
  assert.equal(byId('rio-battle'), 'tactical');
  assert.equal(byId('saori'), 'tactical');
  assert.equal(byId('toki-battle'), 'tactical');
  assert.equal(byId('reisa-magical'), 'magical');
  assert.equal(byId('suzumi-magical'), 'magical');

  // Legacy user-dir ako (spotlight) upgrades to sky in memory without modifying disk.
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schale-series-upgrade-'));
  t.after(() => fs.rmSync(userDir, { recursive: true, force: true }));
  const akoDst = path.join(userDir, 'characters', 'ako');
  fs.mkdirSync(path.join(akoDst, 'models'), { recursive: true });
  const akoSrc = JSON.parse(fs.readFileSync(path.join(realRoot, 'characters', 'ako', 'character.json'), 'utf8'));
  fs.writeFileSync(path.join(akoDst, 'character.json'), JSON.stringify({ ...akoSrc, theme: { ...akoSrc.theme, stagePreset: 'spotlight' } }, null, 2));
  fs.copyFileSync(path.join(realRoot, 'characters', 'ako', 'dialogue.json'), path.join(akoDst, 'dialogue.json'));
  fs.writeFileSync(path.join(akoDst, 'models', 'ako.glb'), '');

  const upgraded = loadCharacterRegistry(realRoot, userDir);
  assert.deepEqual(upgraded.errors, []);
  assert.equal(upgraded.get('ako').theme.stagePreset, 'sky');
  assert.equal(JSON.parse(fs.readFileSync(path.join(akoDst, 'character.json'), 'utf8')).theme.stagePreset, 'spotlight');
});
