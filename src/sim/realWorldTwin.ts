import { WORLD_EXTENT_RADIUS } from './terrain';
import { LandmarkSpec } from './worldData';

export type SurfaceVisualMode = 'satellite' | 'hybrid' | 'biome';

export interface TwinPresetSite {
  id: string;
  name: string;
  state: string;
  subtitle: string;
  lat: number;
  lon: number;
  defaultYaw: number;
  description: string;
  provenanceNote: string;
}

export const TWIN_PRESET_SITES: TwinPresetSite[] = [
  {
    id: 'shillong_wards_lake',
    name: "Shillong · Ward's Lake & Ridge",
    state: 'Meghalaya',
    subtitle: 'East Khasi Plateau · Real OSM + SRTM + Satellite Twin',
    lat: 25.5762,
    lon: 91.8832,
    defaultYaw: -0.75,
    description:
      "Real-world digital twin centered on Ward's Lake and the surrounding East Khasi Hills slopes, mapping real building footprints, streets, waterways, and plateau relief.",
    provenanceNote:
      'Satellite orthophoto (Esri World Imagery), elevation (Mapzen Terrarium SRTM), and vector layout (OpenStreetMap ODbL).',
  },
  {
    id: 'nongriat_root_bridge',
    name: 'Nongriat · Root Bridge Gorge',
    state: 'Meghalaya',
    subtitle: 'Double Decker Bio-Engineered Canyon Corridor',
    lat: 25.252,
    lon: 91.682,
    defaultYaw: -1.1,
    description:
      'Steep Sohra escarpment canyon mapped from satellite & DEM terrain where living Ficus elastica root bridges span the rushing mountain stream.',
    provenanceNote:
      'Real canyon DEM + satellite imagery + OSM footbridge/waterway layout supplemented by vernacular root-bridge & homestead models.',
  },
  {
    id: 'kohima_heritage_ridge',
    name: 'Kohima · Heritage Ridge',
    state: 'Nagaland',
    subtitle: 'Naga Hills Terraced Settlement & Mountain Roads',
    lat: 25.6675,
    lon: 94.103,
    defaultYaw: -0.6,
    description:
      'Hillside settlement terraces clinging to the steep Kohima ridge, mapped across winding mountain contours, bridges, and green groves.',
    provenanceNote:
      'Real-world Kohima building footprints, road ribbons, waterways, and DEM contours rendered with vernacular hill-craft architecture.',
  },
  {
    id: 'tawang_monastery',
    name: 'Tawang · Himalayan Ridge',
    state: 'Arunachal Pradesh',
    subtitle: 'High-Altitude Monastery Complex & Escarpment',
    lat: 27.5861,
    lon: 91.8576,
    defaultYaw: -0.95,
    description:
      'Eastern Himalayan ridge overlooking the Tawang Chu valley, pairing real mountain elevation and satellite imagery with mapped monastery courtyards.',
    provenanceNote:
      'Real Eastern Himalayan SRTM DEM, satellite orthophoto, and OpenStreetMap monastery/settlement footprints.',
  },
  {
    id: 'majuli_riverine',
    name: 'Majuli · Garamur Satra',
    state: 'Assam',
    subtitle: 'Brahmaputra Riverine Island Homesteads',
    lat: 26.954,
    lon: 94.168,
    defaultYaw: -0.5,
    description:
      'Alluvial river-island corridor of Majuli featuring raised bamboo-and-ikra homestead footprints nestled amidst verdant floodplains.',
    provenanceNote:
      'Real satellite imagery and OSM village building/road layout over flat Brahmaputra riverine elevation.',
  },
  {
    id: 'imphal_kangla',
    name: 'Imphal · Kangla Fort & Moat',
    state: 'Manipur',
    subtitle: 'Sacred Citadel, Nambul River & Protective Moat',
    lat: 24.8075,
    lon: 93.941,
    defaultYaw: -0.85,
    description:
      'Historic Kangla grounds in the Imphal Valley framed by real mapped water moats, riverbanks, heritage structures, and tree groves.',
    provenanceNote:
      'Real satellite orthophoto, DEM terrain, and OpenStreetMap water moat, road, and monument footprints.',
  },
];

export interface OsmBuilding {
  id: number;
  coords: Array<[number, number]>;
  levels: number;
  heightMeters: number | null;
  kind: string;
  name: string | null;
  roofShape: string | null;
}

