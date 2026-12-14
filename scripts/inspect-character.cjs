#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const COMP_COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const COMP_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 20) throw new Error('File too small to be a GLB');
  if (buf.readUInt32LE(0) !== GLB_MAGIC) throw new Error('Invalid GLB magic header');
  const version = buf.readUInt32LE(4);
  if (version !== 2) throw new Error(`Unsupported glTF version: ${version}`);
  let offset = 12;
  let gltf = null;
  let bin = Buffer.alloc(0);
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32LE(offset);
    const type = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = Math.min(buf.length, start + length);
    if (type === CHUNK_JSON) gltf = JSON.parse(buf.slice(start, end).toString('utf8'));
    else if (type === CHUNK_BIN) bin = buf.slice(start, end);
    offset = start + length;
  }
  if (!gltf) throw new Error('Missing JSON chunk in GLB');
  return { bytes: buf.length, version, gltf, bin };
}

function readComponent(view, byteOffset, componentType, normalized) {
  let v;
  switch (componentType) {
    case 5120: v = view.getInt8(byteOffset); return normalized ? Math.max(-1, v / 127) : v;
    case 5121: v = view.getUint8(byteOffset); return normalized ? v / 255 : v;
    case 5122: v = view.getInt16(byteOffset, true); return normalized ? Math.max(-1, v / 32767) : v;
    case 5123: v = view.getUint16(byteOffset, true); return normalized ? v / 65535 : v;
    case 5125: return view.getUint32(byteOffset, true);
    case 5126: return view.getFloat32(byteOffset, true);
    default: throw new Error(`Unsupported componentType ${componentType}`);
  }
}

function readAccessor(gltf, bin, index) {
  const acc = gltf.accessors?.[index];
  if (!acc) return { count: 0, stride: 1, values: new Float32Array(0) };
  const n = COMP_COUNTS[acc.type] || 1;
  const bpc = COMP_BYTES[acc.componentType] || 4;
  const out = new Float32Array(acc.count * n);
  if (acc.bufferView === undefined) return { count: acc.count, stride: n, values: out };
  const bv = gltf.bufferViews[acc.bufferView];
  const byteStride = bv.byteStride || n * bpc;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  for (let i = 0; i < acc.count; i++) {
    const row = base + i * byteStride;
    for (let c = 0; c < n; c++) {
      out[i * n + c] = readComponent(view, row + c * bpc, acc.componentType, !!acc.normalized);
    }
  }
  return { count: acc.count, stride: n, values: out };
}

function quatDeltaDeg(vals, i0, i1) {
  const x0 = vals[i0], y0 = vals[i0 + 1], z0 = vals[i0 + 2], w0 = vals[i0 + 3];
  const x1 = vals[i1], y1 = vals[i1 + 1], z1 = vals[i1 + 2], w1 = vals[i1 + 3];
  const l0 = Math.hypot(x0, y0, z0, w0) || 1;
  const l1 = Math.hypot(x1, y1, z1, w1) || 1;
  const dot = Math.min(1, Math.abs((x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1) / (l0 * l1)));
  return 2 * Math.acos(dot) * (180 / Math.PI);
}

