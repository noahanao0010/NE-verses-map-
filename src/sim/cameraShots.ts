export interface CameraShotSpec {
  id: string;
  name: string;
  direction: string;
  purpose: string;
  mode: 'follow' | 'fixed_orbit' | 'tracking_boat' | 'free';
  anchor?: [number, number, number];
  offset?: [number, number, number];
  lookAtOffset?: [number, number, number];
  fov: number;
}

export interface GameplaySequenceSpec {
  id: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  title: string;
  summary: string;
  shotId: string;
  teleportTo: { x: number; z: number; yaw: number };
  suggestedWeather?: 'clear' | 'morning_mist' | 'monsoon_rain' | 'cloudburst_storm';
  suggestedHour?: number;
}

export const CAMERA_SHOTS: CameraShotSpec[] = [
  {
    id: 'SH-001',
    name: 'Extreme Wide Establishing',
    direction: 'High aerial',
    purpose: 'Introduce the Assam-Meghalaya valley',
    mode: 'fixed_orbit',
    anchor: [0, 3.5, 0],
    offset: [-52, 34, 58],
    lookAtOffset: [6, 2, -6],
    fov: 50,
  },
  {
    id: 'SH-002',
    name: 'Wide Landscape',
    direction: 'Elevated ridge',
    purpose: 'Show terrain & river scale',
    mode: 'fixed_orbit',
    anchor: [-16, 4, 18],
    offset: [-26, 12, 22],
    lookAtOffset: [16, 3, -14],
    fov: 54,
  },
  {
    id: 'SH-003',
    name: 'Third-Person Follow',
    direction: 'Behind explorer',
    purpose: 'Primary world exploration',
    mode: 'follow',
    offset: [0, 2.2, 6.2],
    lookAtOffset: [0, 1.75, -4.5],
    fov: 56,
  },
  {
    id: 'SH-004',
    name: 'Over-the-Shoulder',
    direction: 'Close behind character',
    purpose: 'Intimate trail & NPC focus',
    mode: 'follow',
    offset: [1.1, 2.0, 3.2],
    lookAtOffset: [0, 1.45, -2.5],
    fov: 48,
  },
  {
    id: 'SH-005',
    name: 'Environmental Close-Up',
    direction: 'Low riverbank detail',
    purpose: 'Rain, roots, and water surfaces',
    mode: 'fixed_orbit',
    anchor: [3.4, 2.4, 6.0],
    offset: [-4.2, 1.8, 4.4],
    lookAtOffset: [0, 0.2, 0],
    fov: 42,
  },
  {
    id: 'SH-006',
    name: 'Architecture Detail',
    direction: 'Low eye-level',
    purpose: 'Show stilt & ikra craftsmanship',
    mode: 'fixed_orbit',
    anchor: [-27, 3.1, -9],
    offset: [9.5, 2.4, 9.5],
    lookAtOffset: [-2, 1.8, -1],
    fov: 46,
  },
  {
    id: 'SH-007',
    name: 'Character Medium Shot',
    direction: 'Eye-level courtyard',
    purpose: 'Human daily life & weaving',
    mode: 'fixed_orbit',
    anchor: [-29, 3.1, -13],
    offset: [5.2, 1.9, 5.2],
    lookAtOffset: [0, 1.3, 0],
    fov: 44,
  },
  {
    id: 'SH-008',
    name: 'Wildlife Observation',
    direction: 'Long lens valley',
    purpose: 'Observe bird flight over canopy',
    mode: 'fixed_orbit',
    anchor: [-32, 6.5, 28],
    offset: [18, 9, 14],
    lookAtOffset: [-4, 4, -6],
    fov: 34,
  },
  {
    id: 'SH-009',
    name: 'Moving Vessel Shot',
    direction: 'River tracking',
    purpose: 'Follow country boat along bend',
    mode: 'tracking_boat',
    offset: [-8.5, 3.4, 7.5],
    lookAtOffset: [0, 0.8, 0],
    fov: 48,
  },
  {
    id: 'SH-010',
    name: 'Waterfall Reveal',
    direction: 'Wide gorge reveal',
    purpose: 'Discovery of Nohkalikai cascade',
    mode: 'fixed_orbit',
    anchor: [35, 3.0, -31],
    offset: [-19, 8.5, 19],
    lookAtOffset: [5, 7.5, -5],
    fov: 52,
  },
  {
    id: 'SH-011',
    name: 'Courtyard & Veranda',
    direction: 'Human eye-level',
    purpose: 'Settlement life & hearth glow',
    mode: 'fixed_orbit',
    anchor: [18, 2.5, 4],
    offset: [-6.5, 2.2, 6.8],
    lookAtOffset: [0, 1.4, 0],
    fov: 50,
  },
  {
    id: 'SH-012',
    name: 'Weather Transition',
    direction: 'Locked hillside vista',
    purpose: 'Observe mist & monsoon fronts',
    mode: 'fixed_orbit',
    anchor: [10, 4.0, 10],
    offset: [-28, 11, 28],
    lookAtOffset: [12, 5, -14],
    fov: 52,
  },
  {
    id: 'SH-013',
    name: 'Sunset Silhouette',
    direction: 'Backlit valley ridge',
    purpose: 'Golden hour ridge & river sheen',
    mode: 'fixed_orbit',
    anchor: [-10, 3.5, 12],
    offset: [24, 5.5, 24],
    lookAtOffset: [-12, 3.5, -12],
    fov: 48,
  },
  {
    id: 'SH-014',
    name: 'Night Environment',
    direction: 'Wide settlement glow',
    purpose: 'House lanterns & firefly ambience',
    mode: 'fixed_orbit',
    anchor: [-28, 3.5, -8],
    offset: [18, 9.5, 20],
    lookAtOffset: [0, 1.5, 0],
    fov: 52,
  },
  {
    id: 'SH-015',
    name: 'Player Photography',
    direction: 'Free orbit camera',
    purpose: 'Unrestricted composition & capture',
    mode: 'free',
    offset: [0, 3.2, 6.4],
    lookAtOffset: [0, 1.5, 0],
    fov: 46,
  },
];

