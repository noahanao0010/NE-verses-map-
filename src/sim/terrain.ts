export type BiomeId =
  | 'river_channel'
  | 'riverbank'
  | 'village_terrace'
  | 'bamboo_grove'
  | 'rainforest_hill'
  | 'waterfall_gorge';

export const WATER_LEVEL = 0.0;
export const WORLD_PLAYABLE_RADIUS = 115;
export const WORLD_EXTENT_RADIUS = 240;

/**
 * Deterministic river centerline X coordinate for a given Z coordinate.
 * Models a meandering Brahmaputra tributary cutting between Assam foothills and Khasi slopes.
 */
export function riverCenterX(z: number): number {
  return 11.5 * Math.sin(z * 0.032) + 4.0 * Math.cos(z * 0.017) + 2.0;
}

/**
 * Half-width of the river channel at a given Z coordinate.
 */
export function riverHalfWidth(z: number): number {
  return 6.2 + 1.4 * Math.sin(z * 0.055 + 0.8);
}

/**
 * Signed distance from (x, z) to the river edge. Negative = inside channel, positive = on land.
 */
export function riverSignedDistance(x: number, z: number): number {
  const cx = riverCenterX(z);
  const hw = riverHalfWidth(z);
  return Math.abs(x - cx) - hw;
}

export function isInRiver(x: number, z: number): boolean {
  return riverSignedDistance(x, z) < 0;
}

/**
 * Smooth 2D value noise helper for deterministic terrain relief without external heightmaps.
 */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const v00 = hash2(ix, iz);
  const v10 = hash2(ix + 1, iz);
  const v01 = hash2(ix, iz + 1);
  const v11 = hash2(ix + 1, iz + 1);

  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

function gaussianBump(x: number, z: number, cx: number, cz: number, radius: number, height: number): number {
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  return height * Math.exp(-d2 / (2 * radius * radius));
}

function flattenPad(
  baseHeight: number,
  x: number,
  z: number,
  cx: number,
  cz: number,
  flatRadius: number,
  blendRadius: number,
  targetHeight: number,
): number {
  const d = Math.hypot(x - cx, z - cz);
  if (d <= flatRadius) return targetHeight;
  if (d >= blendRadius) return baseHeight;
  const t = smoothstep((d - flatRadius) / (blendRadius - flatRadius));
  return targetHeight * (1 - t) + baseHeight * t;
}

/**
 * Ground elevation in meters at world coordinates (x, z).
 * Represents a designed Assam-Meghalaya vertical slice (0m = river datum).
 */
export function groundHeightAt(x: number, z: number): number {
  const rDist = riverSignedDistance(x, z);

  // Base undulating hills: steeper on eastern Meghalaya escarpment (+X), gentler on Assam plains (-X)
  const hillBase =
    fbm2D(x * 0.018 + 3.1, z * 0.018 - 1.7, 4) * 10.5 +
    fbm2D(x * 0.055 - 2.0, z * 0.055 + 4.3, 3) * 2.4;

  // Regional elevation ramp: Khasi plateau rises eastward & southward
  const eastPlateau = Math.max(0, (x - 14) * 0.16);
  const farRim = Math.max(0, (Math.hypot(x, z) - 96) * 0.24);

  let h = 1.2 + hillBase * 0.58 + eastPlateau + farRim;

  // Waterfall cliff escarpment at (42, -36)
  h += gaussianBump(x, z, 48, -42, 16, 22.0);
  // Plunge pool depression at base of waterfall (34, -30)
  const poolDist = Math.hypot(x - 34, z + 30);
  if (poolDist < 12) {
    const t = 1 - smoothstep(poolDist / 12);
    h = h * (1 - t) + (-1.1) * t;
  }

  // Tea-slope terraced hill at (34, 26)
  const teaHill = gaussianBump(x, z, 36, 26, 18, 7.5);
  h += Math.round(teaHill * 1.4) / 1.4 * 0.5 + teaHill * 0.5;

  // Flatten village terrace around (-28, -8) for stilt & Assam-type homes
  h = flattenPad(h, x, z, -28, -8, 13, 24, 3.1);

  // Flatten player spawn trail pad (-14, 16)
  h = flattenPad(h, x, z, -14, 16, 6, 15, 2.2);

  // Flatten market crossing (18, 4)
  h = flattenPad(h, x, z, 18, 4, 6.5, 14, 2.5);

  // Flatten Sacred Grove clearing (-36, 34)
  h = flattenPad(h, x, z, -36, 34, 8, 17, 4.4);

  // Carve river channel smoothly
  if (rDist < 5.5) {
    const bankFactor = smoothstep(Math.max(0, Math.min(1, (rDist + 2.2) / 7.7)));
    const bedDepth = -2.2 + 0.35 * Math.sin(x * 0.4 + z * 0.3);
    h = bedDepth * (1 - bankFactor) + h * bankFactor;
  }

  return h;
}

