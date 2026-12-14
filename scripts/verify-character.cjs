#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validateCharacterPack, resolveInside } = require('../src/characters.cjs');
const { inspectGlb } = require('./inspect-character.cjs');

const ROOT = path.resolve(__dirname, '..');

function collectStrings(value, out = new Set()) {
  if (typeof value === 'string' && value.trim()) out.add(value.trim());
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) collectStrings(v, out);
  return out;
}

function collectMotionClips(motions, out = new Set()) {
  if (!motions || typeof motions !== 'object') return out;
  for (const formMotion of Object.values(motions)) {
    if (!formMotion || typeof formMotion !== 'object') continue;
    for (const [key, val] of Object.entries(formMotion)) {
      if (key === 'activities' || key === 'rareActivities') {
        if (Array.isArray(val)) {
          for (const act of val) collectStrings(act?.clips, out);
        }
      } else {
        collectStrings(val, out);
      }
    }
  }
  return out;
}

function findPlaywright(explicit) {
  const candidates = [
    explicit,
    process.env.PLAYWRIGHT_PATH,
    'playwright',
    path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'),
  ].filter(Boolean);
  for (const target of candidates) {
    try { return require(target); } catch {}
  }
  return null;
}

function findPackDir(id, userDir) {
  const candidates = [
    ...(userDir ? [path.join(userDir, id)] : []),
    path.join(ROOT, 'characters', id),
    path.join(os.homedir(), 'Library', 'Application Support', 'SCHALE Desk', 'characters', id),
    path.join(os.homedir(), 'Library', 'Application Support', 'Toki Companion', 'characters', id),
  ];
  return candidates.find(dir => fs.existsSync(path.join(dir, 'character.json'))) || null;
}

