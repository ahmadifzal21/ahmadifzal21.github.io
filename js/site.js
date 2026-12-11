// Enhancement only: every word is already in the HTML and reads the same without this file.
// Hidden start states exist only under .is-animated, which the <head> script sets when motion is allowed.
import { animate, createTimeline, stagger, svg, utils } from '../vendor/anime/anime.esm.min.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const NS = 'http://www.w3.org/2000/svg';
// Started after the CSS failsafe already showed everything: leave the page as it is.
if (performance.now() > 2600) root.classList.remove('is-animated');
const motion = root.classList.contains('is-animated') && !reduced.matches;
root.classList.add('js-ready');
const loops = [];
reduced.addEventListener('change', () => reduced.matches && loops.forEach((l) => l.pause()));

function run(fn) {
  try { fn(); } catch (err) { root.classList.remove('is-animated'); console.warn(err); }
}

function onView(el, fn, { threshold = 0.2, once = true } = {}) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { fn(true); if (once) io.disconnect(); } else if (!once) fn(false);
    }
  }, { threshold });
  io.observe(el);
}

function loopInView(el, tl) {
  loops.push(tl);
  onView(el, (on) => (on && !reduced.matches ? tl.play() : tl.pause()), { threshold: 0, once: false });
}

function dot(layer, r) {
  const c = document.createElementNS(NS, 'circle');
  c.setAttribute('r', r);
  c.setAttribute('class', 'pkt');
  c.style.opacity = 0;
  layer.append(c);
  return c;
}

function layerIn(host) {
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('class', 'pk');
  host.append(g);
  return g;
}

// Packets travel each route in order, stage by stage, then the loop rests.
function packets(host, paths, { r = 4.5, step = 700, rest = 900 } = {}) {
  const layer = layerIn(host);
  const tl = createTimeline({ loop: true, loopDelay: rest, autoplay: false });
  paths.forEach((p, i) => {
    const c = dot(layer, r);
    const at = (p.dataset.o ? (+p.dataset.o - 1) / 2 : i) * step;
    const mp = svg.createMotionPath(p);
    tl.add(c, { translateX: mp.translateX, translateY: mp.translateY, duration: 900, ease: 'inOutSine' }, at)
      .add(c, { opacity: [0, 1], duration: 150, ease: 'linear' }, at)
      .add(c, { opacity: [1, 0], duration: 180, ease: 'linear' }, at + 720);
  });
  return tl;
}

function counters() {
  if (!motion) return;
  const fmt = new Intl.NumberFormat('en-US');
  document.querySelectorAll('.js-count').forEach((el) => {
    const to = Number(el.dataset.to);
    onView(el, () => {
      el.style.minWidth = `${el.getBoundingClientRect().width}px`;
      const n = { v: 0 };
      el.textContent = '0';
      el.style.opacity = 1;
      animate(n, { v: to, duration: to > 100 ? 2200 : 1400, ease: 'outExpo',
        onUpdate: () => { el.textContent = fmt.format(Math.round(n.v)); } });
    }, { threshold: 0.6 });
  });
}

// Architecture diagrams draw themselves in flow order, then packets run the routes.
function diagrams() {
  document.querySelectorAll('[data-diagram]').forEach((dg) => {
    if (!motion) return;
    if (!dg.getClientRects().length) { utils.set(dg.querySelectorAll('.n, .e, .ah, .band, .lbl'), { opacity: 1 }); return; }
    onView(dg, () => drawIn(dg), { threshold: 0.25 });
  });
}

function drawIn(dg) {
  const els = [...dg.querySelectorAll('[data-o]')];
  const steps = [...new Set(els.map((el) => +el.dataset.o))].sort((a, b) => a - b);
  const solid = els.filter((el) => el.matches('.e:not(.dash)'));
  utils.set(solid, { opacity: 1 });
  const lines = svg.createDrawable(solid);
  utils.set(lines, { draw: '0 0' });
  const tl = createTimeline({ defaults: { ease: 'outExpo' }, onComplete: () => loopInView(dg, packets(dg, solid)) });
  let at = 0;
  for (const o of steps) {
    const at0 = at;
    const nodes = els.filter((el) => +el.dataset.o === o && el.matches('.n'));
    const bands = els.filter((el) => +el.dataset.o === o && el.matches('.band'));
    const drawn = solid.map((el, k) => (+el.dataset.o === o ? lines[k] : null)).filter(Boolean);
    const fades = els.filter((el) => +el.dataset.o === o && el.matches('.ah, .lbl, .e.dash'));
    if (bands.length) tl.add(bands, { opacity: [0, 1], duration: 600 }, at0);
    if (nodes.length) { tl.add(nodes, { opacity: [0, 1], scale: [0.94, 1], duration: 700, delay: stagger(70) }, at0); at += 280; }
    if (drawn.length) tl.add(drawn, { draw: ['0 0', '0 1'], duration: 560, ease: 'inOutQuad' }, at);
    if (fades.length) tl.add(fades, { opacity: [0, 1], duration: 300, ease: 'outQuad' }, at + 460);
    if (drawn.length || fades.length) at += 500;
  }
}

