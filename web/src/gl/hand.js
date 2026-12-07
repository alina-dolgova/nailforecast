import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildNail, fingerFrames } from './nails.js';

const SLIM = { y: 0.94, z: 0.88 }; // the base mesh is a male hand: slim it a little
const MODEL_HEIGHT = 4.4; // fingertip-to-cut height after the pose, in model units

/**
 * The 3D hand: skin, five procedural nails (ring finger in the accent colour),
 * shape and colour changes, and a pose that can be turned by dragging.
 */
export async function createHand(url) {
  const text = await (await fetch(url)).text();
  const obj = new OBJLoader().parse(text);
  let g;
  obj.traverse((m) => { if (m.isMesh) g = m.geometry; });
  if (g.attributes.normal) g.deleteAttribute('normal');
  if (g.attributes.uv) g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  g.scale(1, SLIM.y, SLIM.z);

  // Keep the hand and wrist only: drop triangles of the forearm.
  const P = g.attributes.position, ix = g.index.array, keep = [];
  for (let f = 0; f < ix.length; f += 3) {
    if (P.getX(ix[f]) > 2.6 && P.getX(ix[f + 1]) > 2.6 && P.getX(ix[f + 2]) > 2.6) keep.push(ix[f], ix[f + 1], ix[f + 2]);
  }
  g.setIndex(keep);
  g.computeVertexNormals();
  g.computeBoundingSphere();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9b996, roughness: 0.48, sheen: 0.6, sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xffc9b0), transparent: true,
  });
  // Fade the skin out toward the cut wrist so no hard edge shows.
  skinMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vMX;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMX = position.x;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMX;')
      .replace('#include <dithering_fragment>', 'gl_FragColor.a *= smoothstep(2.7, 3.7, vMX);\n#include <dithering_fragment>');
  };
  const skin = new THREE.Mesh(g, skinMat);
  const probe = new THREE.Mesh(g); // stays at identity for nail ray-casts
  probe.updateMatrixWorld();
  const frames = fingerFrames(g, SLIM);

  const lacquer = new THREE.MeshPhysicalMaterial({
    color: 0x4a1f8c, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04,
    side: THREE.DoubleSide, transparent: true,
  });
  const accent = lacquer.clone();

  const inner = new THREE.Group();
  inner.add(skin);
  inner.position.set(-4.7, -3, 0);
  const pose = new THREE.Group(); // fingers up, back of the hand to the camera
  pose.add(inner);
  pose.rotation.z = Math.PI / 2;
  const turn = new THREE.Group(); // turned by the user and the idle spin
  turn.add(pose);
  const group = new THREE.Group();
  group.add(turn);

  const cache = {};
  let nails = [];
  let shape = null;
  function setShape(name) {
    if (name === shape) return;
    shape = name;
    nails.forEach((m) => inner.remove(m));
    cache[name] ??= Object.entries(frames).map(([f, fr]) => [f, buildNail(probe, fr, name)]);
    nails = cache[name].map(([f, geo]) => new THREE.Mesh(geo, f === 'ring' ? accent : lacquer));
    nails.forEach((m) => inner.add(m));
  }

  // Colour changes ease over 450 ms.
  const from = [new THREE.Color(), new THREE.Color()];
  const to = [new THREE.Color(0x4a1f8c), new THREE.Color(0x3fc9c6)];
  let ct = 1;
  function setColors(main, acc, instant = false) {
    from[0].copy(lacquer.color); from[1].copy(accent.color);
    to[0].set(main); to[1].set(acc);
    ct = instant ? 1 : 0;
    if (instant) { lacquer.color.copy(to[0]); accent.color.copy(to[1]); }
  }

  // Drag to turn; when left alone it drifts back to a slow spin.
  const drag = { yaw: 1.05, pitch: 0.12, vy: 0, active: false };
  function update(dt, reduce) {
    if (ct < 1) {
      ct = Math.min(1, ct + dt / 450);
      const e = 1 - (1 - ct) ** 3;
      lacquer.color.copy(from[0]).lerp(to[0], e);
      accent.color.copy(from[1]).lerp(to[1], e);
    }
    if (!drag.active) {
      drag.vy += ((reduce ? 0 : 0.00025) - drag.vy) * 0.02;
      drag.yaw += drag.vy * dt;
      drag.pitch += (0.12 - drag.pitch) * 0.04;
    }
    turn.rotation.set(drag.pitch, drag.yaw, -0.2, 'XYZ');
  }

  function setOpacity(o) {
    group.visible = o > 0.01;
    [lacquer, accent].forEach((m) => { m.opacity = o; m.depthWrite = o > 0.98; });
    skinMat.opacity = o;
  }

  /** Fit the hand into a screen box (px). */
  function place(stage, x, y, h, op = 1) {
    stage.toWorld(x, y, 0, group.position);
    group.scale.setScalar(h / MODEL_HEIGHT);
    setOpacity(op);
  }

  return { group, setShape, setColors, update, place, drag, get shape() { return shape; } };
}
