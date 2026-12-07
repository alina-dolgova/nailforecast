import Lenis from 'lenis';
import * as THREE from 'three';
import { SIGNS, SHAPES, MONTH, YEAR, photoUrl, currentSignIndex, loadLiveForecast } from './data.js';
import { createStage } from './gl/stage.js';
import { createMedallion, placeMedallion } from './gl/medallion.js';
import { createHand } from './gl/hand.js';
import { createStorm } from './gl/storm.js';

/* ---------- helpers ---------- */
const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (n, m) => ((n % m) + m) % m;
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const sine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** CSS cubic-bezier as a function of t (solved per call). */
function bezier(x1, y1, x2, y2) {
  const bx = (t) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
  const by = (t) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
  return (x) => {
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 24; i++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; }
    return by(t);
  };
}
const glide = bezier(0.25, 0.75, 0.2, 1);
const sweep = bezier(0.16, 1, 0.3, 1);

/* ---------- 3D stage ---------- */
const stage = createStage($('gl'));
const meds = SIGNS.map((s) => {
  const m = createMedallion(s);
  stage.scene.add(m.group);
  return m;
});
const storm = createStorm();
stage.scene.add(storm.group);
let hand = null;

const data = SIGNS.map((s) => ({ ...s })); // live forecasts replace these entries
const hero = $('signs'), fc = $('forecast'), tryOn = $('hand');

/* ---------- arc ---------- */
// |k| slots: dx, dy, diameter (in u), tilt rz, turn ry (deg)
const SLOTS = [[0, 0, 250, 0, 0], [222, 22, 182, 4, 18], [398, 48, 160, 8, 28], [560, 86, 142, 12, 36], [706, 128, 128, 15, 42]];
let target = currentSignIndex(); // integer arc index of the selected medallion (any integer)
let pos = target - 2.6; // float: arc index at the centre
let cur = mod(target, 12); // committed sign
let slide = null; // {from, to, t0, dur, committed}
let lastInteract = performance.now();
let autoplay = !reduce && innerWidth >= 820;
let entered = false;

function layout() {
  const r = hero.getBoundingClientRect();
  const vw = stage.size.w;
  const phone = vw < 820;
  const u = phone ? Math.min(vw / 560, r.height / 980) : Math.min(vw / 1440, r.height / 900);
  return { u, spread: phone ? 1.02 : 1, cx: vw / 2, cy: r.top + r.height * (phone ? 0.42 : 0.47), r };
}

function arcState(k, L) {
  const a = Math.min(Math.abs(k), 4), i = Math.floor(a), f = a - i;
  const A = SLOTS[i], B = SLOTS[Math.min(i + 1, 4)], g = (j) => lerp(A[j], B[j], f), sg = Math.sign(k);
  return {
    x: L.cx + sg * g(0) * L.u * L.spread, y: L.cy + g(1) * L.u, d: g(2) * L.u,
    rz: sg * g(3), ry: -sg * g(4), rx: 0, z: -a * 40 * L.u,
    op: a < 3.3 ? 1 : clamp(1 - (a - 3.3) / 0.6), shadow: 1,
  };
}

/** Arc index currently showing sign s (the one in the window around pos). */
function arcIndexOf(s) {
  const lo = Math.floor(pos) - 5;
  return lo + mod(s - lo, 12);
}

function goTo(to) {
  lastInteract = performance.now();
  if (to === target && !slide) return;
  const prev = target;
  target = to;
  if (reduce) { pos = to; commit(mod(to, 12), Math.sign(to - prev)); return; }
  const dist = Math.abs(to - pos);
  slide = { from: pos, to, t0: performance.now(), dur: 650 + 160 * Math.max(0, dist - 1), dir: Math.sign(to - prev) || 1, committed: false };
}

