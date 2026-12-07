import * as THREE from 'three';

/**
 * A set of five press-on nails (no hand). Each nail is a closed solid: a curved
 * top shell, an inner shell and a rim joining them. All six shapes share one grid,
 * so scrolling can morph smoothly from one shape to the next.
 */
export const SHAPE_ORDER = ['square', 'soft square', 'oval', 'almond', 'stiletto', 'ballerina'];

// Free edge of each shape. E: length past the bed. n, m: the outline is w = (1 - e^n)^m,
// so m < 1 gives a rounded tip and m > 1 a point. flat: width kept to the end, corners rounded by r.
const SH = {
  'square':      { E: 0.3, flat: 1, taper: 0, r: 0.12 },
  'soft square': { E: 0.32, flat: 1, taper: 0, r: 0.55 },
  'oval':        { E: 0.42, n: 2, m: 0.5 },
  'almond':      { E: 0.7, n: 2, m: 0.72 },
  'stiletto':    { E: 1.05, n: 2, m: 1.05 }, // n = 2: the taper starts gently, no kink where the free edge begins
  'ballerina':   { E: 0.85, flat: 1, taper: 0.42, r: 0.22 },
};
// Proportions of a real press-on: a shallow C-curve across (not a tube), a slight
// downward sweep along the length, thin at the cuticle and a little thicker at the tip.
const BED = 1, HW = 0.34, ARCH = 0.06, CURVE = 0.05, THICK = 0.045;
const NS = 72, NT = 36;
// The cuticle end is a shallow half-ellipse (depth CUT_ARC) that meets the sides
// tangentially: a soft U, neither a round capsule end nor a corner.
const CUT_ARC = 0.2;

function widthAt(u, sh) {
  let f = 1;
  if (u > BED) {
    const e = Math.min(1, (u - BED) / sh.E);
    if (sh.flat) {
      f = 1 - sh.taper * e ** 1.3;
      const c = 1 - sh.r; // last part of the length rounds the corners
      if (e > c) { const q = (e - c) / sh.r; f *= Math.sqrt(Math.max(0, 1 - q * q * 0.85)); }
    } else {
      f = Math.max(0, 1 - e ** sh.n) ** sh.m;
    }
  }
  return Math.max(f, 0);
}

// 0 at an edge, rising like a quarter circle to 1: gives the nail a rounded lip
const lip = (x) => Math.sqrt(Math.min(1, Math.max(0, x)));

/**
 * Vertex positions of one shape on the shared grid (top shell then inner shell).
 * The two shells meet along the whole outline, so the edge is a smooth rounded lip
 * instead of a separate rim with a hard crease.
 */
function shapePositions(name) {
  const sh = SH[name], L = BED + sh.E, out = new Float32Array(2 * (NS + 1) * (NT + 1) * 3);
  let k = 0;
  for (const layer of [0, 1]) {
    for (let i = 0; i <= NS; i++) {
      const u = (L * i) / NS, hw = widthAt(u, sh) * HW;
      const along = Math.min(lip(u / 0.06), lip((L - u) / 0.05)) * (0.55 + 0.45 * Math.min(1, u / BED));
      const sweep = CURVE * (u / 2) ** 2;
      for (let j = 0; j <= NT; j++) {
        const t = -1 + (2 * j) / NT;
        const arch = ARCH * (1 - t * t) * (1 - (1 - hw / HW) ** 2); // eases off smoothly toward a pointed tip (no crease)
        const th = THICK * Math.min(along, lip((1 - Math.abs(t)) / 0.16));
        const z = arch - sweep + (layer ? -0.5 : 0.5) * th;
        const base = CUT_ARC * (1 - Math.sqrt(1 - t * t)) * Math.max(0, 1 - u / (BED * 0.45)); // bends the cuticle edge into a U
        out[k++] = t * hw; out[k++] = u + base - 0.9; out[k++] = z;
      }
    }
  }
  return out;
}
const POS = Object.fromEntries(SHAPE_ORDER.map((n) => [n, shapePositions(n)]));

