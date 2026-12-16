import React from 'react';
import { Camera, Download, Image as ImageIcon, Trash2, X } from 'lucide-react';
import { HudSnapshot } from '../engine/WorldEngine';
import { SavedPhoto } from '../sim/persistence';

interface PhotoModeOverlayProps {
  hud: HudSnapshot;
  photos: SavedPhoto[];
  showAlbum: boolean;
  onToggleAlbum: () => void;
  onCapture: () => void;
  onDeletePhoto: (id: string) => void;
  onExitPhotoMode: () => void;
}

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({
  hud,
  photos,
  showAlbum,
  onToggleAlbum,
  onCapture,
  onDeletePhoto,
  onExitPhotoMode,
}) => {
  return (
    <div className="fixed inset-0 z-30 pointer-events-none">
      {/* Subtle Rule-of-Thirds Viewfinder Guides */}
      <div className="absolute inset-8 border border-slate-200/20 pointer-events-none">
        <div className="absolute left-1/3 top-0 bottom-0 w-px bg-slate-200/15" />
        <div className="absolute left-2/3 top-0 bottom-0 w-px bg-slate-200/15" />
        <div className="absolute top-1/3 left-0 right-0 h-px bg-slate-200/15" />
        <div className="absolute top-2/3 left-0 right-0 h-px bg-slate-200/15" />
      </div>

      {/* Top Viewfinder Info Strip */}
      <div className="absolute top-10 left-10 right-10 flex items-center justify-between gap-4">
        <div
          className="px-3.5 py-2 rounded-lg border border-slate-200/15 text-xs text-slate-200 flex items-center gap-3 pointer-events-auto"
          style={{ backgroundColor: 'rgba(11, 16, 20, 0.82)' }}
        >
          <span className="font-semibold text-teal-400">SH-015 Free Camera</span>
          <span aria-hidden="true">·</span>
          <span>{hud.regionName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {hud.worldTime} · {hud.weatherLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onExitPhotoMode}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200/15 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer pointer-events-auto whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'rgba(11, 16, 20, 0.86)' }}
        >
          <X className="w-4 h-4" />
          <span>Exit Photo Mode</span>
        </button>
      </div>

      {/* Bottom Shutter Controls */}
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex items-center gap-3 pointer-events-auto">
        <button
          type="button"
          onClick={onCapture}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Camera className="w-4 h-4" />
          <span>Capture Frame</span>
        </button>

        <button
          type="button"
          onClick={onToggleAlbum}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200/20 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'rgba(11, 16, 20, 0.86)' }}
        >
          <ImageIcon className="w-4 h-4" />
          <span>Field Album ({photos.length})</span>
        </button>
      </div>

      {/* Field Album Drawer */}
      {showAlbum && (
        <div
          className="absolute right-10 top-24 bottom-24 w-80 rounded-xl border border-slate-200/15 flex flex-col overflow-hidden pointer-events-auto"
          style={{ backgroundColor: 'rgba(11, 16, 20, 0.94)' }}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/10">
            <span className="text-sm font-semibold text-slate-100">
              Field Photography Album
            </span>
            <button
              type="button"
              onClick={onToggleAlbum}
              aria-label="Close album"
              className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto nv-scroll p-3 space-y-3">
            {photos.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">
                No field photographs captured yet. Frame a valley vista and
                select Capture Frame.
              </p>
            ) : (
              photos.map((photo) => (
                <div
                  key={photo.id}
                  className="rounded-lg border border-slate-200/10 overflow-hidden bg-slate-900/70"
                >
                  <img
                    src={photo.dataUrl}
                    alt={`${photo.regionName} at ${photo.worldTime}`}
                    className="w-full h-36 object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-100 truncate">
                        {photo.regionName}
                      </div>
                      <div className="text-slate-400 font-mono-tabular truncate">
                        {photo.worldTime} · {photo.weatherLabel}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={photo.dataUrl}
                        download={`northeast-verse-${photo.id}.jpg`}
                        aria-label="Download photograph"
                        className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeletePhoto(photo.id)}
                        aria-label={`Delete photo from ${photo.regionName}`}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
