import React from 'react';
import { Home, Play, RotateCcw, Save } from 'lucide-react';
import { HudSnapshot } from '../engine/WorldEngine';

interface PauseModalProps {
  hud: HudSnapshot;
  saveStatusMessage: string | null;
  onResume: () => void;
  onSave: () => void;
  onReset: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  saveStatusMessage,
  onResume,
  onSave,
  onReset,
  onReturnToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 16, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Simulation Paused"
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200/15 p-6 space-y-6"
        style={{ backgroundColor: '#0e151b' }}
      >
        <div>
          <div className="text-xs text-slate-400">
            Simulation Paused · Day {hud.dayCount}
          </div>
          <h2 className="font-display text-2xl font-semibold text-slate-50 mt-1">
            {hud.regionName}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-lg border border-slate-200/10 bg-slate-900/60">
            <div className="text-xs text-slate-400">World Time</div>
            <div className="text-base font-semibold text-slate-100 font-mono-tabular mt-0.5">
              {hud.worldTime}
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200/10 bg-slate-900/60">
            <div className="text-xs text-slate-400">Landmarks</div>
            <div className="text-base font-semibold text-teal-400 font-mono-tabular mt-0.5">
              {hud.discoveredLandmarkIds.length} / 7
            </div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200/10 bg-slate-900/60">
            <div className="text-xs text-slate-400">Elevation</div>
            <div className="text-base font-semibold text-slate-100 font-mono-tabular mt-0.5">
              {hud.elevationMeters}m
            </div>
          </div>
        </div>

        {saveStatusMessage && (
          <div className="text-xs text-teal-300 text-center">
            {saveStatusMessage}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Resume Simulation</span>
          </button>

          <button
            type="button"
            onClick={onSave}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200/15 bg-slate-900/75 hover:bg-slate-800 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save World State</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200/15 bg-slate-900/75 hover:bg-slate-800 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset World</span>
          </button>

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-900 font-medium text-sm transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Return to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};
