import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './sound';
import {
  createContactShadowTexture,
  createDesertPerimeterRocks,
  createProceduralSandTexture,
  getDuneHeight,
} from './terrain';
import {
  BurstParticle,
  EntityAssetBundle,
  LaserBeam,
  OrnithopterEntity,
  Projectile,
  RaiderBot,
  SonicWave,
  SpiceNode,
  SquadMember,
  ThumperEntity,
  TurretEntity,
  WormEntity,
  createEntityAssetBundle,
  createOrnithopter,
  createPixelSurvivor,
  createRaiderBot,
  createSandstormShaderMaterial,
  createSandworm,
  createTurretGroup,
  disposeEntityAssetBundle,
} from './entities';
import {
  GAME_CONSTANTS,
  HudSnapshot,
  OrniPhase,
  UpgradeLevels,
  WeatherType,
} from './types';
import { DEFAULT_UPGRADES } from './upgrades';

// Pre-allocated math helpers for zero GC inside render loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _shakeVec = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _ndc = new THREE.Vector2();

function probeSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export interface DuneEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToast: (message: string) => void;
  onGameOver: (spiceEarned: number) => void;
}

export class DuneEngine {
  private container: HTMLElement;
  private callbacks: DuneEngineCallbacks;
  private sfx = new SoundEngine();

  private isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget;

  private fog: THREE.FogExp2;
  private baseFogColor = new THREE.Color(0xc96528);
  private stormFogColor = new THREE.Color(0xa63f12);
  private heatFogColor = new THREE.Color(0xd64816);
  private ionFogColor = new THREE.Color(0x3a4a6e);

  private sunLight: THREE.DirectionalLight;
  private terrainGeo: THREE.PlaneGeometry;
  private terrainMesh: THREE.Mesh;
  private sandTexture: THREE.CanvasTexture;
  private contactShadowTex: THREE.CanvasTexture;
  private contactShadowMat: THREE.MeshBasicMaterial;
  private perimeterRocks: THREE.InstancedMesh;

  private waypointGroup: THREE.Group;
  private wpRing: THREE.Mesh;

  private dustGeo: THREE.BufferGeometry;
  private dustSeeds: Float32Array;
  private dustMaterial: THREE.ShaderMaterial;

  private worm: WormEntity;
  private squadCenter = new THREE.Vector3(0, 0, 12);
  private squadYaw = 0;
  private hasSquadYaw = false;
  private squadMembers: SquadMember[] = [];
  private ornithopter: OrnithopterEntity;

  private spiceNodes: SpiceNode[] = [];
  private bots: RaiderBot[] = [];
  private projectiles: Projectile[] = [];
  private laserBeams: LaserBeam[] = [];
  private turrets: TurretEntity[] = [];
  private sonicWaves: SonicWave[] = [];
  private thumpers: ThumperEntity[] = [];
  private burstParticles: BurstParticle[] = [];

  // Shared geometries & materials
  private burstGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
  private burstMatSand = new THREE.MeshBasicMaterial({
    color: 0xe6984c,
    transparent: true,
    opacity: 0.85,
  });
  private burstMatBlue = new THREE.MeshBasicMaterial({
    color: 0x2ee6ff,
    transparent: true,
    opacity: 0.9,
  });
  private burstMatFire = new THREE.MeshBasicMaterial({
    color: 0xff621a,
    transparent: true,
    opacity: 0.9,
  });

