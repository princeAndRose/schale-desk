'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { releaseInfo, checkPublicFiles } = require('../scripts/release-macos.cjs');

test('release version and ZIP name come from the pushed tag', () => {
  assert.deepEqual(releaseInfo('v3.5.12'), {
    version: '3.5.12',
    archive: 'SCHALE-Desk-v3.5.12-macOS-arm64.zip',
  });
  assert.equal(releaseInfo('v3.5.12-rc.1').version, '3.5.12-rc.1');
  for (const tag of [undefined, '', 'main', 'v1.2', 'v01.2.3', 'v1.2.3+build', 'v1.2.3/other', 'v1.2.3; echo', 'v1.2.3\n']) {
    assert.throws(() => releaseInfo(tag), /Expected/);
  }
});

test('public bundle requires built-in student packs and rejects private reports and settings', () => {
  const packs = ['toki', 'hina-dress', 'ako', 'ako-dress', 'hikari', 'mika', 'mika-swimsuit',
    'saori', 'saori-dress', 'reisa', 'rio', 'hiyori', 'rio-battle', 'toki-battle',
    'hasumi-sportswear', 'reisa-magical', 'suzumi-magical'];
  const files = [
    'LICENSE', 'package.json', 'THIRD_PARTY.md', 'scripts/hook-relay.py',
    'assets/foreground-monitor', 'assets/tray.png', 'src/main.cjs', 'src/panel.html', 'src/pet.html',
    'src/glb.cjs', 'src/students.cjs', 'src/furniture.js', 'src/furniture-view.js',
    'src/welcome.html', 'src/welcome.js', 'src/welcome.css', 'characters/character.schema.json', 'characters/reisa-magical/models/reisa-magical-special.glb',
    ...packs.flatMap(id => [
      `characters/${id}/character.json`,
      `characters/${id}/dialogue.json`,
      `characters/${id}/assets/avatar.png`,
      `characters/${id}/models/${id}.glb`,
    ]),
    'characters/toki/models/toki-cafe.glb',
    'node_modules/babylonjs/babylon.js', 'node_modules/babylonjs-loaders/babylonjs.loaders.js',
  ];
  checkPublicFiles(files);
  for (const model of ['reisa-magical','reisa-magical-special']) {
    assert.throws(() => checkPublicFiles(files.filter(f => !f.endsWith('/'+model+'.glb'))), /Missing/);
  }
  assert.throws(() => checkPublicFiles(files.filter(file => file !== 'src/welcome.js')), /Missing/);
  assert.throws(() => checkPublicFiles(files.filter(file => file !== 'characters/mika/models/mika.glb')), /Missing model GLB/);
  for (const file of [
    'characters/extra/character.json', 'assets/manifest.json', 'src/settings.json',
    'life.json', 'hooks.json', '.env', 'tests/package-audit.json', 'private/before.bundle',
  ]) {
    assert.throws(() => checkPublicFiles([...files, file]), /Unexpected/);
  }
});
