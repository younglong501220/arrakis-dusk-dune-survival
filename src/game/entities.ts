import * as THREE from 'three';
import { GAME_CONSTANTS, WormMode } from './types';
import { getDuneHeight } from './terrain';

export interface WormEntity {
  group: THREE.Group;
  segments: THREE.Group[];
  teeth: THREE.Mesh[];
  pathHistory: THREE.Vector3[];
  headPos: THREE.Vector3;
  heading: number;
  mode: WormMode;
  modeTimer: number;
  breachProgress: number;
  breachStart: THREE.Vector3;
  breachEnd: THREE.Vector3;
  breachPeak: number;
  breachHitApplied: boolean;
  slowTimer: number;
  trailTimer: number;
  warningRing: THREE.Mesh;
  slowAura: THREE.Mesh;
}

export interface SquadMember {
  idx: number;
  label: string;
  mesh: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  pack: THREE.Group;
  sawBlade: THREE.Mesh | null;
  offset: THREE.Vector3;
  pos: THREE.Vector3;
  alive: boolean;
  hp: number;
  fireCooldown: number;
  invulnTimer: number;
}

export interface OrnithopterEntity {
  group: THREE.Group;
  wings: Array<{ pivot: THREE.Group; side: number; phase: number }>;
  pos: THREE.Vector3;
  laserTimer: number;
}

export interface SpiceNode {
  group: THREE.Group;
  x: number;
  z: number;
  value: number;
  phase: number;
}

export interface RaiderBot {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  pos: THREE.Vector3;
  hp: number;
  speed: number;
  attackCooldown: number;
}

export interface Projectile {
  mesh: THREE.Mesh;
  dir: THREE.Vector3;
  speed: number;
  damage: number;
  life: number;
}

export interface LaserBeam {
  mesh: THREE.Mesh;
  geo: THREE.CylinderGeometry;
  mat: THREE.MeshBasicMaterial;
  life: number;
}

export interface TurretEntity {
  type: 'MG' | 'SONIC';
  group: THREE.Group;
  headGroup: THREE.Group;
  crystal: THREE.Mesh | null;
  x: number;
  z: number;
  dropOffset: number;
  cooldown: number;
  life: number;
  hp: number;
  maxHp: number;
  sparkTimer: number;
}

export interface SonicWave {
  x: number;
  z: number;
  radius: number;
  maxRadius: number;
  speed: number;
  points: THREE.Points;
  pGeo: THREE.BufferGeometry;
  pMat: THREE.PointsMaterial;
  particleCount: number;
  ringMesh: THREE.Mesh;
  ringGeo: THREE.RingGeometry;
  ringMat: THREE.MeshBasicMaterial;
  hitWorm: boolean;
}

export interface ThumperEntity {
  group: THREE.Group;
  pulseRing: THREE.Mesh;
  x: number;
  z: number;
  life: number;
  beatTimer: number;
}

export interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  gravity: number;
}

export function createSandworm(scene: THREE.Scene): WormEntity {
  const group = new THREE.Group();
  const segments: THREE.Group[] = [];
  const teeth: THREE.Mesh[] = [];

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x4b2f1c,
    roughness: 0.88,
    metalness: 0.08,
  });
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0x7a502c,
    roughness: 0.58,
    metalness: 0.34,
  });
  const mawMat = new THREE.MeshBasicMaterial({ color: 0x160603 });
  const throatGlowMat = new THREE.MeshBasicMaterial({ color: 0xa82e0c });
  const toothMat = new THREE.MeshStandardMaterial({
    color: 0xf4e4c4,
    roughness: 0.25,
    metalness: 0.12,
    emissive: 0x2a1204,
  });

  let slowAura!: THREE.Mesh;

  for (let i = 0; i < GAME_CONSTANTS.WORM_SEGMENTS; i++) {
    const segGroup = new THREE.Group();
    const t = i / (GAME_CONSTANTS.WORM_SEGMENTS - 1);
    const radius = 4.5 * (1 - t * 0.68);
    const length = 3.9 * (1 - t * 0.32);

    const cylGeo = new THREE.CylinderGeometry(radius * 0.92, radius, length, 16);
    cylGeo.rotateX(Math.PI / 2);
    const cylMesh = new THREE.Mesh(cylGeo, skinMat);
    cylMesh.castShadow = true;
    segGroup.add(cylMesh);

    const torusGeo = new THREE.TorusGeometry(radius * 0.98, radius * 0.2, 10, 20);
    const torusMesh = new THREE.Mesh(torusGeo, ridgeMat);
    torusMesh.position.z = length * 0.28;
    torusMesh.castShadow = true;
    segGroup.add(torusMesh);

    if (i === 0) {
      const rimTorus = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.95, 0.75, 12, 24),
        ridgeMat,
      );
      rimTorus.position.z = length * 0.5;
      segGroup.add(rimTorus);

      const mawMesh = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.88, 20), mawMat);
      mawMesh.position.z = length * 0.51;
      segGroup.add(mawMesh);

      const throatMesh = new THREE.Mesh(
        new THREE.CircleGeometry(radius * 0.42, 16),
        throatGlowMat,
      );
      throatMesh.position.z = length * 0.52;
      segGroup.add(throatMesh);

      const teethCount = 18;
      const toothGeo = new THREE.ConeGeometry(0.46, 2.35, 4);
      toothGeo.translate(0, 1.15, 0);
      for (let k = 0; k < teethCount; k++) {
        const angle = (k / teethCount) * Math.PI * 2;
        const toothPivot = new THREE.Group();
        toothPivot.position.set(
          Math.cos(angle) * radius * 0.84,
          Math.sin(angle) * radius * 0.84,
          length * 0.48,
        );
        toothPivot.rotation.z = angle + Math.PI / 2;
        const tooth = new THREE.Mesh(toothGeo, toothMat);
        tooth.rotation.x = 0.52;
        toothPivot.add(tooth);
        segGroup.add(toothPivot);
        teeth.push(tooth);
      }

      slowAura = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 1.25, 0.22, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0x2ee6ff, transparent: true, opacity: 0.85 }),
      );
      slowAura.visible = false;
      segGroup.add(slowAura);
    }

    segments.push(segGroup);
    group.add(segGroup);
  }

  const warnGeo = new THREE.RingGeometry(3.2, 5.2, 32);
  warnGeo.rotateX(-Math.PI / 2);
  const warnMat = new THREE.MeshBasicMaterial({
    color: 0xff2a00,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
  });
  const warningRing = new THREE.Mesh(warnGeo, warnMat);
  warningRing.visible = false;
  scene.add(warningRing);
  scene.add(group);

  return {
    group,
    segments,
    teeth,
    pathHistory: [],
    headPos: new THREE.Vector3(0, -8, -58),
    heading: 0,
    mode: 'SUBMERGED',
    modeTimer: 0,
    breachProgress: 0,
    breachStart: new THREE.Vector3(),
    breachEnd: new THREE.Vector3(),
    breachPeak: 24,
    breachHitApplied: false,
    slowTimer: 0,
    trailTimer: 0,
    warningRing,
    slowAura,
  };
}

