import Lenis from 'lenis';
import * as THREE from 'three';
import { SIGNS, SHAPES, MONTH, YEAR, photoUrl, currentSignIndex, loadLiveForecast } from './data.js';
import { createStage } from './gl/stage.js';
import { createMedallion, placeMedallion } from './gl/medallion.js';
import { createNailSet } from './gl/nailset.js';
import { createCard } from './gl/card.js';
import { constellation } from './constellations.js';

/* ---------- helpers ---------- */
const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (n, m) => ((n % m) + m) % m;
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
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
const nailSet = createNailSet();
stage.scene.add(nailSet.group);
const card = createCard();
stage.scene.add(card.group);

const data = SIGNS.map((s) => ({ ...s })); // live forecasts replace these entries
const root = document.documentElement;
const hero = $('signs'), fc = $('forecast'), nailsSec = $('nails');

/* ---------- hero mode: at the top the wheel turns the arc, the page stays ---------- */
let heroMode = true; // page locked at the top
let away = false; // has left the top since the last choice
let entered = false;
const lenis = reduce ? null : new Lenis({ lerp: 0.1, smoothWheel: true });
lenis?.stop();

function setHeroMode(on) {
  heroMode = on;
  root.classList.toggle('hero-mode', on);
  if (on) lenis?.stop(); else lenis?.start();
}

/** scorpio.html (or ?sign=scorpio) opens on that sign. */
function signFromUrl() {
  const q = new URLSearchParams(location.search).get('sign') || location.pathname.split('/').pop().replace(/\.html$/, '');
  const i = SIGNS.findIndex((s) => s.name.toLowerCase() === q.toLowerCase());
  return i < 0 ? null : i;
}

/* ---------- arc ---------- */
// |k| slots: dx, dy, diameter (in u), tilt rz, turn ry (deg)
const SLOTS = [[0, 0, 250, 0, 0], [222, 22, 182, 4, 18], [398, 48, 160, 8, 28], [560, 86, 142, 12, 36], [706, 128, 128, 15, 42]];
let target = signFromUrl() ?? currentSignIndex(); // integer arc index of the selected medallion (any integer)
let pos = target - 2.6; // float: arc index at the centre
let cur = mod(target, 12); // committed sign
let slide = null; // {from, to, t0, dur, committed}
let chooseAfterSlide = false;

const qEl = $('q'), datesEl = $('dates');
function layout() {
  const r = hero.getBoundingClientRect();
  const vw = stage.size.w;
  const phone = vw < 820;
  let u = phone ? Math.min(vw / 560, r.height / 980) : Math.min(vw / 1440, r.height / 900);
  // The arc must fit between the question (h1) and the sign's dates, whatever the window height:
  // it reaches 134u above its centre (big medallion + bob) and 157u below (the lower side medallions).
  const top = qEl.getBoundingClientRect().bottom + 14, bot = datesEl.getBoundingClientRect().top - 14;
  if (bot - top > 0) u = Math.min(u, (bot - top) / 291);
  const cy = Math.max(top + 134 * u, Math.min(r.top + r.height * (phone ? 0.42 : 0.47), bot - 157 * u));
  return { u, spread: phone ? 1.02 : 1, cx: vw / 2, cy, r };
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
  if (to === target && !slide) return;
  const prev = target;
  target = to;
  if (reduce) { pos = to; commit(mod(to, 12), Math.sign(to - prev)); return; }
  const dist = Math.abs(to - pos);
  slide = { from: pos, to, t0: performance.now(), dur: 650 + 160 * Math.max(0, dist - 1), dir: Math.sign(to - prev) || 1, committed: false };
}

/** The visitor picked this sign: unlock the page and glide down to the forecast. */
function choose() {
  if (!entered) return;
  if (slide) { chooseAfterSlide = true; return; }
  chooseAfterSlide = false;
  away = false;
  wheel.steps = 0;
  $('show').classList.remove('nudge');
  setHeroMode(false);
  scrollToEl(fc, 1.9);
}

/* ---------- wheel turns the arc ---------- */
const wheel = { acc: 0, t: 0, steps: 0 };

/** Visitors who keep scrolling (or swiping) at the top get a clear way down. */
function nudge() {
  $('show').classList.add('nudge');
  $('hint').textContent = fine ? 'Found your sign? Click it to see your nails ↓' : 'Found your sign? Tap it, or swipe up ↓';
}

