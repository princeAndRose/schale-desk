/* global BABYLON */
'use strict';
window.TokiToon = (() => {
  const B = BABYLON;
  const DEFAULT_TOON = {
    shadowTint: [0.76, 0.84, 0.98],
    rimColor: [0.58, 0.91, 1.0],
    rimStrength: 0.40,
    haloLift: [0.24, 0.50, 0.62],
    haloGlowInner: [0.56, 0.95, 1.0],
    haloGlowOuter: [0.44, 0.91, 1.0],
    haloPulseColor: [0.26, 0.56, 0.68],
    faceMaterialPattern: 'Face|Eye|Mouth',
    haloMaterialPattern: 'Halo',
  };

  class ToonMaterial extends B.MaterialPluginBase {
    constructor(material, face = false, halo = false, palette = DEFAULT_TOON) {
      super(material, 'TokiToon', 200, { TOKI_TOON: true });
      this.face = face;
      this.halo = halo;
      this.night = false;
      this.pulse = 0;
      this.palette = { ...DEFAULT_TOON, ...(palette || {}) };
      this._enable(true);
    }
    getClassName() { return 'TokiToon'; }
    isCompatible(language) { return language === B.ShaderLanguage.GLSL; }
    prepareDefines(defines) { defines.TOKI_TOON = true; }
    getUniforms() {
      return {
        ubo: [
          { name: 'tokiStyle', size: 4, type: 'vec4' },
          { name: 'tokiShadowTint', size: 4, type: 'vec4' },
          { name: 'tokiRim', size: 4, type: 'vec4' },
          { name: 'tokiHaloLift', size: 4, type: 'vec4' },
          { name: 'tokiHaloPulse', size: 4, type: 'vec4' },
        ],
        fragment: `
          uniform vec4 tokiStyle;
          uniform vec4 tokiShadowTint;
          uniform vec4 tokiRim;
          uniform vec4 tokiHaloLift;
          uniform vec4 tokiHaloPulse;
        `,
      };
    }
    bindForSubMesh(ubo) {
      const p = this.palette;
      ubo.updateFloat4('tokiStyle', this.face ? 1 : 0, this.night ? 0.85 : 1.0, this.halo ? 1 : 0, this.pulse);
      ubo.updateFloat4('tokiShadowTint', p.shadowTint[0], p.shadowTint[1], p.shadowTint[2], 1.0);
      ubo.updateFloat4('tokiRim', p.rimColor[0], p.rimColor[1], p.rimColor[2], p.rimStrength);
      ubo.updateFloat4('tokiHaloLift', p.haloLift[0], p.haloLift[1], p.haloLift[2], 1.0);
      ubo.updateFloat4('tokiHaloPulse', p.haloPulseColor[0], p.haloPulseColor[1], p.haloPulseColor[2], 1.0);
    }
    getCustomCode(type) {
      if (type !== 'fragment') return null;
      return {
        CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
          #ifdef TOKI_TOON
          vec3 tokiNormal = normalize(normalW);
          vec3 tokiView = normalize(viewDirectionW);
          float tokiN = dot(tokiNormal, normalize(vec3(-0.34, 0.72, 0.76)));
          // Crisp 3-band anime cel ramp parameterized per character pack.
          float tokiBand1 = smoothstep(-0.14, 0.03, tokiN);
          float tokiBand2 = smoothstep(0.32, 0.48, tokiN);
          float tokiLevel = 0.68 + 0.22 * tokiBand1 + 0.13 * tokiBand2;
          vec3 tokiCoolShadow = mix(tokiShadowTint.rgb, vec3(1.01, 1.01, 1.02), smoothstep(0.68, 1.0, tokiLevel));
          vec3 tokiShade = mix(tokiCoolShadow * tokiLevel, vec3(0.995, 0.99, 0.99), tokiStyle.x);
          vec3 tokiBase = toGammaSpace(max(surfaceAlbedo, vec3(0.0)));
          float tokiLuma = dot(tokiBase, vec3(0.299, 0.587, 0.114));
          // Gently separate folds on very dark fabrics (e.g. navy skirt, evening velvet).
          float tokiSpecLift = smoothstep(0.56, 0.72, tokiN) * (1.0 - tokiLuma) * 0.09 * (1.0 - tokiStyle.x);
          vec3 tokiLit = tokiBase * tokiShade + mix(vec3(0.08), tokiRim.rgb * 0.16, 0.55) * tokiSpecLift;
          float tokiRimRaw = pow(1.0 - clamp(abs(dot(tokiNormal, tokiView)), 0.0, 1.0), 2.35);
          float tokiRimMask = (0.55 + 0.45 * clamp(tokiNormal.y, 0.0, 1.0)) * (1.0 - tokiStyle.x);
          tokiLit += tokiRim.rgb * tokiRimRaw * tokiRimMask * tokiRim.a * (1.0 - tokiLit * 0.78);
          vec3 tokiHaloColor = tokiBase * 1.12 + tokiHaloLift.rgb * (1.0 - tokiBase * 0.52);
          tokiLit = mix(tokiLit, tokiHaloColor, tokiStyle.z);
          tokiLit += tokiStyle.z * tokiStyle.w * tokiHaloPulse.rgb;
          finalColor.rgb = min(tokiLit * tokiStyle.y, vec3(0.99));
          #endif
        `,
      };
    }
  }

  function apply(container, toonSpec = null) {
    const palette = { ...DEFAULT_TOON, ...(toonSpec || {}) };
    const faceRe = new RegExp(palette.faceMaterialPattern || 'Face|Eye|Mouth', 'i');
    const haloRe = new RegExp(palette.haloMaterialPattern || 'Halo', 'i');
    const plugins = [];
    for (const material of container.materials) {
      // Preserve source transparencyMode (e.g. BLEND for dress frills, MASK for eyes/mouths).
      material.metallic = 0;
      material.roughness = 1;
      material.backFaceCulling = false;
      if ('specularIntensity' in material) material.specularIntensity = 0;
      const face = faceRe.test(material.name);
      const halo = haloRe.test(material.name);
      material.unlit = true;
      plugins.push(new ToonMaterial(material, face, halo, palette));
    }
    return plugins;
  }

  function contactShadow(scene) {
    const texture = new B.DynamicTexture('contact-shadow-gradient', { width: 128, height: 128 }, scene, false);
    const context = texture.getContext();
    const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(20, 34, 58, 0.25)');
    gradient.addColorStop(0.45, 'rgba(20, 34, 58, 0.14)');
    gradient.addColorStop(1, 'rgba(20, 34, 58, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    texture.update();
    texture.hasAlpha = true;
    const material = new B.StandardMaterial('contact-shadow-material', scene);
    material.diffuseTexture = texture;
    material.useAlphaFromDiffuseTexture = true;
    material.disableLighting = true;
    material.emissiveColor = B.Color3.White();
    material.backFaceCulling = false;
    material.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
    material.disableDepthWrite = true;
    const mesh = B.MeshBuilder.CreateGround('contact-shadow', { width: 1, height: 0.62 }, scene);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.position.y = 0.001;
    mesh.metadata = { decoration: true };
    return mesh;
  }

  function haloGlow(scene, container, modelSpec = null, toonSpec = null) {
    const targetName = modelSpec?.haloMesh;
    if (targetName === null) return [];
    const source = targetName
      ? container.meshes.find(m => m.name === targetName && m.getTotalVertices() > 0)
      : container.meshes.find(m => /Halo/i.test(m.name) && m.getTotalVertices() > 0);
    if (!source || source.skeleton) return [];
    const palette = { ...DEFAULT_TOON, ...(toonSpec || {}) };
    const inner = palette.haloGlowInner;
    const outer = palette.haloGlowOuter;
    const layers = [
      { suffix: 'inner', scale: 1.042, alpha: 0.27, color: new B.Color3(inner[0], inner[1], inner[2]) },
      { suffix: 'outer', scale: 1.102, alpha: 0.13, color: new B.Color3(outer[0], outer[1], outer[2]) },
    ];
    return layers.map(spec => {
      const glow = source.clone(`${container.uniqueId}-halo-glow-${spec.suffix}`, source.parent);
      glow.renderOutline = false;
      glow.isPickable = false;
      const baseScale = glow.scaling.clone();
      glow.scaling.scaleInPlace(spec.scale);
      const material = new B.StandardMaterial(`halo-glow-${container.uniqueId}-${spec.suffix}`, scene);
      material.disableLighting = true;
      material.emissiveColor = spec.color;
      material.alpha = spec.alpha;
      material.backFaceCulling = false;
      material.disableDepthWrite = true;
      material.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
      glow.material = material;
      glow.metadata = { decoration: true };
      container.meshes.push(glow);
      container.materials.push(material);
      return { mesh: glow, material, baseScale, scale: spec.scale, alpha: spec.alpha };
    });
  }

  return { apply, contactShadow, haloGlow, DEFAULT_TOON };
})();