export interface OsmRoad {
  id: number;
  coords: Array<[number, number]>;
  highway: string;
  isBridge: boolean;
  name: string | null;
}

export interface OsmWaterway {
  id: number;
  coords: Array<[number, number]>;
  kind: string;
  name: string | null;
}

export interface OsmWaterPolygon {
  id: number;
  coords: Array<[number, number]>;
  name: string | null;
}

export interface OsmGreenArea {
  id: number;
  coords: Array<[number, number]>;
  kind: string;
  name: string | null;
}

export interface OsmPoi {
  id: number;
  lat: number;
  lon: number;
  name: string;
  kind: string;
}

export interface OsmScenePayload {
  buildings: OsmBuilding[];
  roads: OsmRoad[];
  waterways: OsmWaterway[];
  waterPolygons: OsmWaterPolygon[];
  greenAreas: OsmGreenArea[];
  pois: OsmPoi[];
  stats: {
    buildingCount: number;
    roadCount: number;
    waterCount: number;
    greenCount: number;
  };
}

export interface ProjectedBuilding {
  id: number;
  name: string | null;
  kind: string;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  orientationRad: number;
  heightMeters: number;
  levels: number;
  roofShape: string | null;
  polygonXZ: Array<[number, number]>;
}

export interface ProjectedPolyline {
  id: number;
  name: string | null;
  kind: string;
  isBridge: boolean;
  pointsXZ: Array<[number, number]>;
}

export interface ProjectedPolygon {
  id: number;
  name: string | null;
  kind: string;
  pointsXZ: Array<[number, number]>;
}

export interface ProjectedTwinScene {
  siteName: string;
  centerLat: number;
  centerLon: number;
  buildings: ProjectedBuilding[];
  roads: ProjectedPolyline[];
  bridges: ProjectedPolyline[];
  waterways: ProjectedPolyline[];
  waterPolygons: ProjectedPolygon[];
  greenAreas: ProjectedPolygon[];
  landmarks: LandmarkSpec[];
  walkWaypoints: Array<[number, number]>;
  hasWater: boolean;
}

const METERS_PER_DEG_LAT = 111320;

export function metersPerDegLonAt(lat: number): number {
  return METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((lat * Math.PI) / 180));
}

/**
 * Projects geographic (lat, lon) to local engine (x = East, z = South) meters.
 */
export function latLonToLocalXZ(
  lat: number,
  lon: number,
  centerLat: number,
  centerLon: number,
): [number, number] {
  const mLon = metersPerDegLonAt(centerLat);
  const x = (lon - centerLon) * mLon;
  const z = -(lat - centerLat) * METERS_PER_DEG_LAT;
  return [x, z];
}

/**
 * Inverse projection from local engine (x, z) meters back to (lat, lon).
 */
export function localXZToLatLon(
  x: number,
  z: number,
  centerLat: number,
  centerLon: number,
): { lat: number; lon: number } {
  const mLon = metersPerDegLonAt(centerLat);
  return {
    lat: centerLat + -z / METERS_PER_DEG_LAT,
    lon: centerLon + x / mLon,
  };
}

/**
 * Fractional Web Mercator tile coordinates at zoom Z.
 */
export function latLonToFracTile(
  lat: number,
  lon: number,
  zoom: number,
): { tx: number; ty: number } {
  const n = Math.pow(2, zoom);
  const tx = ((lon + 180) / 360) * n;
  const latRad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  const ty =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { tx, ty };
}

/**
 * Decodes Mapzen Terrarium RGB elevation into meters above sea level.
 */
export function decodeTerrariumPixel(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/**
 * Computes centroid, dominant orientation angle, and oriented bounding box
 * from an OpenStreetMap building footprint in local XZ meters.
 */
export function computeOrientedFootprint(polygonXZ: Array<[number, number]>): {
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  orientationRad: number;
} {
  const pts =
    polygonXZ.length > 2 &&
    polygonXZ[0][0] === polygonXZ[polygonXZ.length - 1][0] &&
    polygonXZ[0][1] === polygonXZ[polygonXZ.length - 1][1]
      ? polygonXZ.slice(0, -1)
      : polygonXZ;

  let sx = 0;
  let sz = 0;
  for (const [px, pz] of pts) {
    sx += px;
    sz += pz;
  }
  const centerX = sx / Math.max(1, pts.length);
  const centerZ = sz / Math.max(1, pts.length);

  // Pick longest edge as primary orientation axis
  let bestLen2 = 0;
  let orientationRad = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len2 = dx * dx + dz * dz;
    if (len2 > bestLen2) {
      bestLen2 = len2;
      orientationRad = Math.atan2(dz, dx);
    }
  }

  const cosA = Math.cos(-orientationRad);
  const sinA = Math.sin(-orientationRad);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [px, pz] of pts) {
    const dx = px - centerX;
    const dz = pz - centerZ;
    const u = dx * cosA - dz * sinA;
    const v = dx * sinA + dz * cosA;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const width = Math.max(2.6, Math.min(34, maxU - minU));
  const depth = Math.max(2.6, Math.min(28, maxV - minV));
  return { centerX, centerZ, width, depth, orientationRad };
}

