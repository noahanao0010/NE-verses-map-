import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD_EXTENT_RADIUS } from '../sim/terrain';
import {
  ProjectedBuilding,
  ProjectedPolygon,
  ProjectedPolyline,
  ProjectedTwinScene,
  SurfaceVisualMode,
  TwinTerrainField,
  distanceToPolylineXZ,
  pointInPolygonXZ,
} from '../sim/realWorldTwin';
import { ProceduralTextureSet } from './textures';
import { LoadedTwinBundle } from './twinLoader';

/**
 * Builds the 480m x 480m real-world DEM terrain mesh draped with the stitched satellite orthophoto.
 */
export function buildTwinTerrainMesh(
  bundle: LoadedTwinBundle,
  textures: ProceduralTextureSet,
  maxAnisotropy: number,
  surfaceMode: SurfaceVisualMode,
  castReceiveShadows: boolean,
): {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  satTexture: THREE.CanvasTexture;
} {
  const size = WORLD_EXTENT_RADIUS * 2;
  const segs = 184;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const field = bundle.terrainField;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = field.heightAt(x, z);
    pos.setY(i, y);

    const slope = field.slopeDegAt(x, z);
    if (slope > 32) {
      c.setRGB(0.24, 0.25, 0.23);
    } else if (slope > 18) {
      c.setRGB(0.18, 0.29, 0.16);
    } else {
      c.setRGB(0.15, 0.30, 0.14);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const satTexture = new THREE.CanvasTexture(bundle.satelliteCanvas);
  satTexture.colorSpace = THREE.SRGBColorSpace;
  satTexture.anisotropy = Math.min(8, maxAnisotropy);
  satTexture.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map: surfaceMode === 'biome' ? textures.terrainAlbedo : satTexture,
    color: surfaceMode === 'hybrid' ? 0xdbe7dc : 0xffffff,
    vertexColors: surfaceMode !== 'satellite',
    roughness: 0.88,
    metalness: 0.03,
    bumpMap: textures.terrainBump,
    bumpScale: 0.18,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = castReceiveShadows;
  return { mesh, material, satTexture };
}

/**
 * Extrudes real-world OpenStreetMap building footprints on top of the DEM terrain,
 * styled with Northeast vernacular materials, sloped tin/thatch roofs, stilt foundations, and night windows.
 */
export function buildTwinBuildings(
  projected: ProjectedTwinScene,
  field: TwinTerrainField,
  textures: ProceduralTextureSet,
  castShadows: boolean,
  lanternMaterials: THREE.MeshStandardMaterial[],
  wetMaterials: THREE.MeshStandardMaterial[],
): THREE.Group {
  const group = new THREE.Group();

  const wallPalette = [0xc9b896, 0xbca786, 0xd4c8b0, 0xa89272, 0xc3b59b];
  const roofPalette = [0x5d4338, 0x3b5856, 0x6f5b3e, 0x4b5660, 0x7c4536];

  const wallMats = wallPalette.map(
    (col) =>
      new THREE.MeshStandardMaterial({
        map: textures.bambooAlbedo,
        bumpMap: textures.bambooBump,
        bumpScale: 0.04,
        color: col,
        roughness: 0.84,
        metalness: 0.03,
      }),
  );

  const roofMats = roofPalette.map((col, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      map: idx % 3 === 2 ? textures.thatchAlbedo : textures.tinAlbedo,
      bumpMap: textures.tinBump,
      bumpScale: 0.05,
      color: idx % 3 === 2 ? 0xffffff : col,
      roughness: idx % 3 === 2 ? 0.9 : 0.48,
      metalness: idx % 3 === 2 ? 0.02 : 0.34,
    });
    wetMaterials.push(mat);
    return mat;
  });

  const foundationMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    color: 0x7e807b,
    roughness: 0.92,
  });

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xff9a3c,
    emissiveIntensity: 0.0,
    roughness: 0.35,
  });
  lanternMaterials.push(lanternMat);

  for (let i = 0; i < projected.buildings.length; i++) {
    const b: ProjectedBuilding = projected.buildings[i];
    if (b.polygonXZ.length < 3) continue;

    // Sample terrain across all footprint corners so mountain-slope structures never float
    let minGround = Infinity;
    let maxGround = -Infinity;
    for (const [px, pz] of b.polygonXZ) {
      const gh = field.heightAt(px, pz);
      if (gh < minGround) minGround = gh;
      if (gh > maxGround) maxGround = gh;
    }
    const centerGround = field.heightAt(b.centerX, b.centerZ);
    const baseFloorY = Math.max(centerGround, maxGround - 0.35);
    const foundationDepth = Math.max(1.2, baseFloorY - minGround + 1.4);

    // Build Shape in local coordinates around (centerX, centerZ)
    // ExtrudeGeometry extrudes along +Z; after rotateX(-PI/2), shape (x, y) -> (x, +extrudeZ, -y)!
    // Therefore use shape.lineTo(dx, -dz) so world Z aligns 1:1!
    const shape = new THREE.Shape();
    const pts = b.polygonXZ;
    shape.moveTo(pts[0][0] - b.centerX, -(pts[0][1] - b.centerZ));
    for (let p = 1; p < pts.length; p++) {
      shape.lineTo(pts[p][0] - b.centerX, -(pts[p][1] - b.centerZ));
    }
    shape.closePath();

    const buildingGroup = new THREE.Group();
    buildingGroup.position.set(b.centerX, baseFloorY, b.centerZ);

    // 1. Slope-anchored Stone/Timber Plinth Foundation
    const plinthGeo = new THREE.ExtrudeGeometry(shape, {
      depth: foundationDepth,
      bevelEnabled: false,
    });
    plinthGeo.rotateX(-Math.PI / 2);
    const plinth = new THREE.Mesh(plinthGeo, foundationMat);
    plinth.position.y = -foundationDepth + 0.05;
    plinth.receiveShadow = castShadows;
    buildingGroup.add(plinth);

    // 2. Exact Footprint Wall Mass
    const wallMat = wallMats[i % wallMats.length];
    const wallGeo = new THREE.ExtrudeGeometry(shape, {
      depth: b.heightMeters,
      bevelEnabled: false,
    });
    wallGeo.rotateX(-Math.PI / 2);
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.castShadow = castShadows;
    wallMesh.receiveShadow = castShadows;
    buildingGroup.add(wallMesh);

    // 3. Pitched / Hip Roof Cap aligned to dominant footprint orientation
    const roofMat = roofMats[i % roofMats.length];
    const isLargeHall = b.width > 16 && b.depth > 12;
    if (isLargeHall || b.roofShape === 'flat') {
      const capGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.35,
        bevelEnabled: true,
        bevelThickness: 0.14,
        bevelSize: 0.25,
        bevelSegments: 1,
      });
      capGeo.rotateX(-Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, roofMat);
      cap.position.y = b.heightMeters;
      cap.castShadow = castShadows;
      buildingGroup.add(cap);
    } else {
      const roofGroup = new THREE.Group();
      roofGroup.position.y = b.heightMeters;
      roofGroup.rotation.y = -b.orientationRad;
      const roofH = Math.min(2.6, Math.max(1.1, Math.min(b.width, b.depth) * 0.28));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.74, roofH, 4), roofMat);
      cone.rotation.y = Math.PI / 4;
      cone.scale.set(b.width + 0.65, 1, b.depth + 0.65);
      cone.position.y = roofH * 0.5;
      cone.castShadow = castShadows;
      roofGroup.add(cone);
      buildingGroup.add(roofGroup);
    }

    // 4. Dusk/Night Window Accents on select foreground structures
    if (i % 2 === 0 && b.width >= 3.2) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(1.4, b.width * 0.32), 0.72, b.depth * 0.92 + 0.18),
        lanternMat,
      );
      win.rotation.y = -b.orientationRad;
      win.position.y = Math.min(1.6, b.heightMeters * 0.52);
      buildingGroup.add(win);
    }

    group.add(buildingGroup);
  }

  return group;
}

