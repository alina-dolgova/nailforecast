import * as THREE from 'three';

/**
 * Procedural nails for the hand model.
 * Each nail is a curved grid: on the nail bed every point is ray-cast down onto
 * the finger so the lacquer hugs it; past the fingertip (the free edge) the last
 * cross-section is carried on and bent slightly down. The outline comes from the shape.
 *
 * E: free-edge length beyond the tip; tip: how the end closes;
 * taper: how much the free edge narrows; round: how rounded the end corners are.
 */
export const SHAPE_PARAMS = {
  'square':      { E: 0.11, tip: 'flat', taper: 0, round: 0.05 },
  'soft square': { E: 0.11, tip: 'flat', taper: 0, round: 0.45 },
  'oval':        { E: 0.13, tip: 'ellipse', taper: 0.05, round: 0 },
  'almond':      { E: 0.26, tip: 'point', taper: 0.55, round: 0.35 },
  'stiletto':    { E: 0.42, tip: 'point', taper: 1, round: 0.02 },
  'ballerina':   { E: 0.32, tip: 'flat', taper: 0.42, round: 0.2 },
};

const BED = 0.36; // nail bed length (model units)
const LIFT = 0.014; // lacquer thickness above the skin

/** Half-width factor (0..1) at distance u from the cuticle. */
function widthAt(u, sh) {
  let f = 1;
  const b = u / BED;
  if (b < 0.18) { const q = b / 0.18; f = Math.sqrt(1 - (1 - q) * (1 - q)); } // round cuticle
  if (u > BED) {
    const e = (u - BED) / sh.E;
    if (sh.tip === 'ellipse') {
      f = Math.sqrt(Math.max(0, 1 - e * e));
    } else if (sh.tip === 'point') {
      f = (1 - e * sh.taper) * (1 - e ** 3 * (1 - sh.taper));
      if (e > 1 - sh.round) { const q = (e - (1 - sh.round)) / sh.round; f *= Math.sqrt(Math.max(0, 1 - q * q)); }
    } else {
      f = 1 - e * sh.taper;
      if (e > 1 - sh.round) { const q = (e - (1 - sh.round)) / Math.max(sh.round, 0.001); f *= Math.sqrt(Math.max(0, 1 - q * q * 0.9)); }
    }
  }
  return Math.max(f, 0);
}

/** @param skin mesh at identity transform; @param f finger frame {tip, A, U, hw} */
export function buildNail(skin, f, shapeName) {
  const sh = SHAPE_PARAMS[shapeName];
  const L = BED + sh.E, NS = 48, NT = 18;
  const S = new THREE.Vector3().crossVectors(f.U, f.A).normalize();
  const down = f.U.clone().negate();
  const ray = new THREE.Raycaster();
  const base = f.tip.clone().addScaledVector(f.A, -BED);
  const flat = (u, t, hw) => base.clone().addScaledVector(f.A, u).addScaledVector(S, t * hw);
  const rows = [];
  let last = null;

  for (let i = 0; i <= NS; i++) {
    const u = (L * i) / NS;
    const hw = widthAt(u, sh) * f.hw;
    const row = [];
    let onBed = u <= BED - 0.005;
    for (let j = 0; j <= NT && onBed; j++) {
      const p0 = flat(u, -1 + (2 * j) / NT, hw);
      ray.set(p0.addScaledVector(f.U, 0.6), down);
      const hit = ray.intersectObject(skin, false)[0];
      if (!hit) { onBed = false; break; }
      row.push(hit.point.addScaledVector(f.U, LIFT));
    }
    if (onBed) {
      last = { u, hw, d: row.map((p, j) => p.clone().sub(flat(u, -1 + (2 * j) / NT, hw)).dot(f.U)) };
    } else {
      row.length = 0;
      for (let j = 0; j <= NT; j++) {
        const lift = last ? last.d[j] * (hw / Math.max(last.hw, 1e-4)) : 0;
        const du = u - (last ? last.u : 0);
        row.push(flat(u, -1 + (2 * j) / NT, hw).addScaledVector(f.U, lift - 0.35 * du * du));
      }
    }
    rows.push(row);
  }

  const pos = [], idx = [];
  rows.forEach((r) => r.forEach((p) => pos.push(p.x, p.y, p.z)));
  for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
    const a = i * (NT + 1) + j, b = a + 1, c = a + NT + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Fingertips of the CGTrader "Male Hand Base Mesh" (model units, before slimming).
const TIPS = {
  pinky: [6.053, 3.147, -0.96], ring: [6.398, 3.098, -0.43], middle: [6.597, 3.077, 0.07],
  index: [6.4, 3.097, 0.63], thumb: [5.262, 2.1, 1.05],
};

/** Axis (A), up (U) and half-width of each fingertip, measured from the mesh. */
export function fingerFrames(geo, slim) {
  const P = geo.attributes.position, v = new THREE.Vector3(), out = {};
  for (const [name, t0] of Object.entries(TIPS)) {
    const t = [t0[0], t0[1] * slim.y, t0[2] * slim.z];
    const T = new THREE.Vector3(...t);
    const isRing = (p) => {
      const d = p.distanceTo(T);
      if (d < 0.42 || d > 0.56) return false;
      return name === 'thumb' ? p.z > 0.66 && p.y < 2.6 : Math.abs(p.z - t[2]) < 0.15 && p.y > 2.6 && p.x < t[0];
    };
    const ring = [];
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (isRing(v)) ring.push(v.clone()); }
    const c = ring.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(ring.length || 1);
    const A = T.clone().sub(c).normalize();
    const up = name === 'thumb' ? new THREE.Vector3(0.2, 0.3, 0.93) : new THREE.Vector3(0, 1, 0);
    const U = up.addScaledVector(A, -up.dot(A)).normalize();
    const S = new THREE.Vector3().crossVectors(U, A).normalize();
    const w = ring.reduce((m, p) => Math.max(m, Math.abs(p.clone().sub(c).dot(S))), 0);
    out[name] = { tip: T.addScaledVector(A, -0.03), A, U, hw: Math.min(w * 0.78, 0.12) };
  }
  return out;
}