/* ---------- phones: a vertical swipe up at the top opens the chosen sign ---------- */
const swipe = { x: 0, y: 0, on: false };
addEventListener('touchstart', (e) => {
  if (!heroMode || e.touches.length !== 1) { swipe.on = false; return; }
  swipe.on = true; swipe.x = e.touches[0].clientX; swipe.y = e.touches[0].clientY;
}, { passive: true });
addEventListener('touchend', (e) => {
  if (!swipe.on || !heroMode) return;
  swipe.on = false;
  const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
  if (dy < -50 && Math.abs(dy) > 1.3 * Math.abs(dx)) choose();
}, { passive: true });
addEventListener('wheel', (e) => {
  if (!heroMode) return;
  e.preventDefault();
  if (!entered || chooseAfterSlide) return;
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  const now = performance.now();
  if (now - wheel.t > 240) wheel.acc = 0;
  wheel.t = now;
  wheel.acc += e.deltaMode === 1 ? d * 33 : d;
  if (Math.abs(wheel.acc) >= 60 && Math.abs(target - pos) < 1.5) {
    goTo(target + Math.sign(wheel.acc));
    wheel.acc = 0;
    if (++wheel.steps === 4) nudge(); // still scrolling: they may expect the page to move
  }
}, { passive: false });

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
  if (c && c !== 'transparent') root.style.setProperty('--flav', c);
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
  const base = Math.round(pos), d = mod(s - base + 6, 12) - 6; // nearest arc index with this sign
  goTo(base + d);
  choose();
});
$('prev').addEventListener('click', () => goTo(target - 1));
$('next').addEventListener('click', () => goTo(target + 1));
$('show').addEventListener('click', choose);
if (!fine) $('hint').textContent = 'Swipe sideways to turn, tap yours';

