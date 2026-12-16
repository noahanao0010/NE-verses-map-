import { useCallback, useEffect, useRef, useState } from 'react';
import { AppScreenMode, HudSnapshot, WorldEngine } from './engine/WorldEngine';
import { LandmarkSpec, SPAWN_POSITION } from './sim/worldData';
import { GameplaySequenceSpec } from './sim/cameraShots';
import { NpcState, WeatherType } from './sim/worldState';
import {
  SavedPhoto,
  SavedWorldState,
  clearWorldState,
  deletePhotoFromAlbum,
  loadSavedPhotos,
  loadWorldState,
  savePhotoToAlbum,
  saveWorldState,
} from './sim/persistence';
import { TitleOverlay } from './components/TitleOverlay';
import { GameplayHud } from './components/GameplayHud';
import { WorldMapModal } from './components/WorldMapModal';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { InspectorModal } from './components/InspectorModal';
import { PauseModal } from './components/PauseModal';

const INITIAL_HUD: HudSnapshot = {
  regionName: 'Alluvial Riverbank Trail',
  elevationMeters: 456,
  slopeDeg: 3,
  simLat: 25.562,
  simLon: 91.872,
  headingDeg: 129,
  worldTime: '07:45',
  dayCount: 1,
  dayPhase: 'morning',
  hour: 7.75,
  clockPaused: false,
  weatherType: 'morning_mist',
  weatherLabel: 'Valley Mist',
  rainIntensity: 0,
  windSpeed: 1.4,
  surfaceWetness: 25,
  activeShotId: 'SH-003',
  activeShotName: 'Third-Person Follow',
  discoveredLandmarkIds: [],
  nearbyPrompt: null,
  playerX: SPAWN_POSITION.x,
  playerZ: SPAWN_POSITION.z,
  npcs: [],
  boatX: 2,
  boatZ: -20,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorldEngine | null>(null);

  const [savedWorld, setSavedWorld] = useState<SavedWorldState | null>(() => loadWorldState());
  const [mode, setMode] = useState<AppScreenMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(true);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [mapOpen, setMapOpen] = useState(false);
  const [photos, setPhotos] = useState<SavedPhoto[]>(() => loadSavedPhotos());
  const [albumOpen, setAlbumOpen] = useState(false);
  const [discoveryToast, setDiscoveryToast] = useState<LandmarkSpec | null>(null);
  const [inspectedLandmark, setInspectedLandmark] = useState<LandmarkSpec | null>(null);
  const [inspectedNpc, setInspectedNpc] = useState<NpcState | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const modeRef = useRef<AppScreenMode>(mode);
  const mapOpenRef = useRef<boolean>(mapOpen);
  const inspectedRef = useRef<boolean>(false);

  useEffect(() => {
    modeRef.current = mode;
    document.body.dataset.state = mode === 'photo' ? 'playing' : mode;
    engineRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    mapOpenRef.current = mapOpen;
  }, [mapOpen]);

  useEffect(() => {
    inspectedRef.current = Boolean(inspectedLandmark || inspectedNpc);
  }, [inspectedLandmark, inspectedNpc]);

  // Mount Three.js WorldEngine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = loadWorldState();
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new WorldEngine(
      container,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onDiscoverLandmark: (lm) => {
          setDiscoveryToast(lm);
        },
        onInspectLandmark: (lm) => {
          setInspectedLandmark(lm);
        },
        onInspectNpc: (npc) => {
          setInspectedNpc(npc);
        },
        onContextLost: (lost) => setContextLost(lost),
      },
      autoStart && initial
        ? {
            x: initial.playerX,
            z: initial.playerZ,
            yaw: initial.playerYaw,
            hour: initial.hour,
            dayCount: initial.dayCount,
            weather: initial.weather,
            discoveries: initial.discoveredLandmarkIds,
          }
        : null,
    );

    engine.setMode(autoStart ? 'playing' : 'title');
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Auto-fade discovery toast after 4.5s
  useEffect(() => {
    if (!discoveryToast) return;
    const timer = window.setTimeout(() => setDiscoveryToast(null), 4500);
    return () => clearTimeout(timer);
  }, [discoveryToast]);

  const enterWorld = useCallback((useSaved: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (useSaved) {
      const saved = loadWorldState();
      if (saved) {
        engine.teleportPlayer(saved.playerX, saved.playerZ, saved.playerYaw);
        engine.setHour(saved.hour);
        engine.setWeather(saved.weather);
      }
    } else {
      engine.resetWorld();
    }
    engine.setCameraShot('SH-003');
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.dataset.state = 'playing';
    setMode('playing');
  }, []);

  const handleCapturePhoto = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const dataUrl = engine.capturePhotograph();
    const photo: SavedPhoto = {
      id: String(Date.now()),
      dataUrl,
      regionName: hud.regionName,
      weatherLabel: hud.weatherLabel,
      worldTime: hud.worldTime,
      capturedAt: new Date().toISOString(),
    };
    const updated = savePhotoToAlbum(photo);
    setPhotos(updated);
    setAlbumOpen(true);
  }, [hud.regionName, hud.weatherLabel, hud.worldTime]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (modeRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          enterWorld(Boolean(loadWorldState()));
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (inspectedRef.current) {
          setInspectedLandmark(null);
          setInspectedNpc(null);
          return;
        }
        if (mapOpenRef.current) {
          setMapOpen(false);
          return;
        }
        if (modeRef.current === 'photo') {
          engineRef.current?.setCameraShot('SH-003');
          setMode('playing');
          return;
        }
        if (modeRef.current === 'playing') {
          setSaveMessage(null);
          setMode('paused');
        } else if (modeRef.current === 'paused') {
          setMode('playing');
        }
        return;
      }

      if (modeRef.current === 'paused') return;

      if (e.code === 'Tab') {
        e.preventDefault();
        setMapOpen((prev) => !prev);
      } else if (e.code === 'KeyH') {
        setDockExpanded((prev) => !prev);
      } else if (e.code === 'KeyC') {
        engineRef.current?.cycleCameraShot();
      } else if (e.code === 'KeyF') {
        if (modeRef.current === 'photo') {
          engineRef.current?.setCameraShot('SH-003');
          setMode('playing');
        } else {
          engineRef.current?.setCameraShot('SH-015');
          setMode('photo');
        }
      } else if (e.code === 'KeyM') {
        if (engineRef.current) {
          const isMuted = engineRef.current.soundscape.toggleMute();
          setMuted(isMuted);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enterWorld]);

  const handleSaveWorld = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const payload = engine.getSavePayload();
    const ok = saveWorldState(payload);
    setSavedWorld(ok ? payload : null);
    setSaveMessage(ok ? 'World state and discoveries saved.' : 'Could not access local storage.');
  };

  const handleResetWorld = () => {
    clearWorldState();
    setSavedWorld(null);
    engineRef.current?.resetWorld();
    setSaveMessage('World reset to initial morning state.');
    setMode('playing');
  };

  const handleTravelToLandmark = (lm: LandmarkSpec) => {
    engineRef.current?.teleportPlayer(lm.x, lm.z);
  };

  const handleSelectSequence = (seq: GameplaySequenceSpec) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.teleportPlayer(seq.teleportTo.x, seq.teleportTo.z, seq.teleportTo.yaw);
    if (seq.suggestedWeather) engine.setWeather(seq.suggestedWeather);
    if (seq.suggestedHour !== undefined) engine.setHour(seq.suggestedHour);
    engine.setCameraShot(seq.shotId);
  };

  const handleSelectWeather = (w: WeatherType) => {
    engineRef.current?.setWeather(w);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b1014]">
      {/* Isolated WebGL Canvas Mount Container */}
      <div
        ref={mountRef}
        data-testid="world-canvas-mount"
        className="absolute inset-0 w-full h-full"
      />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1014] p-6 text-center">
          <div className="max-w-md space-y-2">
            <h2 className="font-display text-xl text-slate-100">
              Graphics Context Interrupted
            </h2>
            <p className="text-sm text-slate-400">
              Restoring WebGL rendering surface for Northeast Verse.
            </p>
          </div>
        </div>
      )}

      {mode === 'title' && (
        <TitleOverlay
          savedWorld={savedWorld}
          onStartNew={() => enterWorld(false)}
          onResumeSaved={() => enterWorld(true)}
        />
      )}

      {mode === 'playing' && (
        <GameplayHud
          hud={hud}
          muted={muted}
          dockExpanded={dockExpanded}
          discoveryToast={discoveryToast}
          photoCount={photos.length}
          onToggleDock={() => setDockExpanded((p) => !p)}
          onOpenMap={() => setMapOpen(true)}
          onEnterPhotoMode={() => {
            engineRef.current?.setCameraShot('SH-015');
            setMode('photo');
          }}
          onToggleMute={() => {
            if (engineRef.current) {
              setMuted(engineRef.current.soundscape.toggleMute());
            }
          }}
          onPause={() => {
            setSaveMessage(null);
            setMode('paused');
          }}
          onInteract={() => engineRef.current?.interactNearest()}
          onSelectWeather={handleSelectWeather}
          onSelectHour={(h) => engineRef.current?.setHour(h)}
          onToggleClock={() => engineRef.current?.toggleClockPaused()}
          onSelectShot={(id) => engineRef.current?.setCameraShot(id)}
          onSelectSequence={handleSelectSequence}
        />
      )}

      {mode === 'photo' && (
        <PhotoModeOverlay
          hud={hud}
          photos={photos}
          showAlbum={albumOpen}
          onToggleAlbum={() => setAlbumOpen((p) => !p)}
          onCapture={handleCapturePhoto}
          onDeletePhoto={(id) => setPhotos(deletePhotoFromAlbum(id))}
          onExitPhotoMode={() => {
            engineRef.current?.setCameraShot('SH-003');
            setMode('playing');
          }}
        />
      )}

      {mapOpen && mode !== 'title' && (
        <WorldMapModal
          hud={hud}
          onClose={() => setMapOpen(false)}
          onTravelTo={handleTravelToLandmark}
        />
      )}

      {(inspectedLandmark || inspectedNpc) && (
        <InspectorModal
          landmark={inspectedLandmark}
          npc={inspectedNpc}
          onClose={() => {
            setInspectedLandmark(null);
            setInspectedNpc(null);
          }}
        />
      )}

      {mode === 'paused' && (
        <PauseModal
          hud={hud}
          saveStatusMessage={saveMessage}
          onResume={() => setMode('playing')}
          onSave={handleSaveWorld}
          onReset={handleResetWorld}
          onReturnToTitle={() => {
            setMapOpen(false);
            setInspectedLandmark(null);
            setInspectedNpc(null);
            setMode('title');
          }}
        />
      )}
    </main>
  );
}
