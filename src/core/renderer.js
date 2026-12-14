import * as THREE from 'three';

const SHADOW_SPAN = 24;

export function createRenderContext(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xc6efff);
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 420);

  const hemi = new THREE.HemisphereLight(0xfffbea, 0xa7c98a, 1.6);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4de, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_SPAN, right: SHADOW_SPAN, top: SHADOW_SPAN, bottom: -SHADOW_SPAN, near: 1, far: 80,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(14, 30, 12);

  // Bayangan hanya dari satu lampu; kotak bayangan mengikuti fokus kamera supaya tetap tajam.
  function followShadow(focus) {
    const snap = 0.5;
    const fx = Math.round(focus.x / snap) * snap;
    const fz = Math.round(focus.z / snap) * snap;
    sun.target.position.set(fx, 0, fz);
    sun.position.set(fx + sunOffset.x, sunOffset.y, fz + sunOffset.z);
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  let currentLow = null;
  function setLowQuality(low) {
    const next = Boolean(low);
    if (currentLow === next) return;
    currentLow = next;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, next ? 1.25 : 2));
    const mapSize = next ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== mapSize) {
      sun.shadow.mapSize.set(mapSize, mapSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    resize();
  }

  window.addEventListener('resize', resize);
  setLowQuality(false);

  return { renderer, scene, camera, sun, hemi, followShadow, resize, setLowQuality };
}