export interface EntityAssetBundle {
  camoTexture: THREE.CanvasTexture;
  camoMat: THREE.MeshStandardMaterial;
  vestTanMat: THREE.MeshStandardMaterial;
  vestOliveMat: THREE.MeshStandardMaterial;
  bootMat: THREE.MeshStandardMaterial;
  gloveMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  helmetTanMat: THREE.MeshStandardMaterial;
  helmetOliveMat: THREE.MeshStandardMaterial;
  gunMetalMat: THREE.MeshStandardMaterial;
  gunDarkMat: THREE.MeshStandardMaterial;
  opticLensMat: THREE.MeshStandardMaterial;
  goggleDarkMat: THREE.MeshStandardMaterial;
  goggleAmberMat: THREE.MeshStandardMaterial;
  nvgGlowMat: THREE.MeshBasicMaterial;
  hazardMat: THREE.MeshStandardMaterial;
  steelBladeMat: THREE.MeshStandardMaterial;
  botChassisMat: THREE.MeshStandardMaterial;
  botArmorMat: THREE.MeshStandardMaterial;
  botPistonMat: THREE.MeshStandardMaterial;
  botCoreMat: THREE.MeshBasicMaterial;
  botEyeMat: THREE.MeshBasicMaterial;
  shadowPlaneGeo: THREE.PlaneGeometry;
  botGeos: {
    hipJoint: THREE.CylinderGeometry;
    upperStrut: THREE.BoxGeometry;
    kneeGuard: THREE.BoxGeometry;
    lowerStrut: THREE.BoxGeometry;
    clawFoot: THREE.BoxGeometry;
    pelvis: THREE.BoxGeometry;
    torso: THREE.BoxGeometry;
    chestPlate: THREE.BoxGeometry;
    coreHousing: THREE.CylinderGeometry;
    coreGlow: THREE.CircleGeometry;
    vent: THREE.CylinderGeometry;
    pauldron: THREE.BoxGeometry;
    head: THREE.BoxGeometry;
    brow: THREE.BoxGeometry;
    eyeVisor: THREE.BoxGeometry;
    antenna: THREE.CylinderGeometry;
    upperArm: THREE.BoxGeometry;
    clawBase: THREE.BoxGeometry;
    pincer: THREE.BoxGeometry;
    cannonPod: THREE.BoxGeometry;
    barrel: THREE.CylinderGeometry;
    muzzleCore: THREE.BoxGeometry;
  };
}

function createDesertCamoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base US Army OCP / Scorpion W2 arid tan
  ctx.fillStyle = '#b8a27c';
  ctx.fillRect(0, 0, size, size);

  const colors = ['#8c7352', '#6b6a48', '#4f4431', '#cdb892', '#7c7e5a'];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const x = rand() * size;
    const y = rand() * size;
    const w = 10 + rand() * 26;
    const h = 5 + rand() * 14;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine fabric weave micro-contrast
  ctx.fillStyle = 'rgba(30, 24, 16, 0.08)';
  for (let y = 0; y < size; y += 4) {
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createEntityAssetBundle(maxAnisotropy = 4): EntityAssetBundle {
  const camoTexture = createDesertCamoTexture(maxAnisotropy);
  return {
    camoTexture,
    camoMat: new THREE.MeshStandardMaterial({
      map: camoTexture,
      roughness: 0.88,
      metalness: 0.03,
    }),
    vestTanMat: new THREE.MeshStandardMaterial({
      color: 0x8e7958,
      roughness: 0.78,
      metalness: 0.06,
    }),
    vestOliveMat: new THREE.MeshStandardMaterial({
      color: 0x565c42,
      roughness: 0.76,
      metalness: 0.08,
    }),
    bootMat: new THREE.MeshStandardMaterial({
      color: 0x6e553b,
      roughness: 0.86,
      metalness: 0.04,
    }),
    gloveMat: new THREE.MeshStandardMaterial({
      color: 0x2a2723,
      roughness: 0.72,
      metalness: 0.1,
    }),
    skinMat: new THREE.MeshStandardMaterial({
      color: 0xd29f77,
      roughness: 0.72,
      metalness: 0.0,
    }),
    helmetTanMat: new THREE.MeshStandardMaterial({
      color: 0x9b8665,
      roughness: 0.56,
      metalness: 0.14,
    }),
    helmetOliveMat: new THREE.MeshStandardMaterial({
      color: 0x525941,
      roughness: 0.54,
      metalness: 0.16,
    }),
    gunMetalMat: new THREE.MeshStandardMaterial({
      color: 0x262a30,
      roughness: 0.28,
      metalness: 0.84,
    }),
    gunDarkMat: new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.36,
      metalness: 0.72,
    }),
    opticLensMat: new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x0d4f28,
      roughness: 0.15,
      metalness: 0.65,
    }),
    goggleDarkMat: new THREE.MeshStandardMaterial({
      color: 0x141a22,
      roughness: 0.14,
      metalness: 0.78,
    }),
    goggleAmberMat: new THREE.MeshStandardMaterial({
      color: 0xff8c24,
      emissive: 0x552200,
      roughness: 0.2,
      metalness: 0.55,
    }),
    nvgGlowMat: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    hazardMat: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.48,
      metalness: 0.25,
    }),
    steelBladeMat: new THREE.MeshStandardMaterial({
      color: 0xd5dce4,
      roughness: 0.2,
      metalness: 0.9,
    }),
    botChassisMat: new THREE.MeshStandardMaterial({
      color: 0x30343a,
      roughness: 0.32,
      metalness: 0.84,
    }),
    botArmorMat: new THREE.MeshStandardMaterial({
      color: 0x8b3a1c,
      roughness: 0.52,
      metalness: 0.56,
    }),
    botPistonMat: new THREE.MeshStandardMaterial({
      color: 0x9aa3ad,
      roughness: 0.24,
      metalness: 0.88,
    }),
    botCoreMat: new THREE.MeshBasicMaterial({ color: 0xff3b0f }),
    botEyeMat: new THREE.MeshBasicMaterial({ color: 0xff1e00 }),
    shadowPlaneGeo: new THREE.PlaneGeometry(2.4, 2.4),
    botGeos: {
      hipJoint: new THREE.CylinderGeometry(0.18, 0.18, 0.24, 8),
      upperStrut: new THREE.BoxGeometry(0.28, 0.54, 0.34),
      kneeGuard: new THREE.BoxGeometry(0.34, 0.26, 0.38),
      lowerStrut: new THREE.BoxGeometry(0.24, 0.52, 0.28),
      clawFoot: new THREE.BoxGeometry(0.4, 0.16, 0.62),
      pelvis: new THREE.BoxGeometry(1.05, 0.34, 0.72),
      torso: new THREE.BoxGeometry(1.42, 1.12, 1.04),
      chestPlate: new THREE.BoxGeometry(1.18, 0.74, 0.24),
      coreHousing: new THREE.CylinderGeometry(0.26, 0.3, 0.2, 8),
      coreGlow: new THREE.CircleGeometry(0.19, 10),
      vent: new THREE.CylinderGeometry(0.14, 0.18, 0.62, 8),
      pauldron: new THREE.BoxGeometry(0.52, 0.44, 0.76),
      head: new THREE.BoxGeometry(0.86, 0.56, 0.82),
      brow: new THREE.BoxGeometry(0.92, 0.14, 0.88),
      eyeVisor: new THREE.BoxGeometry(0.68, 0.16, 0.14),
      antenna: new THREE.CylinderGeometry(0.025, 0.035, 0.55, 6),
      upperArm: new THREE.BoxGeometry(0.32, 0.56, 0.34),
      clawBase: new THREE.BoxGeometry(0.36, 0.34, 0.56),
      pincer: new THREE.BoxGeometry(0.08, 0.14, 0.48),
      cannonPod: new THREE.BoxGeometry(0.38, 0.34, 0.78),
      barrel: new THREE.CylinderGeometry(0.065, 0.065, 0.75, 8),
      muzzleCore: new THREE.BoxGeometry(0.24, 0.1, 0.1),
    },
  };
}

