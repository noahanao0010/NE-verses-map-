import React from 'react';
import { Compass, Play, RotateCcw } from 'lucide-react';
import { SavedWorldState } from '../sim/persistence';

interface TitleOverlayProps {
  savedWorld: SavedWorldState | null;
  onStartNew: () => void;
  onResumeSaved: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  savedWorld,
  onStartNew,
  onResumeSaved,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12 pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(11,16,20,0.88) 0%, rgba(11,16,20,0.52) 44%, rgba(11,16,20,0.12) 100%)',
      }}
    >
      {/* Top quiet provenance identifier */}
      <div
        className="flex items-center justify-between text-xs tracking-wide text-slate-100/95"
        style={{ textShadow: '0 1px 4px rgba(0, 0, 0, 0.78)' }}
      >
        <span>Northeast Verse · Real-Time World Simulation</span>
        <span className="font-mono-tabular text-slate-200">
          Assam–Meghalaya Vertical Slice
        </span>
      </div>

      {/* Left-third negative-space focal lockup */}
      <div className="max-w-lg pointer-events-auto my-auto">
        {/* Bespoke inline SVG Mountain & River Emblem */}
        <svg
          width="56"
          height="36"
          viewBox="0 0 56 36"
          fill="none"
          aria-hidden="true"
          className="mb-5"
        >
          <path
            d="M4 26L16 10L25 21L35 7L52 26"
            stroke="#14B8A6"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M2 31C12 27 21 34 31 30C40 26 47 32 54 29"
            stroke="#F59E0B"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>

        <h1
          className="font-display text-4xl md:text-6xl font-semibold tracking-tight text-slate-50 leading-[1.08]"
          style={{ textWrap: 'balance' }}
        >
          Northeast Verse
        </h1>

        <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-md">
          Traverse an interconnected Assam–Meghalaya valley where diurnal light,
          monsoon rains, river traffic, and village rhythms unfold continuously
          around you.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          {savedWorld ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onResumeSaved}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
              >
                <Play className="w-4 h-4" />
                <span>Continue Journey</span>
              </button>
              <button
                type="button"
                onClick={onStartNew}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300/20 bg-slate-900/75 hover:bg-slate-800/85 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
              >
                <RotateCcw className="w-4 h-4" />
                <span>New Exploration</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onStartNew}
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
            >
              <Compass className="w-4 h-4" />
              <span>Enter World</span>
            </button>
          )}
        </div>

        {savedWorld && (
          <p className="mt-3 text-xs text-slate-400 font-mono-tabular">
            Saved state: Day {savedWorld.dayCount} · {savedWorld.discoveredLandmarkIds.length} / 7 landmarks discovered
          </p>
        )}
      </div>

      {/* Bottom single-line control hint */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-100/90"
        style={{ textShadow: '0 1px 4px rgba(0, 0, 0, 0.8)' }}
      >
        <span>
          WASD Move · Drag Look · Space Jump · E Inspect · C Camera Shots · F Photo Mode · Tab Map · Esc Pause
        </span>
        <span className="text-slate-200">
          Simulated geography inspired by East Khasi Hills &amp; Lower Assam
        </span>
      </div>
    </div>
  );
};
