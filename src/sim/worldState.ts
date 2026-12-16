export type WeatherType = 'clear' | 'morning_mist' | 'monsoon_rain' | 'cloudburst_storm';

export type DayPhase = 'dawn' | 'morning' | 'afternoon' | 'golden_hour' | 'dusk' | 'night';

export type NpcActivity =
  | 'morning_fetch'
  | 'weaving_courtyard'
  | 'tending_terrace'
  | 'market_trade'
  | 'ferry_watch'
  | 'sheltering_rain'
  | 'evening_hearth'
  | 'night_rest';

export interface NpcState {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  activity: NpcActivity;
  activityLabel: string;
  shirtColor: number;
  wrapColor: number;
  homePos: [number, number];
  workPos: [number, number];
  marketPos: [number, number];
  dialogue: string;
  lodTier: 'near' | 'nearby' | 'far';
}

export interface WorldClockState {
  hour: number; // 0 .. 24
  dayCount: number;
  paused: boolean;
  timeScale: number; // game-hours per real minute (e.g., 1.2)
}

export interface WeatherState {
  type: WeatherType;
  targetType: WeatherType;
  rainIntensity: number; // 0 .. 1
  fogDensity: number; // 0.002 .. 0.032
  windSpeed: number; // m/s
  windDirectionRad: number;
  surfaceWetness: number; // 0 .. 1
}

export interface WorldSimulationState {
  clock: WorldClockState;
  weather: WeatherState;
  npcs: NpcState[];
  boatProgress: number; // 0 .. 1 along river spline
  discoveredLandmarkIds: string[];
}

export function getDayPhase(hour: number): DayPhase {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.0 && h < 6.8) return 'dawn';
  if (h >= 6.8 && h < 11.5) return 'morning';
  if (h >= 11.5 && h < 16.5) return 'afternoon';
  if (h >= 16.5 && h < 18.4) return 'golden_hour';
  if (h >= 18.4 && h < 19.8) return 'dusk';
  return 'night';
}

