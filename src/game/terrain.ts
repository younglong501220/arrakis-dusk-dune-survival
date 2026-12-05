import * as THREE from 'three';

export function getDuneHeight(x: number, z: number, t: number): number {
  const wave1 = Math.sin(x * 0.036 + z * 0.02 + t * 0.22) * 3.4;
  const wave2 = Math.cos(z * 0.048 - x * 0.018 + t * 0.16) * 2.3;
  const ripple = Math.sin((x + z) * 0.12 - t * 0.5) * 0.42;
  return wave1 + wave2 + ripple;
}

export function createProceduralSandTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#d97d34';
    ctx.fillRect(0, 0, size, size);

    // Wind-carved dune ripples
    for (let y = 0; y < size; y += 4) {
      const shade = Math.sin((y / size) * Math.PI * 16) * 14;
      const r = Math.min(255, Math.max(0, 217 + shade));
      const g = Math.min(255, Math.max(0, 125 + shade * 0.7));
      const b = Math.min(255, Math.max(0, 52 + shade * 0.4));
      ctx.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
      ctx.fillRect(0, y, size, 3);
    }

    // Fine mineral grit speckles
    for (let i = 0; i < 2400; i++) {
      const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const ry = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const px = Math.abs(rx) * size;
      const py = Math.abs(ry) * size;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 215, 160, 0.14)' : 'rgba(95, 42, 12, 0.16)';
      ctx.fillRect(px, py, 2, 1.5);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(22, 22);
  texture.anisotropy = Math.max(1, maxAnisotropy);
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(18, 8, 3, 0.55)');
    grad.addColorStop(0.55, 'rgba(18, 8, 3, 0.22)');
    grad.addColorStop(1, 'rgba(18, 8, 3, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDesertPerimeterRocks(
  arenaLimit: number,
  t: number,
): THREE.InstancedMesh {
  const rockCount = 48;
  const rockGeo = new THREE.DodecahedronGeometry(4.5, 1);
  const posAttr = rockGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const ridge = 1 + Math.sin(vx * 0.7 + vz * 0.9) * 0.18;
    posAttr.setXYZ(i, vx * ridge, vy * 1.45, vz * ridge);
  }
  rockGeo.computeVertexNormals();

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.04,
  });

  const instanced = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  instanced.castShadow = true;
  instanced.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.04;
    const radius = arenaLimit + 10 + (i % 5) * 6.5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = getDuneHeight(x, z, t) - 1.2;

    dummy.position.set(x, y, z);
    dummy.rotation.set((i % 3) * 0.12, angle * 1.7, (i % 2) * 0.1);
    const scaleXZ = 0.85 + ((i * 37) % 30) / 100;
    const scaleY = 0.85 + ((i * 53) % 45) / 100;
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    instanced.setMatrixAt(i, dummy.matrix);

    const tint = 0.85 + ((i * 19) % 30) / 100;
    color.setRGB(0.56 * tint, 0.31 * tint, 0.17 * tint);
    instanced.setColorAt(i, color);
  }

  instanced.instanceMatrix.needsUpdate = true;
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  instanced.computeBoundingSphere();

  return instanced;
}