function nailGeometry() {
  const g = new THREE.BufferGeometry();
  const n = (NS + 1) * (NT + 1);
  const uv = new Float32Array(2 * n * 2);
  for (const layer of [0, 1]) for (let i = 0; i <= NS; i++) for (let j = 0; j <= NT; j++) {
    const v = layer * n + i * (NT + 1) + j;
    uv[v * 2] = j / NT; uv[v * 2 + 1] = i / NS;
  }
  const idx = [];
  const at = (l, i, j) => l * n + i * (NT + 1) + j;
  for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
    idx.push(at(0, i, j), at(0, i, j + 1), at(0, i + 1, j), at(0, i, j + 1), at(0, i + 1, j + 1), at(0, i + 1, j)); // top
    idx.push(at(1, i, j), at(1, i + 1, j), at(1, i, j + 1), at(1, i, j + 1), at(1, i + 1, j), at(1, i + 1, j + 1)); // inner
  }
  // rim: sides (j = 0, NT), cuticle (i = 0) and tip (i = NS)
  for (let i = 0; i < NS; i++) {
    idx.push(at(0, i, 0), at(0, i + 1, 0), at(1, i, 0), at(1, i, 0), at(0, i + 1, 0), at(1, i + 1, 0));
    idx.push(at(0, i, NT), at(1, i, NT), at(0, i + 1, NT), at(1, i, NT), at(1, i + 1, NT), at(0, i + 1, NT));
  }
  for (let j = 0; j < NT; j++) {
    idx.push(at(0, 0, j), at(1, 0, j), at(0, 0, j + 1), at(1, 0, j), at(1, 0, j + 1), at(0, 0, j + 1));
    idx.push(at(0, NS, j), at(0, NS, j + 1), at(1, NS, j), at(1, NS, j), at(0, NS, j + 1), at(1, NS, j + 1));
  }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POS.square), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/* ---------- lacquer designs, painted per sign ---------- */
const TW = 256, TH = 640; // canvas top = free edge, bottom = cuticle

function paint(fn) {
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  fn(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const fill = (c) => (x) => { x.fillStyle = c; x.fillRect(0, 0, TW, TH); };
function marble(base, vein, flakes) {
  return (x) => {
    fill(base)(x);
    const r = rnd(11);
    x.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      x.strokeStyle = vein; x.globalAlpha = 0.35 + r() * 0.4; x.lineWidth = 3 + r() * 10;
      x.beginPath(); let px = r() * TW, py = TH; x.moveTo(px, py);
      for (let s = 0; s < 8; s++) { px += (r() - 0.5) * 90; py -= TH / 8; x.lineTo(px, py); }
      x.stroke();
    }
    x.globalAlpha = 1;
    if (flakes) for (let k = 0; k < 60; k++) { x.fillStyle = flakes; x.save(); x.translate(r() * TW, r() * TH); x.rotate(r() * 3); x.fillRect(0, 0, 3 + r() * 9, 2 + r() * 5); x.restore(); }
  };
}
function glitter(base, sparkle, n = 900) {
  return (x) => { fill(base)(x); const r = rnd(5); for (let k = 0; k < n; k++) { x.fillStyle = sparkle; x.globalAlpha = 0.3 + r() * 0.7; x.fillRect(r() * TW, r() * TH, 2, 2); } x.globalAlpha = 1; };
}
function lines(base, line) {
  return (x) => { fill(base)(x); x.strokeStyle = line; x.lineWidth = 5; x.beginPath(); x.moveTo(0, TH * 0.75); x.lineTo(TW / 2, TH * 0.45); x.lineTo(TW, TH * 0.75); x.moveTo(TW / 2, TH * 0.45); x.lineTo(TW / 2, TH * 0.1); x.stroke(); };
}
function moon(base, half) {
  return (x) => { fill(base)(x); x.fillStyle = half; x.beginPath(); x.ellipse(TW / 2, TH, TW * 0.62, TH * 0.42, 0, Math.PI, 0); x.fill(); };
}
function split(top, bottom, stripe) {
  return (x) => { fill(top)(x); x.fillStyle = bottom; x.fillRect(0, TH * 0.55, TW, TH); x.fillStyle = stripe; x.fillRect(0, TH * 0.55 - 5, TW, 10); };
}
function triangles(base, tri) {
  return (x) => { fill(base)(x); const r = rnd(3); x.fillStyle = tri; for (let k = 0; k < 14; k++) { const cx = r() * TW, cy = r() * TH, s = 18 + r() * 30; x.beginPath(); x.moveTo(cx, cy - s); x.lineTo(cx + s, cy + s); x.lineTo(cx - s, cy + s); x.fill(); } };
}
function catEye(base, glow) {
  return (x) => { fill(base)(x); const g = x.createLinearGradient(0, TH * 0.2, TW, TH * 0.6); g.addColorStop(0, 'transparent'); g.addColorStop(0.5, glow); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, TW, TH); };
}
function aurora(a, b, dots) {
  return (x) => { const g = x.createLinearGradient(0, TH, TW, 0); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(0, 0, TW, TH); if (dots) { x.fillStyle = dots; [[0.5, 0.22], [0.38, 0.3], [0.62, 0.3]].forEach(([u, v]) => { x.beginPath(); x.arc(TW * u, TH * v, 9, 0, 7); x.fill(); }); } };
}
function blocks(a, b) {
  return (x) => { fill(a)(x); x.fillStyle = b; x.beginPath(); x.moveTo(0, TH); x.lineTo(TW, TH * 0.35); x.lineTo(TW, TH); x.fill(); };
}