export function disposeEntityAssetBundle(bundle: EntityAssetBundle): void {
  bundle.camoTexture.dispose();
  bundle.camoMat.dispose();
  bundle.vestTanMat.dispose();
  bundle.vestOliveMat.dispose();
  bundle.bootMat.dispose();
  bundle.gloveMat.dispose();
  bundle.skinMat.dispose();
  bundle.helmetTanMat.dispose();
  bundle.helmetOliveMat.dispose();
  bundle.gunMetalMat.dispose();
  bundle.gunDarkMat.dispose();
  bundle.opticLensMat.dispose();
  bundle.goggleDarkMat.dispose();
  bundle.goggleAmberMat.dispose();
  bundle.nvgGlowMat.dispose();
  bundle.hazardMat.dispose();
  bundle.steelBladeMat.dispose();
  bundle.botChassisMat.dispose();
  bundle.botArmorMat.dispose();
  bundle.botPistonMat.dispose();
  bundle.botCoreMat.dispose();
  bundle.botEyeMat.dispose();
  bundle.shadowPlaneGeo.dispose();
  Object.values(bundle.botGeos).forEach((geo) => geo.dispose());
}

export function createPixelSurvivor(
  roleIdx: number,
  scene: THREE.Scene,
  contactShadowMat: THREE.MeshBasicMaterial,
  assets: EntityAssetBundle,
): SquadMember {
  const labels = ['步槍隊長', '突擊兵', '電鋸先鋒'];
  const root = new THREE.Group();

  const vestMat = roleIdx === 1 ? assets.vestOliveMat : assets.vestTanMat;
  const helmetMat = roleIdx === 1 ? assets.helmetOliveMat : assets.helmetTanMat;

  const shadowPlane = new THREE.Mesh(assets.shadowPlaneGeo, contactShadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  // Articulated US Army Legs (OCP trousers + knee pads + desert combat boots)
  const buildSoldierLeg = (xPos: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xPos, 0.94, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.38), assets.camoMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;

    const cargoPocket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.24), vestMat);
    cargoPocket.position.set(xPos < 0 ? -0.18 : 0.18, -0.22, 0.02);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.34), assets.camoMat);
    shin.position.y = -0.56;
    shin.castShadow = true;

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), assets.gloveMat);
    kneePad.position.set(0, -0.44, 0.18);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.48), assets.bootMat);
    boot.position.set(0, -0.82, 0.07);
    boot.castShadow = true;

    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.5), assets.gloveMat);
    bootSole.position.set(0, -0.91, 0.07);

    legPivot.add(thigh, cargoPocket, shin, kneePad, boot, bootSole);
    return legPivot;
  };

  const leftLeg = buildSoldierLeg(-0.24);
  const rightLeg = buildSoldierLeg(0.24);
  root.add(leftLeg, rightLeg);

  // Pelvis & Tactical Duty Belt
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.5), assets.camoMat);
  pelvis.position.y = 1.02;
  const dutyBelt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.56), assets.gloveMat);
  dutyBelt.position.y = 1.1;
  const holster = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.22), vestMat);
  holster.position.set(-0.48, 0.96, 0.04);
  root.add(pelvis, dutyBelt, holster);

  // Torso (OCP combat shirt + Plate Carrier Vest + MOLLE pouches)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.96, 0.52), assets.camoMat);
  torso.position.y = 1.56;
  torso.castShadow = true;
  root.add(torso);

  const plateCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.72, 0.62), vestMat);
  plateCarrier.position.y = 1.58;
  plateCarrier.castShadow = true;
  root.add(plateCarrier);

  // Shoulder straps & chest MOLLE magazine pouches
  for (const sx of [-0.32, 0.32]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.62), vestMat);
    strap.position.set(sx, 2.0, 0);
    root.add(strap);
  }
  for (const px of [-0.26, 0, 0.26]) {
    const magPouch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.14), vestMat);
    magPouch.position.set(px, 1.44, 0.34);
    root.add(magPouch);
  }

  // US Flag / Unit Shoulder Patch on upper sleeve
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.18, 10), assets.camoMat);
  collar.position.y = 2.08;
  root.add(collar);

  // Tactical Assault Backpack (animated pack bounce)
  const pack = new THREE.Group();
  pack.position.set(0, 1.58, -0.36);

  const mainPack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.82, 0.34), vestMat);
  mainPack.position.set(0, 0, -0.14);
  mainPack.castShadow = true;
  pack.add(mainPack);

  const lowerPack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.28, 0.24), assets.camoMat);
  lowerPack.position.set(0, -0.26, -0.34);
  pack.add(lowerPack);

  if (roleIdx === 0) {
    // Squad Leader PRC-152 Radio + Whip Antenna
    const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.18), assets.gunDarkMat);
    radioBox.position.set(-0.26, 0.28, -0.26);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.15, 6), assets.gunDarkMat);
    antenna.position.set(-0.26, 0.92, -0.26);
    antenna.rotation.x = -0.14;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), assets.nvgGlowMat);
    led.position.set(-0.26, 0.44, -0.18);
    pack.add(radioBox, antenna, led);
  } else if (roleIdx === 1) {
    // Assaulter SAW Ammo Drum / Hydration Pack
    const ammoDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.56, 10), assets.vestOliveMat);
    ammoDrum.rotation.z = Math.PI / 2;
    ammoDrum.position.set(0, 0.46, -0.16);
    pack.add(ammoDrum);
  } else {
    // Breacher Fuel Canister + Hazard Stripe
    const fuelCell = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 10), assets.hazardMat);
    fuelCell.position.set(0.22, 0.15, -0.3);
    pack.add(fuelCell);
  }
  root.add(pack);

  // Head + US Army FAST / ACH Ballistic Helmet + NVG / Ballistic Goggles
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.38, 0);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.6, 0.58), assets.skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const gaiter = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.22, 0.61), vestMat);
  gaiter.position.y = -0.2;
  headGroup.add(gaiter);

  // FAST Tactical Helmet Dome + Rim + Side Rails
  const helmetShell = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.4, 0.74), helmetMat);
  helmetShell.position.set(0, 0.24, -0.02);
  helmetShell.castShadow = true;
  headGroup.add(helmetShell);

  const helmetTop = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.66), assets.camoMat);
  helmetTop.position.set(0, 0.46, -0.02);
  headGroup.add(helmetTop);

  for (const rx of [-0.37, 0.37]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.44), assets.gunDarkMat);
    rail.position.set(rx, 0.18, 0);
    const earComms = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.22), assets.gloveMat);
    earComms.position.set(rx * 0.96, 0.0, -0.04);
    headGroup.add(rail, earComms);
  }

  // Helmet Shroud & Role-Specific Eye Protection / NVGs
  const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.1), assets.gunDarkMat);
  nvgMount.position.set(0, 0.28, 0.38);
  headGroup.add(nvgMount);

  if (roleIdx === 0) {
    // Dual-Tube Night Vision Goggles + Tactical Eyewear
    const nvgBridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.18), assets.gunDarkMat);
    nvgBridge.position.set(0, 0.26, 0.48);
    for (const tx of [-0.14, 0.14]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 10), assets.gunMetalMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(tx, 0.22, 0.54);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.052, 10), assets.nvgGlowMat);
      lens.position.set(tx, 0.22, 0.665);
      headGroup.add(tube, lens);
    }
    const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.1), assets.goggleDarkMat);
    glasses.position.set(0, 0.04, 0.3);
    headGroup.add(nvgBridge, glasses);
  } else if (roleIdx === 1) {
    // Tactical Ballistic Goggles
    const goggleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.14), assets.gloveMat);
    goggleFrame.position.set(0, 0.06, 0.31);
    const goggleLens = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.06), assets.goggleDarkMat);
    goggleLens.position.set(0, 0.06, 0.37);
    headGroup.add(goggleFrame, goggleLens);
  } else {
    // Heavy Amber Ballistic Face Shield for Breacher
    const shieldVisor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.28, 0.16), assets.goggleAmberMat);
    shieldVisor.position.set(0, 0.04, 0.34);
    const breathMask = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.16), assets.gunDarkMat);
    breathMask.position.set(0, -0.16, 0.31);
    headGroup.add(shieldVisor, breathMask);
  }
  root.add(headGroup);

  // Arms in Combat Shooting Stance
  const rightArm = new THREE.Group();
  rightArm.position.set(0.54, 1.88, 0.02);
  const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.28), assets.camoMat);
  rUpper.position.set(0.04, -0.18, 0.08);
  rUpper.rotation.x = -0.65;
  const rForearm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.44), assets.camoMat);
  rForearm.position.set(0.02, -0.36, 0.34);
  const rGlove = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), assets.gloveMat);
  rGlove.position.set(0, -0.36, 0.56);
  rightArm.add(rUpper, rForearm, rGlove);
  root.add(rightArm);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.54, 1.88, 0.02);
  const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.28), assets.camoMat);
  lUpper.position.set(-0.02, -0.18, 0.14);
  lUpper.rotation.x = -0.75;
  lUpper.rotation.z = -0.3;
  const lForearm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.54), assets.camoMat);
  lForearm.position.set(0.32, -0.36, 0.46);
  lForearm.rotation.y = 0.62;
  const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), assets.gloveMat);
  lGlove.position.set(0.58, -0.36, 0.72);
  leftArm.add(lUpper, lForearm, lGlove);
  root.add(leftArm);

  // Role-Specific US Military Weapons
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.46, 1.48, 0.56);
  let sawBlade: THREE.Mesh | null = null;

  if (roleIdx === 0) {
    // M4A1 Tactical Carbine with ACOG Optic, Foregrip & Suppressor
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.42), assets.vestTanMat);
    stock.position.set(0, -0.02, -0.36);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.62), assets.gunMetalMat);
    receiver.position.set(0, 0.02, 0.08);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.19, 0.52), assets.vestTanMat);
    handguard.position.set(0, 0.04, 0.58);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.68, 8), assets.gunDarkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 1.02);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 10), assets.gunDarkMat);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.05, 1.32);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.18), assets.gunDarkMat);
    mag.position.set(0, -0.2, 0.2);
    mag.rotation.x = 0.22;
    const acog = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.26, 8), assets.gunDarkMat);
    acog.rotation.x = Math.PI / 2;
    acog.position.set(0, 0.2, 0.12);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.055, 8), assets.opticLensMat);
    lens.position.set(0, 0.2, 0.255);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.12), assets.gloveMat);
    grip.position.set(0, -0.14, 0.58);
    weaponGroup.add(stock, receiver, handguard, barrel, suppressor, mag, acog, lens, grip);
  } else if (roleIdx === 1) {
    // M249 SAW Heavy Squad Automatic Rifle with Box Magazine & Bipod
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.4), assets.gunDarkMat);
    stock.position.set(0, -0.02, -0.34);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.78), assets.gunMetalMat);
    receiver.position.set(0, 0.03, 0.18);
    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.34), assets.vestOliveMat);
    ammoBox.position.set(-0.04, -0.22, 0.24);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.56), assets.gunDarkMat);
    shroud.position.set(0, 0.06, 0.76);
    const heavyBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.85, 8), assets.gunMetalMat);
    heavyBarrel.rotation.x = Math.PI / 2;
    heavyBarrel.position.set(0, 0.06, 1.18);
    const holoSight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.18), assets.gunDarkMat);
    holoSight.position.set(0, 0.22, 0.18);
    const bipodL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.06), assets.gunMetalMat);
    bipodL.position.set(-0.1, -0.1, 0.92);
    bipodL.rotation.z = 0.25;
    const bipodR = bipodL.clone();
    bipodR.position.x = 0.1;
    bipodR.rotation.z = -0.25;
    weaponGroup.add(stock, receiver, ammoBox, shroud, heavyBarrel, holoSight, bipodL, bipodR);
  } else {
    // Tactical Breacher Chainsaw (Motor Housing + Tubular Handle + Guide Bar + Saw Chain)
    const motorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.64), assets.vestOliveMat);
    motorHousing.position.set(0, 0.02, 0.1);
    const hazardCap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.34), assets.hazardMat);
    hazardCap.position.set(0, 0.18, 0.12);
    const topHandle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.28), assets.gunDarkMat);
    topHandle.position.set(0, 0.28, 0.34);
    const guideBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.38), assets.gunDarkMat);
    guideBar.position.set(0, 0.0, 1.02);
    sawBlade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 1.44), assets.steelBladeMat);
    sawBlade.position.set(0, 0.0, 1.04);
    weaponGroup.add(motorHousing, hazardCap, topHandle, guideBar, sawBlade);
  }
  root.add(weaponGroup);

  scene.add(root);
  return {
    idx: roleIdx,
    label: labels[roleIdx],
    mesh: root,
    leftLeg,
    rightLeg,
    pack,
    sawBlade,
    offset: new THREE.Vector3(
      roleIdx === 0 ? 0 : roleIdx === 1 ? -2.3 : 2.3,
      0,
      roleIdx === 0 ? -1.4 : 1.5,
    ),
    pos: new THREE.Vector3(),
    alive: true,
    hp: 100,
    fireCooldown: 0,
    invulnTimer: 0,
  };
}

