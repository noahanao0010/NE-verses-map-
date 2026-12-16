import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATER_LEVEL,
  bridgeHeightAt,
  classifyBiomeAt,
  getGeographicReadout,
  groundHeightAt,
  isInRiver,
  riverCenterX,
  terrainSlopeDegAt,
  walkableHeightAt,
} from './terrain';
import {
  createInitialWorldState,
  formatWorldTime,
  getDayPhase,
  getWeatherTargets,
  stepWorldSimulation,
} from './worldState';
import { LANDMARKS, SPAWN_POSITION, VILLAGE_HOUSES } from './worldData';
import { CAMERA_SHOTS, GAMEPLAY_SEQUENCES } from './cameraShots';

test('river channel carves below water level while spawn point stays dry and flat', () => {
  const rx = riverCenterX(0);
  assert.equal(isInRiver(rx, 0), true);
  assert.ok(groundHeightAt(rx, 0) < WATER_LEVEL);

  // Spawn pad must be dry, elevated, and walkable
  assert.equal(isInRiver(SPAWN_POSITION.x, SPAWN_POSITION.z), false);
  const spawnHeight = groundHeightAt(SPAWN_POSITION.x, SPAWN_POSITION.z);
  assert.ok(spawnHeight > 1.0 && spawnHeight < 4.0);
  assert.ok(terrainSlopeDegAt(SPAWN_POSITION.x, SPAWN_POSITION.z) < 12);
});

test('living root bridge provides walkable span above river channel at z=6', () => {
  const cx = riverCenterX(6);
  assert.equal(isInRiver(cx, 6), true);
  const riverBed = groundHeightAt(cx, 6);
  const deck = bridgeHeightAt(cx, 6);
  assert.ok(deck !== null && deck > WATER_LEVEL + 2.0);
  assert.ok(walkableHeightAt(cx, 6) > riverBed + 3.0);
});

test('biomes and geographic readouts classify key vertical-slice regions accurately', () => {
  assert.equal(classifyBiomeAt(-28, -8), 'village_terrace');
  assert.equal(classifyBiomeAt(35, -31), 'waterfall_gorge');
  const readout = getGeographicReadout(-28, -8);
  assert.equal(readout.regionName, 'Nongriat Stilt Settlement');
  assert.ok(readout.elevationMeters > 400);
});

test('all 7 landmarks and 6 handmade houses sit on valid finite terrain coordinates', () => {
  assert.equal(LANDMARKS.length, 7);
  for (const lm of LANDMARKS) {
    const h = walkableHeightAt(lm.x, lm.z);
    assert.ok(Number.isFinite(h), `Landmark ${lm.id} height should be finite`);
  }

  assert.equal(VILLAGE_HOUSES.length, 6);
  const roofStyles = new Set(VILLAGE_HOUSES.map((h) => h.roofStyle));
  assert.ok(roofStyles.size >= 3, 'Houses should exhibit controlled architectural variation');
});

test('world clock, day phases, and weather transitions advance deterministically', () => {
  assert.equal(getDayPhase(5.5), 'dawn');
  assert.equal(getDayPhase(9.0), 'morning');
  assert.equal(getDayPhase(14.0), 'afternoon');
  assert.equal(getDayPhase(17.5), 'golden_hour');
  assert.equal(getDayPhase(22.0), 'night');
  assert.equal(formatWorldTime(7.75), '07:45');

  const state = createInitialWorldState();
  const startHour = state.clock.hour;
  state.weather.targetType = 'cloudburst_storm';
  for (let i = 0; i < 120; i++) {
    stepWorldSimulation(state, 0.05, SPAWN_POSITION.x, SPAWN_POSITION.z);
  }
  assert.ok(state.clock.hour > startHour, 'World clock should advance');
  assert.ok(state.weather.rainIntensity > 0.85, 'Rain intensity should ramp up during storm');
  assert.ok(state.weather.surfaceWetness > 0.6, 'Surface wetness should rise during storm');
  assert.ok(state.weather.fogDensity > getWeatherTargets('clear').fog);
});

test('NPC schedules react to weather storms and multi-LOD distance tiers', () => {
  const state = createInitialWorldState();
  state.clock.hour = 14.0;
  state.weather.targetType = 'cloudburst_storm';
  stepWorldSimulation(state, 0.05, -28, -11);

  const melina = state.npcs.find((n) => n.id === 'npc_melina')!;
  assert.equal(melina.activity, 'sheltering_rain');
  assert.equal(melina.lodTier, 'near');

  const biren = state.npcs.find((n) => n.id === 'npc_biren')!;
  assert.equal(biren.lodTier, 'nearby');
});

test('camera shot library covers all SH-001..SH-015 shots and 6 gameplay sequences', () => {
  assert.equal(CAMERA_SHOTS.length, 15);
  assert.equal(CAMERA_SHOTS[0].id, 'SH-001');
  assert.equal(CAMERA_SHOTS[14].id, 'SH-015');
  assert.equal(GAMEPLAY_SEQUENCES.length, 6);
});