/**
 * Builds terrain-hugging road ribbons and woven Living Root / Timber bridges from real OSM vectors.
 */
export function buildTwinRoadsAndBridges(
  projected: ProjectedTwinScene,
  field: TwinTerrainField,
  textures: ProceduralTextureSet,
  castShadows: boolean,
): THREE.Group {
  const group = new THREE.Group();

  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x52575b,
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const trailMat = new THREE.MeshStandardMaterial({
    color: 0x7c5b40,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const roadGeos: THREE.BufferGeometry[] = [];
  const trailGeos: THREE.BufferGeometry[] = [];

  for (const road of projected.roads) {
    const isFootpath =
      road.kind === 'footway' ||
      road.kind === 'path' ||
      road.kind === 'steps' ||
      road.kind === 'pedestrian' ||
      road.kind === 'track';
    const halfWidth =
      road.kind === 'primary' || road.kind === 'trunk'
        ? 2.8
        : road.kind === 'secondary' || road.kind === 'tertiary'
          ? 2.2
          : isFootpath
            ? 0.95
            : 1.65;

    // Resample segments so ribbons hug hills cleanly
    const sampled: Array<[number, number]> = [];
    for (let i = 0; i < road.pointsXZ.length - 1; i++) {
      const [ax, az] = road.pointsXZ[i];
      const [bx, bz] = road.pointsXZ[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(segLen / 4.5));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        sampled.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
    }
    sampled.push(road.pointsXZ[road.pointsXZ.length - 1]);
    if (sampled.length < 2) continue;

    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < sampled.length; i++) {
      const [px, pz] = sampled[i];
      const prev = sampled[Math.max(0, i - 1)];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      const tx = next[0] - prev[0];
      const tz = next[1] - prev[1];
      const len = Math.max(0.001, Math.hypot(tx, tz));
      const nx = -tz / len;
      const nz = tx / len;

      const lx = px + nx * halfWidth;
      const lz = pz + nz * halfWidth;
      const rx = px - nx * halfWidth;
      const rz = pz - nz * halfWidth;
      const ly = field.heightAt(lx, lz) + 0.1;
      const ry = field.heightAt(rx, rz) + 0.1;

      positions.push(lx, ly, lz, rx, ry, rz);
      if (i > 0) {
        const v0 = (i - 1) * 2;
        const v1 = v0 + 1;
        const v2 = i * 2;
        const v3 = v2 + 1;
        indices.push(v0, v2, v1, v1, v2, v3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    if (isFootpath) {
      trailGeos.push(geo);
    } else {
      roadGeos.push(geo);
    }
  }

  if (roadGeos.length > 0) {
    const mergedRoads = mergeGeometries(roadGeos);
    if (mergedRoads) {
      const m = new THREE.Mesh(mergedRoads, roadMat);
      m.receiveShadow = castShadows;
      group.add(m);
    }
  }
  if (trailGeos.length > 0) {
    const mergedTrails = mergeGeometries(trailGeos);
    if (mergedTrails) {
      const m = new THREE.Mesh(mergedTrails, trailMat);
      m.receiveShadow = castShadows;
      group.add(m);
    }
  }

  // Real-World Mapped Bridges using our Living Root / Timber Arch craft
  const rootMat = new THREE.MeshStandardMaterial({
    color: 0x4d3b2b,
    roughness: 0.85,
    bumpMap: textures.bambooBump,
    bumpScale: 0.08,
  });
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x6f5539, roughness: 0.82 });

  for (const br of projected.bridges) {
    if (br.pointsXZ.length < 2) continue;
    const start = br.pointsXZ[0];
    const end = br.pointsXZ[br.pointsXZ.length - 1];
    const h0 = field.heightAt(start[0], start[1]);
    const h1 = field.heightAt(end[0], end[1]);
    const dx = end[0] - start[0];
    const dz = end[1] - start[1];
    const spanLen = Math.max(2, Math.hypot(dx, dz));
    const nx = -dz / spanLen;
    const nz = dx / spanLen;

    for (const side of [-1.15, 1.15]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const bx = start[0] + dx * t + nx * side;
        const bz = start[1] + dz * t + nz * side;
        const by = h0 * (1 - t) + h1 * t + Math.sin(t * Math.PI) * 0.9 + 0.55;
        pts.push(new THREE.Vector3(bx, by, bz));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.14, 6, false), rootMat);
      cable.castShadow = castShadows;
      group.add(cable);
    }

    const steps = Math.max(6, Math.min(28, Math.floor(spanLen / 0.7)));
    const slatGeo = new THREE.BoxGeometry(0.42, 0.14, 2.3);
    const yaw = Math.atan2(dx, dz);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = start[0] + dx * t;
      const sz = start[1] + dz * t;
      const sy = h0 * (1 - t) + h1 * t + Math.sin(t * Math.PI) * 0.9 + 0.35;
      const slat = new THREE.Mesh(slatGeo, plankMat);
      slat.position.set(sx, sy, sz);
      slat.rotation.y = yaw + Math.PI / 2;
      group.add(slat);
    }
  }

  return group;
}