export function createRaiderBot(
  scene: THREE.Scene,
  contactShadowMat: THREE.MeshBasicMaterial,
  assets: EntityAssetBundle,
  x: number,
  y: number,
  z: number,
  hp: number,
): RaiderBot {
  const g = new THREE.Group();

  const shadow = new THREE.Mesh(assets.shadowPlaneGeo, contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  g.add(shadow);

  const bg = assets.botGeos;

  // Articulated Mech Legs
  const buildBotLeg = (xPos: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xPos, 1.08, 0);

    const hipJoint = new THREE.Mesh(bg.hipJoint, assets.botPistonMat);
    hipJoint.rotation.z = Math.PI / 2;

    const upperStrut = new THREE.Mesh(bg.upperStrut, assets.botChassisMat);
    upperStrut.position.set(0, -0.26, -0.05);
    upperStrut.rotation.x = 0.18;
    upperStrut.castShadow = true;

    const kneeGuard = new THREE.Mesh(bg.kneeGuard, assets.botArmorMat);
    kneeGuard.position.set(0, -0.52, 0.1);

    const lowerStrut = new THREE.Mesh(bg.lowerStrut, assets.botPistonMat);
    lowerStrut.position.set(0, -0.78, -0.02);
    lowerStrut.rotation.x = -0.14;

    const clawFoot = new THREE.Mesh(bg.clawFoot, assets.botChassisMat);
    clawFoot.position.set(0, -1.0, 0.08);
    clawFoot.castShadow = true;

    legPivot.add(hipJoint, upperStrut, kneeGuard, lowerStrut, clawFoot);
    return legPivot;
  };

  const leftLeg = buildBotLeg(-0.46);
  const rightLeg = buildBotLeg(0.46);
  g.add(leftLeg, rightLeg);

  // Mech Pelvis & Spine
  const pelvis = new THREE.Mesh(bg.pelvis, assets.botChassisMat);
  pelvis.position.y = 1.12;
  g.add(pelvis);

  // Armored Mech Chassis + Glowing Crimson Core
  const torso = new THREE.Mesh(bg.torso, assets.botArmorMat);
  torso.position.y = 1.82;
  torso.castShadow = true;
  g.add(torso);

  const chestPlate = new THREE.Mesh(bg.chestPlate, assets.botChassisMat);
  chestPlate.position.set(0, 1.86, 0.52);
  g.add(chestPlate);

  const coreHousing = new THREE.Mesh(bg.coreHousing, assets.botPistonMat);
  coreHousing.rotation.x = Math.PI / 2;
  coreHousing.position.set(0, 1.86, 0.6);
  const coreGlow = new THREE.Mesh(bg.coreGlow, assets.botCoreMat);
  coreGlow.position.set(0, 1.86, 0.71);
  g.add(coreHousing, coreGlow);

  // Back Power Exhaust Vents
  for (const vx of [-0.36, 0.36]) {
    const vent = new THREE.Mesh(bg.vent, assets.botPistonMat);
    vent.position.set(vx, 2.08, -0.58);
    vent.rotation.x = -0.22;
    g.add(vent);
  }

  // Heavy Angled Shoulder Pauldrons
  for (const sx of [-0.88, 0.88]) {
    const pauldron = new THREE.Mesh(bg.pauldron, assets.botArmorMat);
    pauldron.position.set(sx, 2.26, 0);
    pauldron.rotation.z = sx < 0 ? 0.25 : -0.25;
    pauldron.castShadow = true;
    g.add(pauldron);
  }

  // Robotic Sensor Head + Glowing Cyclops Scanner + Antennae
  const head = new THREE.Mesh(bg.head, assets.botChassisMat);
  head.position.set(0, 2.68, 0.06);
  head.castShadow = true;
  const brow = new THREE.Mesh(bg.brow, assets.botArmorMat);
  brow.position.set(0, 2.92, 0.08);
  const eyeVisor = new THREE.Mesh(bg.eyeVisor, assets.botEyeMat);
  eyeVisor.position.set(0, 2.68, 0.46);
  const antL = new THREE.Mesh(bg.antenna, assets.botPistonMat);
  antL.position.set(-0.34, 3.2, -0.18);
  const antR = antL.clone();
  antR.position.x = 0.34;
  antR.scale.y = 0.72;
  g.add(head, brow, eyeVisor, antL, antR);

  // Left Arm: Hydraulic Pincer Claw
  const armL = new THREE.Group();
  armL.position.set(-0.94, 1.88, 0.15);
  const upperArmL = new THREE.Mesh(bg.upperArm, assets.botChassisMat);
  upperArmL.position.set(0, -0.22, 0.12);
  upperArmL.rotation.x = -0.45;
  const clawBase = new THREE.Mesh(bg.clawBase, assets.botArmorMat);
  clawBase.position.set(0, -0.42, 0.52);
  const pincerA = new THREE.Mesh(bg.pincer, assets.botPistonMat);
  pincerA.position.set(-0.12, -0.42, 0.92);
  const pincerB = pincerA.clone();
  pincerB.position.x = 0.12;
  armL.add(upperArmL, clawBase, pincerA, pincerB);
  g.add(armL);

  // Right Arm: Twin-Barrel Blaster Cannon
  const armR = new THREE.Group();
  armR.position.set(0.94, 1.88, 0.15);
  const upperArmR = new THREE.Mesh(bg.upperArm, assets.botChassisMat);
  upperArmR.position.set(0, -0.2, 0.12);
  upperArmR.rotation.x = -0.5;
  const cannonPod = new THREE.Mesh(bg.cannonPod, assets.botChassisMat);
  cannonPod.position.set(0, -0.36, 0.56);
  const barrel1 = new THREE.Mesh(bg.barrel, assets.botPistonMat);
  barrel1.rotation.x = Math.PI / 2;
  barrel1.position.set(-0.09, -0.36, 1.12);
  const barrel2 = barrel1.clone();
  barrel2.position.x = 0.09;
  const muzzleCore = new THREE.Mesh(bg.muzzleCore, assets.botCoreMat);
  muzzleCore.position.set(0, -0.36, 0.98);
  armR.add(upperArmR, cannonPod, barrel1, barrel2, muzzleCore);
  g.add(armR);

  g.position.set(x, y, z);
  scene.add(g);

  return {
    group: g,
    leftLeg,
    rightLeg,
    pos: g.position,
    hp,
    speed: 7.5 + Math.random() * 2.5,
    attackCooldown: 0,
  };
}

