'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const semver = require('semver');
const pkg = require('../package.json');

function releaseInfo(tag) {
  // Reject normalization, paths and build metadata. Keep the same name in the
  // tag, app bundle, download and checksum, even for release candidates.
  const version = typeof tag === 'string' && semver.valid(tag.slice(1));
  if (!version || tag !== 'v' + version) throw new Error('Expected vX.Y.Z or vX.Y.Z-rc.N');
  return { version, archive: 'SCHALE-Desk-' + tag + '-macOS-arm64.zip' };
}

const BUILTIN_PACKS = ['toki', 'hina-dress', 'ako', 'ako-dress', 'hikari', 'mika', 'mika-swimsuit',
    'saori', 'saori-dress', 'reisa', 'rio', 'hiyori', 'rio-battle', 'toki-battle',
    'hasumi-sportswear', 'reisa-magical', 'suzumi-magical'];

// Independent of the packager filter. Verify what customers will actually unzip.
function checkPublicFiles(files) {
  const required = [
    'package.json', 'LICENSE', 'THIRD_PARTY.md', 'scripts/hook-relay.py',
    'src/main.cjs', 'src/welcome.html', 'src/welcome.js', 'src/welcome.css',
    'src/glb.cjs', 'src/students.cjs', 'src/furniture.js', 'src/furniture-view.js',
    'src/panel.html', 'src/pet.html', 'assets/foreground-monitor', 'assets/tray.png',
    'characters/character.schema.json', 'characters/reisa-magical/models/reisa-magical-special.glb',
    'node_modules/babylonjs/babylon.js', 'node_modules/babylonjs-loaders/babylonjs.loaders.js',
    ...BUILTIN_PACKS.flatMap(id => [
      `characters/${id}/character.json`,
      `characters/${id}/dialogue.json`,
      `characters/${id}/assets/avatar.png`,
    ]),
  ];
  for (const file of required) assert(files.includes(file), 'Missing public file: ' + file);
  for (const id of BUILTIN_PACKS) {
    assert(files.includes(`characters/${id}/models/${id}.glb`), 'Missing model GLB for built-in pack: ' + id);
  }
  const packRe = new RegExp(`^characters\\/(?:${BUILTIN_PACKS.join('|')})\\/(?:(?:character|dialogue)\\.json|assets\\/avatar\\.png|(?:models|props)\\/[\\w .()-]+\\.glb)$`);
  for (const file of files) {
    if (required.includes(file) || file === 'README.md' ||
        /^src\/[\w-]+\.(?:cjs|css|html|js)$/.test(file) ||
        /^assets\/(?:app\.icns|app-icon\.(?:png|svg))$/.test(file) ||
        packRe.test(file) ||
        /^node_modules\/babylonjs(?:-loaders)?\/(?:license\.md|LICENSE|package\.json)$/.test(file)) continue;
    throw new Error('Unexpected file in public app: ' + file);
  }
}

async function verifyApp(app, version) {
  const asar = await import('@electron/asar');
  const contents = path.join(app, 'Contents');
  const archive = path.join(contents, 'Resources', 'app.asar');
  const helper = archive + '.unpacked/assets/foreground-monitor';
  const plist = path.join(contents, 'Info.plist');
  execFileSync('/usr/bin/codesign', ['--verify', '--strict', '--deep', app]);
  for (const file of [path.join(contents, 'MacOS', pkg.productName), helper]) {
    fs.accessSync(file, fs.constants.X_OK);
    assert.equal(execFileSync('/usr/bin/lipo', ['-archs', file], { encoding: 'utf8' }).trim(), 'arm64');
  }
  const bundleVersion = execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', plist], { encoding: 'utf8' }).trim();
  assert.equal(bundleVersion, version);
  assert.equal(JSON.parse(asar.extractFile(archive, 'package.json')).version, version);
  const files = asar.listPackage(archive).map(file => file.replace(/^\//, '')).filter(file => {
    const entry = asar.statFile(archive, file, false);
    assert(!('link' in entry), 'Unexpected link in ASAR: ' + file);
    return !('files' in entry);
  });
  checkPublicFiles(files);
  const unpacked = fs.readdirSync(archive + '.unpacked', { recursive: true }).sort();
  assert.deepEqual(unpacked, ['assets', 'assets/foreground-monitor']);
}

async function buildRelease(tag) {
  const { version, archive } = releaseInfo(tag);
  assert(process.platform === 'darwin' && process.arch === 'arm64', 'Use an Apple Silicon macOS runner');
  const { packageApp } = require('./package.cjs');
  const output = path.resolve(process.env.SCHALE_RELEASE_OUT || path.join(__dirname, '..', 'dist'));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'schale-release-'));
  try {
    const [dir] = await packageApp({ outDir: path.join(temp, 'build'), version, localPacks: true });
    const app = pkg.productName + '.app';
    const zip = path.join(temp, archive);
    const extracted = path.join(temp, 'verify');
    execFileSync('/usr/bin/ditto', ['-c', '-k', '--norsrc', '--keepParent', path.join(dir, app), zip]);
    execFileSync('/usr/bin/ditto', ['-x', '-k', zip, extracted]);
    assert.deepEqual(fs.readdirSync(extracted), [app]);
    await verifyApp(path.join(extracted, app), version);
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(zip)) hash.update(chunk);
    const checksum = hash.digest('hex') + '  ' + archive + '\n';
    fs.mkdirSync(output, { recursive: true });
    fs.copyFileSync(zip, path.join(output, archive));
    fs.writeFileSync(path.join(output, archive + '.sha256'), checksum);
    console.log('Verified macOS arm64 public build:', checksum.trim());
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

module.exports = { releaseInfo, checkPublicFiles, verifyApp };
if (require.main === module) {
  if (process.argv.length > 3) throw new Error('Pass a single version tag');
  buildRelease(process.argv[2] ?? 'v' + pkg.version).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
