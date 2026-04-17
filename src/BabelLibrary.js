import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ============================================================
// CONFIG
// ============================================================
export const CFG = {
  hex_radius: 12,
  hex_height: 7,
  corridor_width: 3.5,
  num_books: 32,
  num_panels: 6,
  light_warm: 0xffeedd,
  light_ambient: 0x221100,
  fog_color: 0x08080c,
  fog_density: 0.022,
  bloom_strength: 0.4,
  bloom_threshold: 0.7,
  dust_count: 2000,
};

function seededRand(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h;
}

// ============================================================
// BOOK GENERATOR
// ============================================================
const PAGE_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ ,.;:!?-\n';

export function generatePageText(hexIdx, wallIdx, panelIdx, bookIdx, pageIdx) {
  const seed = [hexIdx, wallIdx, panelIdx, bookIdx, pageIdx].join(':');
  const h = hashString(seed);
  const rand = seededRand(h);
  let text = '';
  for (let line = 0; line < 40; line++) {
    for (let col = 0; col < 80; col++) {
      text += PAGE_CHARS[Math.floor(rand() * PAGE_CHARS.length)];
    }
    text += '\n';
  }
  return text;
}

export function generateBookLocation(query) {
  const h = hashString(query + 'babel-location-v1');
  const rand = seededRand(h);
  return {
    hexIdx: Math.floor(rand() * 7),
    wallIdx: Math.floor(rand() * 6),
    panelIdx: Math.floor(rand() * CFG.num_panels),
    bookIdx: Math.floor(rand() * CFG.num_books),
  };
}

export function getBookWorldPosition(hexIdx, hexPositions, hexRotation, wallIdx) {
  const center = hexPositions[hexIdx];
  const rot = hexRotation[hexIdx];
  const wallAngle = (wallIdx * Math.PI) / 3 + rot;
  const perp = new THREE.Vector3(-Math.sin(wallAngle), 0, Math.cos(wallAngle));
  const wallCenter = center.clone().add(perp.clone().multiplyScalar(CFG.hex_radius * 0.82));
  return wallCenter;
}

// ============================================================
// HEX GRID
// ============================================================
export function buildHexGrid() {
  const sqrt3 = Math.sqrt(3);
  const offsets = [
    [0, 0], [1.5, sqrt3 / 2], [1.5, -sqrt3 / 2],
    [0, sqrt3], [0, -sqrt3], [-1.5, sqrt3 / 2], [-1.5, -sqrt3 / 2],
  ];
  const scale = CFG.hex_radius * 2.1;
  return offsets.map(([dx, dz]) => new THREE.Vector3(dx * scale, 0, dz * scale));
}

// ============================================================
// MAIN SCENE BUILDER
// ============================================================
export function buildLibrary(scene, THREE) {
  const hexPositions = buildHexGrid();
  const hexRotation = [0, Math.PI / 3, -Math.PI / 3, 0, 0, Math.PI / 3, -Math.PI / 3];

  hexPositions.forEach((center, hexIdx) => {
    buildHexWalls(scene, center, hexRotation[hexIdx], hexIdx, THREE);
    buildHexFloor(scene, center, THREE);
  });

  const bookMesh = buildBooks(scene, hexPositions, hexRotation, THREE);
  const dustMesh = buildDust(scene, THREE);
  buildLighting(scene, hexPositions, THREE);

  return { hexPositions, hexRotation, bookMesh, dustMesh };
}

