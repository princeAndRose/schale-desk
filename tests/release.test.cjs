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

test('public bundle requires the onboarding flow and rejects private assets, reports and settings', () => {
  const files = [
    'LICENSE', 'package.json', 'THIRD_PARTY.md', 'scripts/hook-relay.py',
    'assets/foreground-monitor', 'assets/tray.png', 'src/main.cjs', 'src/panel.html', 'src/pet.html',
    'src/welcome.html', 'src/welcome.js', 'src/welcome.css', 'characters/character.schema.json',
    'characters/toki/character.json', 'characters/hina-dress/dialogue.json',
    'node_modules/babylonjs/babylon.js', 'node_modules/babylonjs-loaders/babylonjs.loaders.js',
  ];
  checkPublicFiles(files);
  assert.throws(() => checkPublicFiles(files.filter(file => file !== 'src/welcome.js')), /Missing/);
  for (const file of [
    'characters/toki/models/toki.glb', 'characters/hina-dress/assets/avatar.png',
    'characters/extra/character.json', 'assets/manifest.json', 'src/settings.json',
    'hooks.json', '.env', 'tests/package-audit.json', 'private/before.bundle',
  ]) {
    assert.throws(() => checkPublicFiles([...files, file]), /Unexpected/);
  }
});