/* ---------- colour reveal ---------- */
const reveal = hero.querySelector('.reveal');
let rv = null;
function startReveal(color) {
  finishReveal();
  reveal.style.setProperty('--rv', color);
  if (reduce) { finishReveal(); return; }
  rv = { color, t0: performance.now() };
}
function finishReveal() {
  const c = rv ? rv.color : reveal.style.getPropertyValue('--rv');
  if (c && c !== 'transparent') document.documentElement.style.setProperty('--flav', c);
  reveal.style.setProperty('--rv', 'transparent');
  reveal.style.maskImage = reveal.style.webkitMaskImage = '';
  rv = null;
}
function stepReveal(now, L) {
  if (!rv) return;
  const t = clamp((now - rv.t0) / 420);
  const r = L.r;
  const far = Math.max(...[[0, 0], [r.width, 0], [0, r.height], [r.width, r.height]].map(([x, y]) => Math.hypot(x - L.cx, y - (L.cy - r.top))));
  const R = far * 1.45 * glide(t), f = Math.max(60, 0.35 * R);
  const m = `radial-gradient(circle at ${L.cx}px ${L.cy - r.top}px, #000 ${Math.max(0, R - f)}px, transparent ${R}px)`;
  reveal.style.maskImage = reveal.style.webkitMaskImage = m;
  if (t >= 1) finishReveal();
}

