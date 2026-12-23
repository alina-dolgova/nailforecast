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
// Proportions of a real press-on: a clear C-curve across, a downward sweep along the
// length, thin at the cuticle and a little thicker at the tip.
const BED = 1, HW = 0.34, ARCH = 0.13, CURVE = 0.3, THICK = 0.05;
const NS = 72, NT = 36;
// The cuticle end is a shallow half-ellipse (depth CUT_ARC) that meets the sides
// tangentially: a soft U, neither a round capsule end nor a corner.
const CUT_ARC = 0.29;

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
        const base = CUT_ARC * (1 - Math.sqrt(1 - t * t)) * Math.max(0, 1 - u / (BED * 0.7)); // bends the cuticle edge into a U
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

function canvasTexture(srgb, draw) {
  const c = document.createElement('canvas');
  c.width = TW; c.height = TH;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/*
 * A design is a function (x, foil). It is painted twice on the same canvas size: once in
 * colour, and once as a mask where only what goes through foil(colour) counts as metal.
 * That way copper lines and gold flakes catch the light like foil, not like flat paint.
 */
const fill = (c) => (x, foil) => { if (foil.mask) return; x.fillStyle = c; x.fillRect(0, 0, TW, TH); };
const design = (base, draw) => (x, foil) => { fill(base)(x, foil); draw(x, foil); };

/** Thin metal line that follows the cuticle. */
function cuticleLine(base, metal) {
  return design(base, (x, foil) => { x.fillStyle = foil(metal); x.fillRect(0, TH * 0.935, TW, TH * 0.022); });
}
function marble(base, dark, vein, flakes) {
  return design(base, (x, foil) => {
    const r = rnd(11);
    if (!foil.mask) {
      x.lineCap = 'round';
      x.filter = 'blur(9px)';
      for (let k = 0; k < 16; k++) {
        x.strokeStyle = k % 2 ? vein : dark; x.globalAlpha = 0.3 + r() * 0.4; x.lineWidth = 8 + r() * 34;
        let px = r() * TW * 1.4 - 50, py = TH * (0.1 + r());
        x.beginPath(); x.moveTo(px, py);
        for (let s = 0; s < 4; s++) { const qx = px + (r() - 0.3) * 120, qy = py - TH / 9; x.quadraticCurveTo(px + (r() - 0.5) * 90, (py + qy) / 2, qx, qy); px = qx; py = qy; }
        x.stroke();
      }
      x.filter = 'none'; x.globalAlpha = 1;
    }
    const f = rnd(29);
    x.fillStyle = foil(flakes);
    for (let k = 0; k < 46; k++) {
      const s = 2 + f() * 8, cx = TW * (0.5 + (f() - 0.5) * 0.7), cy = TH * (0.42 + (f() - 0.5) * 0.6);
      x.beginPath(); for (let a = 0; a < 5; a++) x.lineTo(cx + Math.cos(a * 1.26) * s * (0.5 + f()), cy + Math.sin(a * 1.26) * s * (0.5 + f())); x.fill();
    }
  });
}
function glitter(base, sparkle, n = 2600) {
  return design(base, (x, foil) => {
    const r = rnd(5);
    x.fillStyle = foil(sparkle);
    for (let k = 0; k < n; k++) { x.globalAlpha = 0.25 + r() * 0.75; const s = 1.5 + r() * 3; x.fillRect(r() * TW, r() * TH, s, s); }
    x.globalAlpha = 1;
  });
}
/** Copper lines meeting in a Y, with the panels between them in two dark tones. */
function facets(base, panel, line) {
  return design(base, (x, foil) => {
    const mx = TW / 2, my = TH * 0.5;
    if (!foil.mask) { x.fillStyle = panel; x.beginPath(); x.moveTo(0, TH * 0.2); x.lineTo(mx, my); x.lineTo(TW, TH * 0.2); x.lineTo(TW, 0); x.lineTo(0, 0); x.fill(); }
    x.strokeStyle = foil(line); x.lineWidth = 11; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(-10, TH * 0.185); x.lineTo(mx, my); x.lineTo(TW + 10, TH * 0.185); x.moveTo(mx, my); x.lineTo(mx, TH); x.stroke();
  });
}
/** Half-moon at the cuticle; with a line, it runs from the moon to the free edge. */
function moon(base, half, line) {
  return design(base, (x, foil) => {
    if (foil.mask) return;
    x.fillStyle = half;
    x.beginPath(); x.ellipse(TW / 2, TH, TW * 0.46, TH * 0.24, 0, Math.PI, 0); x.fill();
    if (line) x.fillRect(TW / 2 - 13, 0, 26, TH * 0.8);
  });
}
function split(top, bottom, stripe) {
  return design(top, (x, foil) => {
    if (!foil.mask) { x.fillStyle = bottom; x.fillRect(0, TH * 0.5, TW, TH); }
    x.fillStyle = foil(stripe); x.fillRect(0, TH * 0.5 - 8, TW, 16);
  });
}
function triangles(base, tri, fine) {
  return design(base, (x, foil) => {
    const cols = 2, rows = 5, w = TW / cols, h = TH / rows, r = rnd(7);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const cx = (j + 0.5) * w, cy = (i + 0.5) * h, up = (i + j) % 2 ? 1 : -1, s = 34 + r() * 16;
      x.beginPath(); x.moveTo(cx, cy - s * up); x.lineTo(cx + s, cy + s * 0.75 * up); x.lineTo(cx - s, cy + s * 0.75 * up); x.closePath();
      if (r() > 0.35) { x.fillStyle = foil(tri); x.fill(); } else { x.strokeStyle = foil(fine); x.lineWidth = 5; x.stroke(); }
    }
    x.fillStyle = foil(fine);
    for (let k = 0; k < 90; k++) { const s = 1.5 + r() * 3; x.fillRect(r() * TW, r() * TH, s, s); }
  });
}
function catEye(base, glow) {
  return design(base, (x, foil) => {
    if (foil.mask) return;
    const g = x.createLinearGradient(0, TH * 0.2, TW, TH * 0.6);
    g.addColorStop(0, 'transparent'); g.addColorStop(0.5, glow); g.addColorStop(1, 'transparent');
    x.fillStyle = g; x.fillRect(0, 0, TW, TH);
  });
}
/** Milky pearl: soft clouds of colour under a pale base. */
function clouds(base, tints, seed = 3) {
  return design(base, (x, foil) => {
    if (foil.mask) return;
    const r = rnd(seed);
    x.filter = 'blur(26px)';
    for (let k = 0; k < 12; k++) {
      x.fillStyle = tints[k % tints.length]; x.globalAlpha = 0.55;
      x.beginPath(); x.ellipse(r() * TW, r() * TH, 30 + r() * 60, 20 + r() * 34, r() * 3, 0, 7); x.fill();
    }
    x.filter = 'none'; x.globalAlpha = 1;
  });
}
function aurora(a, b, dots) {
  return (x, foil) => {
    if (!foil.mask) { const g = x.createLinearGradient(0, TH, TW, 0); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(0, 0, TW, TH); }
    if (dots) { x.fillStyle = foil(dots); [[0.5, 0.74, 9], [0.36, 0.8, 7], [0.64, 0.8, 7], [0.5, 0.85, 6]].forEach(([u, v, d]) => { x.beginPath(); x.arc(TW * u, TH * v, d, 0, 7); x.fill(); }); }
  };
}
function blocks(a, b) {
  return design(a, (x, foil) => { if (foil.mask) return; x.fillStyle = b; x.beginPath(); x.moveTo(0, TH); x.lineTo(TW, TH * 0.35); x.lineTo(TW, TH); x.fill(); });
}

