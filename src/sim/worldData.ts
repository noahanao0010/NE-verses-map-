export interface LandmarkSpec {
  id: string;
  name: string;
  localSubtitle: string;
  regionLabel: string;
  x: number;
  z: number;
  radius: number;
  category: 'bio_engineering' | 'settlement' | 'hydrology' | 'ecology' | 'agriculture' | 'transit';
  description: string;
  fieldNote: string;
  provenanceNote: string;
}

export interface HouseBlueprint {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  stiltHeight: number;
  width: number;
  depth: number;
  roofStyle: 'gable_tin' | 'hip_thatch' | 'split_terrace';
  roofColor: number;
  wallTone: number;
  hasVeranda: boolean;
  hasRepairPatch: boolean;
  hasHearthLantern: boolean;
}

export interface ProvenanceSource {
  id: string;
  layer: string;
  referenceBasis: string;
  licenseAndAttribution: string;
  simulationBoundary: string;
}

export const SPAWN_POSITION = {
  x: -14,
  z: 16,
  yaw: -1.05, // Facing northeast directly toward the Living Root Bridge and Waterfall Gorge
};

export const LANDMARKS: LandmarkSpec[] = [
  {
    id: 'root_bridge',
    name: 'Jingkieng Jri Living Root Bridge',
    localSubtitle: 'Ficus elastica bio-engineered crossing',
    regionLabel: 'Umiam Gorge Crossing',
    x: 3.4,
    z: 6.0,
    radius: 7.5,
    category: 'bio_engineering',
    description:
      'Aerial roots of rubber fig trees guided over decades across bamboo scaffolds until they fuse into a monsoon-resilient living span.',
    fieldNote:
      'Unlike concrete spans, living root bridges gain tensile strength during heavy monsoon humidity and resist flash-flood scour.',
    provenanceNote: 'Inspired by Khasi & Jaintia Hills bio-engineering traditions; placed in fictional vertical slice.',
  },
  {
    id: 'village_terrace',
    name: 'Nongriat Stilt Homesteads',
    localSubtitle: 'Assam-type bamboo & ikra settlements',
    regionLabel: 'Western Terrace',
    x: -28.0,
    z: -8.0,
    radius: 13.0,
    category: 'settlement',
    description:
      'Elevated timber-and-bamboo dwellings built with flexible reed-plaster walls and pitched roofs adapted for seismic zones and torrential rain.',
    fieldNote:
      'Every structure varies in roof repair patches, veranda posts, rain gutters, and drying yards to reflect multi-generational upkeep.',
    provenanceNote: 'Architectural proportions modeled after Lower Assam and Khasi foothill vernacular craft.',
  },
  {
    id: 'waterfall_gorge',
    name: 'Nohkalikai Escarpment Cascade',
    localSubtitle: 'Basalt cliff plunge pool & mist zone',
    regionLabel: 'Eastern Escarpment',
    x: 28.0,
    z: -26.0,
    radius: 13.0,
    category: 'hydrology',
    description:
      'A high-gradient plateau drop feeding cool spray into the tributary valley, intensifying local micro-climate mist and fern growth.',
    fieldNote:
      'Discharge velocity and ambient mist density respond dynamically to simulated monsoon rainfall.',
    provenanceNote: 'Topographic drop inspired by Cherrapunji-Sohra plateau escarpments.',
  },
  {
    id: 'sacred_grove',
    name: 'Mawphlang Sacred Grove',
    localSubtitle: 'Protected old-growth broadleaf & monoliths',
    regionLabel: 'Southwestern Ridge',
    x: -36.0,
    z: 34.0,
    radius: 11.0,
    category: 'ecology',
    description:
      'Community-conserved forest sanctuary where fallen leaves, orchids, and ancestral standing stones remain undisturbed.',
    fieldNote:
      'Canopy density dampens wind speed and shelters hornbills and hill birds during afternoon cloudbursts.',
    provenanceNote: 'Inspired by traditional Khasi Law Kyntang community forest conservation.',
  },
  {
    id: 'tea_watchtower',
    name: 'Foothill Tea-Slope Watchtower',
    localSubtitle: 'Terraced plantation & weather lookout',
    regionLabel: 'Southeastern Terrace',
    x: 34.0,
    z: 26.0,
    radius: 10.0,
    category: 'agriculture',
    description:
      'Stepped contour terraces planted with Assam tea shrubs beneath shade trees, topped by a bamboo observation machan.',
    fieldNote:
      'Contour terracing slows monsoon sheet runoff before it reaches the lower tributary.',
    provenanceNote: 'Modeled on Brahmaputra valley foothill tea-garden contour geometry.',
  },
  {
    id: 'ferry_ghat',
    name: 'Tributary Timber Ferry Ghat',
    localSubtitle: 'Country boat landing & river gauge',
    regionLabel: 'Northern Bend',
    x: -5.5,
    z: -36.0,
    radius: 9.5,
    category: 'transit',
    description:
      'A timber landing stage where country boats (naav) ferry baskets and passengers along the calm northern bend.',
    fieldNote:
      'River level markers on the pilings rise visually during monsoon simulation phases.',
    provenanceNote: 'Inspired by Brahmaputra tributary country-boat landings.',
  },
  {
    id: 'bamboo_market',
    name: 'Haat Bazaar Crossing',
    localSubtitle: 'Weekly roadside weave & spice pavilion',
    regionLabel: 'Eastern Trailhead',
    x: 18.0,
    z: 4.0,
    radius: 8.5,
    category: 'settlement',
    description:
      'An open-sided bamboo pavilion where weavers, farmers, and travelers trade betel nut, bamboo baskets, ginger, and woven shawls.',
    fieldNote:
      'Villager schedules converge here during clear mornings before dispersing when rain intensifies.',
    provenanceNote: 'Inspired by regional weekly haat marketplaces across Northeast India.',
  },
];

