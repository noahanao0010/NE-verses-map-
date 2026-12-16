import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Compass,
  Film,
  Map as MapIcon,
  Pause,
  Play,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot } from '../engine/WorldEngine';
import { CAMERA_SHOTS, GAMEPLAY_SEQUENCES, GameplaySequenceSpec } from '../sim/cameraShots';
import { WeatherType } from '../sim/worldState';
import { LandmarkSpec } from '../sim/worldData';

interface GameplayHudProps {
  hud: HudSnapshot;
  muted: boolean;
  dockExpanded: boolean;
  discoveryToast: LandmarkSpec | null;
  photoCount: number;
  onToggleDock: () => void;
  onOpenMap: () => void;
  onEnterPhotoMode: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onInteract: () => void;
  onSelectWeather: (w: WeatherType) => void;
  onSelectHour: (hour: number) => void;
  onToggleClock: () => void;
  onSelectShot: (shotId: string) => void;
  onSelectSequence: (seq: GameplaySequenceSpec) => void;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function cardinalLabel(deg: number): string {
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return COMPASS_POINTS[idx];
}

const WEATHER_OPTIONS: Array<{ id: WeatherType; label: string }> = [
  { id: 'clear', label: 'Clear' },
  { id: 'morning_mist', label: 'Valley Mist' },
  { id: 'monsoon_rain', label: 'Monsoon Rain' },
  { id: 'cloudburst_storm', label: 'Cloudburst' },
];

const TIME_PRESETS: Array<{ label: string; hour: number }> = [
  { label: 'Dawn', hour: 5.8 },
  { label: 'Morning', hour: 8.2 },
  { label: 'Afternoon', hour: 13.5 },
  { label: 'Golden Hour', hour: 17.4 },
  { label: 'Night', hour: 21.0 },
];

export const GameplayHud: React.FC<GameplayHudProps> = ({
  hud,
  muted,
  dockExpanded,
  discoveryToast,
  photoCount,
  onToggleDock,
  onOpenMap,
  onEnterPhotoMode,
  onToggleMute,
  onPause,
  onInteract,
  onSelectWeather,
  onSelectHour,
  onToggleClock,
  onSelectShot,
  onSelectSequence,
}) => {
  const [dockTab, setDockTab] = useState<'environment' | 'shots' | 'sequences'>('environment');
  const cardinal = cardinalLabel(hud.headingDeg);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Top Bar: Zone 1 (Location), Zone 2 (Compass/Clock), Zone 3 (Utility Controls & Discovery Toast) */}
      <div className="absolute top-4 inset-x-4 md:top-7 md:inset-x-7 flex items-start justify-between gap-3">
        {/* Zone 1: Top-Left — Location & Discovery Progress */}
        <div
          className="min-w-0 max-w-xs px-3 py-2 md:px-4 md:py-2.5 rounded-lg border border-slate-200/15 pointer-events-auto"
          style={{ backgroundColor: 'rgba(11, 16, 20, 0.82)' }}
        >
          <div className="text-xs md:text-sm font-semibold text-slate-50 leading-tight truncate">
            {hud.regionName}
          </div>
          <div className="mt-1 flex items-center gap-1.5 md:gap-2 text-[11px] md:text-xs text-slate-300 font-mono-tabular truncate">
            <span>{hud.elevationMeters}m</span>
            <span aria-hidden="true">·</span>
            <span className="hidden sm:inline">{hud.slopeDeg}° slope</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span className="text-teal-400 truncate">
              {hud.discoveredLandmarkIds.length}/7 Discovered
            </span>
          </div>
        </div>

        {/* Zone 2: Top-Center — Compass Heading & World Clock */}
        <div
          className="hidden md:flex shrink-0 items-center gap-4 px-4 py-2 rounded-lg border border-slate-200/15 pointer-events-auto"
          style={{ backgroundColor: 'rgba(11, 16, 20, 0.82)' }}
        >
          <div className="flex items-center gap-2 text-xs text-slate-200 font-mono-tabular">
            <Compass className="w-3.5 h-3.5 text-teal-400" />
            <span className="font-semibold text-slate-50">{cardinal}</span>
            <span className="text-slate-400">{String(hud.headingDeg).padStart(3, '0')}°</span>
          </div>
          <span className="h-3.5 w-px bg-slate-200/15" aria-hidden="true" />
          <div className="flex items-center gap-2 text-xs text-slate-200 font-mono-tabular">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>{hud.worldTime}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-300">{hud.weatherLabel}</span>
          </div>
        </div>