export function createOrnithopter(scene: THREE.Scene): OrnithopterEntity {
  const group = new THREE.Group();
  const wings: Array<{ pivot: THREE.Group; side: number; phase: number }> = [];

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x5c5346,
    metalness: 0.68,
    roughness: 0.34,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xc97b2e,
    metalness: 0.42,
    roughness: 0.48,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x2ee6ff,
    emissive: 0x0b4c5e,
    metalness: 0.85,
    roughness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x292520,
    metalness: 0.75,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 7.6), hullMat);
  body.castShadow = true;
  group.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.6, 6), canopyMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.1, 5.2);
  group.add(nose);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 5.2), trimMat);
  spine.position.set(0, 1.2, 0.2);
  group.add(spine);

  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 6.2, 8), hullMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 0.2, -6.5);
  group.add(tailBoom);

  const tailFinL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.2), trimMat);
  tailFinL.position.set(-1.6, 0.4, -9.1);
  tailFinL.rotation.z = 0.28;
  const tailFinR = tailFinL.clone();
  tailFinR.position.x = 1.6;
  tailFinR.rotation.z = -0.28;
  group.add(tailFinL, tailFinR);

  const skidGeo = new THREE.BoxGeometry(0.22, 0.22, 5.5);
  const skidL = new THREE.Mesh(skidGeo, hullMat);
  skidL.position.set(-1.3, -1.6, 0.4);
  const skidR = skidL.clone();
  skidR.position.x = 1.3;
  group.add(skidL, skidR);

  const wingDefs = [
    { side: -1, z: 1.5, len: 10.5, phase: 0.0 },
    { side: 1, z: 1.5, len: 10.5, phase: 0.0 },
    { side: -1, z: -0.9, len: 9.2, phase: 0.72 },
    { side: 1, z: -0.9, len: 9.2, phase: 0.72 },
  ];

  for (const def of wingDefs) {
    const pivot = new THREE.Group();
    pivot.position.set(def.side * 1.35, 0.85, def.z);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(def.len, 0.09, 1.35), wingMat);
    blade.position.x = def.side * (def.len * 0.5);
    blade.castShadow = true;

    const spar = new THREE.Mesh(new THREE.BoxGeometry(def.len * 0.92, 0.16, 0.26), trimMat);
    spar.position.set(def.side * (def.len * 0.46), 0.04, 0.45);

    pivot.add(blade, spar);
    group.add(pivot);
    wings.push({ pivot, side: def.side, phase: def.phase });
  }

  group.visible = false;
  scene.add(group);

  return {
    group,
    wings,
    pos: new THREE.Vector3(0, 55, -80),
    laserTimer: 0,
  };
}

