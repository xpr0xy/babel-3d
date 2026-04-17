import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildLibrary, generatePageText, generateBookLocation, getBookWorldPosition, CFG, buildHexGrid } from './BabelLibrary.js';
import { setupControls } from './BabelLibrary.js';

// ============================================================
// RENDERER
// ============================================================
const canvas = document.querySelector('#canvas');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
} catch (e) {
  document.body.innerHTML = '<div style=\"color:#c8a84b;padding:40px;font-family:monospace;text-align:center;height:100vh;display:flex;align-items:center;justify-content:center\"><pre>WebGL not available.\nA modern browser with WebGL is required.</pre></div>';
  throw e;
}

// ============================================================
// SCENE + CAMERA
// ============================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(CFG.fog_color);
scene.fog = new THREE.FogExp2(CFG.fog_color, CFG.fog_density);

const camera = new THREE.PerspectiveCamera(72, canvas.clientWidth / canvas.clientHeight, 0.1, 200);
camera.position.set(0, 0, 0);

// ============================================================
// POST-PROCESSING
// ============================================================
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(canvas.clientWidth, canvas.clientHeight), CFG.bloom_strength, 0.5, CFG.bloom_threshold);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ============================================================
// LIBRARY SCENE
// ============================================================
const { hexPositions, hexRotation, dustMesh } = buildLibrary(scene, THREE);

// ============================================================
// CONTROLS
// ============================================================
const { controls, update: updateControls } = setupControls(camera, renderer, showOverlay);

// ============================================================
// RESIZE
// ============================================================
window.addEventListener('resize', () => {
  const w = canvas.parentElement.clientWidth;
  const h = canvas.parentElement.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// ============================================================
// ANIMATION LOOP
// ============================================================
let lastTime = 0;
function animate(time) {
  requestAnimationFrame(animate);
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  updateControls(dt);
  if (dustMesh) dustMesh.rotation.y += dt * 0.015;
  composer.render();
}
animate(0);

// ============================================================
// UI
// ============================================================
const overlay = document.querySelector('#overlay');
const searchInput = document.querySelector('#search-input');
const searchBtn = document.querySelector('#search-btn');
const bookDisplay = document.querySelector('#book-display');
const closeBook = document.querySelector('#close-book');
const bookContent = document.querySelector('#book-content');
const bookTitle = document.querySelector('#book-title');
const hud = document.querySelector('#hud');
const crosshair = document.querySelector('#crosshair');

function showOverlay() {
  overlay.style.opacity = '1';
  overlay.style.pointerEvents = 'all';
  hud.classList.remove('visible');
  crosshair.classList.remove('visible');
}

function hideOverlay() {
  overlay.style.opacity = '0';
  overlay.style.pointerEvents = 'none';
  hud.classList.add('visible');
  crosshair.classList.add('visible');
}

function closeBookDisplay() {
  bookDisplay.style.transform = 'translateY(20px)';
  bookDisplay.style.opacity = '0';
  bookDisplay.style.pointerEvents = 'none';
}

function hashStr(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(16).toUpperCase().padStart(8, '0');
}

function navigateToBook(query) {
  const loc = generateBookLocation(query);
  const target = getBookWorldPosition(loc.hexIdx, hexPositions, hexRotation, loc.wallIdx);
  camera.position.copy(target);
  camera.position.x -= 1.5;
  camera.position.y = target.y + 0.2;
  camera.position.z += 0.5;

  const text = generatePageText(loc.hexIdx, loc.wallIdx, loc.panelIdx, loc.bookIdx, 0);
  bookTitle.textContent = `Hex ${loc.hexIdx} · Wall ${loc.wallIdx} · Book ${loc.bookIdx} · Page 0 · Hash ${hashStr(query)}`;
  bookContent.textContent = text;
  bookDisplay.style.transform = 'translateY(0)';
  bookDisplay.style.opacity = '1';
  bookDisplay.style.pointerEvents = 'all';
}

searchBtn.addEventListener('click', () => {
  const query = searchInput.value.trim();
  if (!query) return;
  navigateToBook(query);
  closeBookDisplay();
  controls.lock();
});

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') searchBtn.click();
});

closeBook.addEventListener('click', closeBookDisplay);

// Show overlay on unlock
showOverlay();

// Lock on canvas click
canvas.addEventListener('click', () => {
  if (overlay.style.opacity === '0') controls.lock();
});