// finish: gloss | chrome | matte | pearl | velvet
const DESIGNS = {
  Aries:       { finish: 'gloss', main: fill('#c8121e'), accent: fill('#c8121e'), rim: '#d8b46a' },
  Taurus:      { finish: 'gloss', main: fill('#8fa595'), accent: split('#8fa595', '#f0d3cd', '#c39a6b') },
  Gemini:      { finish: 'chrome', main: fill('#d5d6da'), accent: blocks('#d5d6da', '#ece4a6') },
  Cancer:      { finish: 'pearl', main: fill('#eef0f5'), accent: fill('#dfe8f7') },
  Leo:         { finish: 'chrome', main: fill('#d6a73a'), accent: fill('#f1d27a') },
  Virgo:       { finish: 'gloss', main: fill('#8e9a7a'), accent: moon('#ece3cf', '#8e9a7a') },
  Libra:       { finish: 'pearl', main: fill('#f2c4cc'), accent: fill('#ddd2ee') },
  Scorpio:     { finish: 'velvet', main: catEye('#4a0b1b', '#b8364f'), accent: catEye('#4a0b1b', '#b8364f') },
  Sagittarius: { finish: 'gloss', main: fill('#4a1f8c'), accent: marble('#3fc9c6', '#e9fffd', '#d8b46a') },
  Capricorn:   { finish: 'matte', main: fill('#3a2f2c'), accent: lines('#3a2f2c', '#b98a5e') },
  Aquarius:    { finish: 'gloss', main: triangles('#1f3fc4', '#c9ccd6'), accent: glitter('#9aa0b4', '#ffffff') },
  Pisces:      { finish: 'chrome', main: aurora('#2f6b5e', '#b9a3e3', '#ffffff'), accent: aurora('#b9a3e3', '#2f6b5e', '#ffffff') },
};

/**
 * A small photo studio for the lacquer to reflect: dark room, one tall softbox up-left
 * in front, a thin strip light on the right. Gloss then shows a soft product-shot
 * highlight instead of the flat look a uniform room gives.
 */
let studio = null;
function makeStudio(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17131f');
  const panel = (w, h, x, y, z, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
  };
  panel(1.4, 7, -1.6, 1.2, 4, 2.4); // softbox
  panel(0.5, 6, 3.4, 0.5, 2.5, 2.2); // strip light
  panel(8, 1.2, 0, -3.5, 2, 0.35); // faint floor bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  return env;
}