export function createSandstormShaderMaterial(baseFogColor: THREE.Color, pixelRatio: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: pixelRatio },
      uStormFactor: { value: 0.0 },
      uFogColor: { value: baseFogColor.clone() },
      uFogDensity: { value: 0.0085 },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uPixelRatio;
      uniform float uStormFactor;
      varying float vSeed;
      varying float vFogDepth;
      void main() {
        vSeed = aSeed;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vFogDepth = -mvPosition.z;
        float baseSize = mix(12.0, 22.0, fract(aSeed * 7.13));
        baseSize *= (1.0 + uStormFactor * 0.75);
        gl_PointSize = baseSize * uPixelRatio * (18.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uStormFactor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying float vSeed;
      varying float vFogDepth;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        uv.y *= 2.8;
        float dist = length(uv);
        if (dist > 0.5) discard;
        float alpha = smoothstep(0.5, 0.08, dist) * (0.48 + uStormFactor * 0.35);
        vec3 sandCol = mix(vec3(0.92, 0.68, 0.36), vec3(0.98, 0.56, 0.24), uStormFactor);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        vec3 finalCol = mix(sandCol, uFogColor, clamp(fogFactor, 0.0, 0.92));
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

export function createTurretGroup(type: 'MG' | 'SONIC', x: number, z: number, elapsed: number): {
  group: THREE.Group;
  headGroup: THREE.Group;
  crystal: THREE.Mesh | null;
} {
  const groundY = getDuneHeight(x, z, elapsed);
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x38342e, metalness: 0.72, roughness: 0.34 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: type === 'MG' ? 0xff7b1a : 0x2ee6ff,
    emissive: type === 'MG' ? 0x551e00 : 0x0b4b5e,
    metalness: 0.38,
    roughness: 0.58,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 1.3, 8), baseMat);
  base.position.y = 0.65;
  base.castShadow = true;
  group.add(base);

  const footRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.15, 6, 16), accentMat);
  footRing.rotation.x = Math.PI / 2;
  footRing.position.y = 0.16;
  group.add(footRing);

  const headGroup = new THREE.Group();
  let crystal: THREE.Mesh | null = null;

  if (type === 'MG') {
    headGroup.position.y = 1.65;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.7), accentMat);
    housing.castShadow = true;
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.2, 8), baseMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.4, 0.05, 1.3);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.4;
    headGroup.add(housing, barrelL, barrelR);
    group.add(headGroup);
  } else {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 3.8, 8), baseMat);
    pylon.position.y = 2.6;
    pylon.castShadow = true;
    crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85, 0),
      new THREE.MeshBasicMaterial({ color: 0x2ee6ff }),
    );
    crystal.position.y = 5.2;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.12, 8, 24), accentMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 4.3;
    group.add(pylon, crystal, halo);
  }

  group.position.set(x, groundY + 28, z);
  return { group, headGroup, crystal };
}
