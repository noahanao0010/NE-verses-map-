import { WORLD_EXTENT_RADIUS } from '../sim/terrain';
import {
  OsmScenePayload,
  ProjectedTwinScene,
  TwinTerrainField,
  createTwinTerrainField,
  decodeTerrariumPixel,
  latLonToFracTile,
  metersPerDegLonAt,
  projectOsmPayload,
} from '../sim/realWorldTwin';

export interface LoadedTwinBundle {
  siteName: string;
  centerLat: number;
  centerLon: number;
  satelliteCanvas: HTMLCanvasElement;
  satelliteDataUrl: string;
  satelliteSampleRgba: Uint8ClampedArray;
  sampleSize: number;
  terrainField: TwinTerrainField;
  projected: ProjectedTwinScene;
  stats: {
    buildingCount: number;
    roadCount: number;
    waterCount: number;
    greenCount: number;
    minElevM: number;
    maxElevM: number;
  };
}

function loadImage(url: string, signal?: AbortSignal): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const onAbort = () => {
      img.src = '';
      resolve(null);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    img.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve(img);
    };
    img.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve(null);
    };
    img.src = url;
  });
}

function computePatchGeoBounds(centerLat: number, centerLon: number, halfMeters: number) {
  const dLat = halfMeters / 111320;
  const dLon = halfMeters / metersPerDegLonAt(centerLat);
  return {
    northLat: centerLat + dLat,
    southLat: centerLat - dLat,
    westLon: centerLon - dLon,
    eastLon: centerLon + dLon,
  };
}

async function stitchSatelliteCanvas(
  centerLat: number,
  centerLon: number,
  halfMeters: number,
  signal?: AbortSignal,
): Promise<{ canvas: HTMLCanvasElement; dataUrl: string; sampleRgba: Uint8ClampedArray; sampleSize: number }> {
  const zoom = 16;
  const canvasSize = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d')!;

  // Rich forest fallback base in case any edge tile fails
  ctx.fillStyle = '#2c462e';
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  const bounds = computePatchGeoBounds(centerLat, centerLon, halfMeters);
  const nw = latLonToFracTile(bounds.northLat, bounds.westLon, zoom);
  const se = latLonToFracTile(bounds.southLat, bounds.eastLon, zoom);

  const spanX = Math.max(1e-5, se.tx - nw.tx);
  const spanY = Math.max(1e-5, se.ty - nw.ty);

  const minTx = Math.floor(nw.tx);
  const maxTx = Math.floor(se.tx);
  const minTy = Math.floor(nw.ty);
  const maxTy = Math.floor(se.ty);

  const tasks: Array<Promise<void>> = [];
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const url = `/api/twin/sat-tile/${zoom}/${tx}/${ty}`;
      tasks.push(
        loadImage(url, signal).then((img) => {
          if (!img) return;
          const dx = ((tx - nw.tx) / spanX) * canvasSize;
          const dy = ((ty - nw.ty) / spanY) * canvasSize;
          const dw = (1 / spanX) * canvasSize;
          const dh = (1 / spanY) * canvasSize;
          ctx.drawImage(img, dx, dy, dw + 0.75, dh + 0.75);
        }),
      );
    }
  }
  await Promise.all(tasks);

  // Downsample to 256x256 for fast vegetation color querying & Atlas preview
  const sampleSize = 256;
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleSize;
  sampleCanvas.height = sampleSize;
  const sCtx = sampleCanvas.getContext('2d')!;
  sCtx.drawImage(canvas, 0, 0, sampleSize, sampleSize);
  const sampleRgba = sCtx.getImageData(0, 0, sampleSize, sampleSize).data;

  let dataUrl = '';
  try {
    dataUrl = sampleCanvas.toDataURL('image/jpeg', 0.88);
  } catch {
    dataUrl = '';
  }

  return { canvas, dataUrl, sampleRgba, sampleSize };
}