// finish: gloss | chrome | satin | pearl | velvet. accents: which nails (0-4) wear the accent.
const DESIGNS = {
  Aries:       { finish: 'gloss', main: cuticleLine('#a80a16', '#e0b660') },
  Taurus:      { finish: 'gloss', main: fill('#7b9382'), accent: split('#7b9382', '#e8c2ba', '#c98f58'), accents: [1, 3] },
  Gemini:      { finish: 'chrome', main: fill('#a9abb3'), accent: blocks('#a9abb3', '#e3d983'), accents: [1, 3] },
  Cancer:      { finish: 'pearl', main: clouds('#d9e2f1', ['#93b3e4', '#ffffff', '#bcb2e6']), accent: clouds('#c9d8f1', ['#7fa5e0', '#ffffff', '#b3a7e6'], 8) },
  Leo:         { finish: 'chrome', main: fill('#d6a73a'), accent: fill('#f1d27a') },
  Virgo:       { finish: 'satin', main: moon('#606c40', '#dccba8'), accent: moon('#dccba8', '#606c40', true), accents: [1, 3] },
  Libra:       { finish: 'pearl', main: clouds('#e898aa', ['#f2bac6', '#dc8099']), accent: clouds('#b9a2dd', ['#d3c3ee', '#a48bd0']), accents: [1, 3] },
  Scorpio:     { finish: 'velvet', main: catEye('#4a0b1b', '#b8364f') },
  Sagittarius: { finish: 'gloss', main: fill('#3b1577'), accent: marble('#35bfc0', '#0d7f92', '#d4fbf7', '#e0b660') },
  Capricorn:   { finish: 'satin', main: fill('#40312c'), accent: facets('#40312c', '#33343a', '#e0a06c'), accents: [1, 3] },
  Aquarius:    { finish: 'gloss', main: triangles('#1733ab', '#dfe3ee', '#eef1f8'), accent: glitter('#8f97ae', '#ffffff') },
  Pisces:      { finish: 'chrome', main: aurora('#2f6b5e', '#b9a3e3', '#ffffff'), accent: aurora('#b9a3e3', '#2f6b5e', '#ffffff') },
};