/* ---------- title letter-rise ---------- */
const titleEl = $('title');
function lettersHTML(text) {
  return text.split(' ').map((w) => `<span class="w">${[...w].map((ch) => `<span class="l">${esc(ch)}</span>`).join('')}</span>`).join(' ');
}
function setTitle(text, dir = 1) {
  const old = [...titleEl.querySelectorAll('.l')];
  if (reduce || !old.length) { titleEl.innerHTML = lettersHTML(text); return; }
  old.forEach((l, i) => l.animate(
    [{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${-110 * dir}%)`, opacity: 0 }],
    { duration: 300, delay: i * 11, easing: 'cubic-bezier(.45,0,.75,.3)', fill: 'forwards' },
  ));
  setTimeout(() => {
    titleEl.innerHTML = lettersHTML(text);
    titleEl.querySelectorAll('.l').forEach((l, i) => l.animate(
      [{ transform: `translateY(${110 * dir}%)`, opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 620, delay: 120 + i * 22, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' },
    ));
  }, 140);
}
function crossfade(el, apply, outMs = 220) {
  if (reduce) { apply(); return; }
  el.classList.remove('swap-in');
  el.classList.add('swap-out');
  setTimeout(() => { apply(); el.classList.remove('swap-out'); void el.offsetWidth; el.classList.add('swap-in'); }, outMs + 40);
}

/* ---------- sign UI ---------- */
const signRow = $('signrow');
signRow.innerHTML = SIGNS.map((s, i) => `<button type="button" data-i="${i}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${s.glyph}"/></svg>${s.name}</button>`).join('');
signRow.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const s = +b.dataset.i;
  // nearest arc index with this sign
  const base = Math.round(pos), d = mod(s - base + 6, 12) - 6;
  goTo(base + d);
});
$('prev').addEventListener('click', () => goTo(target - 1));
$('next').addEventListener('click', () => goTo(target + 1));
$('show').addEventListener('click', () => scrollToEl(fc));
const autoBtn = $('auto');
autoBtn.setAttribute('aria-pressed', String(autoplay));
autoBtn.addEventListener('click', () => { autoplay = !autoplay; autoBtn.setAttribute('aria-pressed', String(autoplay)); lastInteract = performance.now(); });

function commit(i, dir = 1) {
  const changed = i !== cur || !titleEl.textContent;
  cur = i;
  const s = data[i];
  if (changed) {
    setTitle(s.name, dir || 1);
    crossfade($('count'), () => { $('count').textContent = String(i + 1).padStart(2, '0'); });
    $('dates').textContent = s.dates;
    startReveal(s.flav);
  }
  signRow.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.i === i)));
  const active = signRow.querySelector(`[data-i="${i}"]`);
  if (active && signRow.scrollWidth > signRow.clientWidth) signRow.scrollTo({ left: active.offsetLeft - signRow.clientWidth / 2 + active.offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' });
  renderSign(s);
  loadLiveForecast(SIGNS[i]).then((live) => {
    if (live === SIGNS[i] || cur !== i) return;
    data[i] = live;
    meds[i].paintBack(live);
    renderSign(live);
  });
}

function renderSign(s) {
  const label = `${s.name} · ${MONTH}`;
  $('fcEyebrow').textContent = label;
  $('tryEyebrow').textContent = label;
  $('artHead').textContent = `Get your ${s.name} nails`;
  $('show').textContent = `Show my ${MONTH} nails`;
  renderStep(step, true);
  renderShapes(s);
  $('swline').innerHTML = s.colors.slice(0, 2).map(([hex, n], i) => `<span><i style="background:${esc(hex)}"></i>${esc(n)}${i ? ' accent' : ''}</span>`).join('');
  renderCards(s);
  storm.setColors(s.colors[0][0], s.colors[1][0]);
  if (hand) { hand.setColors(s.colors[0][0], s.colors[1][0]); hand.setShape(s.shapes[0]); markShape(); }
}

/* ---------- forecast steps ---------- */
const STEP_ANGLE = [0, 180, 360, 720];
let step = 0, flip = { from: 0, to: 0, t0: 0, dur: 0 }, angle = 0;

function stepContent(n, s) {
  if (n === 0) return ['Your colours', s.colors.map(([hex, name]) => `<div class="swatch"><i style="background:${esc(hex)}"></i><div><b>${esc(name)}</b><span>${esc(hex.toUpperCase())}</span></div></div>`).join('')];
  if (n === 1) return ['The look', `<p>${esc(s.style)}</p>`];
  if (n === 2) return ['Your shape', `<ul class="tags">${s.shapes.map((x, i) => `<li class="${i ? '' : 'best'}">${esc(cap(x))}${i ? '' : ' · best'}</li>`).join('')}</ul><p style="margin-top:16px">Try every shape on the hand below.</p>`];
  return ['Wear it with', `<ul class="tags">${s.outfits.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`];
}
function renderStep(n, quiet = false) {
  const [head, body] = stepContent(n, data[cur]);
  const apply = () => {
    $('fcHead').textContent = head;
    $('fcBody').innerHTML = body;
    $('fcNum').textContent = String(n + 1).padStart(2, '0');
  };
  if (quiet) apply();
  else [$('fcHead'), $('fcBody'), $('fcNum')].forEach((el, i) => crossfade(el, i === 0 ? apply : () => {}, 240));
  $('fcSteps').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.step === n));
}
function setStep(n) {
  if (n === step) return;
  step = n;
  const to = STEP_ANGLE[n];
  const halves = clamp(Math.abs(to - angle) / 180, 0.4, 2);
  flip = { from: angle, to, t0: performance.now(), dur: reduce ? 0 : 720 * halves };
  setTimeout(() => renderStep(n), reduce ? 0 : Math.min(flip.dur, 720) * 0.38);
}
$('fcSteps').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const n = +b.dataset.step, top = fc.offsetTop, span = fc.offsetHeight - innerHeight;
  scrollToEl(top + (n * 0.19 + 0.095) * span);
});

/* ---------- try-on shapes ---------- */
const shapesEl = $('shapes');
function renderShapes(s) {
  shapesEl.innerHTML = SHAPES.map((x) => `<button type="button" data-s="${x}" aria-pressed="false">${cap(x)}${x === s.shapes[0] ? '<span class="star" aria-label="best for you">★</span>' : ''}</button>`).join('');
  markShape(s.shapes[0]);
}
function markShape(name = hand?.shape) {
  shapesEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === name)));
}
shapesEl.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (hand) hand.setShape(b.dataset.s);
  markShape(b.dataset.s);
});

/* ---------- artists ---------- */
const ARTISTS = [['Nails by Aino', 'Helsinki · Kallio'], ['Lakka Studio', 'Espoo · Tapiola'], ['Kynsi & Co', 'Vantaa · Tikkurila']];
const cardsEl = $('cards');
function renderCards(s) {
  cardsEl.innerHTML = ARTISTS.map(([name, area], i) => {
    const pic = i === 0
      ? `<img src="${esc(s.photo || photoUrl(s))}" alt="${esc(s.name)} manicure for ${MONTH}: ${esc(s.style)}" loading="lazy">`
      : `<div class="polish" style="background:linear-gradient(160deg, ${esc(s.colors[2][0])}, ${esc(s.colors[0][0])})" role="img" aria-label="${esc(s.colors[0][1])} and ${esc(s.colors[1][1])} lacquer">${[0, 1, 0, 1].map((c) => `<span style="background:${esc(s.colors[c][0])}"></span>`).join('')}</div>`;
    return `<article class="card"><div class="pic">${pic}<span class="badge">${esc(s.name.toUpperCase())} · ${MONTH.toUpperCase()}</span></div><div class="info"><h3>${esc(name)}</h3><p class="area">${esc(area)}</p><button class="book" type="button">Book this look</button></div></article>`;
  }).join('');
  cardsEl.querySelectorAll('.card').forEach((c, i) => {
    if (seenCards) setTimeout(() => c.classList.add('seen'), reduce ? 0 : 80 * i);
    if (!fine) return;
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `translateY(-8px) rotateX(${-y * 12}deg) rotateY(${x * 12}deg)`;
      c.style.boxShadow = '0 24px 40px -18px rgba(40,30,20,.35)';
    });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; c.style.boxShadow = ''; });
  });
}
let seenCards = false;
new IntersectionObserver((es, ob) => {
  if (!es.some((e) => e.isIntersecting)) return;
  seenCards = true;
  cardsEl.querySelectorAll('.card').forEach((c, i) => setTimeout(() => c.classList.add('seen'), reduce ? 0 : 80 * i));
  ob.disconnect();
}, { threshold: 0.18 }).observe(cardsEl);
cardsEl.addEventListener('click', (e) => {
  if (!e.target.closest('.book')) return;
  toast('In the live site this opens the artist’s own booking page (Timma, Vello or Fresha).');
});
let toastT;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ---------- drag the arc ---------- */
const arcEl = $('arc');
const ray = new THREE.Raycaster();
let drag = null;
arcEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !entered) return;
  drag = { x0: e.clientX, y0: e.clientY, pos0: pos, started: false, v: 0, lx: e.clientX, lt: performance.now(), id: e.pointerId };
});
arcEl.addEventListener('pointermove', (e) => {
  if (!drag) { if (fine) arcEl.style.cursor = hitMedal(e) != null ? 'pointer' : 'grab'; return; }
  const dx = e.clientX - drag.x0;
  if (!drag.started) {
    if (Math.abs(dx) < 6) return;
    drag.started = true; slide = null;
    arcEl.setPointerCapture(drag.id);
    document.body.classList.add('dragging');
  }
  const L = layout();
  pos = drag.pos0 - dx / (222 * L.u * L.spread);
  const now = performance.now(), dt = Math.max(1, now - drag.lt);
  const v = -(e.clientX - drag.lx) / (222 * L.u * L.spread) / dt;
  drag.v = lerp(drag.v, v, 0.4); drag.lx = e.clientX; drag.lt = now;
  lastInteract = now;
  const c = mod(Math.round(pos), 12);
  if (c !== cur) { target = Math.round(pos); commit(c, Math.sign(v) || 1); }
});
function endDrag(e, cancel) {
  if (!drag) return;
  const d = drag; drag = null;
  document.body.classList.remove('dragging');
  if (!d.started) {
    if (cancel) return;
    const j = hitMedal(e);
    if (j != null) goTo(j);
    return;
  }
  if (cancel && Math.abs(pos - Math.round(pos)) < 0.02) return;
  const to = Math.round(pos + clamp(d.v * 220, -2, 2));
  target = Math.round(pos);
  const dur = Math.max(380, 650 * Math.min(1, Math.abs(to - pos) + 0.35));
  const prev = target;
  target = to;
  slide = reduce ? null : { from: pos, to, t0: performance.now(), dur, dir: Math.sign(to - prev) || 1, committed: false };
  if (reduce) { pos = to; commit(mod(to, 12)); }
}
arcEl.addEventListener('pointerup', (e) => endDrag(e, false));
arcEl.addEventListener('pointercancel', (e) => endDrag(e, true));

const ndc = new THREE.Vector2();
function hitMedal(e) {
  ndc.set((e.clientX / stage.size.w) * 2 - 1, -(e.clientY / stage.size.h) * 2 + 1);
  ray.setFromCamera(ndc, stage.camera);
  const visible = meds.filter((m) => m.group.visible && m.inArc);
  const hit = ray.intersectObjects(visible.flatMap((m) => m.hit), false)[0];
  if (!hit) return null;
  const m = visible.find((x) => x.hit.includes(hit.object));
  return m ? m.arcIndex : null;
}

addEventListener('keydown', (e) => {
  if (!entered || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const r = hero.getBoundingClientRect();
  if (r.bottom < innerHeight * 0.5) return;
  if (e.target.closest && e.target.closest('input, textarea')) return;
  goTo(target + (e.key === 'ArrowRight' ? 1 : -1));
});

/* ---------- drag the hand ---------- */
const handBox = $('handBox');
let hd = null;
handBox.addEventListener('pointerdown', (e) => {
  if (!hand || e.button !== 0) return;
  hd = { x: e.clientX, y: e.clientY, t: performance.now(), started: false, id: e.pointerId };
});
handBox.addEventListener('pointermove', (e) => {
  if (!hd) return;
  const dx = e.clientX - hd.x, dy = e.clientY - hd.y;
  if (!hd.started) {
    if (Math.abs(dx) < 6) return;
    hd.started = true; hand.drag.active = true; handBox.setPointerCapture(hd.id);
  }
  const now = performance.now(), dt = Math.max(1, now - hd.t);
  hand.drag.yaw += dx * 0.012;
  hand.drag.pitch = clamp(hand.drag.pitch + dy * 0.006, -0.6, 0.9);
  hand.drag.vy = (dx * 0.012) / dt;
  hd.x = e.clientX; hd.y = e.clientY; hd.t = now;
});
const endHand = () => { if (hand) hand.drag.active = false; hd = null; };
handBox.addEventListener('pointerup', endHand);
handBox.addEventListener('pointercancel', endHand);

/* ---------- smooth scroll + nav ---------- */
const lenis = reduce ? null : new Lenis({ lerp: 0.1, smoothWheel: true });
function scrollToEl(t) {
  if (lenis) lenis.scrollTo(t, { duration: 1.4 });
  else typeof t === 'number' ? scrollTo(0, t) : t.scrollIntoView();
}
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const el = document.querySelector(a.getAttribute('href'));
  if (!el) return;
  e.preventDefault();
  scrollToEl(el);
}));
const nav = $('nav'), pillLinks = [...nav.querySelectorAll('.pill a')], hl = nav.querySelector('.hl');
let navSec = '';
function updateNav() {
  let sec = 'signs';
  for (const a of pillLinks) {
    const el = $(a.dataset.sec);
    if (el.getBoundingClientRect().top < innerHeight * 0.35) sec = a.dataset.sec;
  }
  const art = $('artists').getBoundingClientRect();
  nav.classList.toggle('light', art.top < 60 && art.bottom > 60);
  if (sec === navSec) return;
  navSec = sec;
  pillLinks.forEach((a) => a.classList.toggle('on', a.dataset.sec === sec));
  const a = pillLinks.find((x) => x.dataset.sec === sec);
  hl.style.left = a.offsetLeft + 'px';
  hl.style.width = a.offsetWidth + 'px';
}

/* ---------- intro ---------- */
function enter() {
  if (entered) return;
  entered = true;
  $('intro').classList.add('gone');
  document.body.classList.remove('locked');
  nav.classList.add('in');
  hero.classList.add('in');
  lenis?.start();
  if (reduce) { pos = target; return; }
  slide = { from: target - 2.6, to: target, t0: performance.now(), dur: 1700, ease: sweep, dir: 1, committed: true };
  lastInteract = performance.now() + 2500;
}
document.documentElement.style.setProperty('--flav', SIGNS[cur].flav);
commit(cur, 1);
$('monthLine').textContent = `Manicure forecast · ${MONTH} ${YEAR}`;
lenis?.stop();
$('skip').addEventListener('click', enter);
if (reduce) enter();
else { setTimeout(enter, 1500); }

document.fonts?.ready.then(() => meds.forEach((m, i) => m.paintBack(data[i])));

/* ---------- hand ---------- */
createHand('models/hand.obj').then((h) => {
  hand = h;
  stage.scene.add(h.group);
  const s = data[cur];
  h.setColors(s.colors[0][0], s.colors[1][0], true);
  h.setShape(s.shapes[0]);
  markShape();
  $('handLoading').remove();
}).catch(() => { $('handLoading').textContent = 'The 3D hand could not load.'; });

/* ---------- frame loop ---------- */
addEventListener('resize', () => { stage.resize(); navSec = ''; });
const tmp = new THREE.Vector3();
let last = performance.now();

function frame(now) {
  const dt = Math.min(64, now - last); last = now;
  lenis?.raf(now);
  const vh = stage.size.h;
  const L = layout();

  // arc slide
  if (slide) {
    const t = clamp((now - slide.t0) / slide.dur);
    pos = lerp(slide.from, slide.to, (slide.ease || glide)(t));
    if (!slide.committed && t >= 0.12) { slide.committed = true; commit(mod(slide.to, 12), slide.dir); }
    if (t >= 1) { pos = slide.to; slide = null; }
  }
  stepReveal(now, L);

  // autoplay
  const heroVis = clamp((Math.min(L.r.bottom, vh) - Math.max(L.r.top, 0)) / L.r.height);
  if (entered && autoplay && !drag && !slide && heroVis >= 0.6 && !document.hidden && now - lastInteract > 3200) goTo(target + 1);

  // forecast progress
  const fr = fc.getBoundingClientRect();
  const p1 = clamp(1 - fr.top / vh);
  const p = clamp(-fr.top / (fr.height - vh));
  const q = clamp((p - 0.76) / 0.24);
  if (fr.top <= 0 && fr.bottom >= vh) setStep(Math.floor(Math.min(p, 0.759) / 0.19));
  else if (fr.top > 0 && step !== 0) setStep(0);
  if (flip.dur) {
    const t = clamp((now - flip.t0) / flip.dur);
    angle = lerp(flip.from, flip.to, sine(t));
    if (t >= 1) flip.dur = 0;
  } else angle = flip.to;
  $('fcNum').style.opacity = String(1 - clamp(4 * q));
  $('dark').style.opacity = String(clamp(3.5 * q) * 0.5 * (1 - clamp((q - 0.85) / 0.15)));

  // medallions on the arc
  const jT = Math.round(target);
  const fadeOthers = 1 - clamp(1.6 * p1);
  meds.forEach((m, s) => {
    const j = arcIndexOf(s);
    m.arcIndex = j;
    const k = j - pos;
    const st = arcState(k, L);
    if (!reduce) {
      const b = Math.sin((now / 4600) * Math.PI * 2 + 1.37 * j);
      st.y -= (0.5 * b + 0.5) * 9 * L.u;
      st.rz += 0.4 * b;
    }
    m.inArc = Math.abs(k) < 3.9 && fadeOthers > 0.05;
    if (j !== jT) {
      st.op *= fadeOthers;
      placeMedallion(m, st, stage);
      return;
    }
    // the traveller: arc -> forecast box -> storm
    const box = $('fcMed').getBoundingClientRect();
    const bob = reduce ? 0 : Math.sin((now / 2600) * Math.PI * 2) * 6;
    const B = {
      x: box.left + box.width / 2, y: box.top + box.height / 2 + bob, d: box.height * 0.92,
      rz: 10, ry: angle + (reduce ? 0 : 720 * q), rx: 0, z: 0, op: 1 - clamp((q - 0.55) / 0.4), shadow: 1,
    };
    B.d *= 1 - 0.35 * q;
    let S = st;
    if (p1 > 0) {
      const e = easeIO(p1);
      S = {};
      for (const key of ['x', 'y', 'd', 'rz', 'ry', 'rx', 'z', 'op', 'shadow']) S[key] = lerp(st[key], B[key], e);
    }
    placeMedallion(m, S, stage);
    if (q > 0) stage.toWorld(B.x, B.y, 0, tmp);
  });

  // storm
  const box = $('fcMed').getBoundingClientRect();
  stage.toWorld(box.left + box.width / 2, box.top + box.height / 2, 0, tmp);
  storm.update(q, tmp, 0.6 * Math.hypot(stage.size.w, vh), 0.03 * Math.min(stage.size.w, vh), reduce);

  // hand
  if (hand) {
    const hb = handBox.getBoundingClientRect();
    const p3 = clamp((vh - hb.top) / (0.8 * vh));
    const e = easeIO(clamp((p3 - 0.1) / 0.7));
    const gone = hb.bottom < -50;
    hand.update(dt, reduce);
    hand.place(stage, hb.left + hb.width / 2, hb.top + hb.height * 0.52 + (1 - e) * 90, hb.height * 0.86, gone ? 0 : e);
  }

  if (entered) updateNav();
  stage.renderer.render(stage.scene, stage.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