function buildHexWalls(scene, center, rotation, hexIdx, THREE) {
  const R = CFG.hex_radius;
  const H = CFG.hex_height;
  const CW = CFG.corridor_width;

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1a1612, roughness: 0.95, metalness: 0.05,
  });

  for (let w = 0; w < 6; w++) {
    const wallAngle = (w * Math.PI) / 3 + rotation;
    const perp = new THREE.Vector3(-Math.sin(wallAngle), 0, Math.cos(wallAngle));
    const wallCenter = center.clone().add(perp.clone().multiplyScalar(R * 0.82));

    // Lower wall section (around passage base)
    const lowerGeo = new THREE.BoxGeometry(CW, H * 0.35, 0.25);
    const lowerMesh = new THREE.Mesh(lowerGeo, wallMat);
    lowerMesh.position.copy(wallCenter);
    lowerMesh.position.y = -H * 0.175;
    lowerMesh.rotation.y = -wallAngle;
    scene.add(lowerMesh);

    // Side walls of passage
    const sideGeo = new THREE.BoxGeometry(0.4, H, 0.25);
    const side1 = new THREE.Mesh(sideGeo, wallMat);
    const side2 = new THREE.Mesh(sideGeo, wallMat);
    const dir = new THREE.Vector3(Math.cos(wallAngle), 0, Math.sin(wallAngle));
    side1.position.copy(wallCenter).add(dir.clone().multiplyScalar(-CW / 2));
    side2.position.copy(wallCenter).add(dir.clone().multiplyScalar(CW / 2));
    side1.position.y = side2.position.y = 0;
    side1.rotation.y = side2.rotation.y = -wallAngle;
    scene.add(side1);
    scene.add(side2);

    // Upper wall
    const upperGeo = new THREE.BoxGeometry(CW, H * 0.65, 0.25);
    const upperMesh = new THREE.Mesh(upperGeo, wallMat);
    upperMesh.position.copy(wallCenter);
    upperMesh.position.y = H * 0.175;
    upperMesh.rotation.y = -wallAngle;
    scene.add(upperMesh);

    // Back wall (fills space above/beside passage)
    for (let side = -1; side <= 1; side += 2) {
      if (side !== 0) {
        const backGeo = new THREE.BoxGeometry(R * 0.4, H, 0.25);
        const backMesh = new THREE.Mesh(backGeo, wallMat);
        backMesh.position.copy(wallCenter).add(dir.clone().multiplyScalar(side * (R * 0.4 / 2 + CW / 2 + 0.2)));
        backMesh.position.y = 0;
        backMesh.rotation.y = -wallAngle;
        scene.add(backMesh);
      }
    }

    // Ceiling
    const ceilGeo = new THREE.BoxGeometry(CW, 0.2, R * 0.6);
    const ceilMesh = new THREE.Mesh(ceilGeo, wallMat);
    ceilMesh.position.copy(wallCenter);
    ceilMesh.position.y = H / 2;
    ceilMesh.rotation.y = -wallAngle;
    scene.add(ceilMesh);
  }
}

function buildHexFloor(scene, center, THREE) {
  const R = CFG.hex_radius;
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = R * 0.95 * Math.cos(a);
    const z = R * 0.95 * Math.sin(a);
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0e0c0a, roughness: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.copy(center);
  mesh.position.y = -CFG.hex_height / 2 + 0.08;
  scene.add(mesh);
}

function buildBooks(scene, hexPositions, hexRotation, THREE) {
  const totalBooks = 7 * 6 * CFG.num_panels * CFG.num_books;
  const geo = new THREE.BoxGeometry(0.22, 0.32, 0.12);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffcc66, roughness: 0.8, metalness: 0.1,
    emissive: new THREE.Color(0x553311), emissiveIntensity: 0.15,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, totalBooks);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let idx = 0;

  hexPositions.forEach((hexCenter, hexIdx) => {
    const rot = hexRotation[hexIdx];
    for (let w = 0; w < 6; w++) {
      const wallAngle = (w * Math.PI) / 3 + rot;
      const wallDir = new THREE.Vector3(Math.cos(wallAngle), 0, Math.sin(wallAngle));
      const perp = new THREE.Vector3(-Math.sin(wallAngle), 0, Math.cos(wallAngle));
      const wallCenter = hexCenter.clone().add(perp.clone().multiplyScalar(CFG.hex_radius * 0.78));

      for (let panel = 0; panel < CFG.num_panels; panel++) {
        for (let b = 0; b < CFG.num_books; b++) {
          const panelOffset = (panel - CFG.num_panels / 2) * CFG.corridor_width / CFG.num_panels;
          const pos = wallCenter.clone().add(wallDir.clone().multiplyScalar(panelOffset));
          pos.y = -CFG.hex_height / 2 + 0.3 + b * 0.34;
          dummy.position.copy(pos);
          dummy.rotation.set(0, -wallAngle, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          const t = ((hexIdx * 37 + w * 11 + panel * 7 + b) % 100) / 100;
          color.setHSL(0.09 + t * 0.04, 0.6 + (b % 10) * 0.04, 0.45 + (panel % 5) * 0.06);
          mesh.setColorAt(idx, color);
          idx++;
        }
      }
    }
  });

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  return mesh;
}

