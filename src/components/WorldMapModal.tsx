import React, { useMemo, useState } from 'react';
import { Compass, MapPin, Navigation, ShieldCheck, X } from 'lucide-react';
import { LANDMARKS, LandmarkSpec, PROVENANCE_REGISTER } from '../sim/worldData';
import { riverCenterX, riverHalfWidth } from '../sim/terrain';
import { HudSnapshot } from '../engine/WorldEngine';

interface WorldMapModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onTravelTo: (landmark: LandmarkSpec) => void;
}

const MAP_RANGE = 68; // -68m .. +68m mapped into 400x400 SVG
const SVG_SIZE = 400;

function toSvgCoord(v: number): number {
  return ((v + MAP_RANGE) / (MAP_RANGE * 2)) * SVG_SIZE;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  hud,
  onClose,
  onTravelTo,
}) => {
  const [tab, setTab] = useState<'map' | 'provenance'>('map');
  const [selectedId, setSelectedId] = useState<string>(LANDMARKS[0].id);

  const riverPath = useMemo(() => {
    const leftPts: string[] = [];
    const rightPts: string[] = [];
    for (let z = -MAP_RANGE; z <= MAP_RANGE; z += 4) {
      const cx = riverCenterX(z);
      const hw = riverHalfWidth(z);
      leftPts.push(`${toSvgCoord(cx - hw).toFixed(1)},${toSvgCoord(z).toFixed(1)}`);
      rightPts.unshift(`${toSvgCoord(cx + hw).toFixed(1)},${toSvgCoord(z).toFixed(1)}`);
    }
    return `M ${leftPts.join(' L ')} L ${rightPts.join(' L ')} Z`;
  }, []);

  const selectedLandmark =
    LANDMARKS.find((l) => l.id === selectedId) ?? LANDMARKS[0];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-8"
      style={{ backgroundColor: 'rgba(8, 12, 16, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Topographic Map and Data Provenance"
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200/15 overflow-hidden"
        style={{ backgroundColor: '#0e151b' }}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200/10">
          <div className="flex items-center gap-6">
            <h2 className="font-display text-xl font-semibold text-slate-50">
              Assam–Meghalaya Valley Atlas
            </h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-200/10">
              <button
                type="button"
                onClick={() => setTab('map')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'map'
                    ? 'bg-teal-600 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Topographic Map
              </button>
              <button
                type="button"
                onClick={() => setTab('provenance')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'provenance'
                    ? 'bg-teal-600 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Data Provenance
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {tab === 'map' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 overflow-y-auto nv-scroll">
            {/* Left: Interactive SVG Topographic Map */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="relative rounded-lg border border-slate-200/10 bg-[#091015] overflow-hidden aspect-square max-h-[500px] mx-auto w-full">
                <svg
                  viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
                  className="w-full h-full"
                  aria-label="Interactive topographic contour map"
                >
                  {/* Subtle Topographic Grid */}
                  {[80, 160, 240, 320].map((g) => (
                    <g key={g} stroke="rgba(148,163,184,0.08)" strokeWidth="1">
                      <line x1={g} y1={0} x2={g} y2={SVG_SIZE} />
                      <line x1={0} y1={g} x2={SVG_SIZE} y2={g} />
                    </g>
                  ))}

                  {/* Simulated Elevation Contours around Khasi Escarpment & Hills */}
                  <ellipse
                    cx={toSvgCoord(44)}
                    cy={toSvgCoord(-38)}
                    rx={62}
                    ry={54}
                    fill="none"
                    stroke="rgba(148,163,184,0.16)"
                    strokeDasharray="4 4"
                  />
                  <ellipse
                    cx={toSvgCoord(44)}
                    cy={toSvgCoord(-38)}
                    rx={38}
                    ry={34}
                    fill="none"
                    stroke="rgba(148,163,184,0.22)"
                  />
                  <ellipse
                    cx={toSvgCoord(35)}
                    cy={toSvgCoord(26)}
                    rx={48}
                    ry={42}
                    fill="none"
                    stroke="rgba(20,184,166,0.18)"
                    strokeDasharray="3 3"
                  />
                  <ellipse
                    cx={toSvgCoord(-36)}
                    cy={toSvgCoord(34)}
                    rx={45}
                    ry={42}
                    fill="none"
                    stroke="rgba(148,163,184,0.14)"
                  />

                  {/* Meandering Umiam Tributary */}
                  <path
                    d={riverPath}
                    fill="rgba(20, 184, 166, 0.25)"
                    stroke="rgba(45, 212, 191, 0.6)"
                    strokeWidth="1.5"
                  />

                  {/* Living Root Bridge span */}
                  <line
                    x1={toSvgCoord(-5)}
                    y1={toSvgCoord(6)}
                    x2={toSvgCoord(11)}
                    y2={toSvgCoord(6)}
                    stroke="#f59e0b"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />

                  {/* Moving Boat Indicator */}
                  <circle
                    cx={toSvgCoord(hud.boatX)}
                    cy={toSvgCoord(hud.boatZ)}
                    r="3.5"
                    fill="#38bdf8"
                  />

                  {/* Villager NPC dots */}
                  {hud.npcs.map((npc) => (
                    <circle
                      key={npc.id}
                      cx={toSvgCoord(npc.x)}
                      cy={toSvgCoord(npc.z)}
                      r="3"
                      fill="#94a3b8"
                    >
                      <title>{`${npc.name}: ${npc.activityLabel}`}</title>
                    </circle>
                  ))}

                  {/* Landmarks */}
                  {LANDMARKS.map((lm) => {
                    const cx = toSvgCoord(lm.x);
                    const cy = toSvgCoord(lm.z);
                    const discovered = hud.discoveredLandmarkIds.includes(lm.id);
                    const isSelected = lm.id === selectedLandmark.id;
                    const labelBelow = lm.id === 'root_bridge';
                    const labelLeft = lm.id === 'village_terrace';
                    return (
                      <g
                        key={lm.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedId(lm.id)}
                      >
                        {isSelected && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r="13"
                            fill="none"
                            stroke="#f8fafc"
                            strokeWidth="1.5"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r="6.5"
                          fill={discovered ? '#14b8a6' : '#f59e0b'}
                          stroke="#091015"
                          strokeWidth="2"
                        />
                        <text
                          x={labelBelow ? cx : labelLeft ? cx - 9 : cx + 9}
                          y={labelBelow ? cy + 17 : cy + 3}
                          textAnchor={labelBelow ? 'middle' : labelLeft ? 'end' : 'start'}
                          fill="#e2e8f0"
                          fontSize="9.5"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {lm.name.split(' ')[0]} {lm.name.split(' ')[1]}
                        </text>
                      </g>
                    );
                  })}

                  {/* Player Position & Heading */}
                  <g
                    transform={`translate(${toSvgCoord(hud.playerX)}, ${toSvgCoord(
                      hud.playerZ,
                    )}) rotate(${hud.headingDeg})`}
                  >
                    <polygon
                      points="0,-10 6,6 0,3 -6,6"
                      fill="#ffffff"
                      stroke="#091015"
                      strokeWidth="1.5"
                    />
                  </g>
                </svg>
              </div>

              {/* Clean unboxed legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
                <span>White Arrow: Explorer · Teal: Discovered · Amber: Undiscovered</span>
                <span className="font-mono-tabular">
                  {hud.simLat.toFixed(4)}° N · {hud.simLon.toFixed(4)}° E
                </span>
              </div>
            </div>

            {/* Right: Selected Landmark & Fast-Travel + Live Village Roster */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{selectedLandmark.regionLabel}</span>
                  <span>
                    {hud.discoveredLandmarkIds.includes(selectedLandmark.id)
                      ? 'Discovered'
                      : 'Unexplored'}
                  </span>
                </div>

                <h3 className="font-display text-2xl font-semibold text-slate-50">
                  {selectedLandmark.name}
                </h3>
                <p className="text-xs text-teal-400 font-medium">
                  {selectedLandmark.localSubtitle}
                </p>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {selectedLandmark.description}
                </p>

                <div className="p-3.5 rounded-lg border border-slate-200/10 bg-slate-900/60 text-xs text-slate-300 leading-relaxed">
                  <div className="font-semibold text-slate-100 mb-1">
                    Field Observation
                  </div>
                  {selectedLandmark.fieldNote}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onTravelTo(selectedLandmark);
                      onClose();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Travel to Landmark</span>
                  </button>
                </div>
              </div>

              {/* Quick Landmark List */}
              <div className="border-t border-slate-200/10 pt-4">
                <div className="text-xs font-medium text-slate-400 mb-2">
                  All Valley Waypoints ({hud.discoveredLandmarkIds.length}/{LANDMARKS.length})
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto nv-scroll pr-1">
                  {LANDMARKS.map((lm) => {
                    const active = lm.id === selectedLandmark.id;
                    const discovered = hud.discoveredLandmarkIds.includes(lm.id);
                    return (
                      <button
                        key={lm.id}
                        type="button"
                        onClick={() => setSelectedId(lm.id)}
                        className={`flex items-center justify-between px-3 py-2 rounded-md text-left text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-300 hover:bg-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <MapPin
                            className={`w-3.5 h-3.5 shrink-0 ${
                              discovered ? 'text-teal-400' : 'text-amber-400'
                            }`}
                          />
                          <span className="truncate">{lm.name}</span>
                        </span>
                        <span className="text-slate-400 shrink-0 ml-2">
                          {discovered ? 'Logged' : 'New'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Data Provenance & Simulation Transparency Tab */
          <div className="p-6 overflow-y-auto nv-scroll space-y-6">
            <div className="flex items-start gap-3 p-4 rounded-lg border border-amber-400/25 bg-amber-950/20 text-xs text-amber-100/90 leading-relaxed">
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-amber-200 mb-1">
                  Scientific Responsibility &amp; Reference Separation
                </div>
                Northeast Verse separates real-world geographic inspiration from
                the playable vertical slice. Elevation contours, river paths,
                and village distances are designed for real-time exploration and
                should not be interpreted as survey-grade cartography or live
                meteorological forecasts.
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PROVENANCE_REGISTER.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-lg border border-slate-200/10 bg-slate-900/50 space-y-2"
                >
                  <div className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <Compass className="w-4 h-4 text-teal-400" />
                    <span>{item.layer}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <span className="text-slate-400">Reference: </span>
                    {item.referenceBasis}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <span className="text-slate-400">Implementation: </span>
                    {item.licenseAndAttribution}
                  </p>
                  <p className="text-xs text-amber-300/85 leading-relaxed">
                    <span className="text-slate-400">Simulation Boundary: </span>
                    {item.simulationBoundary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
