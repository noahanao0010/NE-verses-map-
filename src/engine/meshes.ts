import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  WATER_LEVEL,
  WORLD_EXTENT_RADIUS,
  bridgeHeightAt,
  fbm2D,
  groundHeightAt,
  riverCenterX,
  riverHalfWidth,
  riverSignedDistance,
  terrainSlopeDegAt,
} from '../sim/terrain';
import { HouseBlueprint } from '../sim/worldData';
import { ProceduralTextureSet } from './textures';

export interface AnimatedWorldHandles {
  waterMaterial: THREE.MeshPhysicalMaterial;
  waterUniforms: { uTime: { value: number }; uWetness: { value: number } };
  waterfallSheets: THREE.Mesh[];
  boatGroup: THREE.Group;
  lanternMaterials: THREE.MeshStandardMaterial[];
  birdFlock: THREE.Group[];
  terrainMaterial: THREE.MeshStandardMaterial;
  wetMaterials: THREE.MeshStandardMaterial[];
}

function createContactShadow(tex: THREE.CanvasTexture, radius = 0.7): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 18);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  return mesh;
}

/**
 * Builds the continuous 480m x 480m terrain mesh with vertex-colored biomes
 * (alluvial sand, red laterite trail, moss forest floor, basalt waterfall gorge, tea terraces).
 */