let shownOnce = false;
function commit(i, dir = 1) {
  const changed = i !== cur || !shownOnce; // the static HTML may name another sign
  shownOnce = true;
  cur = i;
  const s = data[i];
  if (changed) {
    setTitle(s.name, dir || 1);
    $('dates').textContent = s.dates;
    startReveal(s.flav);
    // every sign has its own page (scorpio.html …) for search engines and sharing
    document.title = `${s.name} nails for ${MONTH} ${YEAR} — NailForecast`;
    if (import.meta.env.PROD && entered) history.replaceState(null, '', `${s.name.toLowerCase()}.html${location.hash}`);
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
  $('nlSky').innerHTML = constellation(s.name, 900, 760);
  const photo = s.photo || photoUrl(s);
  $('show').textContent = `Show my ${MONTH} nails`;
  // forecast
  card.setSign(s, photo, MONTH);
  $('fcCard').setAttribute('aria-label', `Tarot card: ${s.name} manicure for ${MONTH}, ${s.style}`);
  $('fcEyebrow').textContent = s.dates;
  $('fcHead').textContent = s.name;
  $('fcStyle').textContent = s.look || s.style;
  $('fcDesc').textContent = s.description || '';
  $('fcColors').innerHTML = s.colors.map(([hex, name]) => `<div class="swatch"><i style="--c:${esc(hex)}"></i>${esc(name)}</div>`).join('');
  $('fcWear').innerHTML = s.outfits.map((x) => `<li>${esc(x)}</li>`).join('');
  // shapes
  $('nlEyebrow').textContent = `${s.name} nails in`;
  order = [s.shapes[0], ...SHAPES.filter((x) => x !== s.shapes[0])];
  $('nlList').innerHTML = order.map((x, k) => `<li><button type="button" data-k="${k}">${esc(cap(x))}${k ? '' : ' <span class="star" aria-label="best for you">★</span>'}</button></li>`).join('');
  shapeK = -1;
  nailSet.setSign(s.name);
  // artists
  $('artHead').textContent = `Get your ${s.name} nails`;
  renderCards(s);
}

/* ---------- shapes: scroll morphs the nails ---------- */
let order = SHAPES.slice();
let shapeK = -1;
function showShape(k) {
  if (k === shapeK) return;
  const first = shapeK < 0;
  shapeK = k;
  const s = data[cur], name = order[k];
  const apply = () => {
    $('nlHead').textContent = cap(name);
    const note = k === 0 ? 'Best for you' : s.shapes.includes(name) ? 'Also suits you' : '';
    $('nlNote').textContent = note || ' ';
    $('nlNote').classList.toggle('off', !note);
  };
  if (first) apply(); else crossfade($('nlHead'), apply, 180);
  const list = $('nlList');
  list.querySelectorAll('button').forEach((b) => {
    const on = +b.dataset.k === k;
    b.classList.toggle('on', on);
    // phones: the shapes are one swipeable row, keep the current one in view
    if (on && list.scrollWidth > list.clientWidth) list.scrollTo({ left: b.offsetLeft - list.offsetLeft - (list.clientWidth - b.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
  });
}
$('nlList').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const span = nailsSec.offsetHeight - innerHeight;
  scrollToEl(nailsSec.offsetTop + (+b.dataset.k / (order.length - 1)) * span, 1.2);
});

/* ---------- artists ---------- */
// The first artist shows the sign's photo; the other two show press-on sets in the same
// lacquer, rendered from the 3D nails, so no two cards carry the same picture.
// poses: [x, y, turn, size] per nail, see picture() in nailset.js
const ARTISTS = [
  { name: 'Nails by Aino', area: 'Kallio, Helsinki' },
  {
    name: 'Lakka Studio', area: 'Tapiola, Espoo', shape: 0, light: true,
    poses: [[-0.35, -0.13, 24, 0.2], [-0.19, -0.05, 24, 0.225], [-0.01, 0.02, 24, 0.235], [0.17, 0.07, 24, 0.225], [0.33, 0.1, 24, 0.2]],
  },
  {
    name: 'Kynsi & Co', area: 'Tikkurila, Vantaa', shape: 1, light: false,
    poses: [null, [-0.3, 0, 9, 0.42], [0.01, 0.07, 0, 0.45], [0.32, 0, -9, 0.42], null],
  },
];
const cardsEl = $('cards');
let seenCards = false;
let picturesFor = ''; // sign whose rendered pictures are on the cards

/** Runs at the start of a frame, once the cards are about to come into view. */
function renderPictures() {
  const s = data[cur];
  if (picturesFor === s.name) return;
  picturesFor = s.name;
  const imgs = cardsEl.querySelectorAll('.pic img');
  ARTISTS.forEach(({ poses, shape, light }, i) => {
    if (!poses) return;
    imgs[i].src = nailSet.picture(stage, s.shapes[shape], poses, (x, w, h) => {
      const mix = (c, to, k) => `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`;
      const g = x.createRadialGradient(w * 0.35, h * 0.25, 0, w * 0.5, h * 0.5, h * 0.8);
      g.addColorStop(0, light ? mix(s.flav, '#fffaf2', 0.93) : mix(s.flav, '#f3dfca', 0.42));
      g.addColorStop(1, light ? mix(s.flav, '#efe4d6', 0.72) : mix(s.flav, '#14122b', 0.25));
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
  });
  drewLast = true; // the canvas was used for the pictures: draw the page again
}
function renderCards(s) {
  const photo = s.photo || photoUrl(s);
  picturesFor = '';
  cardsEl.innerHTML = ARTISTS.map(({ name, area, poses }) => `<article class="card">
      <div class="pic"><img ${poses ? '' : `src="${esc(photo)}" `}alt="${esc(s.name)} ${MONTH} ${poses ? 'press-on set' : 'manicure'} by ${esc(name)}"></div>
      <div class="info"><h3>${esc(name)}</h3><p class="area">${esc(area)}</p><button class="book" type="button">Book this look</button></div>
    </article>`).join('');
  cardsEl.querySelectorAll('.card').forEach((c, i) => {
    if (seenCards) setTimeout(() => c.classList.add('seen'), reduce ? 0 : 80 * i);
    if (!fine) return;
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = `translateY(-8px) rotateX(${-y * 10}deg) rotateY(${x * 10}deg)`;
    });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; });
  });
}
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

/* ---------- save the tarot card ---------- */
$('saveCard').addEventListener('click', () => {
  card.save().then(() => toast('Card saved to your downloads.'), () => toast('This photo can’t be saved. Take a screenshot of the card instead.'));
});

