import * as THREE from 'three';
import { MONTH, YEAR } from '../data.js';

const GOLD = '#d8b46a';
const TEX = 1024; // drawing units
// Phones get half-size textures: 12 medallions x 2 faces x (colour + height) add up fast.
const PX = matchMedia('(max-width: 820px)').matches ? 512 : 1024;

/** The gold coin body: a lathe profile with a raised rim and a recessed face. */
function bodyGeometry() {
  const T = 0.13;
  const prof = [
    [0, T * 0.55], [0.79, T * 0.55], [0.81, T * 0.95], [0.97, T], [1, T * 0.7],
    [1, -T * 0.7], [0.97, -T], [0.81, -T * 0.95], [0.79, -T * 0.55], [0, -T * 0.55],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(prof, 128);
  g.rotateX(Math.PI / 2);
  return g;
}

const BODY = bodyGeometry();
const FACE = new THREE.CircleGeometry(0.8, 128);
export const FACE_Z = 0.13 * 0.55 + 0.002;

function canvas2d() {
  const c = document.createElement('canvas');
  c.width = c.height = PX;
  const x = c.getContext('2d');
  x.scale(PX / TEX, PX / TEX);
  return [c, x];
}

function dots(x, r, n, rad, col) {
  x.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    x.beginPath();
    x.arc(TEX / 2 + Math.cos(a) * r, TEX / 2 + Math.sin(a) * r, rad, 0, 7);
    x.fill();
  }
}

function glyph(x, path, scale, color, width) {
  x.save();
  x.translate(TEX / 2 - 12 * scale, TEX / 2 - 12 * scale);
  x.scale(scale, scale);
  x.strokeStyle = color;
  x.lineWidth = width / scale;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  x.stroke(new Path2D(path));
  x.restore();
}

/** Front face: deep enamel with a gold glyph. Returns colour + height maps. */
function frontMaps(sign) {
  const [c, x] = canvas2d();
  const g = x.createRadialGradient(TEX * 0.4, TEX * 0.35, 0, TEX / 2, TEX / 2, TEX / 2);
  // enamel in the sign's own colour, so the arc reads as twelve different months of lacquer
  const mix = (to, k) => `#${new THREE.Color(sign.flav).lerp(new THREE.Color(to), k).getHexString()}`;
  g.addColorStop(0, mix('#ffffff', 0.16));
  g.addColorStop(0.65, sign.flav);
  g.addColorStop(1, mix('#0c0a1c', 0.7));
  x.fillStyle = g;
  x.fillRect(0, 0, TEX, TEX);
  x.strokeStyle = GOLD; x.lineWidth = 10;
  x.beginPath(); x.arc(TEX / 2, TEX / 2, TEX * 0.45, 0, 7); x.stroke();
  dots(x, TEX * 0.41, 84, 4.5, GOLD);
  glyph(x, sign.glyph, 21, GOLD, 30);

  const [h, y] = canvas2d();
  y.fillStyle = '#000'; y.fillRect(0, 0, TEX, TEX);
  y.strokeStyle = '#fff'; y.lineWidth = 10;
  y.beginPath(); y.arc(TEX / 2, TEX / 2, TEX * 0.45, 0, 7); y.stroke();
  dots(y, TEX * 0.41, 84, 4.5, '#fff');
  y.filter = 'blur(6px)';
  glyph(y, sign.glyph, 21, '#fff', 34);
  y.filter = 'none';
  glyph(y, sign.glyph, 21, '#fff', 22);
  return [c, h];
}