export function buildTerrainMesh(
  textures: ProceduralTextureSet,
  castReceiveShadows: boolean,
): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial } {
  const size = WORLD_EXTENT_RADIUS * 2;
  const segs = 184;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    const slope = terrainSlopeDegAt(x, z);
    const rDist = riverSignedDistance(x, z);
    const noise = fbm2D(x * 0.11, z * 0.11, 3);

    // Base palette by elevation, river proximity, and slope
    if (rDist < 0.8) {
      // Wet river cobbles & silt
      c.setRGB(0.20 + noise * 0.06, 0.22 + noise * 0.06, 0.19 + noise * 0.05);
    } else if (Math.hypot(x - 36, z + 32) < 18 && slope > 24) {
      // Dark wet Khasi basalt cliff
      c.setRGB(0.14 + noise * 0.05, 0.16 + noise * 0.05, 0.16 + noise * 0.04);
    } else if (slope > 28) {
      // Steep rocky slope with moss veins
      c.setRGB(0.20 + noise * 0.07, 0.24 + noise * 0.07, 0.18 + noise * 0.05);
    } else {
      // Lush deep Assam-Meghalaya moss & rainforest turf
      c.setRGB(0.12 + noise * 0.06, 0.25 + noise * 0.09, 0.10 + noise * 0.04);
    }

    // Laterite footpath ribbon connecting spawn (-14,16) -> bridge (-5..11, 6) -> market (18, 4) -> village (-25, -8)
    const distToBridgeTrail =
      Math.abs(z - (16 - (x + 14) * 0.48)) < 1.9 && x >= -16 && x <= 4;
    const distToVillageTrail =
      Math.abs(x - (-22 + (z + 8) * 0.3)) < 1.8 && z >= -12 && z <= 16;
    const distToMarketTrail = Math.abs(z - 5.2) < 1.8 && x >= 8 && x <= 21;

    if (rDist > 1.0 && (distToBridgeTrail || distToVillageTrail || distToMarketTrail)) {
      // Warm reddish-ochre laterite earth
      c.lerp(new THREE.Color(0.42, 0.26, 0.16), 0.78);
    }

    // Tea-slope terraced hue around (34, 26)
    if (Math.hypot(x - 35, z - 26) < 16 && rDist > 2) {
      c.lerp(new THREE.Color(0.16, 0.33, 0.12), 0.55);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    map: textures.terrainAlbedo,
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    bumpMap: textures.terrainBump,
    bumpScale: 0.22,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = castReceiveShadows;
  return { mesh, material };
}

/**
 * Builds the meandering tributary river + plunge pool water surface with animated ripples.
 */
export function buildWaterSurface(isSoftwareGl: boolean): {
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  uniforms: { uTime: { value: number }; uWetness: { value: number } };
} {
  const geo = new THREE.PlaneGeometry(WORLD_EXTENT_RADIUS * 2, WORLD_EXTENT_RADIUS * 2, 96, 96);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uWetness: { value: 0.25 },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: 0x1b5c58,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: isSoftwareGl ? 0.3 : 0.9,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.84,
    reflectivity: 0.85,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         varying vec3 vWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wp = modelMatrix * vec4(transformed, 1.0);
         float wave = sin(wp.z * 0.55 + uTime * 2.1) * 0.04 + cos(wp.x * 0.7 - uTime * 1.6) * 0.03;
         transformed.y += wave;
         vWorldPos = wp.xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform float uWetness;
         varying vec3 vWorldPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float streak = sin(vWorldPos.z * 1.3 + uTime * 2.8 + sin(vWorldPos.x * 0.9)) * 0.5 + 0.5;
         float foam = smoothstep(0.86, 0.99, streak) * (0.14 + uWetness * 0.16);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.88, 0.87), foam);`,
      );
  };

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = WATER_LEVEL;
  mesh.receiveShadow = !isSoftwareGl;
  return { mesh, material, uniforms };
}

/**
 * Builds the iconic Jingkieng Jri Living Root Bridge across the river at z = 6.
 * Composed of multi-strand TubeGeometry aerial roots, stone abutments, and timber deck slats.
 */
export function buildLivingRootBridge(
  textures: ProceduralTextureSet,
  castShadows: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const cx = riverCenterX(6);
  const minX = cx - 9.2;
  const maxX = cx + 9.2;

  const rootMat = new THREE.MeshStandardMaterial({
    color: 0x4d3b2b,
    roughness: 0.85,
    metalness: 0.02,
    bumpMap: textures.bambooBump,
    bumpScale: 0.08,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    color: 0x6f5539,
    roughness: 0.82,
    metalness: 0.04,
  });

  // Stone masonry abutments on both banks
  for (const side of [-1, 1]) {
    const ax = side < 0 ? minX - 0.6 : maxX + 0.6;
    const baseH = groundHeightAt(ax, 6);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 4.0), mossMat);
    pier.position.set(ax, Math.max(0.4, baseH) + 0.7, 6);
    pier.castShadow = castShadows;
    pier.receiveShadow = castShadows;
    group.add(pier);

    // Ancient Ficus parent trunk anchoring the roots
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 6.2, 10), rootMat);
    trunk.position.set(ax + side * 1.4, baseH + 2.8, 4.1);
    trunk.rotation.z = side * 0.14;
    trunk.castShadow = castShadows;
    group.add(trunk);

    const canopy = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.8, 1),
      new THREE.MeshStandardMaterial({ color: 0x264d27, roughness: 0.88 }),
    );
    canopy.position.set(ax + side * 1.2, baseH + 6.0, 4.0);
    canopy.scale.set(1.2, 0.85, 1.15);
    canopy.castShadow = castShadows;
    group.add(canopy);
  }

  // Woven main root cables & arched handrails via TubeGeometry
  const cableOffsets = [
    { zOff: -1.35, yOff: 0.0, r: 0.19 },
    { zOff: -0.65, yOff: -0.15, r: 0.16 },
    { zOff: 0.65, yOff: -0.15, r: 0.16 },
    { zOff: 1.35, yOff: 0.0, r: 0.19 },
    { zOff: -1.45, yOff: 1.05, r: 0.11 }, // Left root handrail
    { zOff: 1.45, yOff: 1.05, r: 0.11 },  // Right root handrail
  ];

  for (let cIdx = 0; cIdx < cableOffsets.length; cIdx++) {
    const cfg = cableOffsets[cIdx];
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const x = minX + (maxX - minX) * t;
      const deckY = bridgeHeightAt(x, 6) ?? 2.05;
      const sag = cIdx >= 4 ? -Math.sin(t * Math.PI) * 0.18 : 0;
      const weave = Math.sin(t * Math.PI * 5 + cIdx) * 0.08;
      pts.push(new THREE.Vector3(x, deckY + cfg.yOff + sag, 6 + cfg.zOff + weave));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, cfg.r, 7, false);
    const tubeMesh = new THREE.Mesh(tubeGeo, rootMat);
    tubeMesh.castShadow = castShadows;
    group.add(tubeMesh);
  }

  // Timber & stone cross-deck treads
  const slatGeo = new THREE.BoxGeometry(0.42, 0.14, 2.75);
  for (let i = 1; i < 30; i++) {
    const t = i / 30;
    const x = minX + (maxX - minX) * t;
    const y = bridgeHeightAt(x, 6) ?? 2.05;
    const slat = new THREE.Mesh(slatGeo, plankMat);
    slat.position.set(x, y - 0.05, 6);
    slat.receiveShadow = castShadows;
    group.add(slat);
  }

  return group;
}

/**
 * Builds a handmade Assam-Meghalaya stilt / ikra-wall house with controlled variations.
 * 8-11 distinct parts across primary silhouette, secondary roof/veranda, and yard accents.
 */
export function buildHandmadeHouse(
  bp: HouseBlueprint,
  textures: ProceduralTextureSet,
  castShadows: boolean,
  lanternMaterials: THREE.MeshStandardMaterial[],
  wetMaterials: THREE.MeshStandardMaterial[],
): THREE.Group {
  const house = new THREE.Group();
  const baseGroundY = groundHeightAt(bp.x, bp.z);
  house.position.set(bp.x, baseGroundY, bp.z);
  house.rotation.y = bp.rotationY;

  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x4b3829,
    roughness: 0.85,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.bambooAlbedo,
    bumpMap: textures.bambooBump,
    bumpScale: 0.05,
    color: bp.wallTone,
    roughness: 0.84,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: bp.roofStyle === 'hip_thatch' ? textures.thatchAlbedo : textures.tinAlbedo,
    bumpMap: bp.roofStyle === 'hip_thatch' ? textures.bambooBump : textures.tinBump,
    bumpScale: 0.06,
    color: bp.roofStyle === 'hip_thatch' ? 0xffffff : bp.roofColor,
    roughness: bp.roofStyle === 'hip_thatch' ? 0.92 : 0.48,
    metalness: bp.roofStyle === 'hip_thatch' ? 0.0 : 0.35,
  });
  wetMaterials.push(roofMat);

  const deckY = bp.stiltHeight;
  const wallH = 2.45;
  const hw = bp.width / 2;
  const hd = bp.depth / 2;

  // 1. Timber Stilts (extending 1.2m below origin so sloped terraces never leave gaps)
  const stiltGeo = new THREE.CylinderGeometry(0.11, 0.13, bp.stiltHeight + 1.4, 7);
  const stiltCoords: [number, number][] = [
    [-hw + 0.25, -hd + 0.25],
    [hw - 0.25, -hd + 0.25],
    [-hw + 0.25, hd - 0.25],
    [hw - 0.25, hd - 0.25],
    [0, -hd + 0.25],
    [0, hd - 0.25],
  ];
  for (const [sx, sz] of stiltCoords) {
    const stilt = new THREE.Mesh(stiltGeo, timberMat);
    stilt.position.set(sx, (bp.stiltHeight - 1.4) / 2, sz);
    stilt.castShadow = castShadows;
    house.add(stilt);
  }

  // 2. Bamboo/Timber Floor Platform (with veranda extension if enabled)
  const floorDepth = bp.hasVeranda ? bp.depth + 1.35 : bp.depth;
  const floorZOffset = bp.hasVeranda ? 0.65 : 0;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(bp.width + 0.3, 0.22, floorDepth), timberMat);
  floor.position.set(0, deckY, floorZOffset);
  floor.castShadow = castShadows;
  floor.receiveShadow = castShadows;
  house.add(floor);

  // 3. Main Woven Ikra Wall Body
  const body = new THREE.Mesh(new THREE.BoxGeometry(bp.width, wallH, bp.depth), wallMat);
  body.position.set(0, deckY + wallH / 2 + 0.1, 0);
  body.castShadow = castShadows;
  body.receiveShadow = castShadows;
  house.add(body);

  // 4. Timber Corner Posts & Framing Battens (Assam-type exposed joinery)
  const postGeo = new THREE.BoxGeometry(0.16, wallH + 0.08, 0.16);
  for (const px of [-hw, hw]) {
    for (const pz of [-hd, hd]) {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(px, deckY + wallH / 2 + 0.1, pz);
      house.add(post);
    }
  }

  // 5. Recessed Doorway + Framed Jambs
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.85, 0.16), timberMat);
  doorFrame.position.set(-0.5, deckY + 1.02, hd + 0.03);
  house.add(doorFrame);

  // 6. Roof Silhouette Variation (Gable Tin / Hip Thatch / Split Terrace)
  const roofPeakY = deckY + wallH + 0.1;
  if (bp.roofStyle === 'hip_thatch') {
    const coneRoof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(bp.width, bp.depth) * 0.78, 1.85, 4), roofMat);
    coneRoof.position.set(0, roofPeakY + 0.9, floorZOffset * 0.4);
    coneRoof.rotation.y = Math.PI / 4;
    coneRoof.scale.set(1.1, 1, (floorDepth / bp.width) * 0.95);
    coneRoof.castShadow = castShadows;
    house.add(coneRoof);
  } else {
    // Pitched two-slope gable roof
    const slopeLen = (bp.depth + (bp.hasVeranda ? 1.8 : 0.9)) * 0.56;
    const pitch = 0.42;
    const panelGeo = new THREE.BoxGeometry(bp.width + 0.85, 0.12, slopeLen);

    const frontSlope = new THREE.Mesh(panelGeo, roofMat);
    frontSlope.position.set(0, roofPeakY + 0.52, floorZOffset * 0.4 + slopeLen * 0.42);
    frontSlope.rotation.x = pitch;
    frontSlope.castShadow = castShadows;
    house.add(frontSlope);

    const backSlope = new THREE.Mesh(panelGeo, roofMat);
    backSlope.position.set(0, roofPeakY + 0.52, floorZOffset * 0.4 - slopeLen * 0.42);
    backSlope.rotation.x = -pitch;
    backSlope.castShadow = castShadows;
    house.add(backSlope);

    if (bp.roofStyle === 'split_terrace') {
      const dormer = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.4), roofMat);
      dormer.position.set(0.9, roofPeakY + 0.75, -0.2);
      house.add(dormer);
    }
  }

  // 7. Handmade Repair Patch (galvanized or weathered plank patch on select houses)
  if (bp.hasRepairPatch) {
    const patchMat = new THREE.MeshStandardMaterial({
      color: 0x8b6748,
      roughness: 0.58,
      metalness: 0.25,
    });
    const patch = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 1.15), patchMat);
    patch.position.set(-0.9, roofPeakY + 0.62, 0.65);
    patch.rotation.x = 0.42;
    house.add(patch);
  }

  // 8. Veranda Posts & Wooden Entry Steps
  if (bp.hasVeranda) {
    const vPostGeo = new THREE.CylinderGeometry(0.07, 0.08, wallH, 6);
    for (const vx of [-hw + 0.2, hw - 0.2]) {
      const vp = new THREE.Mesh(vPostGeo, timberMat);
      vp.position.set(vx, deckY + wallH / 2 + 0.1, hd + 1.15);
      house.add(vp);
    }

    // Wooden stairs descending to ground
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.34), timberMat);
      const frac = (s + 1) / 3.5;
      step.position.set(-0.5, deckY * (1 - frac), hd + 1.35 + s * 0.35);
      house.add(step);
    }
  }

  // 9. Warm Hearth Window / Lantern (activates at dusk & night)
  if (bp.hasHearthLantern) {
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffd28a,
      emissive: 0xff9a3c,
      emissiveIntensity: 0.0,
      roughness: 0.35,
    });
    lanternMaterials.push(lanternMat);

    const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.14), lanternMat);
    win.position.set(1.05, deckY + 1.35, hd + 0.02);
    house.add(win);

    // Hanging veranda brass/glass lantern
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 8), lanternMat);
    lantern.position.set(hw - 0.45, deckY + 2.05, hd + (bp.hasVeranda ? 1.05 : 0.25));
    house.add(lantern);
  }

  // 10. Yard Detail (Terracotta water pot beside steps)
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9c5338, roughness: 0.75 });
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), potMat);
  pot.scale.set(1, 1.15, 1);
  pot.position.set(1.2, deckY + 0.35, hd + (bp.hasVeranda ? 0.75 : 0.35));
  house.add(pot);

  return house;
}

/**
 * Builds the Eastern Escarpment Waterfall & Misty Plunge Gorge.
 */
export function buildWaterfallAndPool(
  textures: ProceduralTextureSet,
  castShadows: boolean,
): { group: THREE.Group; sheets: THREE.Mesh[] } {
  const group = new THREE.Group();
  const cliffMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    color: 0x6f7572,
    roughness: 0.88,
    metalness: 0.05,
  });

  // Stepped basalt cliff wall behind plunge pool (center ~ 43, -37)
  const cliffOffsets: [number, number, number, number, number][] = [
    [43, 11, -39, 14, 22],
    [39, 8.5, -43, 11, 17],
    [47, 9.5, -34, 10, 19],
  ];
  for (const [cx, cy, cz, w, h] of cliffOffsets) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8), cliffMat);
    slab.position.set(cx, cy, cz);
    slab.rotation.y = -0.78;
    slab.castShadow = castShadows;
    slab.receiveShadow = castShadows;
    group.add(slab);
  }

  // Animated cascading water ribbons
  const sheets: THREE.Mesh[] = [];
  const waterSheetMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff6f5,
    emissive: 0x1c4a4c,
    emissiveIntensity: 0.25,
    roughness: 0.15,
    transparent: true,
    opacity: 0.76,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < 3; i++) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(3.2 - i * 0.6, 20, 4, 12), waterSheetMat);
    sheet.position.set(39.2 + i * 1.4, 9.5, -35.2 + i * 1.1);
    sheet.rotation.y = -0.78;
    sheet.rotation.x = 0.12;
    group.add(sheet);
    sheets.push(sheet);
  }

  // Plunge pool foam ring
  const foamRing = new THREE.Mesh(
    new THREE.RingGeometry(1.8, 5.2, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe2f7f6,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  foamRing.rotation.x = -Math.PI / 2;
  foamRing.position.set(35.0, WATER_LEVEL + 0.06, -31.0);
  group.add(foamRing);

  return { group, sheets };
}

/**
 * Builds the Assam Tea-Slope Watchtower (Machan) at (34, 26).
 */
export function buildTeaWatchtower(castShadows: boolean): THREE.Group {
  const group = new THREE.Group();
  const baseY = groundHeightAt(34, 26);
  group.position.set(34, baseY, 26);

  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x7c6a44, roughness: 0.78 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: 0x6b583a, roughness: 0.92 });

  // 4 tall bamboo corner stilts
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.4, 7);
  for (const [px, pz] of [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ]) {
    const pole = new THREE.Mesh(poleGeo, bambooMat);
    pole.position.set(px, 2.7, pz);
    pole.castShadow = castShadows;
    group.add(pole);
  }

  // Elevated observation deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.18, 3.3), bambooMat);
  deck.position.set(0, 3.3, 0);
  deck.castShadow = castShadows;
  deck.receiveShadow = castShadows;
  group.add(deck);

  // Guardrail
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.1, 0.1), bambooMat);
  for (const side of [-1.55, 1.55]) {
    const r1 = rail.clone();
    r1.position.set(0, 4.1, side);
    group.add(r1);
  }

  // Pyramidal thatch roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.6, 4), thatchMat);
  roof.position.set(0, 6.2, 0);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = castShadows;
  group.add(roof);

  return group;
}

/**
 * Builds the Timber Ferry Ghat landing and the moving Country Boat (Naav).
 */
export function buildFerryGhatAndBoat(
  textures: ProceduralTextureSet,
  castShadows: boolean,
): { ghat: THREE.Group; boat: THREE.Group } {
  const ghat = new THREE.Group();
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x563f2c, roughness: 0.85 });

  // Pier extending from (-7, -36) toward river edge
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.2, 2.4), timberMat);
  deck.position.set(-4.6, 0.85, -36);
  deck.castShadow = castShadows;
  ghat.add(deck);

  for (const px of [-6.4, -4.6, -2.8]) {
    for (const pz of [-37.0, -35.0]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.2, 7), timberMat);
      piling.position.set(px, -0.3, pz);
      ghat.add(piling);
    }
  }

  // River level depth gauge post
  const gauge = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.6, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }),
  );
  gauge.position.set(-2.3, 0.8, -34.7);
  ghat.add(gauge);

  // Moving Country Boat (Naav) - 5-part group
  const boat = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x422d1e, roughness: 0.72 });
  const canopyMat = new THREE.MeshStandardMaterial({
    map: textures.bambooAlbedo,
    color: 0xc2ab85,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });

  const hullPts = [
    new THREE.Vector3(-2.6, 0.35, 0),
    new THREE.Vector3(-1.4, 0.05, 0),
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(1.4, 0.05, 0),
    new THREE.Vector3(2.6, 0.42, 0),
  ];
  const hullGeo = new THREE.BoxGeometry(4.8, 0.42, 1.35);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.16;
  hull.castShadow = castShadows;
  boat.add(hull);

  // Tapered bow and stern
  const prowGeo = new THREE.ConeGeometry(0.68, 1.35, 4);
  const bow = new THREE.Mesh(prowGeo, hullMat);
  bow.rotation.z = -Math.PI / 2;
  bow.rotation.x = Math.PI / 4;
  bow.position.set(2.9, 0.25, 0);
  boat.add(bow);

  const stern = new THREE.Mesh(prowGeo, hullMat);
  stern.rotation.z = Math.PI / 2;
  stern.rotation.x = Math.PI / 4;
  stern.position.set(-2.9, 0.25, 0);
  boat.add(stern);

  // Woven bamboo boat canopy (Chhoi)
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.74, 2.2, 10, 1, true, 0, Math.PI),
    canopyMat,
  );
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.x = -Math.PI / 2;
  canopy.position.set(-0.2, 0.38, 0);
  boat.add(canopy);

  // Boatman silhouette & bamboo pole
  const boatman = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 1.25, 7),
    new THREE.MeshStandardMaterial({ color: 0x3b596b, roughness: 0.8 }),
  );
  boatman.position.set(-1.6, 0.95, 0);
  boat.add(boatman);

  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6), timberMat);
  oar.position.set(-1.5, 0.9, 0.55);
  oar.rotation.x = 0.65;
  boat.add(oar);

  void hullPts;
  return { ghat, boat };
}

/**
 * Builds Mawphlang Sacred Grove standing stone monoliths at (-36, 34).
 */
export function buildSacredGroveMonoliths(
  textures: ProceduralTextureSet,
  castShadows: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    color: 0xd4dad6,
    roughness: 0.9,
  });
  const baseY = groundHeightAt(-36, 34);

  const stones: [number, number, number, number][] = [
    [-36, 34, 3.4, 0.12],
    [-38.2, 35.1, 2.5, -0.08],
    [-33.8, 35.0, 2.4, 0.05],
  ];
  for (const [sx, sz, h, tilt] of stones) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, h, 0.42), stoneMat);
    pillar.position.set(sx, baseY + h / 2 - 0.15, sz);
    pillar.rotation.z = tilt;
    pillar.rotation.y = 0.45;
    pillar.castShadow = castShadows;
    pillar.receiveShadow = castShadows;
    group.add(pillar);
  }

  // Flat sacrificial/ritual table stone
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.35, 0.28, 7), stoneMat);
  slab.position.set(-36, baseY + 0.55, 32.3);
  group.add(slab);

  return group;
}

/**
 * Populates instanced bamboo groves, broadleaf rainforest trees, tea shrubs, and river boulders.
 * Uses InstancedMesh with +/-15% scale variation and per-instance color tinting.
 */
export function buildInstancedNature(
  castShadows: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Deterministic pseudo-random generator
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. Broadleaf Rainforest Trees (Multi-lobe organic canopies + buttress trunks)
  const treeCount = 135;
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.44, 4.8, 7);
  trunkGeo.translate(0, 2.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });

  const lobeA = new THREE.IcosahedronGeometry(2.1, 1);
  lobeA.scale(1.2, 0.85, 1.15);
  lobeA.translate(0, 5.2, 0);
  const lobeB = new THREE.IcosahedronGeometry(1.65, 1);
  lobeB.translate(-1.25, 4.7, 0.75);
  const lobeC = new THREE.IcosahedronGeometry(1.55, 1);
  lobeC.translate(1.15, 4.85, -0.8);
  const crownGeo = mergeGeometries([lobeA, lobeB, lobeC]);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = castShadows;
  crowns.castShadow = castShadows;
  crowns.receiveShadow = castShadows;

  let placedTrees = 0;
  let attempts = 0;
  while (placedTrees < treeCount && attempts < 1400) {
    attempts++;
    const x = (rand() - 0.5) * 185;
    const z = (rand() - 0.5) * 185;
    if (riverSignedDistance(x, z) < 3.8) continue;
    if (Math.hypot(x + 28, z + 8) < 16) continue;
    if (Math.hypot(x + 14, z - 16) < 7) continue;
    if (Math.hypot(x - 3.4, z - 6) < 7) continue;
    if (Math.hypot(x - 34, z - 26) < 11) continue;

    const y = groundHeightAt(x, z);
    if (y < 0.9) continue;

    const s = 0.82 + rand() * 0.48;
    // Sink trunk slightly (-0.45m) so steep hillsides never show floating roots
    dummy.position.set(x, y - 0.45, z);
    dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
    dummy.scale.set(s, s * (0.9 + rand() * 0.3), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(placedTrees, dummy.matrix);
    crowns.setMatrixAt(placedTrees, dummy.matrix);

    color.setRGB(0.09 + rand() * 0.06, 0.24 + rand() * 0.12, 0.08 + rand() * 0.05);
    crowns.setColorAt(placedTrees, color);
    placedTrees++;
  }
  trunks.count = placedTrees;
  crowns.count = placedTrees;
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  // 2. Bamboo Culms with Leafy Crowns (dense clusters along lower Assam foothills)
  const bambooCount = 180;
  const culmGeo = new THREE.CylinderGeometry(0.055, 0.085, 6.8, 6);
  culmGeo.translate(0, 3.2, 0);
  const culmMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 });
  const leafCrownGeo = new THREE.ConeGeometry(0.85, 2.2, 6);
  leafCrownGeo.translate(0, 6.1, 0);
  const leafCrownMat = new THREE.MeshStandardMaterial({ color: 0x2d5c28, roughness: 0.85 });

  const bamboos = new THREE.InstancedMesh(culmGeo, culmMat, bambooCount);
  const bambooLeaves = new THREE.InstancedMesh(leafCrownGeo, leafCrownMat, bambooCount);
  bamboos.castShadow = castShadows;

  let placedBamboo = 0;
  for (let c = 0; c < 30 && placedBamboo < bambooCount; c++) {
    const cx = (rand() - 0.5) * 140;
    const cz = (rand() - 0.5) * 140;
    if (riverSignedDistance(cx, cz) < 3.0) continue;
    if (Math.hypot(cx + 28, cz + 8) < 15) continue;
    if (Math.hypot(cx + 14, cz - 16) < 7) continue;

    for (let k = 0; k < 6 && placedBamboo < bambooCount; k++) {
      const bx = cx + (rand() - 0.5) * 2.2;
      const bz = cz + (rand() - 0.5) * 2.2;
      const by = groundHeightAt(bx, bz);
      if (by < 0.75) continue;

      dummy.position.set(bx, by - 0.3, bz);
      dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
      const scale = 0.8 + rand() * 0.45;
      dummy.scale.set(1, scale, 1);
      dummy.updateMatrix();
      bamboos.setMatrixAt(placedBamboo, dummy.matrix);
      bambooLeaves.setMatrixAt(placedBamboo, dummy.matrix);
      color.setRGB(0.26 + rand() * 0.1, 0.42 + rand() * 0.1, 0.16 + rand() * 0.05);
      bamboos.setColorAt(placedBamboo, color);
      placedBamboo++;
    }
  }
  bamboos.count = placedBamboo;
  bambooLeaves.count = placedBamboo;
  bamboos.instanceMatrix.needsUpdate = true;
  bambooLeaves.instanceMatrix.needsUpdate = true;
  if (bamboos.instanceColor) bamboos.instanceColor.needsUpdate = true;
  bamboos.computeBoundingSphere();
  bambooLeaves.computeBoundingSphere();
  group.add(bamboos, bambooLeaves);

  // 3. Assam Tea Shrubs on Contour Slope around (34, 26)
  const teaCount = 96;
  const teaGeo = new THREE.DodecahedronGeometry(0.68, 0);
  teaGeo.scale(1.25, 0.72, 1.25);
  teaGeo.translate(0, 0.25, 0);
  const teaMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  const teaMesh = new THREE.InstancedMesh(teaGeo, teaMat, teaCount);

  let teaIdx = 0;
  for (let ring = 0; ring < 6; ring++) {
    const r = 4.5 + ring * 2.1;
    for (let a = 0; a < 16 && teaIdx < teaCount; a++) {
      const ang = (a / 16) * Math.PI * 1.45 - 0.4;
      const tx = 34 + Math.cos(ang) * r;
      const tz = 26 + Math.sin(ang) * r;
      if (riverSignedDistance(tx, tz) < 2.2) continue;
      const ty = groundHeightAt(tx, tz);
      dummy.position.set(tx, ty - 0.18, tz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(0.85 + rand() * 0.3);
      dummy.updateMatrix();
      teaMesh.setMatrixAt(teaIdx, dummy.matrix);
      color.setRGB(0.13 + rand() * 0.06, 0.36 + rand() * 0.1, 0.12 + rand() * 0.04);
      teaMesh.setColorAt(teaIdx, color);
      teaIdx++;
    }
  }
  teaMesh.count = teaIdx;
  teaMesh.instanceMatrix.needsUpdate = true;
  if (teaMesh.instanceColor) teaMesh.instanceColor.needsUpdate = true;
  teaMesh.computeBoundingSphere();
  group.add(teaMesh);

  // 4. Grounded Riverbank Boulders (anchored right along actual riverHalfWidth + embedded -0.35m)
  const rockCount = 70;
  const rockGeo = new THREE.DodecahedronGeometry(0.82, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);

  let rIdx = 0;
  for (let i = 0; i < 400 && rIdx < rockCount; i++) {
    const z = (rand() - 0.5) * 140;
    const side = i % 2 === 0 ? 1 : -1;
    const hw = riverHalfWidth(z);
    const x = riverCenterX(z) + side * (hw + 0.4 + rand() * 2.2);
    if (Math.abs(z - 6) < 3.5) continue;
    const y = groundHeightAt(x, z);
    dummy.position.set(x, y - 0.35, z);
    dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
    dummy.scale.set(0.75 + rand() * 0.85, 0.55 + rand() * 0.5, 0.75 + rand() * 0.85);
    dummy.updateMatrix();
    rocks.setMatrixAt(rIdx, dummy.matrix);
    const tone = 0.25 + rand() * 0.12;
    color.setRGB(tone, tone + 0.03, tone);
    rocks.setColorAt(rIdx, color);
    rIdx++;
  }
  rocks.count = rIdx;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  group.add(rocks);

  // 5. Understory Fern & Grass Tufts (adds tactile foreground micro-detail)
  const fernCount = 320;
  const fernA = new THREE.ConeGeometry(0.45, 0.65, 5);
  fernA.rotateX(0.4);
  fernA.translate(0, 0.2, 0.15);
  const fernB = new THREE.ConeGeometry(0.42, 0.6, 5);
  fernB.rotateX(-0.4);
  fernB.translate(0, 0.2, -0.15);
  const fernGeo = mergeGeometries([fernA, fernB]);
  const fernMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
  const ferns = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);

  let fIdx = 0;
  for (let i = 0; i < 900 && fIdx < fernCount; i++) {
    const fx = (rand() - 0.5) * 120;
    const fz = (rand() - 0.5) * 120;
    if (riverSignedDistance(fx, fz) < 1.2) continue;
    const fy = groundHeightAt(fx, fz);
    if (fy < 0.4) continue;
    dummy.position.set(fx, fy - 0.12, fz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.75 + rand() * 0.7);
    dummy.updateMatrix();
    ferns.setMatrixAt(fIdx, dummy.matrix);
    color.setRGB(0.14 + rand() * 0.08, 0.34 + rand() * 0.12, 0.11 + rand() * 0.05);
    ferns.setColorAt(fIdx, color);
    fIdx++;
  }
  ferns.count = fIdx;
  ferns.instanceMatrix.needsUpdate = true;
  if (ferns.instanceColor) ferns.instanceColor.needsUpdate = true;
  ferns.computeBoundingSphere();
  group.add(ferns);

  return group;
}

/**
 * Builds an articulated 7-part Explorer or Villager character with bottom-center pivot
 * and contact shadow disc.
 */
export function buildCharacterRig(
  opts: {
    shirtColor: number;
    wrapColor: number;
    hasBambooHat: boolean;
    hasBackpack: boolean;
  },
  textures: ProceduralTextureSet,
  castShadows: boolean,
): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  bodyGroup: THREE.Group;
} {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xba8866, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.82 });
  const wrapMat = new THREE.MeshStandardMaterial({ color: opts.wrapColor, roughness: 0.86 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2c241e, roughness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 0.9 });

  // Legs (pivoted at hip y = 0.72)
  const legGeo = new THREE.CylinderGeometry(0.08, 0.065, 0.72, 7);
  legGeo.translate(0, -0.36, 0);
  const leftLeg = new THREE.Mesh(legGeo, bootMat);
  leftLeg.position.set(-0.12, 0.72, 0);
  leftLeg.castShadow = castShadows;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, bootMat);
  rightLeg.position.set(0.12, 0.72, 0);
  rightLeg.castShadow = castShadows;
  bodyGroup.add(rightLeg);

  // Torso tunic
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.66, 8), shirtMat);
  torso.position.set(0, 1.05, 0);
  torso.castShadow = castShadows;
  bodyGroup.add(torso);

  // Woven regional shawl/wrap
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.24, 0.28, 8), wrapMat);
  wrap.position.set(0, 0.84, 0);
  bodyGroup.add(wrap);

  // Arms
  const armGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.56, 6);
  armGeo.translate(0, -0.26, 0);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.26, 1.32, 0);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(0.26, 1.32, 0);
  bodyGroup.add(rightArm);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skinMat);
  head.position.set(0, 1.54, 0);
  head.castShadow = castShadows;
  bodyGroup.add(head);

  // Optional woven bamboo Japi / Khasi rain hat
  if (opts.hasBambooHat) {
    const hatMat = new THREE.MeshStandardMaterial({
      map: textures.bambooAlbedo,
      color: 0xd8c196,
      roughness: 0.86,
    });
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.18, 14), hatMat);
    hat.position.set(0, 1.68, 0);
    hat.castShadow = castShadows;
    bodyGroup.add(hat);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hair.position.set(0, 1.56, -0.02);
    bodyGroup.add(hair);
  }

  // Optional Field Explorer Backpack
  if (opts.hasBackpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.42, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x3b4d3f, roughness: 0.85 }),
    );
    pack.position.set(0, 1.1, -0.22);
    bodyGroup.add(pack);
  }

  // Soft radial contact shadow grounded at bottom-center
  group.add(createContactShadow(textures.contactShadowTex, 0.55));

  return { group, leftLeg, rightLeg, leftArm, rightArm, bodyGroup };
}