async function sampleTerrariumDemGrid(
  centerLat: number,
  centerLon: number,
  halfMeters: number,
  signal?: AbortSignal,
): Promise<{ gridSize: number; elevationsMeters: Float32Array }> {
  const zoom = 14;
  const gridSize = 129;
  const demCanvasSize = 256;
  const demCanvas = document.createElement('canvas');
  demCanvas.width = demCanvasSize;
  demCanvas.height = demCanvasSize;
  const ctx = demCanvas.getContext('2d', { willReadFrequently: true })!;

  // Terrarium flat ~500m default fallback (R=130, G=164, B=0 -> 516m)
  ctx.fillStyle = 'rgb(130, 164, 0)';
  ctx.fillRect(0, 0, demCanvasSize, demCanvasSize);

  const bounds = computePatchGeoBounds(centerLat, centerLon, halfMeters);
  const nw = latLonToFracTile(bounds.northLat, bounds.westLon, zoom);
  const se = latLonToFracTile(bounds.southLat, bounds.eastLon, zoom);

  const spanX = Math.max(1e-5, se.tx - nw.tx);
  const spanY = Math.max(1e-5, se.ty - nw.ty);

  const minTx = Math.floor(nw.tx);
  const maxTx = Math.floor(se.tx);
  const minTy = Math.floor(nw.ty);
  const maxTy = Math.floor(se.ty);

  const tasks: Array<Promise<void>> = [];
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const url = `/api/twin/dem-tile/${zoom}/${tx}/${ty}`;
      tasks.push(
        loadImage(url, signal).then((img) => {
          if (!img) return;
          const dx = ((tx - nw.tx) / spanX) * demCanvasSize;
          const dy = ((ty - nw.ty) / spanY) * demCanvasSize;
          const dw = (1 / spanX) * demCanvasSize;
          const dh = (1 / spanY) * demCanvasSize;
          ctx.drawImage(img, dx, dy, dw + 0.5, dh + 0.5);
        }),
      );
    }
  }
  await Promise.all(tasks);

  const pixels = ctx.getImageData(0, 0, demCanvasSize, demCanvasSize).data;
  const elevationsMeters = new Float32Array(gridSize * gridSize);

  for (let gz = 0; gz < gridSize; gz++) {
    const py = Math.min(demCanvasSize - 1, Math.round((gz / (gridSize - 1)) * (demCanvasSize - 1)));
    for (let gx = 0; gx < gridSize; gx++) {
      const px = Math.min(demCanvasSize - 1, Math.round((gx / (gridSize - 1)) * (demCanvasSize - 1)));
      const idx = (py * demCanvasSize + px) * 4;
      elevationsMeters[gz * gridSize + gx] = decodeTerrariumPixel(
        pixels[idx],
        pixels[idx + 1],
        pixels[idx + 2],
      );
    }
  }

  return { gridSize, elevationsMeters };
}

async function fetchOsmLayout(
  centerLat: number,
  centerLon: number,
  signal?: AbortSignal,
): Promise<OsmScenePayload> {
  const empty: OsmScenePayload = {
    buildings: [],
    roads: [],
    waterways: [],
    waterPolygons: [],
    greenAreas: [],
    pois: [],
    stats: { buildingCount: 0, roadCount: 0, waterCount: 0, greenCount: 0 },
  };
  try {
    const res = await fetch(
      `/api/twin/osm?lat=${centerLat.toFixed(6)}&lon=${centerLon.toFixed(6)}&spanDeg=0.0025`,
      { signal },
    );
    if (!res.ok) return empty;
    return (await res.json()) as OsmScenePayload;
  } catch {
    return empty;
  }
}

export async function loadRealWorldTwinPatch(
  siteName: string,
  centerLat: number,
  centerLon: number,
  signal?: AbortSignal,
): Promise<LoadedTwinBundle> {
  const halfMeters = WORLD_EXTENT_RADIUS;

  const [sat, dem, osm] = await Promise.all([
    stitchSatelliteCanvas(centerLat, centerLon, halfMeters, signal),
    sampleTerrariumDemGrid(centerLat, centerLon, halfMeters, signal),
    fetchOsmLayout(centerLat, centerLon, signal),
  ]);

  const projected = projectOsmPayload(osm, siteName, centerLat, centerLon, halfMeters);
  const terrainField = createTwinTerrainField({
    siteName,
    centerLat,
    centerLon,
    gridSize: dem.gridSize,
    elevationsMeters: dem.elevationsMeters,
    bridges: projected.bridges,
    halfExtentMeters: halfMeters,
  });

  return {
    siteName,
    centerLat,
    centerLon,
    satelliteCanvas: sat.canvas,
    satelliteDataUrl: sat.dataUrl,
    satelliteSampleRgba: sat.sampleRgba,
    sampleSize: sat.sampleSize,
    terrainField,
    projected,
    stats: {
      buildingCount: projected.buildings.length,
      roadCount: projected.roads.length + projected.bridges.length,
      waterCount: projected.waterways.length + projected.waterPolygons.length,
      greenCount: projected.greenAreas.length,
      minElevM: terrainField.minElevationMeters,
      maxElevM: terrainField.maxElevationMeters,
    },
  };
}