export const GAMEPLAY_SEQUENCES: GameplaySequenceSpec[] = [
  {
    id: 'A',
    title: 'Sequence A · Entering the World',
    summary: 'Aerial valley arrival descending onto the riverbank trail toward the Living Root Bridge.',
    shotId: 'SH-003',
    teleportTo: { x: -14, z: 16, yaw: -2.25 },
    suggestedWeather: 'morning_mist',
    suggestedHour: 7.5,
  },
  {
    id: 'B',
    title: 'Sequence B · Sacred Grove Exploration',
    summary: 'Walk beneath broad-leaf canopies and ancestral monoliths with birdsong and shifting light.',
    shotId: 'SH-004',
    teleportTo: { x: -30, z: 27, yaw: 2.35 },
    suggestedWeather: 'clear',
    suggestedHour: 10.2,
  },
  {
    id: 'C',
    title: 'Sequence C · Living Root Crossing',
    summary: 'Inspect the woven Ficus elastica root bridge spanning the rushing tributary gorge.',
    shotId: 'SH-005',
    teleportTo: { x: -4.5, z: 6.2, yaw: -1.57 },
    suggestedWeather: 'morning_mist',
    suggestedHour: 8.2,
  },
  {
    id: 'D',
    title: 'Sequence D · Monsoon Settlement Life',
    summary: 'Experience Nongriat stilt homes during monsoon rain as villagers gather on sheltered verandas.',
    shotId: 'SH-006',
    teleportTo: { x: -19, z: -6, yaw: 1.55 },
    suggestedWeather: 'monsoon_rain',
    suggestedHour: 15.5,
  },
  {
    id: 'E',
    title: 'Sequence E · Waterfall Gorge Reveal',
    summary: 'Ascend to the eastern escarpment plunge pool with mist spray and cascading water.',
    shotId: 'SH-010',
    teleportTo: { x: 24, z: -22, yaw: -2.3 },
    suggestedWeather: 'clear',
    suggestedHour: 17.4,
  },
  {
    id: 'F',
    title: 'Sequence F · Night Hearth & Fireflies',
    summary: 'Warm village lanterns, river reflections, and fireflies drifting through the bamboo belt.',
    shotId: 'SH-014',
    teleportTo: { x: -17, z: -12, yaw: 1.2 },
    suggestedWeather: 'clear',
    suggestedHour: 20.8,
  },
];
