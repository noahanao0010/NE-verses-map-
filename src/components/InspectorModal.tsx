import React from 'react';
import { MapPin, User, X } from 'lucide-react';
import { LandmarkSpec } from '../sim/worldData';
import { NpcState } from '../sim/worldState';

interface InspectorModalProps {
  landmark: LandmarkSpec | null;
  npc: NpcState | null;
  onClose: () => void;
}

export const InspectorModal: React.FC<InspectorModalProps> = ({
  landmark,
  npc,
  onClose,
}) => {
  if (!landmark && !npc) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end md:items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 16, 0.65)' }}
      role="dialog"
      aria-modal="true"
      aria-label={landmark ? landmark.name : npc?.name}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200/15 p-6 space-y-4"
        style={{ backgroundColor: '#0e151b' }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs text-teal-400 font-medium">
            {landmark ? (
              <>
                <MapPin className="w-4 h-4" />
                <span>{landmark.regionLabel} · Field Discovery</span>
              </>
            ) : (
              <>
                <User className="w-4 h-4" />
                <span>{npc?.role} · Living World Resident</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {landmark ? (
          <>
            <div>
              <h3 className="font-display text-2xl font-semibold text-slate-50">
                {landmark.name}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {landmark.localSubtitle}
              </p>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">
              {landmark.description}
            </p>
            <div className="p-3.5 rounded-lg border border-slate-200/10 bg-slate-900/60 text-xs text-slate-300 leading-relaxed">
              <div className="font-semibold text-slate-100 mb-1">
                Ecological &amp; Craft Context
              </div>
              {landmark.fieldNote}
            </div>
            <p className="text-xs text-slate-400">{landmark.provenanceNote}</p>
          </>
        ) : npc ? (
          <>
            <div>
              <h3 className="font-display text-2xl font-semibold text-slate-50">
                {npc.name}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Current routine: {npc.activityLabel}
              </p>
            </div>
            <blockquote className="p-4 rounded-lg border border-slate-200/10 bg-slate-900/60 text-sm text-slate-100 leading-relaxed">
              “{npc.dialogue}”
            </blockquote>
          </>
        ) : null}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
          >
            Return to World
          </button>
        </div>
      </div>
    </div>
  );
};
