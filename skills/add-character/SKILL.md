---
name: add-character
description: Onboard a new 3D Blue Archive student (GLB 2.0) into Toki Companion as a declarative Character Pack v1, verify transparency, morph/scale toggles, and animation seams, and generate a transparent bust avatar.
---

# Onboarding a Character Pack v1

Character packs live in either:
- Built-in repository path: `characters/<id>/`
- User runtime directory (no repackage needed): `~/Library/Application Support/Toki Companion/characters/<id>/`

`<id>` must match `/^[a-z0-9][a-z0-9-]{0,47}$/` (for example `hina-dress`, `aris-maid`).

## Directory Layout

```text
characters/<id>/
  character.json      # Follows characters/character.schema.json (schemaVersion: 1)
  dialogue.json       # 12+ required pools (>= 2 lines each, aim for 6, no trailing "。")
  models/
    <name>.glb        # Self-contained glTF 2.0 binary
  assets/
    avatar.png        # 256x256 transparent bust portrait (auto-generated in Step 4)
```

## Step 1 — Inspect the GLB

Run the pure-Node inspector (does not modify the source folder):

```bash
node scripts/inspect-character.cjs <source.glb>
```

Note from the output:
1. **Bones**: `headBone` (usually `Bip001 Head`), `spineBone` (`Bip001 Spine1`), and `footBones`.
2. **Halo mesh**: unskinned mesh name (used for dual-shell halo glow).
3. **Duplicate node/mesh names**: safe automatically — `src/renderer.js` separates geometry meshes (`getTotalVertices() > 0`) from `transformNodes`.
4. **Non-opaque materials**:
   - `MASK` (eyes, mouths, lashes) and `BLEND` (frills, ribbons, veils) have their `transparencyMode` preserved.
   - Add translucent cloth suffixes (e.g., `Frill|Veil|Ribbon`) to `models[].outlineExcludePattern` alongside `Eye|Mouth|Eyebrow|Halo`.
5. **Morph switches**: single-target collapse mouths (`weight = 1` hidden, `0` visible) go in `models[].morphSwitches`.
6. **Scale switches**: props/weapons hidden by scaling a bone near zero (e.g., `Bip001_Weapon` `< 0.02`) go in `models[].scaleSwitches` as `{ "mesh": "<MeshName>", "node": "<BoneName>", "threshold": 0.01 }`.
7. **Loop seams**: any clip with endpoint rotation delta `>= 8°` (`CUBICSPLINE`-aware) is automatically wrapped at runtime via delayed clone self-crossfade.

## Step 2 — Author `character.json` & `dialogue.json`

Use [character.schema.json](../../characters/character.schema.json) as the contract and [characters/hina-dress/character.json](../../characters/hina-dress/character.json) (single-GLB) or [characters/toki/character.json](../../characters/toki/character.json) (multi-GLB) as the template.

Checklist:
- Copy (never move from an archive) the `.glb` into `characters/<id>/models/`.
- Define `theme` hex colors (`accent`, `accentBright`, `accentDeep`, `cta`, `ctaInk`, `secondary`, `haloColor`), `cutinBg` (3 CSS rgba stops), `sparkColors` (4 hex colors), and declarative SVG `haloShapes` (only `circle|ellipse|rect|polygon|path|line`, no `url()` or `javascript:`).
- Map every clip in `forms`, `formRules` (`stableFraming`, `largeFraming`, `clipOverrides`), `motions`, and `cinematics.ex` using **exact** animation names printed by `inspect-character.cjs`.
- If a clip reused across forms (such as `Formation_Pickup`) shows a weapon while lifted from `daily`, add:
  ```json
  "clipOverrides": {
    "Formation_Pickup": { "hideMeshesWhenForm": { "daily": ["<WeaponMesh>"] } }
  }
  ```
- If the character has an EX pose expecting external furniture (e.g., a piano not present in the GLB), record it under `props[]` with `"status": "reserved"` and `"file": null` — never claim bundled furniture unless the asset file exists.
- Author `dialogue.json` with all required pools (`touch`, `cheek`, `halo`, `weapon`, `rapid`, `working`, `transform`, `compact`, `waiting`, `completed`, `error`, `night`, plus optional `rub` and `comeback`). Keep lines crisp, in-character, and **omit trailing Chinese periods (`。`)**.

## Step 3 — Validate & Capture Bust Avatar

```bash
node scripts/verify-character.cjs <id> --write-avatar --out-dir /tmp/char-check
```

The gate checks:
- JSON Schema v1 fields, regex syntax, safe relative paths, and required dialogue pools.
- Every referenced clip name exists in the declared GLB(s).
- Zero Electron/WebGL console or page errors.
- No `BLEND` material has `renderOutline` enabled.
- Exports a clean 256×256 transparent bust portrait to `characters/<id>/assets/avatar.png` (tune `meta.avatarClip` and `meta.avatarYaw` in `character.json` if needed).

## Step 4 — Visual Spot-Check & Reload

Inspect `/tmp/char-check/<id>-preview-light.png`, `<id>-preview-dark.png`, and `characters/<id>/assets/avatar.png`:
- Standing silhouette stays crisp on both light and dark surfaces, with no solid outline shell over translucent frills.
- Halo glow matches `theme.haloColor`.
- Bust avatar centers the head and upper shoulders without clipping the halo badly.
- For user-directory installs, click **刷新** in the app's **设置 → 角色与值班** header to hot-load without restarting.
- For built-in installs, run `npm test` before running `npm run package`.