export function pointInPolygonXZ(
  x: number,
  z: number,
  poly: Array<[number, number]>,
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distanceToPolylineXZ(
  px: number,
  pz: number,
  pts: Array<[number, number]>,
): number {
  let minDist = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0];
    const az = pts[i][1];
    const bx = pts[i + 1][0];
    const bz = pts[i + 1][1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t =
      len2 > 1e-6
        ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2))
        : 0;
    const cx = ax + t * dx;
    const cz = az + t * dz;
    const d = Math.hypot(px - cx, pz - cz);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

export function projectOsmPayload(
  osm: OsmScenePayload,
  siteName: string,
  centerLat: number,
  centerLon: number,
  halfExtentMeters = WORLD_EXTENT_RADIUS,
): ProjectedTwinScene {
  const bound = halfExtentMeters - 6;

  const buildings: ProjectedBuilding[] = [];
  for (const b of osm.buildings) {
    const polygonXZ = b.coords.map(([la, lo]) =>
      latLonToLocalXZ(la, lo, centerLat, centerLon),
    );
    const box = computeOrientedFootprint(polygonXZ);
    if (Math.abs(box.centerX) > bound || Math.abs(box.centerZ) > bound) continue;
    const heightMeters = b.heightMeters ?? Math.max(3.2, b.levels * 3.1);
    buildings.push({
      id: b.id,
      name: b.name,
      kind: b.kind,
      centerX: box.centerX,
      centerZ: box.centerZ,
      width: box.width,
      depth: box.depth,
      orientationRad: box.orientationRad,
      heightMeters,
      levels: b.levels,
      roofShape: b.roofShape,
      polygonXZ,
    });
  }

  const roads: ProjectedPolyline[] = [];
  const bridges: ProjectedPolyline[] = [];
  const walkWaypoints: Array<[number, number]> = [];

  for (const r of osm.roads) {
    const pts = r.coords
      .map(([la, lo]) => latLonToLocalXZ(la, lo, centerLat, centerLon))
      .filter(([x, z]) => Math.abs(x) <= halfExtentMeters && Math.abs(z) <= halfExtentMeters);
    if (pts.length < 2) continue;

    const poly: ProjectedPolyline = {
      id: r.id,
      name: r.name,
      kind: r.highway,
      isBridge: r.isBridge,
      pointsXZ: pts,
    };
    if (r.isBridge) {
      bridges.push(poly);
    } else {
      roads.push(poly);
    }

    for (let i = 0; i < pts.length; i += 2) {
      const [wx, wz] = pts[i];
      if (Math.hypot(wx, wz) < 120) {
        walkWaypoints.push([wx, wz]);
      }
    }
  }

  const waterways: ProjectedPolyline[] = [];
  for (const w of osm.waterways) {
    const pts = w.coords
      .map(([la, lo]) => latLonToLocalXZ(la, lo, centerLat, centerLon))
      .filter(([x, z]) => Math.abs(x) <= halfExtentMeters && Math.abs(z) <= halfExtentMeters);
    if (pts.length >= 2) {
      waterways.push({
        id: w.id,
        name: w.name,
        kind: w.kind,
        isBridge: false,
        pointsXZ: pts,
      });
    }
  }

  const waterPolygons: ProjectedPolygon[] = [];
  for (const wp of osm.waterPolygons) {
    const pts = wp.coords.map(([la, lo]) =>
      latLonToLocalXZ(la, lo, centerLat, centerLon),
    );
    if (pts.some(([x, z]) => Math.abs(x) <= halfExtentMeters && Math.abs(z) <= halfExtentMeters)) {
      waterPolygons.push({ id: wp.id, name: wp.name, kind: 'water', pointsXZ: pts });
    }
  }

  const greenAreas: ProjectedPolygon[] = [];
  for (const g of osm.greenAreas) {
    const pts = g.coords.map(([la, lo]) =>
      latLonToLocalXZ(la, lo, centerLat, centerLon),
    );
    if (pts.some(([x, z]) => Math.abs(x) <= halfExtentMeters && Math.abs(z) <= halfExtentMeters)) {
      greenAreas.push({ id: g.id, name: g.name, kind: g.kind, pointsXZ: pts });
    }
  }

  // Generate interactive Landmarks from named OSM POIs, bridges, water bodies, and buildings
  const landmarks: LandmarkSpec[] = [];
  const usedNames = new Set<string>();
  const addLandmark = (
    id: string,
    name: string,
    subtitle: string,
    x: number,
    z: number,
    category: LandmarkSpec['category'],
    desc: string,
  ) => {
    if (usedNames.has(name) || landmarks.length >= 7) return;
    if (Math.hypot(x, z) > 155) return;
    usedNames.add(name);
    landmarks.push({
      id,
      name,
      localSubtitle: subtitle,
      regionLabel: siteName,
      x,
      z,
      radius: 11,
      category,
      description: desc,
      fieldNote: 'Mapped directly from OpenStreetMap geometry and Terrarium SRTM elevation.',
      provenanceNote: `Real-world coordinate anchor near ${centerLat.toFixed(4)}°N, ${centerLon.toFixed(4)}°E.`,
    });
  };

  for (const br of bridges) {
    const mid = br.pointsXZ[Math.floor(br.pointsXZ.length / 2)];
    addLandmark(
      `osm_bridge_${br.id}`,
      br.name || 'Living Root / Foot Bridge Span',
      'Mapped Bridge Crossing',
      mid[0],
      mid[1],
      'bio_engineering',
      'Real-world bridge segment reconstructed in 3D with woven structural cables and timber deck.',
    );
  }

  for (const wp of waterPolygons) {
    if (!wp.name) continue;
    const mid = wp.pointsXZ[Math.floor(wp.pointsXZ.length / 2)];
    addLandmark(
      `osm_water_${wp.id}`,
      wp.name,
      'Mapped Hydrology Basin',
      mid[0],
      mid[1],
      'hydrology',
      'Water polygon mapped from OpenStreetMap hydrography onto real terrain elevation.',
    );
  }

  for (const poi of osm.pois) {
    const [px, pz] = latLonToLocalXZ(poi.lat, poi.lon, centerLat, centerLon);
    const cat: LandmarkSpec['category'] =
      poi.kind === 'water' || poi.kind === 'waterfall'
        ? 'hydrology'
        : poi.kind === 'park' || poi.kind === 'wood'
          ? 'ecology'
          : 'settlement';
    addLandmark(
      `osm_poi_${poi.id}`,
      poi.name,
      `Real-World ${poi.kind.replace(/_/g, ' ')}`,
      px,
      pz,
      cat,
      `Real-world mapped point of interest (${poi.kind}) anchored at ${poi.lat.toFixed(5)}°N, ${poi.lon.toFixed(5)}°E.`,
    );
  }

  for (const b of buildings) {
    if (!b.name) continue;
    addLandmark(
      `osm_bldg_${b.id}`,
      b.name,
      `Mapped ${b.kind === 'yes' ? 'Structure' : b.kind}`,
      b.centerX,
      b.centerZ,
      'settlement',
      `Vernacular 3D structure extruded to match the real-world footprint (${b.width.toFixed(1)}m × ${b.depth.toFixed(1)}m).`,
    );
  }

  if (landmarks.length === 0) {
    addLandmark(
      'twin_anchor_center',
      siteName,
      'Satellite & DEM Twin Anchor',
      0,
      0,
      'ecology',
      'Central observation anchor for the real-world satellite orthophoto and SRTM terrain reconstruction.',
    );
  }

  return {
    siteName,
    centerLat,
    centerLon,
    buildings,
    roads,
    bridges,
    waterways,
    waterPolygons,
    greenAreas,
    landmarks,
    walkWaypoints,
    hasWater: waterways.length > 0 || waterPolygons.length > 0,
  };
}