export const VILLAGE_HOUSES: HouseBlueprint[] = [
  {
    id: 'house_weaver',
    x: -29,
    z: -14,
    rotationY: 0.45,
    stiltHeight: 1.05,
    width: 5.2,
    depth: 4.2,
    roofStyle: 'gable_tin',
    roofColor: 0x5d4338,
    wallTone: 0xc2ab87,
    hasVeranda: true,
    hasRepairPatch: true,
    hasHearthLantern: true,
  },
  {
    id: 'house_carpenter',
    x: -36,
    z: -4,
    rotationY: 1.2,
    stiltHeight: 0.75,
    width: 4.8,
    depth: 3.8,
    roofStyle: 'hip_thatch',
    roofColor: 0x6f5b3e,
    wallTone: 0xb69c78,
    hasVeranda: true,
    hasRepairPatch: false,
    hasHearthLantern: true,
  },
  {
    id: 'house_elder',
    x: -22,
    z: -3,
    rotationY: -0.65,
    stiltHeight: 1.25,
    width: 5.6,
    depth: 4.4,
    roofStyle: 'split_terrace',
    roofColor: 0x455859,
    wallTone: 0xcbb897,
    hasVeranda: true,
    hasRepairPatch: true,
    hasHearthLantern: true,
  },
  {
    id: 'house_granary',
    x: -25,
    z: -21,
    rotationY: 0.15,
    stiltHeight: 1.4,
    width: 3.6,
    depth: 3.2,
    roofStyle: 'hip_thatch',
    roofColor: 0x7b6543,
    wallTone: 0xa88f6a,
    hasVeranda: false,
    hasRepairPatch: false,
    hasHearthLantern: false,
  },
  {
    id: 'house_tea_shed',
    x: 27,
    z: 22,
    rotationY: -2.1,
    stiltHeight: 0.6,
    width: 4.4,
    depth: 3.6,
    roofStyle: 'gable_tin',
    roofColor: 0x4f6158,
    wallTone: 0xb8a383,
    hasVeranda: true,
    hasRepairPatch: true,
    hasHearthLantern: true,
  },
  {
    id: 'pavilion_haat',
    x: 18,
    z: 4,
    rotationY: -1.45,
    stiltHeight: 0.45,
    width: 5.4,
    depth: 3.8,
    roofStyle: 'hip_thatch',
    roofColor: 0x6c593c,
    wallTone: 0x9f8764,
    hasVeranda: false,
    hasRepairPatch: false,
    hasHearthLantern: true,
  },
];

export const PROVENANCE_REGISTER: ProvenanceSource[] = [
  {
    id: 'prov_terrain',
    layer: 'Layer 01 · Geography & Relief',
    referenceBasis: 'East Khasi Hills escarpment & Brahmaputra foothill gradient (SRTM / Copernicus DEM reference profile)',
    licenseAndAttribution: 'Procedural deterministic heightfield authored in-engine (zero external proprietary DEM tiles bundled)',
    simulationBoundary: 'Fictional 240m vertical slice; elevation and distances are compressed for real-time exploration.',
  },
  {
    id: 'prov_nature',
    layer: 'Layer 02 · Natural Environment',
    referenceBasis: 'Subtropical broadleaf, bamboo groves, fern understory, and Ficus elastica root structure',
    licenseAndAttribution: '100% procedural Three.js InstancedMesh & TubeGeometry meshes (Apache-2.0 codebase)',
    simulationBoundary: 'Vegetation density responds to terrain slope, river distance, and simulated wind.',
  },
  {
    id: 'prov_architecture',
    layer: 'Layer 03 · Vernacular Architecture',
    referenceBasis: 'Assam-type ikra-walled houses, raised bamboo stilts, and living root crossing craft',
    licenseAndAttribution: 'Original procedural multi-part geometry with per-building variation rules',
    simulationBoundary: 'Represents handmade structural variation; not a survey-accurate twin of any specific village.',
  },
  {
    id: 'prov_atmosphere',
    layer: 'Layer 04–05 · Atmosphere & Living World',
    referenceBasis: 'Mawsynram-Cherrapunji monsoon rainfall dynamics, diurnal light cycles, and village daily rhythms',
    licenseAndAttribution: 'Real-time simulated weather, clock, NPC schedules, and procedural Web Audio soundscape',
    simulationBoundary: 'Simulated environment state (not live meteorological telemetry) to ensure reliable offline play.',
  },
];
