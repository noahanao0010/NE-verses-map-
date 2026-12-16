import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  WATER_LEVEL,
  WORLD_PLAYABLE_RADIUS,
  getGeographicReadout,
  groundHeightAt,
  isInRiver,
  riverCenterX,
  walkableHeightAt,
} from '../sim/terrain';
import { LANDMARKS, LandmarkSpec, SPAWN_POSITION, VILLAGE_HOUSES } from '../sim/worldData';
import { CAMERA_SHOTS, CameraShotSpec } from '../sim/cameraShots';
import {
  DayPhase,
  NpcState,
  WeatherType,
  WorldSimulationState,
  createInitialWorldState,
  formatWorldTime,
  getDayPhase,
  getWeatherTargets,
  stepWorldSimulation,
} from '../sim/worldState';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  buildCharacterRig,
  buildFerryGhatAndBoat,
  buildHandmadeHouse,
  buildInstancedNature,
  buildLivingRootBridge,
  buildSacredGroveMonoliths,
  buildTeaWatchtower,
  buildTerrainMesh,
  buildWaterfallAndPool,
  buildWaterSurface,
} from './meshes';
import { ProceduralSoundscape } from './audio';

export type AppScreenMode = 'title' | 'playing' | 'paused' | 'photo';

export interface HudSnapshot {
  regionName: string;
  elevationMeters: number;
  slopeDeg: number;
  simLat: number;
  simLon: number;
  headingDeg: number;
  worldTime: string;
  dayCount: number;
  dayPhase: DayPhase;
  hour: number;
  clockPaused: boolean;
  weatherType: WeatherType;
  weatherLabel: string;
  rainIntensity: number;
  windSpeed: number;
  surfaceWetness: number;
  activeShotId: string;
  activeShotName: string;
  discoveredLandmarkIds: string[];
  nearbyPrompt: {
    type: 'landmark' | 'npc';
    id: string;
    label: string;
  } | null;
  playerX: number;
  playerZ: number;
  npcs: Array<{
    id: string;
    name: string;
    x: number;
    z: number;
    activityLabel: string;
    lodTier: string;
  }>;
  boatX: number;
  boatZ: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onDiscoverLandmark: (landmark: LandmarkSpec) => void;
  onInspectNpc: (npc: NpcState) => void;
  onInspectLandmark: (landmark: LandmarkSpec) => void;
  onContextLost?: (lost: boolean) => void;
}

