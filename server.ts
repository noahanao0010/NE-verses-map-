import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

interface CacheEntry<T> {
  value: T;
  timestamp: number;
}

class SimpleLruCache<T> {
  private map = new Map<string, CacheEntry<T>>();
  private maxEntries: number;
  private ttlMs: number;

  constructor(maxEntries: number, ttlMs: number) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string): T | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > this.ttlMs) {
      this.map.delete(key);
      return null;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, timestamp: Date.now() });
    if (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }
}

const tileCache = new SimpleLruCache<{ buf: Buffer; contentType: string }>(600, 1000 * 60 * 60 * 6);
const osmCache = new SimpleLruCache<unknown>(80, 1000 * 60 * 60);
const geocodeCache = new SimpleLruCache<unknown>(80, 1000 * 60 * 60);

interface RawOsmNode {
  type: 'node';
  id: number;
  lat: number;
  lon: number;
  tags?: Record<string, string>;
}

interface RawOsmWay {
  type: 'way';
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
}

function parseOsmPayload(elements: Array<RawOsmNode | RawOsmWay | { type: string }>) {
  const nodeMap = new Map<number, { lat: number; lon: number; tags?: Record<string, string> }>();
  const ways: RawOsmWay[] = [];
  const pois: Array<{ id: number; lat: number; lon: number; name: string; kind: string }> = [];

  for (const el of elements) {
    if (el.type === 'node') {
      const n = el as RawOsmNode;
      nodeMap.set(n.id, { lat: n.lat, lon: n.lon, tags: n.tags });
      if (n.tags?.name) {
        const kind =
          n.tags.tourism ||
          n.tags.amenity ||
          n.tags.natural ||
          n.tags.historic ||
          n.tags.place ||
          n.tags.shop ||
          'landmark';
        pois.push({ id: n.id, lat: n.lat, lon: n.lon, name: n.tags.name, kind });
      }
    } else if (el.type === 'way') {
      ways.push(el as RawOsmWay);
    }
  }

  const resolveCoords = (nodeIds: number[]): Array<[number, number]> => {
    const pts: Array<[number, number]> = [];
    for (const id of nodeIds) {
      const n = nodeMap.get(id);
      if (n) pts.push([n.lat, n.lon]);
    }
    return pts;
  };

  const buildings: Array<{
    id: number;
    coords: Array<[number, number]>;
    levels: number;
    heightMeters: number | null;
    kind: string;
    name: string | null;
    roofShape: string | null;
  }> = [];

  const roads: Array<{
    id: number;
    coords: Array<[number, number]>;
    highway: string;
    isBridge: boolean;
    name: string | null;
  }> = [];

  const waterways: Array<{
    id: number;
    coords: Array<[number, number]>;
    kind: string;
    name: string | null;
  }> = [];

  const waterPolygons: Array<{
    id: number;
    coords: Array<[number, number]>;
    name: string | null;
  }> = [];

  const greenAreas: Array<{
    id: number;
    coords: Array<[number, number]>;
    kind: string;
    name: string | null;
  }> = [];

  for (const w of ways) {
    const tags = w.tags || {};
    const coords = resolveCoords(w.nodes || []);
    if (coords.length < 2) continue;

    if (tags.building) {
      if (coords.length < 3) continue;
      const levelsRaw = Number(tags['building:levels']);
      const levels = Number.isFinite(levelsRaw) && levelsRaw > 0 ? Math.min(8, levelsRaw) : 1;
      const hRaw = parseFloat(String(tags.height || ''));
      const heightMeters = Number.isFinite(hRaw) && hRaw > 1.5 ? Math.min(38, hRaw) : null;
      buildings.push({
        id: w.id,
        coords,
        levels,
        heightMeters,
        kind: tags.amenity || tags.building,
        name: tags.name || null,
        roofShape: tags['roof:shape'] || null,
      });
    } else if (tags.highway) {
      roads.push({
        id: w.id,
        coords,
        highway: tags.highway,
        isBridge: Boolean(tags.bridge && tags.bridge !== 'no'),
        name: tags.name || null,
      });
    } else if (
      tags.natural === 'water' ||
      tags.waterway === 'riverbank' ||
      tags.water === 'lake' ||
      tags.water === 'pond' ||
      tags.water === 'moat'
    ) {
      if (coords.length >= 3) {
        waterPolygons.push({
          id: w.id,
          coords,
          name: tags.name || null,
        });
      }
    } else if (tags.waterway) {
      waterways.push({
        id: w.id,
        coords,
        kind: tags.waterway,
        name: tags.name || null,
      });
    } else if (
      tags.natural === 'wood' ||
      tags.natural === 'scrub' ||
      tags.landuse === 'forest' ||
      tags.landuse === 'meadow' ||
      tags.landuse === 'grass' ||
      tags.landuse === 'orchard' ||
      tags.landuse === 'farmland' ||
      tags.leisure === 'park' ||
      tags.leisure === 'garden'
    ) {
      if (coords.length >= 3) {
        greenAreas.push({
          id: w.id,
          coords,
          kind: tags.natural || tags.landuse || tags.leisure || 'wood',
          name: tags.name || null,
        });
      }
    }

    if (tags.name && (tags.tourism || tags.historic || tags.natural === 'water' || tags.bridge)) {
      const mid = coords[Math.floor(coords.length / 2)];
      pois.push({
        id: w.id,
        lat: mid[0],
        lon: mid[1],
        name: tags.name,
        kind: tags.tourism || tags.historic || tags.waterway || tags.natural || 'landmark',
      });
    }
  }

  return {
    buildings: buildings.slice(0, 420),
    roads: roads.slice(0, 220),
    waterways: waterways.slice(0, 40),
    waterPolygons: waterPolygons.slice(0, 30),
    greenAreas: greenAreas.slice(0, 60),
    pois: pois.slice(0, 30),
    stats: {
      buildingCount: buildings.length,
      roadCount: roads.length,
      waterCount: waterways.length + waterPolygons.length,
      greenCount: greenAreas.length,
    },
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();

  // Satellite Orthophoto Tile Proxy (Esri World Imagery, CORS-clean same-origin)
  app.get('/api/twin/sat-tile/:z/:x/:y', async (req, res) => {
    const z = Number(req.params.z);
    const x = Number(req.params.x);
    const y = Number(req.params.y);
    if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 0 || z > 19) {
      res.status(400).send('Invalid tile coordinates');
      return;
    }

    const cacheKey = `sat:${z}:${x}:${y}`;
    const cached = tileCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.buf);
      return;
    }

    try {
      const upstream = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
      const r = await fetchWithTimeout(upstream, { headers: { 'User-Agent': 'NortheastVerseTwin/1.0' } }, 8500);
      if (!r.ok) {
        res.status(502).send('Satellite upstream error');
        return;
      }
      const arr = await r.arrayBuffer();
      const buf = Buffer.from(arr);
      const contentType = r.headers.get('content-type') || 'image/jpeg';
      tileCache.set(cacheKey, { buf, contentType });
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(504).send('Satellite tile timeout');
    }
  });

  // Elevation Terrarium PNG Tile Proxy (AWS Open Data Mapzen Terrarium, CORS-clean)
  app.get('/api/twin/dem-tile/:z/:x/:y', async (req, res) => {
    const z = Number(req.params.z);
    const x = Number(req.params.x);
    const y = Number(req.params.y);
    if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 0 || z > 15) {
      res.status(400).send('Invalid DEM tile coordinates');
      return;
    }

    const cacheKey = `dem:${z}:${x}:${y}`;
    const cached = tileCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.buf);
      return;
    }

    try {
      const upstream = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
      const r = await fetchWithTimeout(upstream, { headers: { 'User-Agent': 'NortheastVerseTwin/1.0' } }, 8500);
      if (!r.ok) {
        res.status(502).send('DEM upstream error');
        return;
      }
      const arr = await r.arrayBuffer();
      const buf = Buffer.from(arr);
      const contentType = r.headers.get('content-type') || 'image/png';
      tileCache.set(cacheKey, { buf, contentType });
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(504).send('DEM tile timeout');
    }
  });

  // Real-World OpenStreetMap Vector Layout Endpoint (Buildings, Roads, Waterways, Forests, Bridges)
  app.get('/api/twin/osm', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const spanDeg = Math.min(0.006, Math.max(0.0015, Number(req.query.spanDeg) || 0.0026));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) {
      res.status(400).json({ error: 'Invalid lat/lon coordinates' });
      return;
    }

    const latScale = Math.cos((lat * Math.PI) / 180);
    const lonSpan = spanDeg / Math.max(0.25, latScale);
    const minLat = (lat - spanDeg).toFixed(5);
    const maxLat = (lat + spanDeg).toFixed(5);
    const minLon = (lon - lonSpan).toFixed(5);
    const maxLon = (lon + lonSpan).toFixed(5);

    const cacheKey = `${minLat},${minLon},${maxLat},${maxLon}`;
    const cached = osmCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${minLon},${minLat},${maxLon},${maxLat}`;
      const r = await fetchWithTimeout(
        url,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'NortheastVerseDigitalTwin/1.0',
          },
        },
        10000,
      );
      if (!r.ok) {
        res.status(502).json({ error: `OSM upstream returned ${r.status}` });
        return;
      }
      const raw = (await r.json()) as { elements?: Array<RawOsmNode | RawOsmWay> };
      const parsed = parseOsmPayload(raw.elements || []);
      osmCache.set(cacheKey, parsed);
      res.json(parsed);
    } catch {
      res.status(504).json({ error: 'OSM request timed out' });
    }
  });

  // Nominatim Real-World Place Search
  app.get('/api/twin/geocode', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      res.json([]);
      return;
    }

    const cacheKey = q.toLowerCase();
    const cached = geocodeCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(q)}`;
      const r = await fetchWithTimeout(
        url,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'NortheastVerseDigitalTwin/1.0',
          },
        },
        7000,
      );
      if (!r.ok) {
        res.json([]);
        return;
      }
      const items = (await r.json()) as Array<{
        display_name: string;
        lat: string;
        lon: string;
        type?: string;
      }>;
      const mapped = items.map((it) => ({
        name: it.display_name.split(',')[0]?.trim() || it.display_name,
        displayName: it.display_name,
        lat: Number(it.lat),
        lon: Number(it.lon),
        type: it.type || 'place',
      }));
      geocodeCache.set(cacheKey, mapped);
      res.json(mapped);
    } catch {
      res.json([]);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build missing');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Northeast Verse Digital Twin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