/* ---------- footer: every sign with its constellation; a click opens it in place ---------- */
document.querySelectorAll('.signlinks a').forEach((a) => {
  const i = SIGNS.findIndex((s) => s.name === a.dataset.sign);
  a.innerHTML = `${constellation(a.dataset.sign, 160, 110, 2.4)}<span>${a.dataset.sign}</span>`;
  a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // a new tab opens the sign's own page
    e.preventDefault();
    slide = null;
    target = pos = arcIndexOf(i);
    commit(i);
    scrollToEl(fc.offsetTop, 1.6); // a number: the new text can shift the page under a measured element
  });
});

/* ---------- drag the arc, click a medallion to choose ---------- */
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
    if (j != null) { goTo(j); choose(); }
    return;
  }
  if (cancel && Math.abs(pos - Math.round(pos)) < 0.02) return;
  const to = Math.round(pos + clamp(d.v * 220, -2, 2));
  const prev = Math.round(pos);
  target = to;
  slide = reduce ? null : { from: pos, to, t0: performance.now(), dur: Math.max(380, 650 * Math.min(1, Math.abs(to - pos) + 0.35)), dir: Math.sign(to - prev) || 1, committed: false };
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
  if (!entered || !heroMode || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') goTo(target + (e.key === 'ArrowRight' ? 1 : -1));
  else if (['ArrowDown', 'PageDown', ' '].includes(e.key) && !e.target.closest?.('button, a')) { e.preventDefault(); choose(); }
});

/* ---------- pointer parallax for the nails ---------- */
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
if (fine) addEventListener('pointermove', (e) => { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1; });

/* ---------- smooth scroll + nav ---------- */
function scrollToEl(t, duration = 1.4) {
  if (lenis) lenis.scrollTo(t, { duration, easing: easeIO, force: true });
  else typeof t === 'number' ? scrollTo(0, t) : t.scrollIntoView();
}
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const el = document.querySelector(a.getAttribute('href'));
  if (!el) return;
  e.preventDefault();
  if (el === hero) { scrollToEl(0); return; }
  if (heroMode) { away = false; setHeroMode(false); }
  scrollToEl(el, 1.6);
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
  nav.classList.add('in');
  hero.classList.add('in');
  if (reduce) { pos = target; return; }
  slide = { from: target - 2.6, to: target, t0: performance.now(), dur: 1700, ease: sweep, dir: 1, committed: true };
}
history.scrollRestoration = 'manual';
scrollTo(0, 0);
root.style.setProperty('--flav', SIGNS[cur].flav);
commit(cur, 1);
$('monthLine').textContent = `Manicure forecast for ${MONTH} ${YEAR}`;
$('skip').addEventListener('click', enter);
if (reduce) enter();
else setTimeout(enter, 1500);

document.fonts?.ready.then(() => { meds.forEach((m, i) => m.paintBack(data[i])); card.repaint(); });

/* ---------- frame loop ---------- */
addEventListener('resize', () => { stage.resize(); navSec = ''; });
let lastP = -1;
let drewLast = true;