function buildDust(scene, THREE) {
  const positions = new Float32Array(CFG.dust_count * 3);
  const rand = seededRand(42);
  for (let i = 0; i < CFG.dust_count; i++) {
    positions[i * 3 + 0] = (rand() - 0.5) * 80;
    positions[i * 3 + 1] = (rand() - 0.5) * CFG.hex_height * 1.5;
    positions[i * 3 + 2] = (rand() - 0.5) * 80;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffeedd, size: 0.04, transparent: true, opacity: 0.35, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  scene.add(points);
  return points;
}

function buildLighting(scene, hexPositions, THREE) {
  scene.add(new THREE.AmbientLight(CFG.light_ambient, 1.2));
  hexPositions.forEach((pos) => {
    const light = new THREE.PointLight(CFG.light_warm, 3.5, 22, 1.8);
    light.position.copy(pos);
    light.position.y = CFG.hex_height * 0.5;
    scene.add(light);
  });
  const dir = new THREE.DirectionalLight(0x443322, 0.6);
  dir.position.set(0, 1, 0);
  scene.add(dir);
}

// ============================================================
// CONTROLS
// ============================================================
export function setupControls(camera, renderer, onRequestFocus) {
  const controls = new PointerLockControls(camera, renderer.domElement);
  const velocity = new THREE.Vector3();
  const moveState = { fwd: false, back: false, left: false, right: false, up: false, down: false };
  const SPEED = 10;
  const DAMPING = 0.88;

  controls.addEventListener('unlock', () => { onRequestFocus(); });

  document.addEventListener('keydown', (e) => {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp':    moveState.fwd = true; break;
      case 'KeyS': case 'ArrowDown':  moveState.back = true; break;
      case 'KeyA': case 'ArrowLeft':  moveState.left = true; break;
      case 'KeyD': case 'ArrowRight': moveState.right = true; break;
      case 'Space':  moveState.up = true; break;
      case 'ShiftLeft': moveState.down = true; break;
    }
  });
  document.addEventListener('keyup', (e) => {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp':    moveState.fwd = false; break;
      case 'KeyS': case 'ArrowDown':  moveState.back = false; break;
      case 'KeyA': case 'ArrowLeft':  moveState.left = false; break;
      case 'KeyD': case 'ArrowRight': moveState.right = false; break;
      case 'Space':  moveState.up = false; break;
      case 'ShiftLeft': moveState.down = false; break;
    }
  });

  function update(dt) {
    if (!controls.isLocked) return;
    const dir = new THREE.Vector3();
    if (moveState.fwd)  dir.z -= 1;
    if (moveState.back) dir.z += 1;
    if (moveState.left) dir.x -= 1;
    if (moveState.right) dir.x += 1;
    if (moveState.up)   dir.y += 1;
    if (moveState.down) dir.y -= 1;
    dir.normalize().multiplyScalar(SPEED * dt);
    velocity.x += dir.x; velocity.z += dir.z; velocity.y += dir.y;
    controls.moveRight(velocity.x * dt);
    controls.moveForward(-velocity.z * dt);
    camera.position.y += velocity.y * dt;
    velocity.multiplyScalar(DAMPING);
    camera.position.y = Math.max(-CFG.hex_height * 0.4, Math.min(CFG.hex_height * 0.8, camera.position.y));
  }

  return { controls, update };
}