async function runRenderCheck(id, packDir, manifest, opts) {
  const pw = findPlaywright(opts.playwright);
  if (!pw) {
    throw new Error('Playwright not found. Pass --playwright <path> or set PLAYWRIGHT_PATH, or run with --static-only.');
  }
  const electronPath = require(path.join(ROOT, 'node_modules', 'electron'));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toki-verify-'));
  const sock = path.join(tmpDir, 'events.sock');
  const isBuiltin = path.resolve(packDir).startsWith(path.join(ROOT, 'characters') + path.sep);
  if (!isBuiltin) {
    const dest = path.join(tmpDir, 'characters', id);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    // Registry scanning deliberately excludes symlink directories. Keep the same
    // loading boundary in QA, using a real, isolated copy of the requested pack.
    fs.cpSync(fs.realpathSync(packDir), dest, { recursive: true, verbatimSymlinks: true });
  }
  fs.writeFileSync(path.join(tmpDir, 'settings.json'), JSON.stringify({
    activeCharacter: id,
    dutyMode: 'single',
    facing: 'manual',
    yaw: 0,
    scale: 1,
    fps: 60,
    startQuiet: true,
    onboardingSeen: true,
    exCutin: true,
  }, null, 2));

  const startMs = Date.now();
  const app = await pw._electron.launch({
    executablePath: electronPath,
    args: [ROOT],
    env: {
      ...process.env,
      TOKI_TEST: '1',
      TOKI_NO_PANEL: '1',
      TOKI_CHARACTER: id,
      TOKI_DATA_DIR: tmpDir,
      TOKI_BRIDGE_SOCKET: sock,
    },
  });
  const errors = [];
  try {
    const page = await app.firstWindow();
    page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`); });
    await page.waitForFunction(() => window.tokiDiagnostics?.ready === true, null, { timeout: 45000 });
    const loadMs = Date.now() - startMs;

    const info = await page.evaluate(() => ({
      characterId: window.tokiDiagnostics.characterId,
      catalogCount: window.tokiDiagnostics.catalog.length,
      current: window.tokiDiagnostics.current?.name,
      materials: window.tokiDiagnostics.materials,
      outlined: window.tokiDiagnostics.outlined,
      ground: window.tokiDiagnostics.ground,
      seamCount: window.tokiDiagnostics.seamClips.length,
    }));
    if (info.characterId !== id) throw new Error(`expected characterId=${id}, got ${info.characterId}`);

    // Verify no BLEND material (transparencyMode === 2) received Babylon renderOutline.
    const blendNames = new Set(info.materials.filter(m => m.transparencyMode === 2).map(m => m.name));
    const badOutlines = info.outlined.filter(o => blendNames.has(o.mat));
    if (badOutlines.length) errors.push(`BLEND materials outlined: ${badOutlines.map(o => `${o.name}(${o.mat})`).join(', ')}`);
    if (errors.length) throw new Error(errors.join('\n'));

    let avatarSaved = null;
    if (opts.writeAvatar) {
      const dailyKey = manifest.forms.find(f => f.slot === 'daily')?.key || manifest.forms[0].key;
      const avatarClip = manifest.meta?.avatarClip || manifest.motions[dailyKey]?.idle;
      const yawDeg = Number.isFinite(manifest.meta?.avatarYaw) ? manifest.meta.avatarYaw : 6;
      const fraction = Number.isFinite(manifest.meta?.avatarFraction) ? manifest.meta.avatarFraction : 0.25;
      const heightFactor = Number.isFinite(manifest.meta?.avatarHeight) ? manifest.meta.avatarHeight : 0.72;
      const yLift = Number.isFinite(manifest.meta?.avatarLift) ? manifest.meta.avatarLift : 0.16;
      const rawDataUrl = await page.evaluate(({ clip, yaw, frac, hf, lift }) => {
        return window.tokiDiagnostics.frameBust(clip, yaw, frac, hf, lift);
      }, { clip: avatarClip, yaw: yawDeg, frac: fraction, hf: heightFactor, lift: yLift });

      const resizeSquare = async sourceDataUrl => page.evaluate(src => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const probe = document.createElement('canvas');
          probe.width = img.width; probe.height = img.height;
          const pctx = probe.getContext('2d');
          pctx.drawImage(img, 0, 0);
          const data = pctx.getImageData(0, 0, img.width, img.height).data;
          let opaque = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i] > 24) opaque++;
          if (opaque < 200) { resolve({ opaque, dataUrl: null }); return; }
          const side = Math.min(img.width, img.height);
          const sx = Math.round((img.width - side) / 2);
          const sy = Math.round((img.height - side) * 0.36);
          const out = document.createElement('canvas');
          out.width = 256; out.height = 256;
          const octx = out.getContext('2d');
          octx.imageSmoothingEnabled = true;
          octx.imageSmoothingQuality = 'high';
          octx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
          resolve({ opaque, dataUrl: out.toDataURL('image/png') });
        };
        img.onerror = reject;
        img.src = src;
      }), sourceDataUrl);

      let result = await resizeSquare(rawDataUrl);
      if (!result.dataUrl) {
        const buf = await page.screenshot({ omitBackground: true });
        result = await resizeSquare(`data:image/png;base64,${buf.toString('base64')}`);
      }
      if (!result.dataUrl) throw new Error('Captured bust avatar image was blank (insufficient non-transparent pixels)');
      const outPath = resolveInside(packDir, manifest.meta?.avatar || 'assets/avatar.png');
      if (!outPath || path.extname(outPath).toLowerCase() !== '.png') throw new Error('Avatar output must be a PNG inside the character pack');
      const realBase = fs.realpathSync(packDir);
      let ancestor = outPath;
      while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
      const realAncestor = fs.realpathSync(ancestor);
      if (realAncestor !== realBase && !realAncestor.startsWith(realBase + path.sep)) throw new Error('Avatar output escapes the character pack');
      if (errors.length) throw new Error(errors.join('\n'));
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, Buffer.from(result.dataUrl.split(',')[1], 'base64'));
      avatarSaved = outPath;
      await page.evaluate(() => window.tokiDiagnostics.clearBust());
    }

    if (opts.outDir) {
      fs.mkdirSync(opts.outDir, { recursive: true });
      await page.evaluate(() => { window.tokiDiagnostics.seek(0.25); });
      const raw = await page.screenshot({ omitBackground: true });
      const composite = async (bg, file) => {
        const b64 = await page.evaluate(({ src, color }) => new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.width; c.height = img.height;
            const ctx = c.getContext('2d');
            ctx.fillStyle = color; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0);
            resolve(c.toDataURL('image/png').split(',')[1]);
          };
          img.onerror = reject;
          img.src = src;
        }), { src: `data:image/png;base64,${raw.toString('base64')}`, color: bg });
        fs.writeFileSync(path.join(opts.outDir, file), Buffer.from(b64, 'base64'));
      };
      await composite('#f2f6fb', `${id}-preview-light.png`);
      await composite('#131926', `${id}-preview-dark.png`);
      if (avatarSaved) fs.copyFileSync(avatarSaved, path.join(opts.outDir, `${id}-avatar.png`));
    }

    return { loadMs, info, avatarSaved, errors };
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const id = args.find(a => !a.startsWith('--'));
  const flagValue = flag => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : null;
  };
  const opts = {
    userDir: flagValue('--user-dir'),
    outDir: flagValue('--out-dir'),
    playwright: flagValue('--playwright'),
    writeAvatar: args.includes('--write-avatar'),
    staticOnly: args.includes('--static-only'),
  };
  if (!id) {
    console.error('Usage: node scripts/verify-character.cjs <character-id> [--write-avatar] [--out-dir dir] [--static-only]');
    process.exit(1);
  }
  const packDir = findPackDir(id, opts.userDir);
  if (!packDir) {
    console.error(`Character pack not found: ${id}`);
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(packDir, 'character.json'), 'utf8'));
  const dialogueRel = manifest?.meta?.dialogueFile || 'dialogue.json';
  const dialogueFile = resolveInside(packDir, dialogueRel);
  const dialogue = dialogueFile && fs.existsSync(dialogueFile) ? JSON.parse(fs.readFileSync(dialogueFile, 'utf8')) : null;

  const schema = validateCharacterPack(manifest, { packDir, dialogue });
  const errors = [...schema.errors];
  const warnings = [];

  const allClipNames = new Set();
  const glbBlendMaterials = [];
  for (const model of manifest.models || []) {
    const file = resolveInside(packDir, model.file);
    if (!file || !fs.existsSync(file)) continue;
    const report = inspectGlb(file);
    const modelClips = new Set(report.animations.map(a => a.name));
    for (const name of modelClips) allClipNames.add(name);
    if (model.standClip && !modelClips.has(model.standClip)) {
      errors.push(`model ${model.key}.standClip missing from GLB: ${model.standClip}`);
    }
    for (const mat of report.materials) {
      if (mat.alphaMode === 'BLEND') glbBlendMaterials.push(`${model.key}:${mat.name}`);
    }
  }

  const referenced = new Set();
  for(const p of Array.isArray(manifest.props)?manifest.props:[]) {
    if(p?.status==='ready' && p.characterClip)referenced.add(p.characterClip);
  }
  collectStrings(manifest.formRules?.stableFraming, referenced);
  collectStrings(manifest.formRules?.largeFraming, referenced);
  for (const k of Object.keys(manifest.formRules?.clipOverrides || {})) referenced.add(k);
  collectMotionClips(manifest.motions, referenced);
  for (const k of Object.keys(manifest.cinematics?.ex || {})) referenced.add(k);

  for (const clipName of referenced) {
    if (!allClipNames.has(clipName)) errors.push(`referenced clip missing from GLB(s): ${clipName}`);
  }

  if (dialogue && typeof dialogue === 'object') {
    for (const [pool, lines] of Object.entries(dialogue)) {
      if (!Array.isArray(lines)) continue;
      for (const line of lines) {
        if (typeof line === 'string' && line.trim().endsWith('。')) {
          warnings.push(`dialogue.${pool} has trailing period: "${line}"`);
        }
      }
    }
  }

  console.log(`[verify] ${id} (${packDir})`);
  console.log(`[verify] schema: ${schema.ok ? 'OK' : 'FAIL'} | clips in GLB(s): ${allClipNames.size} | referenced: ${referenced.size} | BLEND materials: ${glbBlendMaterials.join(', ') || 'none'}`);

  if (errors.length) {
    for (const e of errors) console.error(`  ERROR: ${e}`);
    process.exit(1);
  }
  for (const w of warnings) console.warn(`  WARN: ${w}`);

  if (!opts.staticOnly) {
    const render = await runRenderCheck(id, packDir, manifest, opts);
    console.log(`[verify] render: loaded in ${render.loadMs} ms | catalog=${render.info.catalogCount} | seamWraps=${render.info.seamCount} | initial=${render.info.current}`);
    console.log(`[verify] groundY=${render.info.ground.groundY?.toFixed(4)} | humanH=${render.info.ground.scaleDiag?.human?.h?.toFixed(4)}`);
    if (render.avatarSaved) console.log(`[verify] avatar saved: ${render.avatarSaved}`);
    if (render.errors.length) {
      for (const e of render.errors) console.error(`  ERROR: ${e}`);
      process.exit(1);
    }
  }
  console.log(`[verify] PASS: ${id}`);
}

main().catch(err => {
  console.error(`[verify] FAIL: ${err.message}`);
  process.exit(1);
});