function inspectGlb(filePath) {
  const abs = path.resolve(filePath);
  const { bytes, version, gltf, bin } = parseGlb(abs);
  const nodes = gltf.nodes || [];
  const meshes = gltf.meshes || [];
  const materials = gltf.materials || [];
  const animations = gltf.animations || [];

  const nameMap = new Map();
  nodes.forEach((node, idx) => {
    if (!node.name) return;
    const list = nameMap.get(node.name) || [];
    list.push({ index: idx, hasMesh: node.mesh !== undefined, hasSkin: node.skin !== undefined });
    nameMap.set(node.name, list);
  });
  const duplicateNames = [...nameMap.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([name, entries]) => ({ name, entries }));

  const findNames = re => [...new Set(nodes.map(n => n.name).filter(name => name && re.test(name)))];
  const haloMeshes = nodes
    .filter(n => n.mesh !== undefined && /halo/i.test(n.name || meshes[n.mesh]?.name || ''))
    .map(n => ({ node: n.name, mesh: meshes[n.mesh]?.name || '', skinned: n.skin !== undefined }));

  const boneHints = {
    headBone: findNames(/^Bip001[_ ]Head$/i)[0] || findNames(/head$/i)[0] || null,
    spineBone: findNames(/^Bip001[_ ]Spine1$/i)[0] || findNames(/^Bip001[_ ]Spine$/i)[0] || null,
    footBones: findNames(/^Bip001[_ ][LR][_ ](Foot|Toe0)$/i),
    haloNodes: findNames(/halo/i),
    haloMeshes,
    weaponNodes: findNames(/weapon|gun|prop/i),
  };

  const materialsList = materials.map((m, index) => ({
    index,
    name: m.name || `material_${index}`,
    alphaMode: m.alphaMode || 'OPAQUE',
    alphaCutoff: m.alphaMode === 'MASK' ? (m.alphaCutoff ?? 0.5) : null,
    doubleSided: !!m.doubleSided,
    unlit: !!m.extensions?.KHR_materials_unlit,
  }));

  const morphSwitches = [];
  meshes.forEach((m, index) => {
    const primTargets = Math.max(0, ...(m.primitives || []).map(p => (p.targets || []).length));
    if (primTargets > 0) {
      morphSwitches.push({
        index,
        name: m.name || `mesh_${index}`,
        targetCount: primTargets,
        defaultWeights: m.weights || [],
        targetNames: m.extras?.targetNames || [],
      });
    }
  });

  const scaleTrackMap = new Map();
  const accessorCache = new Map();
  const cachedAccessor = idx => {
    if (!accessorCache.has(idx)) accessorCache.set(idx, readAccessor(gltf, bin, idx));
    return accessorCache.get(idx);
  };

  const animationList = animations.map((anim, index) => {
    const name = anim.name || `anim_${index}`;
    const samplers = anim.samplers || [];
    const channels = anim.channels || [];
    let duration = 0;
    let maxSeam = 0;
    let maxSeamNode = '';
    let hasBoneTrack = false;

    for (const ch of channels) {
      const nodeIdx = ch.target?.node;
      const prop = ch.target?.path;
      const nodeName = nodeIdx !== undefined ? (nodes[nodeIdx]?.name || `node_${nodeIdx}`) : '';
      const sampler = samplers[ch.sampler];
      if (!sampler) continue;
      const input = cachedAccessor(sampler.input);
      if (input.count > 0) duration = Math.max(duration, input.values[input.count - 1]);
      if (prop === 'rotation' || prop === 'translation' || prop === 'scale') {
        if (/bip001|bone_/i.test(nodeName)) hasBoneTrack = true;
      }
      if (prop === 'rotation' && input.count >= 2 && /bip001/i.test(nodeName) && !/weapon|camera/i.test(nodeName)) {
        const output = cachedAccessor(sampler.output);
        const cubic = sampler.interpolation === 'CUBICSPLINE';
        const n = 4;
        const first = cubic ? n : 0;
        const last = cubic ? (input.count - 1) * n * 3 + n : (input.count - 1) * n;
        if (last + 3 < output.values.length) {
          const deg = quatDeltaDeg(output.values, first, last);
          if (deg > maxSeam) { maxSeam = deg; maxSeamNode = nodeName; }
        }
      }
      if (prop === 'scale' && input.count >= 1 && nodeName) {
        const output = cachedAccessor(sampler.output);
        const cubic = sampler.interpolation === 'CUBICSPLINE';
        const n = 3;
        let minS = Infinity;
        let maxS = -Infinity;
        for (let k = 0; k < input.count; k++) {
          const base = cubic ? k * n * 3 + n : k * n;
          const mag = Math.max(Math.abs(output.values[base]), Math.abs(output.values[base + 1]), Math.abs(output.values[base + 2]));
          if (mag < minS) minS = mag;
          if (mag > maxS) maxS = mag;
        }
        const rec = scaleTrackMap.get(nodeName) || { node: nodeName, minScale: Infinity, maxScale: -Infinity, hiddenClips: [], visibleClips: [] };
        rec.minScale = Math.min(rec.minScale, minS);
        rec.maxScale = Math.max(rec.maxScale, maxS);
        if (minS < 0.02) rec.hiddenClips.push(name);
        if (maxS >= 0.5) rec.visibleClips.push(name);
        scaleTrackMap.set(nodeName, rec);
      }
    }

    const auxiliary = /^_|\bCamera\b/i.test(name) || (!hasBoneTrack && channels.length <= 2);
    return {
      index,
      name,
      duration: Number(duration.toFixed(3)),
      channels: channels.length,
      auxiliary,
      seamDeg: Number(maxSeam.toFixed(2)),
      seamNode: maxSeamNode,
      needsWrap: maxSeam >= 8,
    };
  });

  const scaleSwitches = [...scaleTrackMap.values()]
    .filter(r => r.minScale < 0.02)
    .map(r => ({
      node: r.node,
      minScale: Number(r.minScale.toFixed(5)),
      maxScale: Number(r.maxScale.toFixed(3)),
      hiddenCount: r.hiddenClips.length,
      visibleCount: r.visibleClips.length,
      sampleHidden: r.hiddenClips.slice(0, 5),
      sampleVisible: r.visibleClips.slice(0, 5),
    }));

  return {
    file: abs,
    bytes,
    version,
    counts: {
      nodes: nodes.length,
      meshes: meshes.length,
      skins: (gltf.skins || []).length,
      materials: materials.length,
      textures: (gltf.textures || []).length,
      images: (gltf.images || []).length,
      animations: animations.length,
    },
    duplicateNames,
    boneHints,
    materials: materialsList,
    morphSwitches,
    scaleSwitches,
    animations: animationList,
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith('--'));
  const outIdx = args.indexOf('--out');
  const outFile = outIdx >= 0 ? args[outIdx + 1] : null;
  if (!file) {
    console.error('Usage: node scripts/inspect-character.cjs <model.glb> [--out report.json]');
    process.exit(1);
  }
  const report = inspectGlb(file);
  if (outFile) {
    fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
    console.log(`Wrote inspection report to ${path.resolve(outFile)}`);
  } else {
    const c = report.counts;
    console.log(`GLB v${report.version}: ${path.basename(report.file)} (${(report.bytes / 1048576).toFixed(2)} MB)`);
    console.log(`Counts: ${c.nodes} nodes, ${c.meshes} meshes, ${c.skins} skins, ${c.materials} materials, ${c.images} images, ${c.animations} animations`);
    console.log(`Bones: head=${report.boneHints.headBone} spine=${report.boneHints.spineBone} feet=[${report.boneHints.footBones.join(', ')}]`);
    console.log(`Halos: ${report.boneHints.haloMeshes.map(h => `${h.node}${h.skinned ? '(skinned)' : ''}`).join(', ') || 'none'}`);
    if (report.duplicateNames.length) console.log(`Duplicate node names: ${report.duplicateNames.map(d => d.name).join(', ')}`);
    const nonOpaque = report.materials.filter(m => m.alphaMode !== 'OPAQUE');
    console.log(`Non-opaque materials: ${nonOpaque.map(m => `${m.name}:${m.alphaMode}`).join(', ') || 'none'}`);
    console.log(`Morph switches: ${report.morphSwitches.map(m => `${m.name}(${m.targetCount})`).join(', ') || 'none'}`);
    console.log(`Scale switches (<0.02): ${report.scaleSwitches.map(s => `${s.node}[min=${s.minScale}, hidden=${s.hiddenCount}]`).join(', ') || 'none'}`);
    const wrap = report.animations.filter(a => a.needsWrap);
    console.log(`Loop seams >= 8°: ${wrap.length}/${report.animations.length}`);
    for (const a of wrap) console.log(`  - ${a.name}: ${a.seamDeg}° (${a.duration}s, ${a.seamNode})`);
  }
}

module.exports = { inspectGlb };