/**
 * Estimates terrain slope in degrees at (x, z) using central finite differences.
 */
export function terrainSlopeDegAt(x: number, z: number): number {
  const eps = 0.75;
  const hx1 = groundHeightAt(x + eps, z);
  const hx0 = groundHeightAt(x - eps, z);
  const hz1 = groundHeightAt(x, z + eps);
  const hz0 = groundHeightAt(x, z - eps);
  const dx = (hx1 - hx0) / (2 * eps);
  const dz = (hz1 - hz0) / (2 * eps);
  const grad = Math.hypot(dx, dz);
  return (Math.atan(grad) * 180) / Math.PI;
}

/**
 * Classifies the ecological biome at (x, z) for shader/vegetation/HUD context.
 */
export function classifyBiomeAt(x: number, z: number): BiomeId {
  const h = groundHeightAt(x, z);
  const rDist = riverSignedDistance(x, z);

  if (Math.hypot(x - 36, z + 32) < 18) {
    return 'waterfall_gorge';
  }
  if (rDist < 0.2 || h < WATER_LEVEL + 0.15) {
    return 'river_channel';
  }
  if (Math.hypot(x + 28, z + 8) < 20) {
    return 'village_terrace';
  }
  if (rDist < 7.5) {
    return 'riverbank';
  }
  if (h > 8.2 || Math.hypot(x + 36, z - 34) < 20) {
    return 'rainforest_hill';
  }
  return 'bamboo_grove';
}

/**
 * Converts local simulation coordinates into displayed fictional-reference geographic readouts.
 * Clearly labeled as simulated vertical-slice coordinates inspired by the East Khasi / Lower Assam corridor.
 */
export function getGeographicReadout(x: number, z: number): {
  regionName: string;
  elevationMeters: number;
  slopeDeg: number;
  biome: BiomeId;
  simLat: number;
  simLon: number;
} {
  const h = groundHeightAt(x, z);
  const slopeDeg = terrainSlopeDegAt(x, z);
  const biome = classifyBiomeAt(x, z);

  // Reference anchor near Meghalaya-Assam foothill corridor (for relative scale display only)
  const simLat = 25.565 + (-z * 0.00018);
  const simLon = 91.875 + (x * 0.00021);
  const elevationMeters = Math.round(420 + Math.max(-2, h) * 16.5);

  const regionNames: Record<BiomeId, string> = {
    river_channel: 'Umiam Tributary Channel',
    riverbank: 'Alluvial Riverbank Trail',
    village_terrace: 'Nongriat Stilt Settlement',
    bamboo_grove: 'Assam Foothill Bamboo Belt',
    rainforest_hill: 'East Khasi Montane Forest',
    waterfall_gorge: 'Nohkalikai Escarpment Gorge',
  };

  return {
    regionName: regionNames[biome],
    elevationMeters,
    slopeDeg: Math.round(slopeDeg),
    biome,
    simLat,
    simLon,
  };
}

/**
 * Living Root Bridge deck elevation along the crossing between (-5, 6) and (11, 6).
 */
export function bridgeHeightAt(x: number, z: number): number | null {
  const cx = riverCenterX(6);
  const minX = cx - 9.2;
  const maxX = cx + 9.2;
  if (x >= minX && x <= maxX && Math.abs(z - 6) <= 1.75) {
    const t = (x - minX) / (maxX - minX);
    const arch = Math.sin(t * Math.PI) * 1.15;
    return 2.05 + arch;
  }
  return null;
}

/**
 * Effective walkable surface height (accounting for the Living Root Bridge over the river).
 */
export function walkableHeightAt(x: number, z: number): number {
  const bh = bridgeHeightAt(x, z);
  const gh = groundHeightAt(x, z);
  if (bh !== null) {
    return Math.max(bh, gh);
  }
  return gh;
}