export function formatWorldTime(hour: number): string {
  const wrapped = ((hour % 24) + 24) % 24;
  const hh = Math.floor(wrapped);
  const mm = Math.floor((wrapped - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getWeatherTargets(type: WeatherType): {
  rain: number;
  fog: number;
  wind: number;
  wetnessTarget: number;
  label: string;
} {
  switch (type) {
    case 'clear':
      return { rain: 0, fog: 0.0028, wind: 2.2, wetnessTarget: 0.08, label: 'Clear Valley Skies' };
    case 'morning_mist':
      return { rain: 0, fog: 0.0072, wind: 1.4, wetnessTarget: 0.25, label: 'Valley Mist' };
    case 'monsoon_rain':
      return { rain: 0.72, fog: 0.0096, wind: 5.8, wetnessTarget: 0.85, label: 'Monsoon Rain' };
    case 'cloudburst_storm':
      return { rain: 1.0, fog: 0.0145, wind: 9.6, wetnessTarget: 1.0, label: 'Escarpment Cloudburst' };
  }
}

export function createInitialNpcs(): NpcState[] {
  return [
    {
      id: 'npc_melina',
      name: 'Kong Melina',
      role: 'Root Bridge Caretaker & Weaver',
      x: -27,
      z: -11,
      targetX: -27,
      targetZ: -11,
      yaw: 0.4,
      activity: 'weaving_courtyard',
      activityLabel: 'Tending bamboo loom on veranda',
      shirtColor: 0x8f3932,
      wrapColor: 0xd9c7a3,
      homePos: [-27, -12],
      workPos: [-4.5, 5.5],
      marketPos: [16.5, 3.2],
      dialogue:
        'We guide young Ficus roots across bamboo frames every monsoon. The bridge grows stronger when the rain rises.',
      lodTier: 'near',
    },
    {
      id: 'npc_biren',
      name: 'Babu Biren',
      role: 'River Boatman',
      x: -5.5,
      z: -33,
      targetX: -5.5,
      targetZ: -33,
      yaw: 1.4,
      activity: 'ferry_watch',
      activityLabel: 'Checking river depth marker at ghat',
      shirtColor: 0x3b596b,
      wrapColor: 0xe2dcd0,
      homePos: [-23, -5],
      workPos: [-5.5, -34],
      marketPos: [15.5, 5.0],
      dialogue:
        'When clouds gather over the Khasi ridge, the tributary rises half a cubit within an hour.',
      lodTier: 'far',
    },
    {
      id: 'npc_phibarisha',
      name: 'Mei Phibarisha',
      role: 'Tea-Slope Cultivator',
      x: 31,
      z: 23,
      targetX: 31,
      targetZ: 23,
      yaw: -0.9,
      activity: 'tending_terrace',
      activityLabel: 'Pruning contour tea shrubs',
      shirtColor: 0x2c6e58,
      wrapColor: 0xd6b064,
      homePos: [26, 20],
      workPos: [33, 25],
      marketPos: [19.2, 5.2],
      dialogue:
        'Contour terraces hold the red laterite soil together when the Sohra winds bring heavy showers.',
      lodTier: 'far',
    },
    {
      id: 'npc_rakesh',
      name: 'Da Rakesh',
      role: 'Assam-Type Carpenter',
      x: -33,
      z: -5,
      targetX: -33,
      targetZ: -5,
      yaw: 0.9,
      activity: 'weaving_courtyard',
      activityLabel: 'Splitting seasoned bamboo laths',
      shirtColor: 0x6b563c,
      wrapColor: 0xc2b294,
      homePos: [-34, -4],
      workPos: [-24, -7],
      marketPos: [17.4, 2.5],
      dialogue:
        'Ikra reed walls breathe in the humid heat and flex safely when tremors pass through the foothills.',
      lodTier: 'nearby',
    },
    {
      id: 'npc_ibansara',
      name: 'Ibansara',
      role: 'Sacred Grove Botanist',
      x: -33,
      z: 30,
      targetX: -33,
      targetZ: 30,
      yaw: 2.1,
      activity: 'tending_terrace',
      activityLabel: 'Cataloguing epiphytic orchids',
      shirtColor: 0x5c4268,
      wrapColor: 0xe6dac5,
      homePos: [-22, -4],
      workPos: [-34, 31],
      marketPos: [18.5, 6.0],
      dialogue:
        'Not even a fallen twig leaves Mawphlang Grove—that quiet rule preserves the water table for the entire valley.',
      lodTier: 'nearby',
    },
    {
      id: 'npc_kiran',
      name: 'Kiran',
      role: 'Trail Messenger',
      x: -11,
      z: 11,
      targetX: 14,
      targetZ: 4,
      yaw: -1.2,
      activity: 'market_trade',
      activityLabel: 'Walking trail toward Haat crossing',
      shirtColor: 0x9b642c,
      wrapColor: 0x3b444b,
      homePos: [-28, -9],
      workPos: [16, 4.5],
      marketPos: [-12, 12],
      dialogue:
        'From the river bend you can hear the waterfall long before you climb the eastern ridge.',
      lodTier: 'near',
    },
  ];
}

export function createInitialWorldState(savedDiscoveries: string[] = []): WorldSimulationState {
  const initialTargets = getWeatherTargets('morning_mist');
  return {
    clock: {
      hour: 7.75,
      dayCount: 1,
      paused: false,
      timeScale: 0.85,
    },
    weather: {
      type: 'morning_mist',
      targetType: 'morning_mist',
      rainIntensity: initialTargets.rain,
      fogDensity: initialTargets.fog,
      windSpeed: initialTargets.wind,
      windDirectionRad: 0.72,
      surfaceWetness: initialTargets.wetnessTarget,
    },
    npcs: createInitialNpcs(),
    boatProgress: 0.18,
    discoveredLandmarkIds: [...savedDiscoveries],
  };
}

function resolveNpcSchedule(
  npc: NpcState,
  hour: number,
  weatherType: WeatherType,
): { targetX: number; targetZ: number; activity: NpcActivity; label: string } {
  const h = ((hour % 24) + 24) % 24;

  // Rain/Storm shelter behavior
  if (weatherType === 'cloudburst_storm' || (weatherType === 'monsoon_rain' && h >= 11 && h < 17)) {
    return {
      targetX: npc.homePos[0],
      targetZ: npc.homePos[1],
      activity: 'sheltering_rain',
      label: 'Sheltering beneath stilt veranda during rain',
    };
  }

  if (h >= 20.0 || h < 5.5) {
    return {
      targetX: npc.homePos[0],
      targetZ: npc.homePos[1],
      activity: 'night_rest',
      label: 'Resting indoors by hearth',
    };
  }

  if (h >= 5.5 && h < 8.5) {
    return {
      targetX: npc.workPos[0],
      targetZ: npc.workPos[1],
      activity: npc.id === 'npc_biren' ? 'ferry_watch' : 'morning_fetch',
      label:
        npc.id === 'npc_biren'
          ? 'Preparing river boat at northern ghat'
          : 'Morning inspection along valley station',
    };
  }

  if (h >= 8.5 && h < 13.0) {
    return {
      targetX: npc.marketPos[0],
      targetZ: npc.marketPos[1],
      activity: 'market_trade',
      label: 'Active at Haat Bazaar crossing',
    };
  }

  if (h >= 13.0 && h < 17.5) {
    return {
      targetX: npc.workPos[0],
      targetZ: npc.workPos[1],
      activity: 'tending_terrace',
      label: 'Afternoon craft and land stewardship',
    };
  }

  return {
    targetX: npc.homePos[0],
    targetZ: npc.homePos[1],
    activity: 'evening_hearth',
    label: 'Lighting evening veranda lantern',
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Advances the pure world simulation by `dt` real seconds (already clamped <= 0.05s).
 * Includes multi-LOD NPC updates, weather interpolation, diurnal clock, and river vessel drift.
 */
export function stepWorldSimulation(
  state: WorldSimulationState,
  dt: number,
  playerX: number,
  playerZ: number,
): void {
  const safeDt = Math.max(0, Math.min(dt, 0.05));

  // 1. Advance World Clock (0.85 game hours per 60 real seconds by default)
  if (!state.clock.paused) {
    const deltaHours = (safeDt / 60) * state.clock.timeScale;
    state.clock.hour += deltaHours;
    if (state.clock.hour >= 24) {
      state.clock.hour -= 24;
      state.clock.dayCount += 1;
    }
  }

  // 2. Smooth Weather Transitions
  const targetW = getWeatherTargets(state.weather.targetType);
  const weatherLerp = 1 - Math.exp(-0.85 * safeDt);
  state.weather.rainIntensity = lerp(state.weather.rainIntensity, targetW.rain, weatherLerp);
  state.weather.fogDensity = lerp(state.weather.fogDensity, targetW.fog, weatherLerp);
  state.weather.windSpeed = lerp(state.weather.windSpeed, targetW.wind, weatherLerp);
  // Wetness rises quickly in rain, dries slowly after rain stops
  const dryRate = targetW.wetnessTarget > state.weather.surfaceWetness ? 0.35 : 0.08;
  state.weather.surfaceWetness = lerp(
    state.weather.surfaceWetness,
    targetW.wetnessTarget,
    1 - Math.exp(-dryRate * safeDt),
  );
  state.weather.type = state.weather.targetType;

  // 3. Advance River Country Boat (loops smoothly from Z = -46 to Z = 36)
  const boatSpeed = 0.011 * (1 + state.weather.windSpeed * 0.04);
  state.boatProgress = (state.boatProgress + boatSpeed * safeDt) % 1;

  // 4. Multi-LOD NPC Simulation
  for (const npc of state.npcs) {
    const distToPlayer = Math.hypot(npc.x - playerX, npc.z - playerZ);
    npc.lodTier = distToPlayer < 22 ? 'near' : distToPlayer < 55 ? 'nearby' : 'far';

    const sched = resolveNpcSchedule(npc, state.clock.hour, state.weather.targetType);
    npc.targetX = sched.targetX;
    npc.targetZ = sched.targetZ;
    npc.activity = sched.activity;
    npc.activityLabel = sched.label;

    const dx = npc.targetX - npc.x;
    const dz = npc.targetZ - npc.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.35) {
      const speed = npc.activity === 'sheltering_rain' ? 2.4 : 1.55;
      const stepDist = Math.min(dist, speed * safeDt);
      npc.x += (dx / dist) * stepDist;
      npc.z += (dz / dist) * stepDist;
      npc.yaw = Math.atan2(dx, dz);
    }
  }
}