  private spiceCrystalGeo = new THREE.OctahedronGeometry(1.1, 0);
  private spiceCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x2ee6ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.35,
  });
  private spiceRingGeo = new THREE.RingGeometry(1.2, 1.55, 20);
  private spiceRingMat = new THREE.MeshBasicMaterial({
    color: 0x70f3ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.65,
  });

  private entityAssets!: EntityAssetBundle;

  private bulletGeo = new THREE.BoxGeometry(0.2, 0.2, 1.1);
  private bulletMatPlayer = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  private bulletMatTurret = new THREE.MeshBasicMaterial({ color: 0xff8c1a });

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };

  // Simulation state & upgrades
  private upgrades: UpgradeLevels = { ...DEFAULT_UPGRADES };
  private running = false;
  private gameOver = false;
  private elapsed = 0;
  private spice = 40;
  private totalSpiceCollected = 0;
  private kills = 0;
  private orniEnergy = 100;
  private orniActive = false;
  private orniTimer = 0;
  private orniPhase: OrniPhase = 'IDLE';
  private thumperCooldown = 0;
  private tremor = 18;

  private weather: WeatherType = 'CLEAR';
  private nextWeather: Exclude<WeatherType, 'CLEAR'> = 'SANDSTORM';
  private weatherCountdown: number = GAME_CONSTANTS.WEATHER_INTERVAL;
  private weatherActiveTimer = 0;
  private weatherSequenceIdx = 0;
  private ionFlashTimer = 0;

  private cameraShake = 0;
  private moveTarget: THREE.Vector3 | null = null;
  private keys: Record<string, boolean> = Object.create(null);
  private damageFlashTimer = 0;
  private contextLost = false;

  private botSpawnTimer = 2.0;
  private spiceSpawnTimer = 3.0;
  private prevTargetAnchor = new THREE.Vector3(0, 2, 0);

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hudSyncTimer = 0;

  constructor(container: HTMLElement, callbacks: DuneEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = probeSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(this.baseFogColor.getHex(), 0.0085);
    this.scene.fog = this.fog;
    this.scene.background = this.baseFogColor.clone();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.5, 420);
    this.camera.position.set(0, 32, 42);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 105;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.minPolarAngle = 0.22;
    this.controls.enablePan = false;
    this.controls.target.set(0, 2, 0);

    const hemiLight = new THREE.HemisphereLight(0xffb86b, 0x5c260d, 0.85);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xff9b42, 1.85);
    this.sunLight.position.set(-70, 58, -85);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 250;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x88b4d8, 0.45);
    rimLight.position.set(60, 30, 80);
    this.scene.add(rimLight);

    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(24, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffc66e,
        fog: false,
        transparent: true,
        opacity: 0.72,
      }),
    );
    sunDisc.position.set(-165, 62, -210);
    sunDisc.lookAt(0, 10, 0);
    this.scene.add(sunDisc);

    this.terrainGeo = new THREE.PlaneGeometry(380, 380, 84, 84);
    this.terrainGeo.rotateX(-Math.PI / 2);
    this.sandTexture = createProceduralSandTexture(this.renderer.capabilities.getMaxAnisotropy());
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xe38a42,
      map: this.sandTexture,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.terrainMesh = new THREE.Mesh(this.terrainGeo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);
    this.updateTerrainVertices(0);

    this.perimeterRocks = createDesertPerimeterRocks(GAME_CONSTANTS.ARENA_LIMIT, 0);
    this.scene.add(this.perimeterRocks);

    this.waypointGroup = new THREE.Group();
    this.wpRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.5, 24),
      new THREE.MeshBasicMaterial({
        color: 0x2ee6ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.wpRing.rotation.x = -Math.PI / 2;
    this.waypointGroup.add(this.wpRing);
    this.waypointGroup.visible = false;
    this.scene.add(this.waypointGroup);

    this.dustGeo = new THREE.BufferGeometry();
    const dustPositions = new Float32Array(GAME_CONSTANTS.DUST_COUNT * 3);
    this.dustSeeds = new Float32Array(GAME_CONSTANTS.DUST_COUNT);
    for (let i = 0; i < GAME_CONSTANTS.DUST_COUNT; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 200;
      dustPositions[i * 3 + 1] = Math.random() * 34;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 200;
      this.dustSeeds[i] = Math.random() * 100;
    }
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    this.dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(this.dustSeeds, 1));
    this.dustMaterial = createSandstormShaderMaterial(
      this.baseFogColor,
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    const sandstormPoints = new THREE.Points(this.dustGeo, this.dustMaterial);
    sandstormPoints.frustumCulled = false;
    this.scene.add(sandstormPoints);

    this.spiceRingGeo.rotateX(-Math.PI / 2);

    this.contactShadowTex = createContactShadowTexture();
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });

    this.entityAssets = createEntityAssetBundle(this.renderer.capabilities.getMaxAnisotropy());
    this.worm = createSandworm(this.scene);
    for (let i = 0; i < 3; i++) {
      this.squadMembers.push(
        createPixelSurvivor(i, this.scene, this.contactShadowMat, this.entityAssets),
      );
    }
    this.ornithopter = createOrnithopter(this.scene);

    this.resetSquad();
    this.resetWormPath();
    this.populateInitialSpice();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHudSnapshot();
    this.scheduleNextFrame();
  }

  /* =========================================================
   * Public API
   * ========================================================= */
  public setUpgrades(levels: UpgradeLevels): void {
    this.upgrades = { ...levels };
  }

  public startGame(levels?: UpgradeLevels): void {
    if (levels) this.upgrades = { ...levels };
    this.sfx.init();
    this.resetGame();
    this.callbacks.onToast('小隊已空降厄拉科斯！小心腳下沙蟲與極端天氣');
  }

  public replayGame(levels?: UpgradeLevels): void {
    if (levels) this.upgrades = { ...levels };
    this.sfx.init();
    this.resetGame();
    this.callbacks.onToast('已套用研發強化並重新部署小隊！');
  }

  public activateOrnithopter(): void {
    this.sfx.init();
    if (!this.running || this.gameOver) return;
    if (this.orniActive || this.orniEnergy < 100) return;

    this.orniEnergy = 0;
    this.orniActive = true;
    this.orniTimer = 8.0;
    this.orniPhase = 'DESCENDING';
    this.ornithopter.pos.set(this.squadCenter.x - 28, 42, this.squadCenter.z - 28);
    this.ornithopter.group.position.copy(this.ornithopter.pos);
    this.ornithopter.group.visible = true;
    this.sfx.playBuild();
    this.callbacks.onToast('撲翼機降臨！小隊進入 8 秒高空無敵掃射模式');
    this.emitHudSnapshot();
  }

  public deployThumper(): void {
    this.sfx.init();
    if (!this.running || this.gameOver || this.thumperCooldown > 0) return;
    this.thumperCooldown = 14;
    this.sfx.playThumper();

    const ang = Math.random() * Math.PI * 2;
    const x = THREE.MathUtils.clamp(
      this.squadCenter.x + Math.cos(ang) * 18,
      -GAME_CONSTANTS.ARENA_LIMIT + 5,
      GAME_CONSTANTS.ARENA_LIMIT - 5,
    );
    const z = THREE.MathUtils.clamp(
      this.squadCenter.z + Math.sin(ang) * 18,
      -GAME_CONSTANTS.ARENA_LIMIT + 5,
      GAME_CONSTANTS.ARENA_LIMIT - 5,
    );

    const g = new THREE.Group();
    const spike = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.12, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.72, roughness: 0.35 }),
    );
    spike.position.y = 1.6;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff4500 }),
    );
    beacon.position.y = 3.6;
    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 2.2, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
      }),
    );
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.35;
    g.add(spike, beacon, pulseRing);
    g.position.set(x, getDuneHeight(x, z, this.elapsed), z);
    this.scene.add(g);

    this.thumpers.push({ group: g, pulseRing, x, z, life: 12.0, beatTimer: 0 });
    this.callbacks.onToast('已投擲震動誘餌彈！沙蟲注意力已被轉移');
    this.emitHudSnapshot();
  }

  public deployTurret(type: 'MG' | 'SONIC'): void {
    this.sfx.init();
    if (!this.running || this.gameOver) return;
    const cost = type === 'MG' ? GAME_CONSTANTS.COST_MG_TURRET : GAME_CONSTANTS.COST_SONIC_TURRET;
    if (this.spice < cost) {
      this.callbacks.onToast(`香料不足！需要 ${cost} 香料才能空降防禦塔`);
      return;
    }
    this.spice -= cost;
    this.sfx.playBuild();

    const angle = Math.random() * Math.PI * 2;
    const x = THREE.MathUtils.clamp(
      this.squadCenter.x + Math.cos(angle) * 5.2,
      -GAME_CONSTANTS.ARENA_LIMIT + 4,
      GAME_CONSTANTS.ARENA_LIMIT - 4,
    );
    const z = THREE.MathUtils.clamp(
      this.squadCenter.z + Math.sin(angle) * 5.2,
      -GAME_CONSTANTS.ARENA_LIMIT + 4,
      GAME_CONSTANTS.ARENA_LIMIT - 4,
    );

    const { group, headGroup, crystal } = createTurretGroup(type, x, z, this.elapsed);
    this.scene.add(group);

    const hpMult = 1 + 0.3 * this.upgrades.turretHealth;
    const lifeMult = 1 + 0.2 * this.upgrades.turretHealth;
    const maxHp = Math.round(100 * hpMult);

    this.turrets.push({
      type,
      group,
      headGroup,
      crystal,
      x,
      z,
      dropOffset: 28,
      cooldown: 0.5,
      life: 55 * lifeMult,
      hp: maxHp,
      maxHp,
      sparkTimer: 0,
    });

    this.callbacks.onToast(
      this.weather === 'ION_STORM'
        ? '已空降防禦塔，但離子風暴正在干擾電力系統！'
        : type === 'MG'
          ? '自動機槍塔已空降部署！'
          : '聲波震盪塔已空降部署！',
    );
    this.emitHudSnapshot();
  }

  public resetCamera(): void {
    const gy = getDuneHeight(this.squadCenter.x, this.squadCenter.z, this.elapsed);
    this.prevTargetAnchor.set(this.squadCenter.x, gy + 2, this.squadCenter.z);
    this.controls.target.copy(this.prevTargetAnchor);
    this.camera.position.set(this.squadCenter.x, gy + 32, this.squadCenter.z + 40);
    this.controls.update();
  }

  public toggleAudio(): boolean {
    this.sfx.init();
    const enabled = this.sfx.toggle();
    this.emitHudSnapshot();
    return enabled;
  }

  /* =========================================================
   * Event Listeners & Frame Loop
   * ========================================================= */
  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.running || this.gameOver) return;
    const moveDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (moveDist > 6 || e.button !== 0) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.terrainMesh);
    if (hits.length > 0) {
      const pt = hits[0].point;
      if (!this.moveTarget) this.moveTarget = new THREE.Vector3();
      this.moveTarget.set(
        THREE.MathUtils.clamp(pt.x, -GAME_CONSTANTS.ARENA_LIMIT, GAME_CONSTANTS.ARENA_LIMIT),
        pt.y,
        THREE.MathUtils.clamp(pt.z, -GAME_CONSTANTS.ARENA_LIMIT, GAME_CONSTANTS.ARENA_LIMIT),
      );
      this.waypointGroup.position.set(
        this.moveTarget.x,
        this.moveTarget.y + 0.35,
        this.moveTarget.z,
      );
      this.waypointGroup.visible = true;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    const code = e.code;
    this.keys[code] = true;
    if (!this.running || this.gameOver) return;
    if (code === 'KeyQ' || code === 'Space') {
      e.preventDefault();
      this.activateOrnithopter();
    } else if (code === 'KeyE') {
      this.deployThumper();
    } else if (code === 'Digit1') {
      this.deployTurret('MG');
    } else if (code === 'Digit2') {
      this.deployTurret('SONIC');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.dustMaterial.uniforms.uPixelRatio.value = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio, 2);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.emitHudSnapshot();
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.emitHudSnapshot();
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.contextLost) {
      if (this.running && !this.gameOver) {
        this.updateGame(dt);
        this.hudSyncTimer += dt;
        if (this.hudSyncTimer >= 0.08) {
          this.hudSyncTimer = 0;
          this.emitHudSnapshot();
        }
      } else {
        this.elapsed += dt;
        this.updateTerrainVertices(this.elapsed);
        this.updateBursts(dt);
      }

      if (this.damageFlashTimer > 0) {
        this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
        if (this.damageFlashTimer === 0) {
          this.emitHudSnapshot();
        }
      }

      const anchorY = this.orniActive
        ? this.ornithopter.pos.y
        : getDuneHeight(this.squadCenter.x, this.squadCenter.z, this.elapsed) + 2.2;
      _v1.set(this.squadCenter.x, anchorY, this.squadCenter.z);
      _v2.copy(this.prevTargetAnchor).lerp(_v1, Math.min(1, dt * 6.5));
      _v3.copy(_v2).sub(this.prevTargetAnchor);
      this.prevTargetAnchor.copy(_v2);

      this.controls.target.add(_v3);
      this.camera.position.add(_v3);
      this.controls.update();

      this.sunLight.position.set(this.squadCenter.x - 70, 58, this.squadCenter.z - 85);
      this.sunLight.target.position.copy(this.squadCenter);

      this.updateSandstormParticles(dt);

      let hasShake = false;
      if (this.cameraShake > 0.01) {
        hasShake = true;
        _shakeVec.set(
          (Math.random() - 0.5) * this.cameraShake * 2.2,
          (Math.random() - 0.5) * this.cameraShake * 1.8,
          (Math.random() - 0.5) * this.cameraShake * 2.2,
        );
        this.camera.position.add(_shakeVec);
        this.cameraShake *= Math.pow(0.04, dt);
      } else {
        this.cameraShake = 0;
      }

      this.renderer.render(this.scene, this.camera);

      if (hasShake) {
        this.camera.position.sub(_shakeVec);
      }
    }

    this.scheduleNextFrame();
  };

  /* =========================================================
   * Dynamic Weather Selection & Effects
   * ========================================================= */
  private pickNextWeather(): Exclude<WeatherType, 'CLEAR'> {
    // Weighted cycling so Sandstorm is primary, with rare Heat Wave & Ion Storm hazards
    const pattern: Array<Exclude<WeatherType, 'CLEAR'>> = [
      'SANDSTORM',
      'HEAT_WAVE',
      'SANDSTORM',
      'ION_STORM',
    ];
    const picked = pattern[this.weatherSequenceIdx % pattern.length];
    this.weatherSequenceIdx += 1;
    return picked;
  }

  private updateWeather(dt: number): void {
    if (this.weather === 'CLEAR') {
      this.weatherCountdown -= dt;
      if (this.weatherCountdown <= 0) {
        this.weather = this.nextWeather;
        this.weatherActiveTimer = GAME_CONSTANTS.WEATHER_DURATION;

        if (this.weather === 'SANDSTORM') {
          this.callbacks.onToast('超級沙暴來襲！能見度驟降，自動機槍塔射速翻倍 (×2)');
        } else if (this.weather === 'HEAT_WAVE') {
          this.callbacks.onToast('罕見熱浪襲來！高溫將持續灼傷地面倖存者生命');
        } else if (this.weather === 'ION_STORM') {
          this.callbacks.onToast('離子風暴爆發！電磁干擾暫時癱瘓所有前哨防禦塔');
          this.sfx.playSonicWave();
        }
        this.emitHudSnapshot();
      }
    } else {
      this.weatherActiveTimer -= dt;
      if (this.weather === 'HEAT_WAVE' && !this.orniActive) {
        // Slowly drain alive survivor health during Heat Wave (mitigated by maxHealth armor upgrade)
        const resist = Math.max(0.35, 1 - 0.12 * this.upgrades.maxHealth);
        const drain = 2.4 * resist * dt;
        for (const m of this.squadMembers) {
          if (!m.alive) continue;
          m.hp -= drain;
          if (m.hp <= 0) {
            m.hp = 0;
            m.alive = false;
            m.mesh.visible = false;
            this.spawnBurst(m.pos.x, m.pos.y + 1.4, m.pos.z, 14, 'fire', 11);
            this.callbacks.onToast(`${m.label} 因極端熱浪衰竭倒下！`);
            if (this.squadMembers.every((s) => !s.alive)) {
              this.triggerGameOver();
            }
          }
        }
      } else if (this.weather === 'ION_STORM') {
        this.ionFlashTimer -= dt;
        if (this.ionFlashTimer <= 0) {
          this.ionFlashTimer = 0.4 + Math.random() * 0.9;
          this.sunLight.intensity = 3.1;
        }
      }

      if (this.weatherActiveTimer <= 0) {
        this.weather = 'CLEAR';
        this.nextWeather = this.pickNextWeather();
        this.weatherCountdown = GAME_CONSTANTS.WEATHER_INTERVAL;
        this.callbacks.onToast('極端天氣逐漸消散，沙漠恢復穩定');
        this.emitHudSnapshot();
      }
    }

    // Atmosphere transitions
    let targetDensity = 0.0085;
    let targetCol = this.baseFogColor;
    let targetSun = 1.85;

    if (this.weather === 'SANDSTORM') {
      targetDensity = 0.0235;
      targetCol = this.stormFogColor;
      targetSun = 1.45;
    } else if (this.weather === 'HEAT_WAVE') {
      targetDensity = 0.0125;
      targetCol = this.heatFogColor;
      targetSun = 2.75;
    } else if (this.weather === 'ION_STORM') {
      targetDensity = 0.0155;
      targetCol = this.ionFogColor;
      targetSun = 1.55;
    }

    this.fog.density += (targetDensity - this.fog.density) * Math.min(1, dt * 1.6);
    this.fog.color.lerp(targetCol, Math.min(1, dt * 1.6));
    (this.scene.background as THREE.Color).copy(this.fog.color);
    this.sunLight.intensity += (targetSun - this.sunLight.intensity) * Math.min(1, dt * 3.0);
  }

  /* =========================================================
   * Terrain, Particles & Worm Math
   * ========================================================= */
  private updateTerrainVertices(t: number): void {
    const pos = this.terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      pos.setY(i, getDuneHeight(vx, vz, t));
    }
    pos.needsUpdate = true;
    this.terrainGeo.computeVertexNormals();
  }

  private updateSandstormParticles(dt: number): void {
    const stormLerp = this.weather === 'SANDSTORM' ? 1.0 : this.weather === 'ION_STORM' ? 0.55 : 0.0;
    this.dustMaterial.uniforms.uStormFactor.value +=
      (stormLerp - this.dustMaterial.uniforms.uStormFactor.value) * Math.min(1, dt * 2.5);
    this.dustMaterial.uniforms.uFogColor.value.copy(this.fog.color);
    this.dustMaterial.uniforms.uFogDensity.value = this.fog.density;

    const windSpeed =
      this.weather === 'SANDSTORM' ? 78 : this.weather === 'ION_STORM' ? 48 : 30;
    const posArr = this.dustGeo.attributes.position.array as Float32Array;
    const cx = this.squadCenter.x;
    const cz = this.squadCenter.z;

    for (let i = 0; i < GAME_CONSTANTS.DUST_COUNT; i++) {
      const idx = i * 3;
      const seed = this.dustSeeds[i];
      posArr[idx] += (windSpeed + (seed % 14)) * dt;
      posArr[idx + 1] += Math.sin(this.elapsed * 3.5 + seed) * 2.6 * dt;
      posArr[idx + 2] += windSpeed * 0.24 * dt;

      if (posArr[idx] - cx > 100) posArr[idx] = cx - 100;
      if (posArr[idx] - cx < -100) posArr[idx] = cx + 100;
      if (posArr[idx + 2] - cz > 100) posArr[idx + 2] = cz - 100;
      if (posArr[idx + 2] - cz < -100) posArr[idx + 2] = cz + 100;
      if (posArr[idx + 1] < 0.2) posArr[idx + 1] = 28 + (seed % 8);
      if (posArr[idx + 1] > 38) posArr[idx + 1] = 1.0;
    }
    this.dustGeo.attributes.position.needsUpdate = true;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    style: 'sand' | 'blue' | 'fire' = 'sand',
    speed = 10,
  ): void {
    const mat =
      style === 'blue'
        ? this.burstMatBlue
        : style === 'fire'
          ? this.burstMatFire
          : this.burstMatSand;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.burstGeo, mat);
      mesh.position.set(x, y, z);
      const s = 0.6 + Math.random() * 1.4;
      mesh.scale.set(s, s, s);
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.9) * speed;
      this.scene.add(mesh);
      this.burstParticles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: (0.45 + Math.random() * 0.9) * speed,
        vz: Math.sin(angle) * spd,
        life: 0.45 + Math.random() * 0.55,
        gravity: style === 'blue' ? 4 : 22,
      });
    }
  }

  private updateBursts(dt: number): void {
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.burstParticles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 4 * dt;
      p.mesh.rotation.y += 3 * dt;
      p.mesh.scale.setScalar(Math.max(0.05, p.life * 1.4));
    }
  }

  private resetWormPath(): void {
    this.worm.pathHistory = [];
    this.worm.headPos.set(0, -7, -62);
    for (let i = 0; i < 120; i++) {
      this.worm.pathHistory.push(new THREE.Vector3(0, -7, -62 - i * 0.8));
    }
    this.worm.mode = 'SUBMERGED';
    this.worm.modeTimer = 0;
    this.worm.slowTimer = 0;
    this.worm.warningRing.visible = false;
    this.updateWormSegments(0);
  }

  private recordWormHistory(pos: THREE.Vector3): void {
    const hist = this.worm.pathHistory;
    if (hist.length === 0 || hist[0].distanceToSquared(pos) > 0.16) {
      hist.unshift(pos.clone());
      if (hist.length > 260) hist.pop();
    }
  }

  private sampleWormPathAtDistance(dist: number, out: THREE.Vector3): THREE.Vector3 {
    const hist = this.worm.pathHistory;
    if (hist.length === 0) return out.copy(this.worm.headPos);
    let accumulated = 0;
    for (let i = 0; i < hist.length - 1; i++) {
      const a = hist[i];
      const b = hist[i + 1];
      const segLen = a.distanceTo(b);
      if (accumulated + segLen >= dist) {
        const ratio = (dist - accumulated) / Math.max(0.0001, segLen);
        return out.lerpVectors(a, b, ratio);
      }
      accumulated += segLen;
    }
    return out.copy(hist[hist.length - 1]);
  }

  private updateWormSegments(dt: number): void {
    this.recordWormHistory(this.worm.headPos);
    const jawOpen =
      this.worm.mode === 'BREACHING' ? 0.32 + Math.sin(this.elapsed * 22) * 0.14 : 0.55;
    for (const t of this.worm.teeth) {
      t.rotation.x = jawOpen;
    }
    this.worm.slowAura.visible = this.worm.slowTimer > 0;
    this.worm.slowAura.rotation.z += dt * 4;

    for (let i = 0; i < GAME_CONSTANTS.WORM_SEGMENTS; i++) {
      const seg = this.worm.segments[i];
      if (i === 0) {
        _v1.copy(this.worm.headPos);
        if (this.worm.pathHistory.length > 1) {
          _v2.copy(this.worm.headPos).sub(this.worm.pathHistory[1]).normalize().add(this.worm.headPos);
        } else {
          _v2.copy(this.worm.headPos).add(_v3.set(0, 0, 1));
        }
      } else {
        this.sampleWormPathAtDistance(i * GAME_CONSTANTS.WORM_SPACING, _v1);
        this.sampleWormPathAtDistance(Math.max(0, i * GAME_CONSTANTS.WORM_SPACING - 1.2), _v2);
      }
      seg.position.copy(_v1);
      if (_v2.distanceToSquared(_v1) > 0.0001) {
        seg.lookAt(_v2);
      }
    }
  }

  private updateOrnithopterWings(t: number): void {
    for (const w of this.ornithopter.wings) {
      const flap = Math.sin(t * 48 + w.phase) * 0.56;
      const twist = Math.cos(t * 48 + w.phase) * 0.2;
      w.pivot.rotation.z = w.side * flap;
      w.pivot.rotation.x = twist;
    }
  }

  /* =========================================================
   * Gameplay Simulation
   * ========================================================= */
  private spawnSpiceNode(x: number, z: number, value = 10): void {
    const g = new THREE.Group();
    const c1 = new THREE.Mesh(this.spiceCrystalGeo, this.spiceCrystalMat);
    c1.position.y = 1.1;
    const c2 = new THREE.Mesh(this.spiceCrystalGeo, this.spiceCrystalMat);
    c2.scale.set(0.65, 0.85, 0.65);
    c2.position.set(0.7, 0.7, 0.4);
    c2.rotation.z = -0.35;
    const ring = new THREE.Mesh(this.spiceRingGeo, this.spiceRingMat);
    ring.position.y = 0.22;
    g.add(c1, c2, ring);
    g.position.set(x, getDuneHeight(x, z, this.elapsed), z);
    this.scene.add(g);
    this.spiceNodes.push({ group: g, x, z, value, phase: Math.random() * 6.28 });
  }

  private populateInitialSpice(): void {
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 14 + Math.random() * 88;
      this.spawnSpiceNode(Math.cos(ang) * rad, Math.sin(ang) * rad, 10);
    }
  }

  private spawnBot(): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = 48 + Math.random() * 38;
    const x = THREE.MathUtils.clamp(
      this.squadCenter.x + Math.cos(angle) * dist,
      -GAME_CONSTANTS.ARENA_LIMIT,
      GAME_CONSTANTS.ARENA_LIMIT,
    );
    const z = THREE.MathUtils.clamp(
      this.squadCenter.z + Math.sin(angle) * dist,
      -GAME_CONSTANTS.ARENA_LIMIT,
      GAME_CONSTANTS.ARENA_LIMIT,
    );
    const y = getDuneHeight(x, z, this.elapsed);
    const hp = 42 + Math.min(40, this.elapsed * 0.18);
    this.bots.push(createRaiderBot(this.scene, this.contactShadowMat, this.entityAssets, x, y, z, hp));
  }

  private spawnBullet(origin: THREE.Vector3, targetPos: THREE.Vector3, damage: number, isTurret = false): void {
    const mesh = new THREE.Mesh(
      this.bulletGeo,
      isTurret ? this.bulletMatTurret : this.bulletMatPlayer,
    );
    mesh.position.copy(origin);
    const dir = targetPos.clone().sub(origin).normalize();
    mesh.lookAt(_v4.copy(origin).add(dir));
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      dir,
      speed: isTurret ? 82 : 68,
      damage,
      life: 1.4,
    });
    this.sfx.playShot(isTurret);
  }

  private spawnLaserBeam(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0x2ee6ff): void {
    const dist = from.distanceTo(to);
    const geo = new THREE.CylinderGeometry(0.14, 0.14, dist, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    this.scene.add(mesh);
    this.laserBeams.push({ mesh, geo, mat, life: 0.14 });
  }

  private emitSonicRingParticles(x: number, z: number): void {
    this.sfx.playSonicWave();
    const particleCount = 56;
    const pGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pMat = new THREE.PointsMaterial({
      color: 0x3af0ff,
      size: 1.55,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const points = new THREE.Points(pGeo, pMat);
    this.scene.add(points);

    const ringGeo = new THREE.RingGeometry(0.8, 1.6, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x2ee6ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(x, getDuneHeight(x, z, this.elapsed) + 0.6, z);
    this.scene.add(ringMesh);

    this.sonicWaves.push({
      x,
      z,
      radius: 1.5,
      maxRadius: 38,
      speed: 28,
      points,
      pGeo,
      pMat,
      particleCount,
      ringMesh,
      ringGeo,
      ringMat,
      hitWorm: false,
    });
  }

  private updateSonicWaves(dt: number): void {
    for (let i = this.sonicWaves.length - 1; i >= 0; i--) {
      const w = this.sonicWaves[i];
      w.radius += w.speed * dt;
      const progress = w.radius / w.maxRadius;

      if (progress >= 1) {
        this.scene.remove(w.points);
        this.scene.remove(w.ringMesh);
        w.pGeo.dispose();
        w.pMat.dispose();
        w.ringGeo.dispose();
        w.ringMat.dispose();
        this.sonicWaves.splice(i, 1);
        continue;
      }

      const arr = w.pGeo.attributes.position.array as Float32Array;
      for (let k = 0; k < w.particleCount; k++) {
        const ang = (k / w.particleCount) * Math.PI * 2 + this.elapsed * 0.8;
        const px = w.x + Math.cos(ang) * w.radius;
        const pz = w.z + Math.sin(ang) * w.radius;
        arr[k * 3] = px;
        arr[k * 3 + 1] = getDuneHeight(px, pz, this.elapsed) + 0.9;
        arr[k * 3 + 2] = pz;
      }
      w.pGeo.attributes.position.needsUpdate = true;
      w.pMat.opacity = (1 - progress) * 0.95;

      w.ringMesh.scale.setScalar(w.radius / 1.2);
      w.ringMesh.position.y = getDuneHeight(w.x, w.z, this.elapsed) + 0.65;
      w.ringMat.opacity = (1 - progress) * 0.6;

      if (!w.hitWorm) {
        const distWorm = Math.hypot(this.worm.headPos.x - w.x, this.worm.headPos.z - w.z);
        if (Math.abs(distWorm - w.radius) < 5.5 || distWorm < w.radius) {
          w.hitWorm = true;
          this.worm.slowTimer = Math.max(this.worm.slowTimer, 3.8);
          this.spawnBurst(
            this.worm.headPos.x,
            getDuneHeight(this.worm.headPos.x, this.worm.headPos.z, this.elapsed) + 1.5,
            this.worm.headPos.z,
            10,
            'blue',
            12,
          );
        }
      }
    }
  }

  private updateSandwormAI(dt: number): void {
    const speedFactor = this.worm.slowTimer > 0 ? 0.45 : 1.0;
    if (this.worm.slowTimer > 0) this.worm.slowTimer = Math.max(0, this.worm.slowTimer - dt);

    let targetX = this.squadCenter.x;
    let targetZ = this.squadCenter.z;
    if (this.thumpers.length > 0) {
      targetX = this.thumpers[0].x;
      targetZ = this.thumpers[0].z;
    } else if (this.orniActive && this.orniPhase === 'FLYING') {
      targetX = this.squadCenter.x + Math.cos(this.elapsed * 0.45) * 36;
      targetZ = this.squadCenter.z + Math.sin(this.elapsed * 0.45) * 36;
    }

    if (this.worm.mode === 'SUBMERGED') {
      const dx = targetX - this.worm.headPos.x;
      const dz = targetZ - this.worm.headPos.z;
      const dist = Math.hypot(dx, dz);
      const desiredAngle = Math.atan2(dx, dz);

      let diff = desiredAngle - this.worm.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.worm.heading += diff * Math.min(1, dt * 2.1 * speedFactor);

      const baseSpeed = 13.5 + Math.min(8, this.elapsed * 0.03) + (this.tremor / 100) * 6.5;
      const moveSpd = baseSpeed * speedFactor;
      this.worm.headPos.x += Math.sin(this.worm.heading) * moveSpd * dt;
      this.worm.headPos.z += Math.cos(this.worm.heading) * moveSpd * dt;

      const surfaceY = getDuneHeight(this.worm.headPos.x, this.worm.headPos.z, this.elapsed);
      this.worm.headPos.y = surfaceY - 5.2 + Math.sin(this.elapsed * 5.2) * 1.1;

      this.worm.trailTimer -= dt;
      if (this.worm.trailTimer <= 0) {
        this.worm.trailTimer = 0.08;
        this.spawnBurst(this.worm.headPos.x, surfaceY + 0.4, this.worm.headPos.z, 3, 'sand', 6.5);
      }

      this.worm.modeTimer += dt * (0.65 + (this.tremor / 100) * 1.35) * speedFactor;
      if ((this.tremor >= 98 || this.worm.modeTimer >= 7.5) && dist < 38) {
        this.worm.mode = 'WARNING';
        this.worm.modeTimer = 1.15;
        this.worm.breachStart.set(this.worm.headPos.x, surfaceY - 5, this.worm.headPos.z);
        this.worm.breachEnd.set(
          THREE.MathUtils.clamp(
            targetX + Math.sin(this.worm.heading) * 6,
            -GAME_CONSTANTS.ARENA_LIMIT,
            GAME_CONSTANTS.ARENA_LIMIT,
          ),
          surfaceY - 7,
          THREE.MathUtils.clamp(
            targetZ + Math.cos(this.worm.heading) * 6,
            -GAME_CONSTANTS.ARENA_LIMIT,
            GAME_CONSTANTS.ARENA_LIMIT,
          ),
        );
        const mx = (this.worm.breachStart.x + this.worm.breachEnd.x) * 0.5;
        const mz = (this.worm.breachStart.z + this.worm.breachEnd.z) * 0.5;
        this.worm.warningRing.position.set(
          mx,
          getDuneHeight(mx, mz, this.elapsed) + 0.6,
          mz,
        );
        this.worm.warningRing.visible = true;
        this.callbacks.onToast('警告！地底劇烈震動，巨型沙蟲即將破土！');
      }
    } else if (this.worm.mode === 'WARNING') {
      this.worm.modeTimer -= dt * speedFactor;
      const pulse = 1 + Math.sin(this.elapsed * 26) * 0.25;
      this.worm.warningRing.scale.setScalar(pulse);
      this.spawnBurst(
        this.worm.warningRing.position.x,
        this.worm.warningRing.position.y,
        this.worm.warningRing.position.z,
        2,
        'sand',
        8,
      );

      if (this.worm.modeTimer <= 0) {
        this.worm.mode = 'BREACHING';
        this.worm.breachProgress = 0;
        this.worm.breachHitApplied = false;
        this.worm.warningRing.visible = false;
        this.cameraShake = Math.max(this.cameraShake, 1.5);
        this.sfx.playWormRoar();
        this.spawnBurst(
          this.worm.breachStart.x,
          getDuneHeight(this.worm.breachStart.x, this.worm.breachStart.z, this.elapsed) + 1,
          this.worm.breachStart.z,
          22,
          'sand',
          18,
        );
      }
    } else if (this.worm.mode === 'BREACHING') {
      this.worm.breachProgress += dt * 0.72 * speedFactor;
      const u = Math.min(1, this.worm.breachProgress);
      const x = THREE.MathUtils.lerp(this.worm.breachStart.x, this.worm.breachEnd.x, u);
      const z = THREE.MathUtils.lerp(this.worm.breachStart.z, this.worm.breachEnd.z, u);
      const groundY = getDuneHeight(x, z, this.elapsed);
      const arcY = groundY - 5 + Math.sin(u * Math.PI) * this.worm.breachPeak;

      this.worm.headPos.set(x, arcY, z);

      if (u > 0.15 && u < 0.85) {
        for (let i = this.thumpers.length - 1; i >= 0; i--) {
          const th = this.thumpers[i];
          if (Math.hypot(th.x - x, th.z - z) < 8.5 && arcY < groundY + 11) {
            this.scene.remove(th.group);
            this.thumpers.splice(i, 1);
            this.spawnBurst(th.x, groundY + 1, th.z, 14, 'fire', 14);
            this.callbacks.onToast('震動誘餌彈已被沙蟲吞噬！');
          }
        }

        if (!this.orniActive && !this.worm.breachHitApplied && arcY < groundY + 8.5) {
          for (const m of this.squadMembers) {
            if (!m.alive || m.invulnTimer > 0) continue;
            if (Math.hypot(m.pos.x - x, m.pos.z - z) < 7.2) {
              this.worm.breachHitApplied = true;
              this.damageSurvivor(m, 140, '遭到巨型沙蟲破沙吞噬！');
              break;
            }
          }
        }
      }

      if (u >= 1) {
        this.worm.mode = 'SUBMERGED';
        this.worm.modeTimer = 0;
        this.tremor = Math.max(15, this.tremor * 0.35);
        this.cameraShake = Math.max(this.cameraShake, 1.9);
        this.spawnBurst(x, groundY + 0.8, z, 26, 'sand', 20);
      }
    }

    this.updateWormSegments(dt);
  }

  private damageSurvivor(member: SquadMember, dmg: number, reasonText: string): void {
    if (!member.alive || member.invulnTimer > 0) return;
    member.hp -= dmg;
    member.invulnTimer = 1.4;
    this.damageFlashTimer = 0.22;

    if (member.hp <= 0) {
      member.alive = false;
      member.hp = 0;
      member.mesh.visible = false;
      this.spawnBurst(member.pos.x, member.pos.y + 1.4, member.pos.z, 14, 'fire', 11);
      this.callbacks.onToast(reasonText);

      const aliveCount = this.squadMembers.filter((s) => s.alive).length;
      if (aliveCount === 0) {
        this.triggerGameOver();
        return;
      }
    }
    this.emitHudSnapshot();
  }

  private triggerGameOver(): void {
    if (this.gameOver) return;
    this.gameOver = true;
    this.running = false;
    this.emitHudSnapshot();
    this.callbacks.onGameOver(this.totalSpiceCollected);
  }

  private updateGame(dt: number): void {
    this.elapsed += dt;

    // 1) Dynamic Weather Cycle (Sandstorm, Heat Wave, Ion Storm)
    this.updateWeather(dt);

    // 2) Dynamic Dune Vertices
    this.updateTerrainVertices(this.elapsed);

    // 3) Squad / Ornithopter movement (with moveSpeed permanent upgrade)
    let moveX = 0;
    let moveZ = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveZ -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveZ += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX += 1;

    const groundSpeed = 15.5 * (1 + 0.12 * this.upgrades.moveSpeed);
    const spd = this.orniActive ? 34 : groundSpeed;

    const isManualKey = moveX !== 0 || moveZ !== 0;
    if (isManualKey) {
      this.moveTarget = null;
      this.waypointGroup.visible = false;
      this.camera.getWorldDirection(_camForward);
      _camForward.y = 0;
      _camForward.normalize();
      _camRight.crossVectors(_camForward, _upAxis).normalize();
      _wish.copy(_camRight).multiplyScalar(moveX).addScaledVector(_camForward, -moveZ).normalize();
      this.squadCenter.x += _wish.x * spd * dt;
      this.squadCenter.z += _wish.z * spd * dt;
      this.squadYaw = Math.atan2(_wish.x, _wish.z);
      this.hasSquadYaw = true;
    } else if (this.moveTarget) {
      const dx = this.moveTarget.x - this.squadCenter.x;
      const dz = this.moveTarget.z - this.squadCenter.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.0) {
        this.moveTarget = null;
        this.waypointGroup.visible = false;
      } else {
        const nx = dx / dist;
        const nz = dz / dist;
        this.squadCenter.x += nx * spd * dt;
        this.squadCenter.z += nz * spd * dt;
        this.squadYaw = Math.atan2(nx, nz);
        this.hasSquadYaw = true;
        this.waypointGroup.position.y =
          getDuneHeight(this.moveTarget.x, this.moveTarget.z, this.elapsed) + 0.35;
        this.wpRing.rotation.z += dt * 3;
      }
    }

    this.squadCenter.x = THREE.MathUtils.clamp(
      this.squadCenter.x,
      -GAME_CONSTANTS.ARENA_LIMIT,
      GAME_CONSTANTS.ARENA_LIMIT,
    );
    this.squadCenter.z = THREE.MathUtils.clamp(
      this.squadCenter.z,
      -GAME_CONSTANTS.ARENA_LIMIT,
      GAME_CONSTANTS.ARENA_LIMIT,
    );
    const squadMoving = isManualKey || Boolean(this.moveTarget);

    // 4) Ornithopter state machine
    const fireRateMult = 1 + 0.15 * this.upgrades.fireRate;

    if (this.orniActive) {
      this.updateOrnithopterWings(this.elapsed);
      const groundY = getDuneHeight(this.squadCenter.x, this.squadCenter.z, this.elapsed);

      if (this.orniPhase === 'DESCENDING') {
        _v4.set(this.squadCenter.x, groundY + 13.5, this.squadCenter.z);
        this.ornithopter.pos.lerp(_v4, Math.min(1, dt * 4.5));
        this.ornithopter.group.position.copy(this.ornithopter.pos);
        const yaw = this.hasSquadYaw ? this.squadYaw : 0;
        this.ornithopter.group.lookAt(
          this.squadCenter.x + Math.sin(yaw),
          this.ornithopter.pos.y,
          this.squadCenter.z + Math.cos(yaw),
        );
        if (this.ornithopter.pos.distanceTo(_v4) < 2.2) {
          this.orniPhase = 'FLYING';
          for (const m of this.squadMembers) m.mesh.visible = false;
        }
      } else if (this.orniPhase === 'FLYING') {
        this.orniTimer -= dt;
        const hoverY = groundY + 15.5 + Math.sin(this.elapsed * 3.5) * 0.8;
        this.ornithopter.pos.set(this.squadCenter.x, hoverY, this.squadCenter.z);
        this.ornithopter.group.position.copy(this.ornithopter.pos);
        if (this.hasSquadYaw) {
          this.ornithopter.group.rotation.y = this.squadYaw;
        }

        this.ornithopter.laserTimer -= dt;
        if (this.ornithopter.laserTimer <= 0 && this.bots.length > 0) {
          let best: RaiderBot | null = null;
          let bestD = 55;
          for (const b of this.bots) {
            const bd = b.pos.distanceTo(this.ornithopter.pos);
            if (bd < bestD) {
              bestD = bd;
              best = b;
            }
          }
          if (best) {
            this.ornithopter.laserTimer = 0.24 / fireRateMult;
            _v1.copy(this.ornithopter.pos).add(_v3.set(-1.2, -0.8, 0));
            _v2.copy(this.ornithopter.pos).add(_v3.set(1.2, -0.8, 0));
            _v4.copy(best.pos).add(_v3.set(0, 1.5, 0));
            this.spawnLaserBeam(_v1, _v4, 0x2ee6ff);
            this.spawnLaserBeam(_v2, _v4, 0xff8c1a);
            this.sfx.playLaser();
            best.hp -= 36;
            this.spawnBurst(_v4.x, _v4.y, _v4.z, 5, 'fire', 8);
          }
        }

        if (this.orniTimer <= 0) {
          this.orniPhase = 'ASCENDING';
          for (const m of this.squadMembers) {
            if (m.alive) {
              m.mesh.visible = true;
              m.invulnTimer = 1.5;
            }
          }
        }
      } else if (this.orniPhase === 'ASCENDING') {
        this.ornithopter.pos.y += 28 * dt;
        this.ornithopter.pos.z -= 18 * dt;
        this.ornithopter.group.position.copy(this.ornithopter.pos);
        if (this.ornithopter.pos.y > groundY + 52) {
          this.orniActive = false;
          this.orniPhase = 'IDLE';
          this.ornithopter.group.visible = false;
        }
      }
    } else {
      this.orniEnergy = Math.min(100, this.orniEnergy + dt * 2.2);
    }

    // 5) Squad Members Update & Auto-Combat
    for (const m of this.squadMembers) {
      if (!m.alive) continue;
      if (m.invulnTimer > 0) m.invulnTimer -= dt;

      const desiredX = this.squadCenter.x + m.offset.x;
      const desiredZ = this.squadCenter.z + m.offset.z;
      m.pos.x += (desiredX - m.pos.x) * Math.min(1, dt * 8);
      m.pos.z += (desiredZ - m.pos.z) * Math.min(1, dt * 8);
      m.pos.y = getDuneHeight(m.pos.x, m.pos.z, this.elapsed);
      m.mesh.position.copy(m.pos);

      if (squadMoving && !this.orniActive) {
        const stride = Math.sin(this.elapsed * 16 + m.idx * 1.4) * 0.65;
        m.leftLeg.rotation.x = stride;
        m.rightLeg.rotation.x = -stride;
        m.pack.rotation.x = -0.06 + Math.abs(Math.sin(this.elapsed * 16 + m.idx * 1.4)) * 0.08;
      } else {
        m.leftLeg.rotation.x = 0;
        m.rightLeg.rotation.x = 0;
        m.pack.rotation.x = Math.sin(this.elapsed * 3) * 0.02;
      }

      if (m.sawBlade) {
        m.sawBlade.rotation.z += dt * 28;
      }

      if (!this.orniActive) {
        let nearestBot: RaiderBot | null = null;
        let nearestDist = m.idx === 2 ? 7.5 : 32;
        for (const b of this.bots) {
          const dBot = b.pos.distanceTo(m.pos);
          if (dBot < nearestDist) {
            nearestDist = dBot;
            nearestBot = b;
          }
        }

        if (nearestBot) {
          m.mesh.lookAt(nearestBot.pos.x, m.pos.y, nearestBot.pos.z);
          m.fireCooldown -= dt;
          if (m.fireCooldown <= 0) {
            if (m.idx < 2) {
              m.fireCooldown = (m.idx === 0 ? 0.34 : 0.42) / fireRateMult;
              _v1.copy(m.pos).add(_v3.set(0, 1.5, 0));
              _v2.copy(nearestBot.pos).add(_v3.set(0, 1.5, 0));
              this.spawnBullet(_v1, _v2, 20, false);
              this.tremor = Math.min(100, this.tremor + 0.6);
            } else {
              m.fireCooldown = 0.26 / fireRateMult;
              nearestBot.hp -= 32;
              this.spawnBurst(
                nearestBot.pos.x,
                nearestBot.pos.y + 1.4,
                nearestBot.pos.z,
                4,
                'fire',
                8,
              );
              this.sfx.playShot(false);
            }
          }
        } else if (this.hasSquadYaw) {
          m.mesh.rotation.y = this.squadYaw;
        }
      }
    }

    // 6) Tremor Accumulation
    if (this.orniActive && this.orniPhase === 'FLYING') {
      this.tremor = Math.max(0, this.tremor - dt * 11);
    } else if (this.thumpers.length > 0) {
      this.tremor = Math.max(10, this.tremor - dt * 4);
    } else if (squadMoving) {
      this.tremor = Math.min(100, this.tremor + dt * 7.8);
    } else {
      this.tremor = Math.max(5, this.tremor - dt * 3.8);
    }

    // 7) Spice Collection & Respawn
    for (let i = this.spiceNodes.length - 1; i >= 0; i--) {
      const sp = this.spiceNodes[i];
      sp.group.position.y = getDuneHeight(sp.x, sp.z, this.elapsed);
      sp.group.rotation.y += dt * 1.4;
      const dist = Math.hypot(sp.x - this.squadCenter.x, sp.z - this.squadCenter.z);
      const pickupR = this.orniActive ? 10.5 : 5.2;
      if (dist < pickupR) {
        this.spice += sp.value;
        this.totalSpiceCollected += sp.value;
        if (!this.orniActive) {
          this.orniEnergy = Math.min(100, this.orniEnergy + 18);
        }
        this.sfx.playSpice();
        this.spawnBurst(sp.x, sp.group.position.y + 1.0, sp.z, 10, 'blue', 9);
        this.scene.remove(sp.group);
        this.spiceNodes.splice(i, 1);
      }
    }

    this.spiceSpawnTimer -= dt;
    if (this.spiceSpawnTimer <= 0 && this.spiceNodes.length < 20) {
      this.spiceSpawnTimer = 2.6;
      const ang = Math.random() * Math.PI * 2;
      const rad = 18 + Math.random() * 82;
      this.spawnSpiceNode(
        THREE.MathUtils.clamp(
          this.squadCenter.x + Math.cos(ang) * rad,
          -GAME_CONSTANTS.ARENA_LIMIT + 6,
          GAME_CONSTANTS.ARENA_LIMIT - 6,
        ),
        THREE.MathUtils.clamp(
          this.squadCenter.z + Math.sin(ang) * rad,
          -GAME_CONSTANTS.ARENA_LIMIT + 6,
          GAME_CONSTANTS.ARENA_LIMIT - 6,
        ),
        10,
      );
    }

    // 8) Sand Raider Bots (can engage survivors or nearby turrets)
    this.botSpawnTimer -= dt;
    if (this.botSpawnTimer <= 0 && this.bots.length < 14) {
      this.botSpawnTimer = Math.max(1.4, 3.6 - this.elapsed * 0.015);
      this.spawnBot();
    }

    for (let i = this.bots.length - 1; i >= 0; i--) {
      const b = this.bots[i];
      if (b.hp <= 0) {
        this.kills += 1;
        this.spice += 4;
        this.totalSpiceCollected += 4;
        if (!this.orniActive) this.orniEnergy = Math.min(100, this.orniEnergy + 6);
        this.spawnBurst(b.pos.x, b.pos.y + 1.4, b.pos.z, 12, 'fire', 12);
        this.scene.remove(b.group);
        this.bots.splice(i, 1);
        continue;
      }

      let targetMember: SquadMember | null = null;
      let minMemberD = Infinity;
      for (const m of this.squadMembers) {
        if (!m.alive) continue;
        const dm = b.pos.distanceTo(m.pos);
        if (dm < minMemberD) {
          minMemberD = dm;
          targetMember = m;
        }
      }

      let nearestTurret: TurretEntity | null = null;
      let minTurretD = Infinity;
      for (const t of this.turrets) {
        if (t.dropOffset > 0) continue;
        const dtDist = Math.hypot(t.x - b.pos.x, t.z - b.pos.z);
        if (dtDist < minTurretD) {
          minTurretD = dtDist;
          nearestTurret = t;
        }
      }

      const attackTurret =
        nearestTurret !== null && (this.orniActive || minTurretD < minMemberD * 0.72);

      if (attackTurret && nearestTurret) {
        const dx = nearestTurret.x - b.pos.x;
        const dz = nearestTurret.z - b.pos.z;
        const len = Math.hypot(dx, dz);
        if (len > 2.6) {
          b.pos.x += (dx / len) * b.speed * dt;
          b.pos.z += (dz / len) * b.speed * dt;
          const botStride = Math.sin(this.elapsed * 11 + i * 1.7) * 0.55;
          b.leftLeg.rotation.x = botStride;
          b.rightLeg.rotation.x = -botStride;
        } else {
          b.leftLeg.rotation.x = 0;
          b.rightLeg.rotation.x = 0;
        }
        b.pos.y = getDuneHeight(b.pos.x, b.pos.z, this.elapsed);
        b.group.lookAt(nearestTurret.x, b.pos.y, nearestTurret.z);

        if (len < 3.1) {
          b.attackCooldown -= dt;
          if (b.attackCooldown <= 0) {
            b.attackCooldown = 1.05;
            nearestTurret.hp -= 18;
            this.spawnBurst(
              nearestTurret.x,
              getDuneHeight(nearestTurret.x, nearestTurret.z, this.elapsed) + 1.8,
              nearestTurret.z,
              4,
              'fire',
              7,
            );
          }
        }
      } else if (targetMember) {
        const dx = targetMember.pos.x - b.pos.x;
        const dz = targetMember.pos.z - b.pos.z;
        const len = Math.hypot(dx, dz);
        if (len > 2.4) {
          b.pos.x += (dx / len) * b.speed * dt;
          b.pos.z += (dz / len) * b.speed * dt;
          const botStride = Math.sin(this.elapsed * 11 + i * 1.7) * 0.55;
          b.leftLeg.rotation.x = botStride;
          b.rightLeg.rotation.x = -botStride;
        } else {
          b.leftLeg.rotation.x = 0;
          b.rightLeg.rotation.x = 0;
        }
        b.pos.y = getDuneHeight(b.pos.x, b.pos.z, this.elapsed);
        b.group.lookAt(targetMember.pos.x, b.pos.y, targetMember.pos.z);

        if (len < 3.0 && !this.orniActive) {
          b.attackCooldown -= dt;
          if (b.attackCooldown <= 0) {
            b.attackCooldown = 1.1;
            this.damageSurvivor(targetMember, 34, '一名倖存者遭沙盜機器人擊倒！');
          }
        }
      }
    }

    // 9) Outpost Turrets (disabled during ION_STORM, 2x MG fire rate during SANDSTORM)
    const turretsDisabled = this.weather === 'ION_STORM';
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      if (t.life <= 0 || t.hp <= 0) {
        this.spawnBurst(t.x, getDuneHeight(t.x, t.z, this.elapsed) + 1.4, t.z, 10, 'fire', 10);
        this.scene.remove(t.group);
        this.turrets.splice(i, 1);
        continue;
      }

      const gY = getDuneHeight(t.x, t.z, this.elapsed);
      if (t.dropOffset > 0) {
        t.dropOffset = Math.max(0, t.dropOffset - 56 * dt);
        t.group.position.set(t.x, gY + t.dropOffset, t.z);
        if (t.dropOffset === 0) {
          this.spawnBurst(t.x, gY + 0.5, t.z, 12, 'sand', 10);
          this.cameraShake = Math.max(this.cameraShake, 0.35);
        }
        continue;
      }
      t.group.position.set(t.x, gY, t.z);

      if (turretsDisabled) {
        t.sparkTimer -= dt;
        if (t.sparkTimer <= 0) {
          t.sparkTimer = 0.55 + Math.random() * 0.45;
          this.spawnBurst(t.x, gY + 2.4, t.z, 3, 'blue', 7);
        }
        continue;
      }

      if (t.type === 'MG') {
        let targetBot: RaiderBot | null = null;
        let minD = 42;
        for (const b of this.bots) {
          const bd = Math.hypot(b.pos.x - t.x, b.pos.z - t.z);
          if (bd < minD) {
            minD = bd;
            targetBot = b;
          }
        }
        t.cooldown -= dt;
        if (targetBot) {
          t.headGroup.lookAt(targetBot.pos.x, gY + 1.65, targetBot.pos.z);
          if (t.cooldown <= 0) {
            const baseInterval = this.weather === 'SANDSTORM' ? 0.14 : 0.28;
            t.cooldown = baseInterval / fireRateMult;
            _v1.set(t.x, gY + 1.85, t.z);
            _v2.copy(targetBot.pos).add(_v3.set(0, 1.5, 0));
            this.spawnBullet(_v1, _v2, 18, true);
          }
        }
      } else {
        if (t.crystal) {
          t.crystal.rotation.y += dt * 3;
          t.crystal.position.y = 5.2 + Math.sin(this.elapsed * 4) * 0.25;
        }
        t.cooldown -= dt;
        if (t.cooldown <= 0) {
          t.cooldown = 2.3 / Math.max(1, 1 + 0.08 * this.upgrades.fireRate);
          this.emitSonicRingParticles(t.x, t.z);
        }
      }
    }

    // 10) Thumper Decoys
    for (let i = this.thumpers.length - 1; i >= 0; i--) {
      const th = this.thumpers[i];
      th.life -= dt;
      th.group.position.y = getDuneHeight(th.x, th.z, this.elapsed);
      th.beatTimer += dt * 5;
      const sc = 1 + (th.beatTimer % 1) * 2.8;
      th.pulseRing.scale.setScalar(sc);
      (th.pulseRing.material as THREE.MeshBasicMaterial).opacity = 1 - (th.beatTimer % 1);
      if (th.life <= 0) {
        this.scene.remove(th.group);
        this.thumpers.splice(i, 1);
      }
    }

    // 11) Projectiles & Laser Beams
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.dir, p.speed * dt);
      let hit = false;
      for (const b of this.bots) {
        _v1.copy(b.pos).add(_v3.set(0, 1.5, 0));
        if (p.mesh.position.distanceTo(_v1) < 2.0) {
          b.hp -= p.damage;
          this.spawnBurst(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, 3, 'fire', 6);
          hit = true;
          break;
        }
      }
      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.laserBeams.length - 1; i >= 0; i--) {
      const lb = this.laserBeams[i];
      lb.life -= dt;
      lb.mat.opacity = Math.max(0, lb.life / 0.14);
      if (lb.life <= 0) {
        this.scene.remove(lb.mesh);
        lb.geo.dispose();
        lb.mat.dispose();
        this.laserBeams.splice(i, 1);
      }
    }

    // 12) Cooldowns, Sandworm, Sonic Waves, Particles
    if (this.thumperCooldown > 0) {
      this.thumperCooldown = Math.max(0, this.thumperCooldown - dt);
    }
    this.updateSandwormAI(dt);
    this.updateSonicWaves(dt);
    this.updateBursts(dt);
  }

  /* =========================================================
   * Reset & Disposal
   * ========================================================= */
  private resetSquad(): void {
    this.squadCenter.set(0, 0, 12);
    this.hasSquadYaw = false;
    const maxHp = 100 + 25 * this.upgrades.maxHealth;
    for (const m of this.squadMembers) {
      m.alive = true;
      m.hp = maxHp;
      m.invulnTimer = 0;
      m.fireCooldown = 0;
      m.pos.copy(this.squadCenter).add(m.offset);
      m.pos.y = getDuneHeight(m.pos.x, m.pos.z, this.elapsed);
      m.mesh.position.copy(m.pos);
      m.mesh.visible = true;
    }
  }

  private clearDynamicEntities(): void {
    for (const sp of this.spiceNodes) this.scene.remove(sp.group);
    this.spiceNodes.length = 0;
    for (const b of this.bots) this.scene.remove(b.group);
    this.bots.length = 0;
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles.length = 0;
    for (const lb of this.laserBeams) {
      this.scene.remove(lb.mesh);
      lb.geo.dispose();
      lb.mat.dispose();
    }
    this.laserBeams.length = 0;
    for (const t of this.turrets) this.scene.remove(t.group);
    this.turrets.length = 0;
    for (const w of this.sonicWaves) {
      this.scene.remove(w.points);
      this.scene.remove(w.ringMesh);
      w.pGeo.dispose();
      w.pMat.dispose();
      w.ringGeo.dispose();
      w.ringMat.dispose();
    }
    this.sonicWaves.length = 0;
    for (const th of this.thumpers) this.scene.remove(th.group);
    this.thumpers.length = 0;
  }

  private resetGame(): void {
    this.clearDynamicEntities();
    this.running = true;
    this.gameOver = false;
    this.elapsed = 0;
    this.spice = 40;
    this.totalSpiceCollected = 0;
    this.kills = 0;
    this.orniEnergy = 100;
    this.orniActive = false;
    this.orniTimer = 0;
    this.orniPhase = 'IDLE';
    this.ornithopter.group.visible = false;
    this.thumperCooldown = 0;
    this.tremor = 15;

    this.weather = 'CLEAR';
    this.weatherSequenceIdx = 0;
    this.nextWeather = this.pickNextWeather();
    this.weatherCountdown = GAME_CONSTANTS.WEATHER_INTERVAL;
    this.weatherActiveTimer = 0;

    this.cameraShake = 0;
    this.damageFlashTimer = 0;
    this.moveTarget = null;
    this.waypointGroup.visible = false;

    this.resetSquad();
    this.resetWormPath();
    this.populateInitialSpice();

    const groundY = getDuneHeight(this.squadCenter.x, this.squadCenter.z, this.elapsed);
    this.prevTargetAnchor.set(this.squadCenter.x, groundY + 2, this.squadCenter.z);
    this.controls.target.copy(this.prevTargetAnchor);
    this.camera.position.set(this.squadCenter.x, groundY + 32, this.squadCenter.z + 40);
    this.controls.update();

    this.emitHudSnapshot();
  }

  private emitHudSnapshot(): void {
    const maxHp = 100 + 25 * this.upgrades.maxHealth;
    this.callbacks.onHudUpdate({
      running: this.running,
      gameOver: this.gameOver,
      elapsed: this.elapsed,
      spice: this.spice,
      totalSpiceCollected: this.totalSpiceCollected,
      kills: this.kills,
      orniEnergy: this.orniEnergy,
      orniActive: this.orniActive,
      orniTimer: this.orniTimer,
      thumperCooldown: this.thumperCooldown,
      tremor: this.tremor,
      weather: this.weather,
      nextWeather: this.nextWeather,
      weatherCountdown: this.weatherCountdown,
      weatherActiveTimer: this.weatherActiveTimer,
      turretsDisabled: this.weather === 'ION_STORM',
      activeTurretsCount: this.turrets.length,
      wormMode: this.worm.mode,
      wormSlowTimer: this.worm.slowTimer,
      hasDecoy: this.thumpers.length > 0,
      squad: this.squadMembers.map((m) => ({
        idx: m.idx,
        label: m.label,
        alive: m.alive,
        hp: Math.ceil(m.hp),
        maxHp,
      })),
      audioEnabled: this.sfx.enabled,
      damageFlashActive: this.damageFlashTimer > 0,
      contextLost: this.contextLost,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);

    this.clearDynamicEntities();
    this.controls.dispose();
    this.sandTexture.dispose();
    this.contactShadowTex.dispose();
    this.contactShadowMat.dispose();
    this.terrainGeo.dispose();
    (this.terrainMesh.material as THREE.Material).dispose();
    this.perimeterRocks.geometry.dispose();
    (this.perimeterRocks.material as THREE.Material).dispose();
    this.dustGeo.dispose();
    this.dustMaterial.dispose();
    this.burstGeo.dispose();
    this.burstMatSand.dispose();
    this.burstMatBlue.dispose();
    this.burstMatFire.dispose();
    this.spiceCrystalGeo.dispose();
    this.spiceCrystalMat.dispose();
    this.spiceRingGeo.dispose();
    this.spiceRingMat.dispose();
    disposeEntityAssetBundle(this.entityAssets);
    this.bulletGeo.dispose();
    this.bulletMatPlayer.dispose();
    this.bulletMatTurret.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    this.sfx.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