function material(finish, map) {
  const m = new THREE.MeshPhysicalMaterial({ map, transparent: true, color: finish === 'gloss' ? 0xc4c4c4 : 0xffffff });
  const f = {
    gloss: { roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 },
    chrome: { roughness: 0.18, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.6, iridescenceIOR: 1.5, envMapIntensity: 1.8 },
    matte: { roughness: 0.75, metalness: 0, clearcoat: 0 },
    pearl: { roughness: 0.2, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 1, iridescenceIOR: 1.6, sheen: 0.5, sheenColor: new THREE.Color('#ffffff') },
    velvet: { roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 },
  }[finish];
  Object.assign(m, f);
  if (studio) m.envMap = studio;
  return m;
}

// layout of the five nails: x offset, y lift, tilt (deg), size
const FAN = [[-2, -0.18, 14, 0.82], [-1, 0.06, 6, 0.95], [0, 0.14, 0, 1], [1, 0.06, -6, 0.95], [2, -0.18, -14, 0.82]];
const ACCENT = 3; // ring-finger nail carries the accent design

export function createNailSet() {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);
  const nails = FAN.map(([x, y, rz, s]) => {
    const mesh = new THREE.Mesh(nailGeometry());
    mesh.position.set(x * 0.92, y, 0);
    mesh.rotation.z = (rz * Math.PI) / 180;
    mesh.scale.setScalar(s);
    mesh.userData.fan = [x * 0.92, y, (rz * Math.PI) / 180];
    tilt.add(mesh);
    return mesh;
  });
  const mats = {};
  let sign = null, shapeF = -1;

  function setSign(name) {
    if (name === sign) return;
    sign = name;
    const d = DESIGNS[name];
    mats[name] ??= [material(d.finish, paint(d.main)), material(d.finish, paint(d.accent))];
    nails.forEach((m, i) => { m.material = mats[name][i === ACCENT ? 1 : 0]; });
  }

  /** f: float index into order (shape names); the nails morph between neighbours. */
  let lastOrder = null;
  function setShape(f, order = SHAPE_ORDER) {
    if (Math.abs(f - shapeF) < 1e-4 && order === lastOrder) return;
    shapeF = f; lastOrder = order;
    const a = Math.floor(f), b = Math.min(a + 1, order.length - 1), t = f - a;
    const A = POS[order[a]], B = POS[order[b]];
    nails.forEach((m) => {
      const p = m.geometry.attributes.position.array;
      for (let k = 0; k < p.length; k++) p[k] = A[k] + (B[k] - A[k]) * t;
      m.geometry.attributes.position.needsUpdate = true;
      m.geometry.computeVertexNormals();
    });
  }

  function setOpacity(o) {
    group.visible = o > 0.01;
    Object.values(mats).flat().forEach((m) => { m.opacity = o; m.depthWrite = o > 0.98; });
  }

  /** Fit into a screen box; px = height of the middle nail's longest shape. */
  function place(stage, x, y, h, o, now, mx = 0, my = 0, reduce = false) {
    if (!studio && o > 0) {
      studio = makeStudio(stage.renderer);
      Object.values(mats).flat().forEach((m) => { m.envMap = studio; m.needsUpdate = true; });
    }
    stage.toWorld(x, y, 0, group.position);
    group.scale.setScalar(h / 2.4);
    const sway = reduce ? 0 : Math.sin(now / 3200) * 0.06;
    tilt.rotation.set(-0.18 + my * 0.12, sway + mx * 0.25, 0);
    setOpacity(o);
  }

  /** k = 0: the five nails stacked in one spot (where the card was); k = 1: fanned out. */
  function setSpread(k) {
    nails.forEach((m) => {
      const [x, y, rz] = m.userData.fan;
      m.position.set(x * k, y * k, (1 - k) * 0.02 * x);
      m.rotation.z = rz * k;
    });
  }

  setShape(0);
  return { group, setSign, setShape, setSpread, place };
}
