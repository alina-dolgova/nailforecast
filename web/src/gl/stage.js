import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * One fixed full-screen canvas for every 3D object on the page.
 * The camera is set so that 1 world unit = 1 CSS pixel at z = 0,
 * which lets objects be placed straight from DOM rectangles.
 */
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.2);
  key.position.set(-0.6, 0.9, 1.4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xb9a3e3, 1.8);
  rim.position.set(0.8, 0.3, -1);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(30, 1, 10, 10000);
  const size = { w: 1, h: 1, D: 1500 };

  function resize() {
    const w = innerWidth, h = innerHeight;
    size.w = w; size.h = h;
    size.D = Math.min(2200, Math.max(1000, 1500 * Math.min(w / 1440, h / 900)));
    renderer.setPixelRatio(Math.min(devicePixelRatio, w < 820 ? 1.75 : 2));
    renderer.setSize(w, h, false);
    canvas.style.height = h + 'px';
    camera.aspect = w / h;
    camera.fov = (2 * Math.atan(h / 2 / size.D) * 180) / Math.PI;
    camera.position.set(0, 0, size.D);
    camera.near = 10; camera.far = size.D * 4;
    camera.updateProjectionMatrix();
  }
  resize();

  /** Screen point (CSS px, top-left origin) to world position at depth z. */
  const toWorld = (x, y, z = 0, out = new THREE.Vector3()) =>
    out.set(x - size.w / 2, size.h / 2 - y, z);

  return { renderer, scene, camera, size, resize, toWorld };
}