/** Back face: the month's three colours as lacquer drops, with the month around the edge. */
function backMaps(sign) {
  const [c, x] = canvas2d();
  x.fillStyle = '#f5efe6';
  x.fillRect(0, 0, TEX, TEX);
  x.strokeStyle = GOLD; x.lineWidth = 10;
  x.beginPath(); x.arc(TEX / 2, TEX / 2, TEX * 0.45, 0, 7); x.stroke();
  const pos = [[0.5, 0.4, 0.17], [0.34, 0.63, 0.12], [0.66, 0.63, 0.12]];
  sign.colors.forEach(([hex], i) => {
    const [px, py, pr] = pos[i];
    const gx = x.createRadialGradient(TEX * (px - pr * 0.35), TEX * (py - pr * 0.4), 2, TEX * px, TEX * py, TEX * pr);
    gx.addColorStop(0, 'rgba(255,255,255,.75)');
    gx.addColorStop(0.25, hex);
    gx.addColorStop(1, hex);
    x.fillStyle = gx;
    x.beginPath(); x.arc(TEX * px, TEX * py, TEX * pr, 0, 7); x.fill();
    x.lineWidth = 4; x.strokeStyle = 'rgba(20,18,43,.25)'; x.stroke();
  });
  x.fillStyle = '#14122b';
  x.font = `800 ${TEX * 0.05}px Unbounded, sans-serif`;
  x.textAlign = 'center';
  x.fillText(`${MONTH} ${YEAR}`.toUpperCase(), TEX / 2, TEX * 0.85);

  const [h, y] = canvas2d();
  y.fillStyle = '#000'; y.fillRect(0, 0, TEX, TEX);
  y.strokeStyle = '#fff'; y.lineWidth = 10;
  y.beginPath(); y.arc(TEX / 2, TEX / 2, TEX * 0.45, 0, 7); y.stroke();
  pos.forEach(([px, py, pr]) => {
    const gy = y.createRadialGradient(TEX * px, TEX * py, 0, TEX * px, TEX * py, TEX * pr);
    gy.addColorStop(0, '#fff'); gy.addColorStop(1, '#333');
    y.fillStyle = gy; y.beginPath(); y.arc(TEX * px, TEX * py, TEX * pr, 0, 7); y.fill();
  });
  return [c, h];
}

function tex(canvas, color) {
  const t = new THREE.CanvasTexture(canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A medallion of radius 1 (world units), centred at the origin, face toward +z. */
export function createMedallion(sign) {
  const group = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({
    color: GOLD, metalness: 1, roughness: 0.26, clearcoat: 0.4, transparent: true,
  });
  const body = new THREE.Mesh(BODY, gold);

  const [fc, fh] = frontMaps(sign);
  const front = new THREE.Mesh(FACE, new THREE.MeshPhysicalMaterial({
    map: tex(fc, true), bumpMap: tex(fh), bumpScale: 5, metalness: 0.55, roughness: 0.32,
    clearcoat: 1, clearcoatRoughness: 0.12, transparent: true,
  }));
  front.position.z = FACE_Z;

  const backMat = new THREE.MeshPhysicalMaterial({
    bumpScale: 4, metalness: 0.1, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true,
  });
  const back = new THREE.Mesh(FACE, backMat);
  back.position.z = -FACE_Z;
  back.rotation.y = Math.PI;
  const paintBack = (s) => {
    const [bc, bh] = backMaps(s);
    backMat.map?.dispose(); backMat.bumpMap?.dispose();
    backMat.map = tex(bc, true); backMat.bumpMap = tex(bh);
    backMat.needsUpdate = true;
  };
  paintBack(sign);

  // Soft contact shadow, a separate plane behind the coin.
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const sx = sc.getContext('2d');
  const sg = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  sg.addColorStop(0, 'rgba(8,6,20,.6)'); sg.addColorStop(1, 'rgba(8,6,20,0)');
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 2.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }),
  );
  shadow.renderOrder = -1;

  const coin = new THREE.Group();
  coin.add(body, front, back);
  coin.rotation.order = 'ZYX';
  group.add(shadow, coin);

  const mats = [gold, front.material, backMat];
  return {
    group, coin, shadow, sign, mats, paintBack,
    hit: [body, front, back],
    setOpacity(o) {
      group.visible = o > 0.01;
      mats.forEach((m) => { m.opacity = o; m.depthWrite = o > 0.98; });
      shadow.material.opacity = o * 0.8;
    },
  };
}

/**
 * Place a medallion from a screen-space state:
 * {x, y, d (diameter px), rz, ry, rx (deg), z, op, shadow}
 */
export function placeMedallion(m, s, stage) {
  stage.toWorld(s.x, s.y, s.z || 0, m.group.position);
  const r = s.d / 2;
  m.coin.scale.setScalar(r);
  m.coin.rotation.set(((s.rx || 0) * Math.PI) / 180, ((s.ry || 0) * Math.PI) / 180, (-(s.rz || 0) * Math.PI) / 180);
  m.shadow.position.set(0, -r * 0.12, -r * 0.6);
  m.shadow.scale.set(r * Math.max(0.35, Math.abs(Math.cos(((s.ry || 0) * Math.PI) / 180))), r, 1);
  m.shadow.visible = (s.shadow ?? 1) > 0.01;
  m.setOpacity(s.op ?? 1);
  if (m.shadow.visible) m.shadow.material.opacity = (s.op ?? 1) * 0.8 * (s.shadow ?? 1);
}
