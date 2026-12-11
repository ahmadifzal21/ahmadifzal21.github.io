// Hero scene: data crossing three translucent layers, from a raw cloud into ordered lanes.
// site.js loads this after first paint, never under reduced motion; the SVG frame underneath is the fallback.
// The particle maths matches particle() in the page generator, which draws that SVG frame.
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, Points, ShaderMaterial, Color,
  AdditiveBlending, NormalBlending, PlaneGeometry, MeshBasicMaterial, Mesh, EdgesGeometry, LineSegments,
  LineBasicMaterial, Vector3, Vector2, Raycaster, Plane, DoubleSide, Group,
} from '../vendor/three/three.module.min.js';

const LANES_Y = [-0.75, -0.25, 0.25, 0.75];
const LANES_Z = [-0.6, 0, 0.6];
const PLANES = [-1.7, 0, 1.7];
const TAGS = [['raw', [-2.35, 1.3, 0]], ['validated', [-1.7, 1.42, 0]], ['QA checks', [0, 1.42, 0]],
  ['curated', [1.7, 1.42, 0]], ['in production', [3.2, 0.62, 0], 'end']];
const TARGET = new Vector3(0.3, -0.55, 0);
const DIR = new Vector3(-0.42, 0.28, 1).normalize();
const TAN = Math.tan((15 * Math.PI) / 180);