export interface TwinTerrainField {
  centerLat: number;
  centerLon: number;
  siteName: string;
  minElevationMeters: number;
  maxElevationMeters: number;
  baseDatumMeters: number;
  gridSize: number;
  elevationsMeters: Float32Array;
  bridges: ProjectedPolyline[];
  heightAt(x: number, z: number): number;
  rawElevationAt(x: number, z: number): number;
  slopeDegAt(x: number, z: number): number;
  walkableHeightAt(x: number, z: number): number;
}

/**
 * Builds a fast bilinear-interpolated DEM heightfield from decoded Terrarium meter grids.
 */
export function createTwinTerrainField(opts: {
  siteName: string;
  centerLat: number;
  centerLon: number;
  gridSize: number;
  elevationsMeters: Float32Array;
  bridges?: ProjectedPolyline[];
  halfExtentMeters?: number;
}): TwinTerrainField {
  const half = opts.halfExtentMeters ?? WORLD_EXTENT_RADIUS;
  const n = opts.gridSize;
  const grid = opts.elevationsMeters;

  // Compute min/max and low datum around the playable valley floor
  let minE = Infinity;
  let maxE = -Infinity;
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i];
    if (v < minE) minE = v;
    if (v > maxE) maxE = v;
  }
  if (!Number.isFinite(minE)) {
    minE = 400;
    maxE = 420;
  }

  // Use 5th-percentile low elevation so isolated stream trenches don't push the whole world high
  const sorted = Array.from(grid).sort((a, b) => a - b);
  const p05 = sorted[Math.floor(sorted.length * 0.05)] ?? minE;
  const baseDatumMeters = p05;
  const reliefSpan = maxE - baseDatumMeters;
  // Keep vertical scale true 1:1 up to 95m; gently compress mega-canyons (>95m) so camera/walking remain navigable
  const verticalScale = reliefSpan > 95 ? 95 / reliefSpan : 1.0;

  const sampleRaw = (x: number, z: number): number => {
    const u = Math.max(0, Math.min(1, (x + half) / (half * 2)));
    const v = Math.max(0, Math.min(1, (z + half) / (half * 2)));
    const gx = u * (n - 1);
    const gz = v * (n - 1);
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const x1 = Math.min(n - 1, x0 + 1);
    const z1 = Math.min(n - 1, z0 + 1);
    const tx = gx - x0;
    const tz = gz - z0;

    const e00 = grid[z0 * n + x0];
    const e10 = grid[z0 * n + x1];
    const e01 = grid[z1 * n + x0];
    const e11 = grid[z1 * n + x1];

    const a = e00 + (e10 - e00) * tx;
    const b = e01 + (e11 - e01) * tx;
    return a + (b - a) * tz;
  };

  const heightAt = (x: number, z: number): number => {
    return (sampleRaw(x, z) - baseDatumMeters) * verticalScale + 1.5;
  };

  const slopeDegAt = (x: number, z: number): number => {
    const eps = 2.0;
    const dx = (heightAt(x + eps, z) - heightAt(x - eps, z)) / (2 * eps);
    const dz = (heightAt(x, z + eps) - heightAt(x, z - eps)) / (2 * eps);
    return (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI;
  };

  const bridges = opts.bridges ?? [];
  const walkableHeightAt = (x: number, z: number): number => {
    const gh = heightAt(x, z);
    let best = gh;
    for (const br of bridges) {
      if (br.pointsXZ.length < 2) continue;
      const d = distanceToPolylineXZ(x, z, br.pointsXZ);
      if (d <= 1.8) {
        const start = br.pointsXZ[0];
        const end = br.pointsXZ[br.pointsXZ.length - 1];
        const h0 = heightAt(start[0], start[1]);
        const h1 = heightAt(end[0], end[1]);
        const spanLen = Math.hypot(end[0] - start[0], end[1] - start[1]);
        const t =
          spanLen > 0.1
            ? Math.max(
                0,
                Math.min(
                  1,
                  ((x - start[0]) * (end[0] - start[0]) +
                    (z - start[1]) * (end[1] - start[1])) /
                    (spanLen * spanLen),
                ),
              )
            : 0.5;
        const deckY = h0 * (1 - t) + h1 * t + Math.sin(t * Math.PI) * 0.9 + 0.35;
        if (deckY > best) best = deckY;
      }
    }
    return best;
  };

  return {
    centerLat: opts.centerLat,
    centerLon: opts.centerLon,
    siteName: opts.siteName,
    minElevationMeters: Math.round(minE),
    maxElevationMeters: Math.round(maxE),
    baseDatumMeters,
    gridSize: n,
    elevationsMeters: grid,
    bridges,
    heightAt,
    rawElevationAt: sampleRaw,
    slopeDegAt,
    walkableHeightAt,
  };
}