/** Soft-edged white rectangle: a softbox whose reflection fades out instead of ending in a hard line. */
function softPanel() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.filter = 'blur(10px)'; x.fillStyle = '#fff'; x.fillRect(22, 22, 84, 84);
  return new THREE.CanvasTexture(c);
}

/**
 * A small photo studio for the lacquer to reflect: a dim room, a tall softbox up-left
 * in front, a strip light on the right and a warm bounce from below. Gloss then shows
 * soft product-shot highlights that follow the curve of the nail.
 */
let studio = null;
function makeStudio(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#3a3444');
  const map = softPanel();
  const panel = (w, h, x, y, z, k, tint = '#ffffff') => {
    const color = new THREE.Color(tint).multiplyScalar(k);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, map, blending: THREE.AdditiveBlending, transparent: true, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
  };
  panel(2.2, 6, -2.2, 1.4, 4, 5); // softbox
  panel(1.1, 7, 4, 0.5, 2.4, 4.5, '#ffe9cf'); // strip light
  panel(9, 3, 0, -4, 2, 0.9, '#ffd9b8'); // floor bounce
  panel(7, 3, 0, 5, 0.5, 1.6, '#d9d0ff'); // cool light from above
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.015).texture;
  pmrem.dispose();
  map.dispose();
  return env;
}

const FINISH = {
  gloss: { roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 },
  chrome: { roughness: 0.18, metalness: 0.8, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.5, iridescenceIOR: 1.5, envMapIntensity: 1.6 },
  satin: { roughness: 0.5, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.36 },
  pearl: { roughness: 0.24, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06, iridescence: 1, iridescenceIOR: 1.7 },
  velvet: { roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 },
};

function material(finish, draw) {
  const f = FINISH[finish];
  const map = canvasTexture(true, (x) => draw(x, Object.assign((c) => c, { mask: false })));
  // green = roughness, blue = metalness (three.js reads them from these channels)
  const surface = canvasTexture(false, (x) => {
    const level = (rough, metal) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
    x.fillStyle = level(f.roughness, f.metalness); x.fillRect(0, 0, TW, TH);
    draw(x, Object.assign(() => level(0.24, 1), { mask: true }));
  });
  const m = new THREE.MeshPhysicalMaterial({ transparent: true, ...f, roughness: 1, metalness: 1, map, roughnessMap: surface, metalnessMap: surface });
  if (studio) m.envMap = studio;
  return m;
}

/** Soft dark blob behind each nail, so the set sits in space instead of on the background. */
function shadowMaterial() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  x.filter = 'blur(14px)'; x.fillStyle = '#000';
  x.beginPath(); x.roundRect(34, 34, 60, 188, 30); x.fill();
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false });
}

// layout of the five nails: x offset, y lift, tilt (deg), size
const FAN = [[-2, -0.18, 14, 0.82], [-1, 0.06, 6, 0.95], [0, 0.14, 0, 1], [1, 0.06, -6, 0.95], [2, -0.18, -14, 0.82]];
const ACCENT = [3]; // by default only the ring-finger nail carries the accent design
const TURN = -0.12; // outer nails turn a little, so each one catches the light differently

