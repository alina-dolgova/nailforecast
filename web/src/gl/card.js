import * as THREE from 'three';
import { YEAR } from '../data.js';

/**
 * A tarot card: the front shows this month's manicure photo under an arch,
 * the sign's glyph above and its name below; the back is a gold sun on night blue.
 * Size: 1 × 1.72 units, so a screen box of w px means scale w.
 */
const W = 1, H = 1.72, R = 0.07, D = 0.018;
const CW = 600, CH = Math.round(CW * H); // canvas
const GOLD = '#d8b46a', NIGHT = '#14122b';

function rounded() {
  const s = new THREE.Shape(), x = -W / 2, y = -H / 2;
  s.moveTo(x + R, y);
  s.lineTo(x + W - R, y); s.quadraticCurveTo(x + W, y, x + W, y + R);
  s.lineTo(x + W, y + H - R); s.quadraticCurveTo(x + W, y + H, x + W - R, y + H);
  s.lineTo(x + R, y + H); s.quadraticCurveTo(x, y + H, x, y + H - R);
  s.lineTo(x, y + R); s.quadraticCurveTo(x, y, x + R, y);
  return s;
}

function faceGeometry(shape) {
  const g = new THREE.ShapeGeometry(shape, 10);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  return g;
}

function canvas() {
  const c = document.createElement('canvas');
  c.width = CW; c.height = CH;
  return c;
}
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function frame(x) {
  x.fillStyle = NIGHT;
  x.fillRect(0, 0, CW, CH);
  const g = x.createRadialGradient(CW / 2, CH * 0.45, 40, CW / 2, CH * 0.45, CH * 0.7);
  g.addColorStop(0, '#2c2560'); g.addColorStop(1, NIGHT);
  x.fillStyle = g; x.fillRect(0, 0, CW, CH);
  x.strokeStyle = GOLD;
  x.lineWidth = 4; x.strokeRect(18, 18, CW - 36, CH - 36);
  x.lineWidth = 1.5; x.strokeRect(30, 30, CW - 60, CH - 60);
  // corner stars
  [[30, 30], [CW - 30, 30], [30, CH - 30], [CW - 30, CH - 30]].forEach(([a, b]) => star(x, a, b, 12));
}
function star(x, cx, cy, r) {
  x.fillStyle = GOLD;
  x.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, rr = k % 2 ? r * 0.35 : r;
    x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  x.fill();
}

function drawFront(x, sign, img, month) {
  frame(x);
  // glyph in a ring
  x.strokeStyle = GOLD; x.lineWidth = 2;
  x.beginPath(); x.arc(CW / 2, 96, 46, 0, 7); x.stroke();
  x.save();
  const sc = 2.7;
  x.translate(CW / 2 - 12 * sc, 96 - 12 * sc); x.scale(sc, sc);
  x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round';
  x.stroke(new Path2D(sign.glyph));
  x.restore();
  // the photo under an arch
  const L = 62, Rr = CW - 62, T = 168, B = CH - 150, rad = (Rr - L) / 2;
  const arch = new Path2D();
  arch.moveTo(L, B); arch.lineTo(L, T + rad); arch.arc(CW / 2, T + rad, rad, Math.PI, 0); arch.lineTo(Rr, B); arch.closePath();
  x.save();
  x.clip(arch);
  if (img && img.naturalWidth) {
    const bw = Rr - L, bh = B - T, s = Math.max(bw / img.naturalWidth, bh / img.naturalHeight) * 1.08;
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    x.drawImage(img, L + (bw - w) / 2, T + (bh - h) / 2, w, h);
  } else {
    x.fillStyle = sign.colors[0][0]; x.fill(arch);
  }
  x.restore();
  x.strokeStyle = GOLD; x.lineWidth = 4; x.stroke(arch);
  // name
  x.fillStyle = GOLD; x.textAlign = 'center';
  x.font = '800 46px Unbounded, sans-serif';
  const name = sign.name.toUpperCase();
  const fit = Math.min(1, (CW - 120) / x.measureText(name).width);
  x.save(); x.translate(CW / 2, CH - 84); x.scale(fit, 1); x.fillText(name, 0, 0); x.restore();
  x.font = '500 24px Onest, sans-serif';
  x.fillText(`${month} ${YEAR}`, CW / 2, CH - 48);
}