// Pre-allocated scratch objects to guarantee zero GC in the animation loop
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _curLookAt = new THREE.Vector3();
const _skyCol = new THREE.Color();
const _fogCol = new THREE.Color();
const _sunCol = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();
const _dummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class WorldEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  public soundscape = new ProceduralSoundscape();

  private simState: WorldSimulationState;
  private mode: AppScreenMode = 'title';
  private activeShot: CameraShotSpec = CAMERA_SHOTS[2]; // SH-003 Third-person follow
  private titleTourAngle = 0;

  // Player kinematic state
  private playerX = SPAWN_POSITION.x;
  private playerY = groundHeightAt(SPAWN_POSITION.x, SPAWN_POSITION.z);
  private playerZ = SPAWN_POSITION.z;
  private playerVy = 0;
  private playerYaw = SPAWN_POSITION.yaw + Math.PI;
  private walkPhase = 0;
  private squashY = 1.0;
  private cameraOrbitYaw = SPAWN_POSITION.yaw;
  private cameraOrbitPitch = 0.14;
  private cameraZoomDist = 1.0;

  // Input state
  private keys = new Set<string>();
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Scene dynamic handles
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private waterUniforms!: { uTime: { value: number }; uWetness: { value: number } };
  private waterfallSheets: THREE.Mesh[] = [];
  private boatGroup!: THREE.Group;
  private lanternMaterials: THREE.MeshStandardMaterial[] = [];
  private wetMaterials: THREE.MeshStandardMaterial[] = [];
  private terrainMaterial!: THREE.MeshStandardMaterial;

  private playerRig!: ReturnType<typeof buildCharacterRig>;
  private npcRigs = new Map<string, ReturnType<typeof buildCharacterRig>>();
  private landmarkBeacons = new Map<string, THREE.Mesh>();
  private birdFlock: THREE.Group[] = [];

  // Particle pools (zero-GC)
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private rainCount = 420;
  private mistPoints!: THREE.Points;
  private mistPositions!: Float32Array;
  private fireflyPoints!: THREE.Points;
  private fireflyPositions!: Float32Array;

  // Loop & throttling
  private frameId = 0;
  private disposed = false;
  private lastFrameMs = performance.now();
  private hudAccumulator = 0;
  private elapsedSim = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialSaved?: {
      x: number;
      z: number;
      yaw: number;
      hour: number;
      dayCount: number;
      weather: WeatherType;
      discoveries: string[];
    } | null,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.simState = createInitialWorldState(initialSaved?.discoveries ?? []);
    if (initialSaved) {
      this.playerX = initialSaved.x;
      this.playerZ = initialSaved.z;
      this.playerYaw = initialSaved.yaw;
      this.cameraOrbitYaw = initialSaved.yaw;
      this.playerY = walkableHeightAt(this.playerX, this.playerZ);
      this.simState.clock.hour = initialSaved.hour;
      this.simState.clock.dayCount = initialSaved.dayCount;
      this.simState.weather.targetType = initialSaved.weather;
      this.simState.weather.type = initialSaved.weather;
      const targets = getWeatherTargets(initialSaved.weather);
      this.simState.weather.rainIntensity = targets.rain;
      this.simState.weather.fogDensity = targets.fog;
      this.simState.weather.windSpeed = targets.wind;
      this.simState.weather.surfaceWetness = targets.wetnessTarget;
    }

    // 1. Renderer setup (compliant with Three.js + Software-WebGL guard)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Camera, Fog, Studio PMREM Environment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fb8c4);
    this.fog = new THREE.FogExp2(0x9fb8c4, 0.012);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.2, 420);
    _curLookAt.set(this.playerX, this.playerY + 1.5, this.playerZ);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Lighting Rig (Warm Directional Sun + Cool Hemisphere Fill)
    this.hemiLight = new THREE.HemisphereLight(0xaad0e6, 0x364733, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.position.set(55, 65, 35);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      const d = 68;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 210;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 4. Procedural Textures & World Assembly
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.buildWorldGeometry();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 5. Event Listeners & ResizeObserver
    this.attachEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Initialize camera position for Title Tour
    this.camera.position.set(-42, 22, 44);
    this.camera.lookAt(4, 3, -4);

    // Start loop
    this.emitHudSnapshot();
    this.scheduleNextFrame();
  }

  private buildWorldGeometry(): void {
    const shadows = !this.isSoftwareGl;

    // Terrain
    const terrain = buildTerrainMesh(this.textures, shadows);
    this.terrainMaterial = terrain.material;
    this.scene.add(terrain.mesh);

    // Water Surface
    const water = buildWaterSurface(this.isSoftwareGl);
    this.waterUniforms = water.uniforms;
    this.scene.add(water.mesh);

    // Living Root Bridge
    this.scene.add(buildLivingRootBridge(this.textures, shadows));

    // Handmade Settlement Houses (controlled variation)
    for (const bp of VILLAGE_HOUSES) {
      const hMesh = buildHandmadeHouse(
        bp,
        this.textures,
        shadows,
        this.lanternMaterials,
        this.wetMaterials,
      );
      this.scene.add(hMesh);
    }

    // Waterfall & Gorge
    const wf = buildWaterfallAndPool(this.textures, shadows);
    this.waterfallSheets = wf.sheets;
    this.scene.add(wf.group);

    // Tea Watchtower & Sacred Grove
    this.scene.add(buildTeaWatchtower(shadows));
    this.scene.add(buildSacredGroveMonoliths(this.textures, shadows));

    // Ferry Ghat & Moving Country Boat
    const ferry = buildFerryGhatAndBoat(this.textures, shadows);
    this.boatGroup = ferry.boat;
    this.scene.add(ferry.ghat, ferry.boat);

    // Instanced Rainforest, Bamboo, Tea Shrubs, and Boulders
    this.scene.add(buildInstancedNature(shadows));

    // Subtle Landmark Discovery Beacons (tall reed markers with soft amber lantern cap)
    for (const lm of LANDMARKS) {
      const lmY = walkableHeightAt(lm.x, lm.z);
      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        }),
      );
      marker.position.set(lm.x, lmY + 2.4, lm.z);
      this.scene.add(marker);
      this.landmarkBeacons.set(lm.id, marker);
    }

    // Player Explorer Rig
    this.playerRig = buildCharacterRig(
      {
        shirtColor: 0x2c666e,
        wrapColor: 0xc89d66,
        hasBambooHat: true,
        hasBackpack: true,
      },
      this.textures,
      shadows,
    );
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.group);

    // Villager NPC Rigs
    for (const npc of this.simState.npcs) {
      const rig = buildCharacterRig(
        {
          shirtColor: npc.shirtColor,
          wrapColor: npc.wrapColor,
          hasBambooHat: npc.id === 'npc_biren' || npc.id === 'npc_phibarisha',
          hasBackpack: npc.id === 'npc_kiran',
        },
        this.textures,
        shadows,
      );
      const ny = walkableHeightAt(npc.x, npc.z);
      rig.group.position.set(npc.x, ny, npc.z);
      rig.group.rotation.y = npc.yaw;
      this.scene.add(rig.group);
      this.npcRigs.set(npc.id, rig);
    }

    // Wildlife: Circling Hill Birds (Hornbill/Swift silhouettes)
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 5), wingMat);
      body.rotation.x = Math.PI / 2;
      const lw = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.25), wingMat);
      lw.position.set(-0.45, 0, 0);
      const rw = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.25), wingMat);
      rw.position.set(0.45, 0, 0);
      bird.add(body, lw, rw);
      this.scene.add(bird);
      this.birdFlock.push(bird);
    }

    // Rain Streak Pool (LineSegments)
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 60;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 60;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.18;
      this.rainPositions[i * 6 + 4] = ry - 1.1;
      this.rainPositions[i * 6 + 5] = rz - 0.1;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.0,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Waterfall Mist Spray Pool
    const mistCount = 65;
    this.mistPositions = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      this.mistPositions[i * 3] = 35 + (Math.random() - 0.5) * 8;
      this.mistPositions[i * 3 + 1] = 0.5 + Math.random() * 5.5;
      this.mistPositions[i * 3 + 2] = -31 + (Math.random() - 0.5) * 8;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPositions, 3));
    this.mistPoints = new THREE.Points(
      mistGeo,
      new THREE.PointsMaterial({
        color: 0xe6f7f7,
        size: 1.5,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    );
    this.scene.add(this.mistPoints);

    // Night Fireflies Pool
    const ffCount = 48;
    this.fireflyPositions = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      this.fireflyPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.fireflyPositions[i * 3 + 1] = 1.2 + Math.random() * 4.5;
      this.fireflyPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(this.fireflyPositions, 3));
    this.fireflyPoints = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({
        color: 0xfde68a,
        size: 0.35,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );
    this.scene.add(this.fireflyPoints);
  }

  private attachEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost?.(false);
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.isDragging = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.isDragging = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.keys.add(e.code);

    if (this.mode === 'playing' || this.mode === 'photo') {
      if (e.code === 'KeyE') {
        this.interactNearest();
      } else if (e.code === 'Space' && this.mode === 'playing') {
        const groundY = walkableHeightAt(this.playerX, this.playerZ);
        if (Math.abs(this.playerY - groundY) < 0.15) {
          this.playerVy = 6.2;
          this.squashY = 1.18;
        }
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.mode !== 'playing' && this.mode !== 'photo') return;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.cameraOrbitYaw -= dx * 0.006;
    this.cameraOrbitPitch = THREE.MathUtils.clamp(this.cameraOrbitPitch + dy * 0.005, -0.05, 1.15);
  };

  private onPointerUp = () => {
    this.isDragging = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.mode !== 'playing' && this.mode !== 'photo') return;
    this.cameraZoomDist = THREE.MathUtils.clamp(this.cameraZoomDist + e.deltaY * 0.001, 0.55, 2.1);
  };

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public setMode(mode: AppScreenMode): void {
    this.mode = mode;
    if (mode !== 'playing' && mode !== 'photo') {
      this.keys.clear();
      this.isDragging = false;
    }
  }

  public setWeather(type: WeatherType): void {
    this.simState.weather.targetType = type;
    this.emitHudSnapshot();
  }

  public setHour(hour: number): void {
    this.simState.clock.hour = ((hour % 24) + 24) % 24;
    this.emitHudSnapshot();
  }

  public toggleClockPaused(): void {
    this.simState.clock.paused = !this.simState.clock.paused;
    this.emitHudSnapshot();
  }

  public setCameraShot(shotId: string): void {
    const found = CAMERA_SHOTS.find((s) => s.id === shotId);
    if (found) {
      this.activeShot = found;
      this.emitHudSnapshot();
    }
  }

  public cycleCameraShot(): CameraShotSpec {
    const idx = CAMERA_SHOTS.findIndex((s) => s.id === this.activeShot.id);
    const next = CAMERA_SHOTS[(idx + 1) % CAMERA_SHOTS.length];
    this.activeShot = next;
    this.emitHudSnapshot();
    return next;
  }

  public teleportPlayer(x: number, z: number, yaw?: number): void {
    this.playerX = x;
    this.playerZ = z;
    this.playerY = walkableHeightAt(x, z);
    this.playerVy = 0;
    if (yaw !== undefined) {
      this.cameraOrbitYaw = yaw;
      this.playerYaw = yaw + Math.PI;
    }
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.checkDiscoveries();
    this.emitHudSnapshot();
  }

  public resetWorld(): void {
    this.simState = createInitialWorldState([]);
    this.teleportPlayer(SPAWN_POSITION.x, SPAWN_POSITION.z, SPAWN_POSITION.yaw);
    this.activeShot = CAMERA_SHOTS[2];
    this.emitHudSnapshot();
  }

  public getSavePayload() {
    return {
      version: 1,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      hour: this.simState.clock.hour,
      dayCount: this.simState.clock.dayCount,
      weather: this.simState.weather.targetType,
      discoveredLandmarkIds: [...this.simState.discoveredLandmarkIds],
      savedAt: new Date().toISOString(),
    };
  }

  public capturePhotograph(): string {
    this.renderer.render(this.scene, this.camera);
    this.soundscape.playShutterClick();
    return this.renderer.domElement.toDataURL('image/jpeg', 0.9);
  }

  public interactNearest(): void {
    const prompt = this.findNearbyPrompt();
    if (!prompt) return;
    if (prompt.type === 'landmark') {
      const lm = LANDMARKS.find((l) => l.id === prompt.id);
      if (lm) {
        if (!this.simState.discoveredLandmarkIds.includes(lm.id)) {
          this.simState.discoveredLandmarkIds.push(lm.id);
          this.soundscape.playDiscoveryChime();
          this.callbacks.onDiscoverLandmark(lm);
        }
        this.callbacks.onInspectLandmark(lm);
        this.emitHudSnapshot();
      }
    } else if (prompt.type === 'npc') {
      const npc = this.simState.npcs.find((n) => n.id === prompt.id);
      if (npc) {
        this.callbacks.onInspectNpc(npc);
      }
    }
  }

  private findNearbyPrompt(): HudSnapshot['nearbyPrompt'] {
    // Check NPCs first within 4.5m
    let bestNpc: { npc: NpcState; dist: number } | null = null;
    for (const npc of this.simState.npcs) {
      const d = Math.hypot(npc.x - this.playerX, npc.z - this.playerZ);
      if (d < 4.5 && (!bestNpc || d < bestNpc.dist)) {
        bestNpc = { npc, dist: d };
      }
    }
    if (bestNpc) {
      return {
        type: 'npc',
        id: bestNpc.npc.id,
        label: `Speak with ${bestNpc.npc.name} (${bestNpc.npc.role})`,
      };
    }

    // Check landmarks
    for (const lm of LANDMARKS) {
      const d = Math.hypot(lm.x - this.playerX, lm.z - this.playerZ);
      if (d <= lm.radius) {
        return {
          type: 'landmark',
          id: lm.id,
          label: `Inspect ${lm.name}`,
        };
      }
    }
    return null;
  }

  private checkDiscoveries(): void {
    for (const lm of LANDMARKS) {
      if (this.simState.discoveredLandmarkIds.includes(lm.id)) continue;
      const d = Math.hypot(lm.x - this.playerX, lm.z - this.playerZ);
      if (d <= lm.radius) {
        this.simState.discoveredLandmarkIds.push(lm.id);
        this.soundscape.playDiscoveryChime();
        this.callbacks.onDiscoverLandmark(lm);
      }
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.max(0.001, Math.min(rawDt, 0.05));

    if (this.mode !== 'paused') {
      this.elapsedSim += dt;
      stepWorldSimulation(this.simState, dt, this.playerX, this.playerZ);
      if (this.mode === 'playing' || this.mode === 'photo') {
        this.updatePlayer(dt);
      }
      this.updateWorldVisuals(dt);
      this.updateCamera(dt);
      this.updateAudio(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.12) {
      this.hudAccumulator = 0;
      this.emitHudSnapshot();
    }

    this.scheduleNextFrame();
  }

  private updatePlayer(dt: number): void {
    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    // Gentle keyboard look support via Q/E-free keys or J/L
    if (this.keys.has('KeyQ')) this.cameraOrbitYaw += 1.8 * dt;
    if (this.keys.has('KeyR')) this.cameraOrbitYaw -= 1.8 * dt;

    const moving = moveForward !== 0 || moveRight !== 0;
    if (moving) {
      const len = Math.hypot(moveForward, moveRight);
      const nf = moveForward / len;
      const nr = moveRight / len;

      // Forward vector in XZ from cameraOrbitYaw
      const fwdX = -Math.sin(this.cameraOrbitYaw);
      const fwdZ = -Math.cos(this.cameraOrbitYaw);
      const rightX = Math.cos(this.cameraOrbitYaw);
      const rightZ = -Math.sin(this.cameraOrbitYaw);

      const dirX = fwdX * nf + rightX * nr;
      const dirZ = fwdZ * nf + rightZ * nr;
      const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 9.2 : 5.6;

      const nextX = this.playerX + dirX * speed * dt;
      const nextZ = this.playerZ + dirZ * speed * dt;

      // Keep inside playable valley & prevent walking straight into deep river without bridge
      const distFromOrigin = Math.hypot(nextX, nextZ);
      const nextGround = walkableHeightAt(nextX, nextZ);
      const inDeepWater = isInRiver(nextX, nextZ) && nextGround < WATER_LEVEL + 0.1;

      if (distFromOrigin < WORLD_PLAYABLE_RADIUS && !inDeepWater) {
        this.playerX = nextX;
        this.playerZ = nextZ;
      }

      const targetYaw = Math.atan2(dirX, dirZ);
      // Smooth angular interpolation
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-12 * dt));

      this.walkPhase += speed * dt * 1.45;
      this.checkDiscoveries();
    } else {
      // Gently settle gait
      this.walkPhase += (Math.round(this.walkPhase / Math.PI) * Math.PI - this.walkPhase) * Math.min(1, 8 * dt);
    }

    // Vertical gravity & ground snap
    const floorY = walkableHeightAt(this.playerX, this.playerZ);
    this.playerVy -= 18.0 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= floorY) {
      if (this.playerVy < -3.5) {
        this.squashY = 0.82;
      }
      this.playerY = floorY;
      this.playerVy = 0;
    }

    this.squashY = THREE.MathUtils.damp(this.squashY, 1.0, 12, dt);
    const invXZ = 1 / Math.sqrt(Math.max(0.5, this.squashY));

    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.playerRig.bodyGroup.scale.set(invXZ, this.squashY, invXZ);

    const swing = moving ? Math.sin(this.walkPhase) * 0.55 : 0;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;
    this.playerRig.leftArm.rotation.x = -swing * 0.7;
    this.playerRig.rightArm.rotation.x = swing * 0.7;
  }

  private updateWorldVisuals(dt: number): void {
    const h = this.simState.clock.hour;
    const w = this.simState.weather;

    // 1. Diurnal Sun & Sky Color Interpolation
    // Sun arc from 5:30 (0 rad) to 18:30 (PI rad)
    const dayAngle = ((h - 6.0) / 12.0) * Math.PI;
    const sunElev = Math.sin(dayAngle);
    const sunHoriz = Math.cos(dayAngle);
    this.sunLight.position.set(sunHoriz * 85, Math.max(8, sunElev * 95), 38);
    this.sunLight.target.position.set(0, 2, 0);

    const isNight = sunElev < -0.05;
    const daylight = THREE.MathUtils.clamp((sunElev + 0.15) / 0.85, 0, 1);
    const twilight = THREE.MathUtils.clamp(1 - Math.abs(sunElev) * 4.5, 0, 1);

    // Base sky & fog colors modulated by rain/cloudburst overcast
    const overcast = THREE.MathUtils.clamp(w.rainIntensity * 0.85 + (w.type === 'morning_mist' ? 0.25 : 0), 0, 0.92);

    _skyCol.setRGB(0.05, 0.08, 0.13); // Night base
    _skyCol.lerp(_fogCol.setRGB(0.45, 0.67, 0.82), daylight); // Clear day sky
    _skyCol.lerp(_fogCol.setRGB(0.86, 0.52, 0.34), twilight * 0.55); // Dawn / Golden hour warmth
    _skyCol.lerp(_fogCol.setRGB(0.32, 0.39, 0.43), overcast); // Monsoon cloud cover

    (this.scene.background as THREE.Color).copy(_skyCol);
    this.fog.color.copy(_skyCol);
    this.fog.density = w.fogDensity;

    // Sun & Hemisphere light intensities
    _sunCol.setRGB(1.0, 0.94, 0.82).lerp(_fogCol.setRGB(1.0, 0.62, 0.36), twilight * 0.7);
    if (isNight) _sunCol.setRGB(0.42, 0.55, 0.78); // Cool moonlight rim
    this.sunLight.color.copy(_sunCol);
    this.sunLight.intensity = isNight
      ? 0.42
      : THREE.MathUtils.lerp(0.35, 2.05, daylight) * (1 - overcast * 0.55);

    _hemiSky.copy(_skyCol).lerp(_fogCol.setRGB(0.7, 0.85, 0.95), 0.3);
    _hemiGround.setRGB(0.18, 0.26, 0.16);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    this.hemiLight.intensity = isNight ? 0.34 : 0.75;

    // 2. Hearth Lanterns & Fireflies at Dusk/Night
    const nightGlow = h >= 18.0 || h < 6.0 ? 1.85 : 0.0;
    for (const lm of this.lanternMaterials) {
      lm.emissiveIntensity = THREE.MathUtils.damp(lm.emissiveIntensity, nightGlow, 3, dt);
    }
    const ffMat = this.fireflyPoints.material as THREE.PointsMaterial;
    ffMat.opacity = THREE.MathUtils.damp(ffMat.opacity, h >= 18.5 || h < 5.5 ? 0.85 : 0.0, 3, dt);
    if (ffMat.opacity > 0.05) {
      for (let i = 0; i < this.fireflyPositions.length; i += 3) {
        this.fireflyPositions[i] += Math.sin(this.elapsedSim * 1.4 + i) * 0.4 * dt;
        this.fireflyPositions[i + 1] += Math.cos(this.elapsedSim * 1.9 + i) * 0.25 * dt;
      }
      this.fireflyPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 3. Surface Wetness Material Response
    this.terrainMaterial.roughness = THREE.MathUtils.lerp(0.9, 0.38, w.surfaceWetness);
    for (const wm of this.wetMaterials) {
      wm.roughness = THREE.MathUtils.lerp(0.75, 0.22, w.surfaceWetness);
    }
    this.waterUniforms.uTime.value = this.elapsedSim;
    this.waterUniforms.uWetness.value = w.surfaceWetness;

    // 4. Waterfall Sheet & Mist Spray Animation
    for (let i = 0; i < this.waterfallSheets.length; i++) {
      const sheet = this.waterfallSheets[i];
      sheet.position.y = 9.5 + Math.sin(this.elapsedSim * 9 + i) * 0.25;
      const mat = sheet.material as THREE.MeshPhysicalMaterial;
      mat.opacity = 0.65 + w.rainIntensity * 0.25;
    }
    for (let i = 0; i < this.mistPositions.length; i += 3) {
      this.mistPositions[i + 1] += (1.2 + w.rainIntensity) * dt;
      this.mistPositions[i] += Math.sin(this.elapsedSim + i) * 0.45 * dt;
      if (this.mistPositions[i + 1] > 6.5) {
        this.mistPositions[i + 1] = 0.35;
        this.mistPositions[i] = 35 + (Math.sin(i * 12.3) * 4.2);
        this.mistPositions[i + 2] = -31 + (Math.cos(i * 7.7) * 4.2);
      }
    }
    this.mistPoints.geometry.attributes.position.needsUpdate = true;

    // 5. Monsoon Rain Particle Pool around Camera
    const rainMat = this.rainLines.material as THREE.LineBasicMaterial;
    rainMat.opacity = w.rainIntensity * 0.68;
    if (w.rainIntensity > 0.03) {
      const fallSpeed = 24 + w.rainIntensity * 12;
      const windPush = w.windSpeed * 0.35;
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        this.rainPositions[idx] -= windPush * dt;
        this.rainPositions[idx + 1] -= fallSpeed * dt;
        this.rainPositions[idx + 2] -= windPush * 0.4 * dt;

        if (this.rainPositions[idx + 1] < 0) {
          this.rainPositions[idx] = cx + (Math.random() - 0.5) * 38;
          this.rainPositions[idx + 1] = 18 + Math.random() * 8;
          this.rainPositions[idx + 2] = cz + (Math.random() - 0.5) * 38;
        }
        this.rainPositions[idx + 3] = this.rainPositions[idx] - windPush * 0.09;
        this.rainPositions[idx + 4] = this.rainPositions[idx + 1] - 1.65;
        this.rainPositions[idx + 5] = this.rainPositions[idx + 2] - windPush * 0.05;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // 6. Moving River Country Boat (Naav)
    const bz = -46 + this.simState.boatProgress * 82;
    const bx = riverCenterX(bz);
    const bzNext = bz + 0.5;
    const bxNext = riverCenterX(bzNext);
    this.boatGroup.position.set(bx, WATER_LEVEL + Math.sin(this.elapsedSim * 2.1) * 0.05, bz);
    this.boatGroup.rotation.y = Math.atan2(bzNext - bz, bxNext - bx) * -1 + Math.PI / 2;

    // 7. Villager NPCs Sync & Walk Animation (LOD-aware)
    for (const npc of this.simState.npcs) {
      const rig = this.npcRigs.get(npc.id);
      if (!rig) continue;
      const ny = walkableHeightAt(npc.x, npc.z);
      rig.group.position.set(npc.x, ny, npc.z);
      rig.group.rotation.y = npc.yaw;

      const isMoving = Math.hypot(npc.targetX - npc.x, npc.targetZ - npc.z) > 0.4;
      if (npc.lodTier !== 'far' && isMoving) {
        const phase = this.elapsedSim * 5.2 + npc.x;
        rig.leftLeg.rotation.x = Math.sin(phase) * 0.42;
        rig.rightLeg.rotation.x = -Math.sin(phase) * 0.42;
      } else {
        rig.leftLeg.rotation.x = 0;
        rig.rightLeg.rotation.x = 0;
      }
    }

    // 8. Wildlife Birds Circling Valley & Resting During Cloudbursts
    const birdHeightBoost = w.rainIntensity > 0.65 ? -4.5 : 0;
    for (let i = 0; i < this.birdFlock.length; i++) {
      const bird = this.birdFlock[i];
      const ang = this.elapsedSim * (0.28 + (i % 3) * 0.04) + i * 0.78;
      const rad = 22 + (i % 4) * 9;
      const bxPos = Math.cos(ang) * rad - 8;
      const bzPos = Math.sin(ang) * rad + 6;
      const byPos = 16 + Math.sin(ang * 2 + i) * 2.2 + birdHeightBoost;
      bird.position.set(bxPos, byPos, bzPos);
      bird.rotation.y = -ang;
      const flap = Math.sin(this.elapsedSim * 8.5 + i) * 0.45;
      bird.children[1].rotation.z = flap;
      bird.children[2].rotation.z = -flap;
    }

    // 9. Landmark Beacon Gentle Spin
    for (const [id, mesh] of this.landmarkBeacons.entries()) {
      mesh.rotation.y += dt * 1.1;
      const found = this.simState.discoveredLandmarkIds.includes(id);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(found ? 0x14b8a6 : 0xf59e0b);
      mat.emissive.setHex(found ? 0x0f766e : 0xd97706);
    }

    void _dummy;
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'title') {
      // Live World Camera Tour spline sweeping across the Assam-Meghalaya valley
      this.titleTourAngle += dt * 0.085;
      const tx = Math.cos(this.titleTourAngle) * 44;
      const tz = Math.sin(this.titleTourAngle) * 40 + 6;
      _targetCamPos.set(tx, 19.5 + Math.sin(this.titleTourAngle * 2) * 3.5, tz);
      _targetLookAt.set(2, 3.5, 0);
      this.camera.position.lerp(_targetCamPos, 1 - Math.exp(-2.2 * dt));
      _curLookAt.lerp(_targetLookAt, 1 - Math.exp(-2.2 * dt));
      this.camera.lookAt(_curLookAt);
      return;
    }

    const shot = this.activeShot;
    if (Math.abs(this.camera.fov - shot.fov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, shot.fov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    if (shot.mode === 'follow' || shot.mode === 'free') {
      const off = shot.offset ?? [0, 3.6, 7.2];
      const dist = off[2] * this.cameraZoomDist;
      const horiz = Math.cos(this.cameraOrbitPitch) * dist;
      const vert = Math.sin(this.cameraOrbitPitch) * dist + off[1] * 0.65;

      const sinY = Math.sin(this.cameraOrbitYaw);
      const cosY = Math.cos(this.cameraOrbitYaw);
      _targetCamPos.set(
        this.playerX + sinY * horiz + cosY * off[0],
        this.playerY + vert,
        this.playerZ + cosY * horiz - sinY * off[0],
      );

      // Keep camera cleanly above terrain surface
      const camGround = groundHeightAt(_targetCamPos.x, _targetCamPos.z);
      if (_targetCamPos.y < camGround + 1.1) {
        _targetCamPos.y = camGround + 1.1;
      }

      const lookOff = shot.lookAtOffset ?? [0, 1.5, 0];
      _targetLookAt.set(
        this.playerX - sinY * Math.abs(lookOff[2]),
        this.playerY + lookOff[1],
        this.playerZ - cosY * Math.abs(lookOff[2]),
      );
    } else if (shot.mode === 'tracking_boat') {
      const off = shot.offset ?? [-8.5, 3.4, 7.5];
      _targetCamPos.set(
        this.boatGroup.position.x + off[0],
        this.boatGroup.position.y + off[1],
        this.boatGroup.position.z + off[2],
      );
      _targetLookAt.copy(this.boatGroup.position).add(_vecB.set(0, 0.8, 0));
    } else if (shot.mode === 'fixed_orbit' && shot.anchor && shot.offset) {
      const [ax, ay, az] = shot.anchor;
      const [ox, oy, oz] = shot.offset;
      const [lx, ly, lz] = shot.lookAtOffset ?? [0, 0, 0];
      _targetCamPos.set(ax + ox, ay + oy, az + oz);
      _targetLookAt.set(ax + lx, ay + ly, az + lz);
    }

    const dampK = shot.mode === 'follow' || shot.mode === 'free' ? 8.5 : 4.2;
    const alpha = 1 - Math.exp(-dampK * dt);
    this.camera.position.lerp(_targetCamPos, alpha);
    _curLookAt.lerp(_targetLookAt, alpha);
    this.camera.lookAt(_curLookAt);
  }

  private updateAudio(dt: number): void {
    const distRiver = Math.abs(this.playerX - riverCenterX(this.playerZ));
    const distWaterfall = Math.hypot(this.playerX - 35, this.playerZ + 31);
    const riverProx = THREE.MathUtils.clamp(
      Math.max(1 - distRiver / 28, 1 - distWaterfall / 36),
      0,
      1,
    );
    const h = this.simState.clock.hour;
    this.soundscape.updateAmbience({
      dt,
      rainIntensity: this.simState.weather.rainIntensity,
      windSpeed: this.simState.weather.windSpeed,
      riverProximityFactor: riverProx,
      isDaytime: h >= 5.8 && h <= 18.0,
    });
  }

  private emitHudSnapshot(): void {
    const geo = getGeographicReadout(this.playerX, this.playerZ);
    const headingRad = ((-this.cameraOrbitYaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const headingDeg = Math.round((headingRad * 180) / Math.PI) % 360;
    const wTargets = getWeatherTargets(this.simState.weather.targetType);

    void _vecA;
    this.callbacks.onHudUpdate({
      regionName: geo.regionName,
      elevationMeters: geo.elevationMeters,
      slopeDeg: geo.slopeDeg,
      simLat: geo.simLat,
      simLon: geo.simLon,
      headingDeg,
      worldTime: formatWorldTime(this.simState.clock.hour),
      dayCount: this.simState.clock.dayCount,
      dayPhase: getDayPhase(this.simState.clock.hour),
      hour: this.simState.clock.hour,
      clockPaused: this.simState.clock.paused,
      weatherType: this.simState.weather.targetType,
      weatherLabel: wTargets.label,
      rainIntensity: this.simState.weather.rainIntensity,
      windSpeed: Math.round(this.simState.weather.windSpeed * 10) / 10,
      surfaceWetness: Math.round(this.simState.weather.surfaceWetness * 100),
      activeShotId: this.activeShot.id,
      activeShotName: this.activeShot.name,
      discoveredLandmarkIds: [...this.simState.discoveredLandmarkIds],
      nearbyPrompt: this.findNearbyPrompt(),
      playerX: this.playerX,
      playerZ: this.playerZ,
      npcs: this.simState.npcs.map((n) => ({
        id: n.id,
        name: n.name,
        x: n.x,
        z: n.z,
        activityLabel: n.activityLabel,
        lodTier: n.lodTier,
      })),
      boatX: this.boatGroup.position.x,
      boatZ: this.boatGroup.position.z,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.soundscape.dispose();
    this.textures.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