export function createNailSet() {
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  group.add(tilt);
  const shadowMat = shadowMaterial(), shadowGeo = new THREE.PlaneGeometry(1.35, 2.9);
  const nails = FAN.map(([x, y, rz, s]) => {
    const mesh = new THREE.Mesh(nailGeometry());
    mesh.position.set(x * 0.92, y, 0);
    mesh.rotation.z = (rz * Math.PI) / 180;
    mesh.scale.setScalar(s);
    mesh.userData.fan = [x * 0.92, y, (rz * Math.PI) / 180];
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.set(0.1, 0, -0.35);
    mesh.userData.shadow = shadow;
    shadow.renderOrder = -1;
    mesh.add(shadow);
    tilt.add(mesh);
    return mesh;
  });
  const mats = {};
  let sign = null, shapeF = -1;

  function setSign(name) {
    if (name === sign) return;
    sign = name;
    const d = DESIGNS[name];
    const accents = d.accents || ACCENT;
    if (!mats[name]) {
      const main = material(d.finish, d.main);
      mats[name] = [main, d.accent ? material(d.finish, d.accent) : main];
    }
    nails.forEach((m, i) => { m.material = mats[name][accents.includes(i) ? 1 : 0]; });
  }

  /** f: float index into order (shape names); the nails morph between neighbours. */
  let lastOrder = null;
  function setShape(f, order = SHAPE_ORDER) {
    if (Math.abs(f - shapeF) < 1e-4 && order === lastOrder) return;
    shapeF = f; lastOrder = order;
    const a = Math.floor(f), b = Math.min(a + 1, order.length - 1), t = f - a;
    const A = POS[order[a]], B = POS[order[b]];
    const len = BED + SH[order[a]].E + (SH[order[b]].E - SH[order[a]].E) * t;
    nails.forEach((m) => {
      const p = m.geometry.attributes.position.array;
      for (let k = 0; k < p.length; k++) p[k] = A[k] + (B[k] - A[k]) * t;
      m.geometry.attributes.position.needsUpdate = true;
      m.geometry.computeVertexNormals();
      m.userData.shadow.scale.y = len / 2.13; // 2.13: height of the blob in its plane
      m.userData.shadow.position.y = len / 2 - 1.05; // under the middle of the nail, a touch lower
    });
  }

  function setOpacity(o) {
    group.visible = o > 0.01;
    Object.values(mats).flat().forEach((m) => { m.opacity = o; m.depthWrite = o > 0.98; });
    shadowMat.opacity = o * 0.55;
  }

  function lightStudio(stage) {
    if (studio) return;
    studio = makeStudio(stage.renderer);
    Object.values(mats).flat().forEach((m) => { m.envMap = studio; m.needsUpdate = true; });
  }

  /** Fit into a screen box; px = height of the middle nail's longest shape. */
  function place(stage, x, y, h, o, now, mx = 0, my = 0, reduce = false) {
    if (o > 0) lightStudio(stage);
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
      m.rotation.set(0, TURN * x * k, rz * k);
      m.visible = true;
    });
  }

  /**
   * A still picture of the current sign's nails, for the artist cards. poses: one
   * [x, y, turn (deg), size] per nail or null to leave it out, in units of the picture's
   * width from its centre. It draws on the page's own canvas, so call it at the start of a
   * frame: place(), setSpread() and setShape() then put the set back before anyone sees it.
   */
  const CAM = 1; // three.js layer that only this set and the lights are on
  tilt.traverse((o) => o.layers.enable(CAM));
  function picture(stage, shape, poses, paintBackdrop) {
    const { renderer, scene } = stage, gl = renderer.domElement, ratio = renderer.getPixelRatio();
    const w = Math.floor(Math.min(720, gl.width, gl.height * 0.8)), h = Math.floor(w * 1.25);
    lightStudio(stage);
    scene.traverse((o) => { if (o.isLight) o.layers.enable(CAM); });
    const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 50);
    cam.position.z = 1.25 / 2 / Math.tan((12 * Math.PI) / 180); // the picture is 1 unit wide
    cam.layers.set(CAM);
    setShape(0, [shape, shape]);
    setOpacity(1);
    shadowMat.opacity = 0.4;
    group.position.set(0, 0, 0); group.rotation.set(0, 0, 0); group.scale.setScalar(1);
    tilt.rotation.set(-0.12, 0, 0);
    const sizes = nails.map((m) => m.scale.x);
    nails.forEach((m, i) => {
      const p = poses[i];
      m.visible = !!p;
      if (!p) return;
      m.position.set(p[0], p[1], 0);
      m.rotation.set(0, 0, (p[2] * Math.PI) / 180);
      m.scale.setScalar(p[3]);
    });
    renderer.setViewport(0, 0, w / ratio, h / ratio);
    renderer.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    paintBackdrop(x, w, h);
    x.drawImage(gl, 0, gl.height - h, w, h, 0, 0, w, h);
    renderer.setViewport(0, 0, gl.width / ratio, gl.height / ratio);
    nails.forEach((m, i) => { m.scale.setScalar(sizes[i]); m.visible = true; });
    return c.toDataURL('image/jpeg', 0.9);
  }

  setShape(0);
  return { group, setSign, setShape, setSpread, place, picture };
}