const vertexShader = /* glsl */ `
uniform float uTime, uSize, uViewH, uIntro, uPointerOn;
uniform vec2 uPointer;
attribute vec4 aSeed;
attribute vec3 aLane;
varying float vA, vO, vHi, vRej;
void main() {
  float speed = 0.22 + 0.16 * aSeed.y;
  float xr = -4.2 + mod(aSeed.x * 8.4 + uTime * speed, 8.4);
  float rej = aLane.z;
  float x = rej > 0.5 ? min(xr, -0.04) : xr;
  float o = smoothstep(-2.6, 1.7, x);
  float ny = (aSeed.y - 0.5) * 2.8 + 0.32 * sin(1.7 * x + 6.2832 * aSeed.z + 0.5 * uTime);
  float nz = (aSeed.z - 0.5) * 2.4 + 0.30 * cos(1.3 * x + 6.2832 * aSeed.y + 0.4 * uTime);
  float c = 1.0 - 0.45 * smoothstep(1.7, 4.2, x);
  float jy = 0.03 * sin(9.0 * x + 6.2832 * aSeed.x);
  vec3 p = vec3(x, mix(ny, aLane.x * c + jy, o), mix(nz, aLane.y * c, o));
  vec2 d = p.xy - uPointer;
  float dl = length(d) + 1e-4;
  p.xy += uPointerOn * (d / dl) * max(0.0, 0.85 - dl) * 0.5;
  float pd = min(min(abs(x + 1.7), abs(x)), abs(x - 1.7));
  float hi = (1.0 - smoothstep(0.0, 0.14, pd)) * (1.0 - rej);
  float a = (0.5 + 0.5 * o) * smoothstep(-4.2, -3.5, x) * (1.0 - smoothstep(3.5, 4.2, x));
  if (rej > 0.5) a *= 1.0 - smoothstep(-0.04, 0.9, xr);
  a *= clamp(uIntro * 1.8 - (x + 4.2) / 8.4, 0.0, 1.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (uViewH / 1000.0) * (10.0 / -mv.z) * (0.8 + 0.4 * aSeed.z) * (1.0 + 0.8 * hi);
  vA = a; vO = o; vHi = hi; vRej = rej;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uMuted, uAccent;
varying float vA, vO, vHi, vRej;
void main() {
  float alpha = smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5)) * vA;
  if (alpha < 0.01) discard;
  vec3 col = mix(uMuted, uAccent, smoothstep(0.35, 0.9, vO) * (1.0 - vRej));
  gl_FragColor = vec4(mix(col, uAccent, vHi * 0.6), alpha);
  #include <colorspace_fragment>
}`;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function mount(host) {
  const canvas = document.createElement('canvas');
  host.append(canvas);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  const world = new Group();
  scene.add(world);

  let w = host.clientWidth;
  let h = host.clientHeight;
  const count = Math.round(Math.min(4200, Math.max(1400, (w * h) / 260)));
  const seeds = new Float32Array(count * 4);
  const lanes = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random(), Math.random()];
    const li = Math.floor(s[3] * 12);
    seeds.set(s, i * 4);
    lanes.set([LANES_Y[li % 4], LANES_Z[Math.floor(li / 4)], (s[1] * 7.31) % 1 < 0.07 ? 1 : 0], i * 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3)); // positions come from the shader
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  geo.setAttribute('aLane', new BufferAttribute(lanes, 3));
  const uniforms = {
    uTime: { value: 0 }, uSize: { value: 3.2 }, uViewH: { value: 1000 }, uIntro: { value: 0 },
    uPointer: { value: new Vector2(99, 99) }, uPointerOn: { value: 0 },
    uMuted: { value: new Color() }, uAccent: { value: new Color() },
  };
  const dots = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false });
  const points = new Points(geo, dots);
  points.frustumCulled = false;
  points.renderOrder = 3;

  const fillMat = new MeshBasicMaterial({ transparent: true, opacity: 0.05, depthWrite: false, side: DoubleSide });
  const edgeMat = new LineBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false });
  const gridMat = new LineBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false });
  const laneMat = new LineBasicMaterial({ transparent: true, opacity: 0.18, depthWrite: false });
  const planeGeo = new PlaneGeometry(2.5, 2.5);
  const edgeGeo = new EdgesGeometry(planeGeo);
  const gridGeo = new BufferGeometry().setFromPoints([
    new Vector3(0, -1.25, 0), new Vector3(0, 1.25, 0), new Vector3(-1.25, 0, 0), new Vector3(1.25, 0, 0)]);
  for (const x of PLANES) {
    const g = new Group();
    g.position.x = x;
    g.rotation.y = Math.PI / 2;
    g.add(new Mesh(planeGeo, fillMat), new LineSegments(edgeGeo, edgeMat), new LineSegments(gridGeo, gridMat));
    world.add(g);
  }
  const lanePts = [];
  const lanePoint = (x, ly, lz) => { const c = 1 - 0.45 * smooth(1.7, 4.2, x); return new Vector3(x, ly * c, lz * c); };
  for (const ly of LANES_Y) for (const lz of LANES_Z) {
    for (let i = 0; i < 23; i++) lanePts.push(lanePoint(1.7 + i * 0.1, ly, lz), lanePoint(1.8 + i * 0.1, ly, lz));
  }
  const laneLines = new LineSegments(new BufferGeometry().setFromPoints(lanePts), laneMat);
  laneLines.renderOrder = 2;
  world.add(laneLines, points);

  // Labels are HTML, pinned to their layer every frame (hidden on narrow screens by CSS).
  const tagBox = document.createElement('div');
  tagBox.className = 'scene-tags';
  host.append(tagBox);
  const tags = TAGS.map(([text, p, cls]) => {
    const el = document.createElement('span');
    if (cls) el.className = cls;
    const b = document.createElement('b');
    b.textContent = text;
    el.append(b);
    el.style.opacity = 0;
    tagBox.append(el);
    return { el, p: new Vector3(...p) };
  });

  function theme() {
    const cs = getComputedStyle(document.documentElement);
    const accent = cs.getPropertyValue('--accent').trim();
    const dark = new Color(cs.getPropertyValue('--bg').trim()).getHSL({}).l < 0.5;
    uniforms.uAccent.value.set(accent);
    uniforms.uMuted.value.set(cs.getPropertyValue('--muted').trim());
    dots.blending = dark ? AdditiveBlending : NormalBlending;
    dots.needsUpdate = true;
    for (const m of [fillMat, edgeMat, gridMat, laneMat]) m.color.set(accent);
    fillMat.opacity = dark ? 0.07 : 0.05;
  }
  theme();
  new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);

  let dist = 10;
  function resize() {
    w = host.clientWidth;
    h = host.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const wv = aspect < 1.3 ? 7.2 : aspect > 2 ? 8.2 : 7.4;
    TARGET.y = aspect > 2 ? -0.1 : -0.55;
    dist = wv / 2 / (TAN * aspect);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    uniforms.uViewH.value = h * dpr;
  }
  resize();
  new ResizeObserver(resize).observe(host);

  const ptr = { x: 0, y: 0, on: 0, tx: 0, ty: 0, ton: 0 };
  addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    ptr.tx = Math.max(-1.5, Math.min(1.5, ((e.clientX - r.left) / r.width) * 2 - 1));
    ptr.ty = Math.max(-1.5, Math.min(1.5, -(((e.clientY - r.top) / r.height) * 2 - 1)));
    ptr.ton = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? 1 : 0;
  }, { passive: true });

  const ray = new Raycaster();
  const ndc = new Vector2();
  const hit = new Vector3();
  const zPlane = new Plane(new Vector3(0, 0, 1), 0);
  const v = new Vector3();
  let raf = 0;
  let last = 0;
  let born = 0;
  let inView = true;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!w || !h) return;
    born ||= now;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    uniforms.uTime.value += dt;
    const intro = Math.min(1, (now - born) / 2200);
    uniforms.uIntro.value = 1 - (1 - intro) ** 3;
    ptr.x += (ptr.tx - ptr.x) * 0.05;
    ptr.y += (ptr.ty - ptr.y) * 0.05;
    ptr.on += (ptr.ton - ptr.on) * 0.08;
    const s = Math.min(1, Math.max(0, scrollY / h)); // read in the frame: no scroll listener
    camera.position.copy(DIR).multiplyScalar(dist * (1 + 0.22 * s)).add(TARGET);
    camera.position.x += ptr.x * 0.45;
    camera.position.y += ptr.y * 0.28;
    camera.lookAt(TARGET);
    world.rotation.y = -0.16 * s;
    world.updateMatrixWorld();
    ray.setFromCamera(ndc.set(ptr.x, ptr.y), camera);
    if (ray.ray.intersectPlane(zPlane, hit)) uniforms.uPointer.value.set(hit.x, hit.y);
    uniforms.uPointerOn.value = ptr.on;
    renderer.render(scene, camera);
    tags.forEach((t, i) => {
      v.copy(t.p).applyMatrix4(world.matrixWorld).project(camera);
      t.el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translateY(-100%)`;
      t.el.style.opacity = Math.min(1, Math.max(0, intro * 2.6 - 0.35 - i * 0.22));
    });
    if (!host.classList.contains('is-live')) host.classList.add('is-live');
  }

  const play = () => { if (!raf && inView && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; inView ? play() : stop(); }).observe(host);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()));
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
    if (!e.matches) return;
    stop();
    inView = false;
    host.classList.remove('is-live');
  });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); host.classList.remove('is-live'); });
  play();
}