// The Pointling schematic: the voice bars speak, the cursor glides to the target, the ring answers.
function pointer(pl, loop) {
  const cursor = pl.querySelector('.cursor');
  const ring = pl.querySelector('.ring');
  const mp = svg.createMotionPath(pl.querySelector('.trail'));
  const tl = createTimeline({ loop, loopDelay: 1400, autoplay: false });
  tl.add(pl.querySelectorAll('.wave rect'), {
    scaleY: [{ to: 0.35, duration: 200 }, { to: 1.15, duration: 240 }, { to: 0.6, duration: 220 }, { to: 1, duration: 220 }],
    delay: stagger(45), ease: 'inOutQuad' }, 0)
    .add(ring, { opacity: 0, duration: 200, ease: 'linear' }, 0)
    .add(cursor, { translateX: mp.translateX, translateY: mp.translateY, duration: 1300, ease: 'inOutCubic' }, 700)
    .add(ring, { opacity: [0.95, 0], scale: [0.5, 1.4], duration: 1100, ease: 'outQuad' }, 1950)
    .add(ring, { opacity: [0, 1], scale: [1.4, 1], duration: 500, ease: 'outQuad' }, 3050);
  return tl;
}

function pointerDemo() {
  if (!motion) return;
  const pl = document.querySelector('[data-pointer-demo]');
  if (pl) loopInView(pl, pointer(pl, true));
}

// Hover on a project card sends packets through its miniature diagram.
function cardHover() {
  if (!motion || !matchMedia('(hover: hover)').matches) return;
  document.querySelectorAll('.card').forEach((card) => {
    const g = card.querySelector('.glyph, .glyph-pl');
    if (!g) return;
    let tl;
    const on = () => {
      tl ??= g.classList.contains('glyph-pl') ? pointer(g, false) : packets(g, [...g.querySelectorAll('path.e')], { r: 10, step: 420, rest: 500 });
      tl.restart();
    };
    const off = () => {
      if (!tl || g.classList.contains('glyph-pl')) return;
      tl.pause();
      utils.set(g.querySelectorAll('.pkt'), { opacity: 0 });
    };
    card.addEventListener('pointerenter', on);
    card.addEventListener('pointerleave', off);
    card.addEventListener('focusin', on);
    card.addEventListener('focusout', off);
  });
}

function bars() {
  if (!motion) return;
  document.querySelectorAll('.tenure, .split').forEach((wrap) => {
    onView(wrap, () => animate(wrap.querySelectorAll('i'), { scaleX: [0, 1], duration: 1100, delay: stagger(140), ease: 'outExpo' }), { threshold: 0.5 });
  });
}

function lanes() {
  const el = document.querySelector('.lanes');
  if (!el || !motion) return;
  const tl = packets(el, [...el.querySelectorAll('.ln')], { r: 4, step: 380, rest: 600 });
  tl.add(el.querySelector('.hub-ring'), { scale: [1, 1.7], opacity: [0.6, 0], duration: 1200, ease: 'outQuad' }, 3800);
  loopInView(el, tl);
}

// Section links in the header and the phone bar follow the section in the middle of the viewport.
function navState() {
  const links = [...document.querySelectorAll('.top-nav a[href^="#"], .bar a[href^="#"]')];
  if (!links.length) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      for (const a of links) {
        if (a.getAttribute('href') === `#${e.target.id}`) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main > section').forEach((s) => io.observe(s));
}

function webgl() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

// three.js loads after first paint and only when motion is allowed and WebGL exists; the SVG frame stays otherwise.
function hero() {
  const host = document.querySelector('[data-scene]');
  if (!host || reduced.matches || !webgl()) return;
  const start = () => import('./hero.js').then((m) => m.mount(host)).catch((err) => console.warn(err));
  const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 300));
  if (document.readyState === 'complete') idle(start);
  else addEventListener('load', () => idle(start), { once: true });
}

[counters, diagrams, pointerDemo, cardHover, bars, lanes, navState, hero].forEach(run);