function drawBack(x) {
  frame(x);
  const cx = CW / 2, cy = CH / 2;
  x.strokeStyle = GOLD;
  for (let k = 0; k < 36; k++) {
    const a = (k * Math.PI) / 18, r1 = 120, r2 = k % 2 ? 190 : 250;
    x.lineWidth = k % 2 ? 1.5 : 3;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); x.stroke();
  }
  x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 108, 0, 7); x.stroke();
  x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, 94, 0, 7); x.stroke();
  // the brand's nail drop
  x.save(); x.translate(cx - 32 * 2.2, cy - 30 * 2.2); x.scale(2.2, 2.2);
  x.fillStyle = GOLD; x.fill(new Path2D('M32 14c6 0 9 6 9 15v10a9 9 0 0 1-18 0V29c0-9 3-15 9-15z'));
  x.restore();
  for (let k = 0; k < 40; k++) {
    const a = k * 2.4, r = 290 + ((k * 37) % 180);
    const px = cx + Math.cos(a) * r * 0.85, py = cy + Math.sin(a) * r * 1.3;
    if (px > 50 && px < CW - 50 && py > 50 && py < CH - 50) star(x, px, py, 3 + (k % 3) * 2);
  }
}

export function createCard() {
  const shape = rounded();
  const face = faceGeometry(shape);
  const fc = canvas(), bc = canvas();
  const ft = texture(fc), bt = texture(bc);
  drawBack(bc.getContext('2d'));

  const frontMat = new THREE.MeshBasicMaterial({ map: ft, transparent: true, toneMapped: false });
  const backMat = new THREE.MeshBasicMaterial({ map: bt, transparent: true, toneMapped: false });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8b46a, metalness: 1, roughness: 0.3, transparent: true });
  const front = new THREE.Mesh(face, frontMat);
  front.position.z = D / 2 + 0.001;
  const back = new THREE.Mesh(face, backMat);
  back.rotation.y = Math.PI;
  back.position.z = -D / 2 - 0.001;
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false, curveSegments: 10 }), edgeMat);
  edge.position.z = -D / 2;

  const spin = new THREE.Group();
  spin.add(front, back, edge);
  const group = new THREE.Group();
  group.add(spin);
  group.visible = false;

  let key = '', img = null, sign = null, month = '';
  function setSign(s, photo, m) {
    const k = `${s.name}|${photo}`;
    if (k === key) return;
    key = k; sign = s; month = m;
    img = new Image();
    if (/^https?:/.test(photo)) img.crossOrigin = 'anonymous';
    const mine = img;
    img.onload = () => { if (mine === img) repaint(); };
    img.src = photo;
    repaint();
  }
  function repaint() {
    if (!sign) return;
    drawFront(fc.getContext('2d'), sign, img, month);
    ft.needsUpdate = true;
    drawBack(bc.getContext('2d'));
    bt.needsUpdate = true;
  }

  /** s: { x, y, w (px), ry, rx, rz (deg), op } */
  function place(stage, s) {
    group.visible = s.op > 0.01;
    if (!group.visible) return;
    stage.toWorld(s.x, s.y, 0, group.position);
    group.scale.setScalar(s.w / W);
    const d = Math.PI / 180;
    spin.rotation.set((s.rx || 0) * d, (s.ry || 0) * d, -(s.rz || 0) * d, 'ZYX');
    [frontMat, backMat, edgeMat].forEach((m) => { m.opacity = s.op; m.depthWrite = s.op > 0.98; });
  }
  function hide() { group.visible = false; }

  /** The front of the card as a PNG file, to keep or share. */
  const save = () => new Promise((done, fail) => {
    fc.toBlob((b) => {
      if (!b) { fail(new Error('The card could not be turned into a picture')); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `${sign.name}-${month}-${YEAR}-nails.png`.toLowerCase();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      done();
    }, 'image/png');
  });

  return { group, setSign, repaint, place, hide, save };
}