function frame(now) {
  lenis?.raf(now);
  const vh = stage.size.h;
  const L = layout();
  const y = scrollY;
  if (!heroMode && $('artists').getBoundingClientRect().top < 1.6 * vh) renderPictures();

  // back at the very top after a visit below: the wheel turns the arc again
  if (!heroMode) {
    if (y > 40) away = true;
    else if (away && y < 1 && !(lenis?.isScrolling)) setHeroMode(true);
  }

  // arc slide
  if (slide) {
    const t = clamp((now - slide.t0) / slide.dur);
    pos = lerp(slide.from, slide.to, (slide.ease || glide)(t));
    if (!slide.committed && t >= 0.12) { slide.committed = true; commit(mod(slide.to, 12), slide.dir); }
    if (t >= 1) { pos = slide.to; slide = null; if (chooseAfterSlide) choose(); }
  }
  stepReveal(now, L);

  // forecast arrival: 0 while it is below the fold, 1 once it fills the screen
  const fr = fc.getBoundingClientRect();
  const p1 = clamp(1 - fr.top / vh);
  const pe = Math.round(easeIO(clamp(p1 * 1.1)) * 1000) / 1000;
  if (pe !== lastP) { fc.style.setProperty('--p', pe); lastP = pe; }

  // medallions: the arc, and the chosen one travelling down. Halfway through its turn,
  // edge-on, it becomes a tarot card that finishes the turn and lands showing the photo.
  const jT = Math.round(target);
  const fadeOthers = 1 - clamp(1.8 * p1);
  const cb = $('fcCard').getBoundingClientRect();
  const bob = reduce ? 0 : Math.sin((now / 2600) * Math.PI * 2) * 5;
  let C = null; // card state, when the card is showing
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
    m.inArc = heroMode && Math.abs(k) < 3.9;
    if (j !== jT || p1 <= 0) {
      st.op *= fadeOthers;
      placeMedallion(m, st, stage);
      return;
    }
    const e = easeIO(p1);
    const bx = cb.left + cb.width / 2, by = cb.top + cb.height / 2 + bob;
    const x = lerp(st.x, bx, e) + Math.sin(Math.PI * e) * 0.12 * stage.size.w * (bx > st.x ? 1 : -1); // a soft curve
    const y = lerp(st.y, by, e), w = lerp(st.d, cb.width, e), rz = lerp(st.rz, 0, e);
    const rot = reduce ? (p1 < 0.5 ? 0 : 360) : 360 * smooth(0.06, 0.9, p1);
    if (rot < 90) {
      placeMedallion(m, { x, y, d: w, rz, ry: st.ry * (1 - e) + rot, rx: 0, z: lerp(st.z, 0, e), op: 1, shadow: 1 - e }, stage);
    } else {
      placeMedallion(m, { ...st, op: 0, shadow: 0 }, stage);
      C = { x, y, w, ry: rot, rx: 0, rz, op: 1 };
    }
  });

  // nails section coming up: the card turns once more, drops down and becomes the nails
  const nr = nailsSec.getBoundingClientRect(), nb = $('nlBox').getBoundingClientRect();
  const p2 = clamp(1 - nr.top / vh);
  const nailH = Math.min(nb.height * 0.8, nb.width * (stage.size.w < 820 ? 0.47 : 0.5));
  const nx = nb.left + nb.width / 2, ny = nb.top + nb.height * 0.52;
  $('nlSky').classList.toggle('on', p2 > 0.7);
  if (C && p2 > 0) {
    const e = easeIO(p2);
    C.x = lerp(C.x, nx, e);
    C.y = lerp(C.y, ny, e) - Math.sin(Math.PI * e) * 0.06 * vh;
    C.w = lerp(C.w, nailH * 0.42, e);
    C.ry = reduce ? 360 : 360 + 360 * smooth(0, 0.75, p2);
    C.rx = Math.sin(Math.PI * e) * 18;
    C.op = 1 - smooth(0.62, 0.86, p2);
  }
  if (C) card.place(stage, C); else card.hide();

  // nails: they open out of the card, then scroll progress morphs the shape
  const prog = clamp(-nr.top / (nr.height - vh));
  const x = prog * (order.length - 1), i = Math.min(Math.floor(x), order.length - 2), t = reduce ? Math.round(x - i) : smooth(0.3, 0.7, x - i);
  nailSet.setShape(i + t, order);
  showShape(Math.round(i + t));
  const born = C || p2 >= 1 ? smooth(0.6, 0.95, p2) : clamp(p2 * 2 - 1); // without a card (nav jump) they just fade in
  nailSet.setSpread(reduce ? 1 : 0.15 + 0.85 * easeIO(smooth(0.68, 1, p2)));
  mouse.sx = lerp(mouse.sx, mouse.x, 0.06); mouse.sy = lerp(mouse.sy, mouse.y, 0.06);
  const show = nb.bottom > -40 && nb.top < vh + 40;
  nailSet.place(stage, nx, ny, nailH, show ? born : 0, now, mouse.sx, mouse.sy, reduce);
  nailSet.group.rotation.y = reduce ? 0 : Math.sin(Math.PI * t) * 0.55 * (i % 2 ? -1 : 1) + (1 - smooth(0.6, 1, p2)) * Math.PI * 0.5; // finish the card's turn

  if (entered) updateNav();
  // nothing 3D on screen (artists, footer): draw one empty frame, then let the GPU rest
  const need = !!(C || show || slide || rv || hero.getBoundingClientRect().bottom > 0);
  if (need || drewLast) stage.renderer.render(stage.scene, stage.camera);
  drewLast = need;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