/**
 * Builds real-world lakes, moats, and river waterways using our animated PBR water shader.
 */
export function buildTwinWaterSystems(
  projected: ProjectedTwinScene,
  field: TwinTerrainField,
  isSoftwareGl: boolean,
): {
  group: THREE.Group;
  uniforms: { uTime: { value: number }; uWetness: { value: number } };
  boatAnchor: { x: number; y: number; z: number; yaw: number } | null;
} {
  const group = new THREE.Group();
  const uniforms = {
    uTime: { value: 0 },
    uWetness: { value: 0.25 },
  };

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b5c58,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: isSoftwareGl ? 0.3 : 0.9,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });

  waterMat.onBeforeCompile = (shader) => {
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
         transformed.y += sin(wp.z * 0.6 + uTime * 2.1) * 0.035;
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
         float streak = sin(vWorldPos.z * 1.4 + uTime * 2.8 + sin(vWorldPos.x * 0.9)) * 0.5 + 0.5;
         float foam = smoothstep(0.86, 0.99, streak) * (0.14 + uWetness * 0.16);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.88, 0.87), foam);`,
      );
  };

  let boatAnchor: { x: number; y: number; z: number; yaw: number } | null = null;

  // 1. Real Lakes / Moats / Ponds (Water Polygons)
  for (const wp of projected.waterPolygons) {
    if (wp.pointsXZ.length < 3) continue;
    let avgY = 0;
    for (const [px, pz] of wp.pointsXZ) {
      avgY += field.heightAt(px, pz);
    }
    avgY = avgY / wp.pointsXZ.length + 0.22;

    const shape = new THREE.Shape();
    shape.moveTo(wp.pointsXZ[0][0], -wp.pointsXZ[0][1]);
    for (let i = 1; i < wp.pointsXZ.length; i++) {
      shape.lineTo(wp.pointsXZ[i][0], -wp.pointsXZ[i][1]);
    }
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMat);
    mesh.position.y = avgY;
    group.add(mesh);

    if (!boatAnchor) {
      const c = wp.pointsXZ[0];
      const c2 = wp.pointsXZ[Math.min(1, wp.pointsXZ.length - 1)];
      boatAnchor = {
        x: (c[0] + c2[0]) * 0.5,
        y: avgY,
        z: (c[1] + c2[1]) * 0.5,
        yaw: 0.6,
      };
    }
  }

  // 2. Real Rivers / Streams (Waterway Ribbons)
  const streamGeos: THREE.BufferGeometry[] = [];
  for (const ww of projected.waterways) {
    const hw = ww.kind === 'river' ? 5.2 : ww.kind === 'canal' ? 3.2 : 1.8;
    const pts = ww.pointsXZ;
    if (pts.length < 2) continue;

    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tx = next[0] - prev[0];
      const tz = next[1] - prev[1];
      const len = Math.max(0.001, Math.hypot(tx, tz));
      const nx = -tz / len;
      const nz = tx / len;

      const y = field.heightAt(px, pz) + 0.16;
      positions.push(px + nx * hw, y, pz + nz * hw, px - nx * hw, y, pz - nz * hw);
      if (i > 0) {
        const v0 = (i - 1) * 2;
        indices.push(v0, i * 2, v0 + 1, v0 + 1, i * 2, i * 2 + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    streamGeos.push(geo);

    if (!boatAnchor) {
      const mid = pts[Math.floor(pts.length / 2)];
      boatAnchor = {
        x: mid[0],
        y: field.heightAt(mid[0], mid[1]) + 0.16,
        z: mid[1],
        yaw: 0.3,
      };
    }
  }

  if (streamGeos.length > 0) {
    const merged = mergeGeometries(streamGeos);
    if (merged) {
      group.add(new THREE.Mesh(merged, waterMat));
    }
  }

  return { group, uniforms, boatAnchor };
}

/**
 * Places instanced rainforest trees, bamboo clusters, and ferns using BOTH real-world
 * satellite orthophoto green signature and OSM forest/park polygons, excluding buildings/roads/water.
 */
export function buildTwinFoliage(
  bundle: LoadedTwinBundle,
  castShadows: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const field = bundle.terrainField;
  const proj = bundle.projected;

  const half = WORLD_EXTENT_RADIUS;
  const rgba = bundle.satelliteSampleRgba;
  const sSize = bundle.sampleSize;

  let seed = Math.abs(Math.round(bundle.centerLat * 10000 + bundle.centerLon * 10000)) || 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const isVegetationSpot = (x: number, z: number): boolean => {
    // Reject near buildings
    for (const b of proj.buildings) {
      if (Math.hypot(x - b.centerX, z - b.centerZ) < Math.max(b.width, b.depth) * 0.68 + 1.5) {
        return false;
      }
    }
    // Reject near roads or bridges
    for (const r of proj.roads) {
      if (distanceToPolylineXZ(x, z, r.pointsXZ) < 3.0) return false;
    }
    for (const br of proj.bridges) {
      if (distanceToPolylineXZ(x, z, br.pointsXZ) < 3.0) return false;
    }
    // Reject inside lakes/waterways
    for (const wp of proj.waterPolygons) {
      if (pointInPolygonXZ(x, z, wp.pointsXZ)) return false;
    }
    for (const ww of proj.waterways) {
      if (distanceToPolylineXZ(x, z, ww.pointsXZ) < 3.6) return false;
    }

    // Check OSM explicit forest / wood / park polygons first
    for (const ga of proj.greenAreas) {
      if (pointInPolygonXZ(x, z, ga.pointsXZ)) return true;
    }

    // Otherwise sample real satellite RGB pixel!
    const u = Math.max(0, Math.min(0.999, (x + half) / (half * 2)));
    const v = Math.max(0, Math.min(0.999, (z + half) / (half * 2)));
    const px = Math.floor(u * (sSize - 1));
    const py = Math.floor(v * (sSize - 1));
    const idx = (py * sSize + px) * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const lum = (r + g + b) / 3;
    // Deep forest / canopy green signature on Esri World Imagery
    return g >= r * 1.03 && g >= b * 1.05 && lum > 22 && lum < 195;
  };

  // 1. Multi-lobe Broadleaf Trees
  const treeCount = 140;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.38, 4.4, 7);
  trunkGeo.translate(0, 2.0, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });

  const lobeA = new THREE.IcosahedronGeometry(1.9, 1);
  lobeA.scale(1.15, 0.85, 1.1);
  lobeA.translate(0, 4.8, 0);
  const lobeB = new THREE.IcosahedronGeometry(1.45, 1);
  lobeB.translate(-1.1, 4.4, 0.65);
  const lobeC = new THREE.IcosahedronGeometry(1.35, 1);
  lobeC.translate(1.0, 4.5, -0.7);
  const crownGeo = mergeGeometries([lobeA, lobeB, lobeC]);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = castShadows;
  crowns.castShadow = castShadows;

  let placedTrees = 0;
  for (let i = 0; i < 1600 && placedTrees < treeCount; i++) {
    const x = (rand() - 0.5) * 340;
    const z = (rand() - 0.5) * 340;
    if (!isVegetationSpot(x, z)) continue;

    const y = field.heightAt(x, z);
    const s = 0.78 + rand() * 0.45;
    dummy.position.set(x, y - 0.45, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.9 + rand() * 0.25), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(placedTrees, dummy.matrix);
    crowns.setMatrixAt(placedTrees, dummy.matrix);
    color.setRGB(0.11 + rand() * 0.06, 0.26 + rand() * 0.11, 0.10 + rand() * 0.05);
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

  // 2. Bamboo Culms along green ridges & stream banks
  const bambooCount = 120;
  const culmGeo = new THREE.CylinderGeometry(0.05, 0.08, 6.0, 5);
  culmGeo.translate(0, 2.8, 0);
  const culmMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  const leafGeo = new THREE.ConeGeometry(0.75, 1.9, 5);
  leafGeo.translate(0, 5.4, 0);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d5c28, roughness: 0.85 });

  const bamboos = new THREE.InstancedMesh(culmGeo, culmMat, bambooCount);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, bambooCount);

  let placedBamboo = 0;
  for (let c = 0; c < 45 && placedBamboo < bambooCount; c++) {
    const cx = (rand() - 0.5) * 260;
    const cz = (rand() - 0.5) * 260;
    if (!isVegetationSpot(cx, cz)) continue;
    for (let k = 0; k < 4 && placedBamboo < bambooCount; k++) {
      const bx = cx + (rand() - 0.5) * 2.0;
      const bz = cz + (rand() - 0.5) * 2.0;
      const by = field.heightAt(bx, bz);
      dummy.position.set(bx, by - 0.3, bz);
      dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
      dummy.scale.set(1, 0.8 + rand() * 0.38, 1);
      dummy.updateMatrix();
      bamboos.setMatrixAt(placedBamboo, dummy.matrix);
      leaves.setMatrixAt(placedBamboo, dummy.matrix);
      color.setRGB(0.26 + rand() * 0.08, 0.42 + rand() * 0.09, 0.16 + rand() * 0.05);
      bamboos.setColorAt(placedBamboo, color);
      placedBamboo++;
    }
  }
  bamboos.count = placedBamboo;
  leaves.count = placedBamboo;
  bamboos.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  if (bamboos.instanceColor) bamboos.instanceColor.needsUpdate = true;
  bamboos.computeBoundingSphere();
  leaves.computeBoundingSphere();
  group.add(bamboos, leaves);

  return group;
}
