import { WeatherType } from './worldState';

export interface SavedPhoto {
  id: string;
  dataUrl: string;
  regionName: string;
  weatherLabel: string;
  worldTime: string;
  capturedAt: string;
}

export interface SavedWorldState {
  version: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  hour: number;
  dayCount: number;
  weather: WeatherType;
  discoveredLandmarkIds: string[];
  savedAt: string;
}

const WORLD_STORAGE_KEY = 'northeast_verse_world_v1';
const PHOTOS_STORAGE_KEY = 'northeast_verse_photos_v1';

export function saveWorldState(payload: SavedWorldState): boolean {
  try {
    localStorage.setItem(WORLD_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadWorldState(): SavedWorldState | null {
  try {
    const raw = localStorage.getItem(WORLD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedWorldState;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof parsed.playerX !== 'number' ||
      typeof parsed.playerZ !== 'number' ||
      !Array.isArray(parsed.discoveredLandmarkIds)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearWorldState(): void {
  try {
    localStorage.removeItem(WORLD_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadSavedPhotos(): SavedPhoto[] {
  try {
    const raw = localStorage.getItem(PHOTOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPhoto[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePhotoToAlbum(photo: SavedPhoto): SavedPhoto[] {
  const existing = loadSavedPhotos();
  const next = [photo, ...existing].slice(0, 12);
  try {
    localStorage.setItem(PHOTOS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // if quota exceeded, drop oldest
    try {
      localStorage.setItem(PHOTOS_STORAGE_KEY, JSON.stringify(next.slice(0, 4)));
    } catch {
      // ignore
    }
  }
  return next;
}

export function deletePhotoFromAlbum(id: string): SavedPhoto[] {
  const existing = loadSavedPhotos();
  const next = existing.filter((p) => p.id !== id);
  try {
    localStorage.setItem(PHOTOS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