        {/* Zone 3: Top-Right — Utility Controls & Auto-Fading Discovery Message */}
        <div className="flex flex-col items-end gap-3 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMap();
              }}
              aria-label="Open World Map [Tab]"
              title="World Map [Tab]"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200/15 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'rgba(11, 16, 20, 0.84)' }}
            >
              <MapIcon className="w-3.5 h-3.5 text-teal-400" />
              <span className="hidden sm:inline">Atlas</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onEnterPhotoMode();
              }}
              aria-label="Photography Mode [F]"
              title="Photography Mode [F]"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200/15 text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(11, 16, 20, 0.84)' }}
            >
              <Camera className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute Ambient Audio [M]' : 'Mute Ambient Audio [M]'}
              title="Toggle Audio [M]"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200/15 text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(11, 16, 20, 0.84)' }}
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-teal-400" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause Simulation [Esc]"
              title="Pause [Esc]"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200/15 text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(11, 16, 20, 0.84)' }}
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Auto-fading Discovery Notification */}
          {discoveryToast && (
            <div
              className="max-w-xs px-4 py-3 rounded-lg border border-amber-400/35 pointer-events-auto"
              style={{ backgroundColor: 'rgba(14, 21, 27, 0.92)' }}
            >
              <div className="text-xs font-medium text-amber-400">
                Landmark Discovered
              </div>
              <div className="font-display text-base font-semibold text-slate-50 mt-0.5">
                {discoveryToast.name}
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                {discoveryToast.localSubtitle}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Zone 4 & 5: Contextual Interaction Prompt + Collapsible Bottom Simulation & Camera Dock */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[min(860px,94vw)] flex flex-col items-center pointer-events-none">
        {hud.nearbyPrompt && (
          <div className="mb-2.5 pointer-events-auto">
            <button
              type="button"
              onClick={onInteract}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-lg border border-amber-400/40 text-xs font-medium text-slate-50 hover:bg-slate-800 transition-colors cursor-pointer max-w-[90vw]"
              style={{ backgroundColor: 'rgba(14, 21, 27, 0.92)' }}
            >
              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-mono-tabular font-semibold shrink-0">
                E
              </span>
              <span className="truncate">{hud.nearbyPrompt.label}</span>
            </button>
          </div>
        )}

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleDock();
          }}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg border border-b-0 border-slate-200/15 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'rgba(11, 16, 20, 0.88)' }}
        >
          {dockExpanded ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls [H]</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>
                Show Controls [H] · {hud.activeShotId} · {photoCount} Photos
              </span>
            </>
          )}
        </button>

        {dockExpanded && (
          <div
            className="w-full rounded-xl border border-slate-200/15 p-3 pointer-events-auto"
            style={{ backgroundColor: 'rgba(11, 16, 20, 0.9)' }}
          >
            {/* Dock Tabs + Quick Readout */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200/10">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900/90 border border-slate-200/10 max-w-full overflow-x-auto nv-scroll">
                <button
                  type="button"
                  onClick={() => setDockTab('environment')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    dockTab === 'environment'
                      ? 'bg-teal-600 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <CloudRain className="w-3.5 h-3.5" />
                  <span>Weather &amp; Time</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockTab('shots')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    dockTab === 'shots'
                      ? 'bg-teal-600 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Shots ({hud.activeShotId})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDockTab('sequences')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    dockTab === 'sequences'
                      ? 'bg-teal-600 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Sequences A–F</span>
                </button>
              </div>

              <div className="text-xs text-slate-400 font-mono-tabular">
                Wind {hud.windSpeed} m/s · Surface Wetness {hud.surfaceWetness}%
              </div>
            </div>

            {/* Tab Content */}
            {dockTab === 'environment' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Weather Switcher */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {WEATHER_OPTIONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onSelectWeather(w.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        hud.weatherType === w.id
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-200/10'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>

                {/* Time of Day Presets + Play/Pause Clock */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleClock}
                    aria-label={hud.clockPaused ? 'Resume World Clock' : 'Pause World Clock'}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-900/80 border border-slate-200/10 text-xs text-slate-200 hover:text-white cursor-pointer"
                  >
                    {hud.clockPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    <span className="font-mono-tabular">{hud.worldTime}</span>
                  </button>
                  {TIME_PRESETS.map((tp) => {
                    const active = Math.abs(hud.hour - tp.hour) < 1.2;
                    return (
                      <button
                        key={tp.label}
                        type="button"
                        onClick={() => onSelectHour(tp.hour)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-teal-600 text-slate-950 font-semibold'
                            : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-200/10'
                        }`}
                      >
                        <Sun className="w-3 h-3" />
                        <span>{tp.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {dockTab === 'shots' && (
              <div className="flex items-center gap-1.5 overflow-x-auto nv-scroll pb-1">
                {CAMERA_SHOTS.map((shot) => (
                  <button
                    key={shot.id}
                    type="button"
                    onClick={() => onSelectShot(shot.id)}
                    title={shot.purpose}
                    className={`px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      hud.activeShotId === shot.id
                        ? 'bg-teal-500 text-slate-950 font-semibold'
                        : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-200/10'
                    }`}
                  >
                    {shot.id} · {shot.name}
                  </button>
                ))}
              </div>
            )}

            {dockTab === 'sequences' && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {GAMEPLAY_SEQUENCES.map((seq) => (
                  <button
                    key={seq.id}
                    type="button"
                    onClick={() => onSelectSequence(seq)}
                    className="p-2 rounded-md border border-slate-200/10 bg-slate-900/75 hover:bg-slate-800 text-left transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-teal-300 truncate">
                      {seq.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {seq.summary}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
