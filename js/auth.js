// Sign in, sign up and reset: mode switching, validation, language and the motion that ties them together.
import { translator, applyStatic } from './i18n.js';
import { mountIcons, play } from './icons.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const DUR = { short: 220, long: 420 };
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

const app = $('.auth');
const brand = $('.brand');
const panel = $('.panel');
const wide = window.matchMedia('(min-width: 60.0625rem)');
const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';
const brandCopy = $('[data-swap]', brand);
const authForm = $('#auth-form');
const forgotForm = $('#forgot-form');
const tabs = $$('.seg__tab');
const views = { auth: $('#view-auth'), forgot: $('#view-forgot') };
const pwInput = $('#password');
const pwToggle = $('#pw-toggle');
const meter = $('.meter');
const meterText = $('#strength');

function preferredLanguage() {
  try {
    const saved = localStorage.getItem('auth-lang');
    if (saved === 'zh-Hant' || saved === 'en') return saved;
  } catch { /* Browsing without storage is fine. */ }
  return navigator.language?.toLowerCase().startsWith('zh') ? 'zh-Hant' : 'en';
}

const state = {
  mode: 'login',
  view: 'auth',
  lang: preferredLanguage(),
};
let t = translator(state.lang);

/* ---------- Small motion helpers (Web Animations API, transform and opacity only) ---------- */

function animate(el, keyframes, opts) {
  if (!el || reduced.matches || !el.animate) return Promise.resolve();
  return el.animate(keyframes, { easing: EASE_OUT, fill: 'none', ...opts }).finished.catch(() => {});
}

function shake(el) {
  return animate(el, [
    { transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(7px)' },
    { transform: 'translateX(-5px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' },
  ], { duration: 380, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' });
}

// Swap the brand headline: out upward, text changes, in from below.
async function swapBrand(key) {
  const title = $('.brand__title', brandCopy);
  const lede = $('.brand__lede', brandCopy);
  const next = { title: `brand.${key}.title`, lede: `brand.${key}.lede` };
  if (title.dataset.i18n === next.title) return;
  await animate(brandCopy, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 160, easing: 'cubic-bezier(0.7, 0, 0.84, 0)', fill: 'forwards' });
  title.dataset.i18n = next.title;
  lede.dataset.i18n = next.lede;
  title.textContent = t(next.title);
  lede.textContent = t(next.lede);
  await animate(brandCopy, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: DUR.long });
  brandCopy.getAnimations?.().forEach((a) => a.cancel());
}

function setBrandText(key) {
  const title = $('.brand__title', brandCopy);
  const lede = $('.brand__lede', brandCopy);
  title.dataset.i18n = `brand.${key}.title`;
  lede.dataset.i18n = `brand.${key}.lede`;
  title.textContent = t(title.dataset.i18n);
  lede.textContent = t(lede.dataset.i18n);
}

/* ---------- The liquid: the brand side, with a wavy edge that floods and recedes ---------- */

const liquid = $('.liquid');
const dropsLayer = $('.drops');
/* ---------- Liquid glass: refraction, spotlight edges, click ripple ---------- */

const glassCard = $('.panel__body');
if (new URLSearchParams(location.search).has('classic')) {
  if (navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium')) document.documentElement.classList.add('refract');
} else {
  glassCard.classList.add('lens');
  import('./glass.js').then(({ mountGlass }) => mountGlass(glassCard, app))
    .catch((error) => console.warn('Using CSS glass', error));
}

const spots = () => document.querySelectorAll('.spot');
let spotFrame = 0;
let pointer = null;
function updateSpotlight() {
  if (!pointer || spotFrame || reduced.matches) return;
  spotFrame = requestAnimationFrame(() => {
    spotFrame = 0;
    if (!pointer) return;
    app.classList.add('is-lit');
    for (const el of spots()) {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--x', `${pointer.clientX - r.left}px`);
      el.style.setProperty('--y', `${pointer.clientY - r.top}px`);
    }
  });
}
document.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  pointer = e;
  updateSpotlight();
});
document.documentElement.addEventListener('pointerleave', () => {
  pointer = null;
  app.classList.remove('is-lit');
});
// The card moves under a stationary pointer when the two sides switch places.
new ResizeObserver(updateSpotlight).observe(glassCard);
window.addEventListener('scroll', updateSpotlight);

const ripples = $('.ripples');
glassCard.addEventListener('pointerdown', (e) => {
  if (reduced.matches || e.button > 0) return;
  const r = glassCard.getBoundingClientRect();
  for (const kind of ['fill', 'ring']) {
    const dot = document.createElement('span');
    dot.className = `ripple ripple--${kind}`;
    dot.style.left = `${e.clientX - r.left}px`;
    dot.style.top = `${e.clientY - r.top}px`;
    dot.addEventListener('animationend', () => dot.remove(), { once: true });
    ripples.appendChild(dot);
  }
});

const corner = $('.corner');
// The signup wordmark stops short of the language switch; its width changes with the language.
const measureCorner = () => app.style.setProperty('--corner-w', `${corner.offsetWidth}px`);
new ResizeObserver(measureCorner).observe(corner);
let modeSwitching = false;

// Each side of the liquid is an edge: { base, amp }. An edge at rest ripples around its base;
// an edge pushed past the card's side (amp 0) is simply a straight line out of sight.
const lq = { left: { base: 0, amp: 0 }, right: { base: 0, amp: 0 } };
let tween = null;          // { from, to, start, duration, ease, resolve }
let clock = 0;             // wave time in seconds
let lastFrame = 0;
let running = false;

function restEdges(mode) {
  const W = app.clientWidth;
  const pad = 80;
  const amp = Math.min(W * 0.02, 26);
  return mode === 'signup'
    ? { left: { base: W * 0.5, amp }, right: { base: W + pad, amp: 0 } }
    : { left: { base: -pad, amp: 0 }, right: { base: W * 0.5, amp } };
}

function edgePoints(edge, H, time, seed) {
  const pts = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const y = -40 + ((H + 80) * i) / N;
    const k = (y / H) * Math.PI * 2;
    const x = edge.base + edge.amp * (0.62 * Math.sin(k * 1.1 + time * 0.7 + seed) + 0.38 * Math.sin(k * 2.4 - time * 1.1 + seed * 2));
    pts.push([x, y]);
  }
  return pts;
}

// Catmull-Rom through the points, written as cubic Béziers.
function smooth(pts, first) {
  let d = first ? `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}` : ` L${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

function drawLiquid() {
  if (!wide.matches) { liquid.style.clipPath = ''; return; }
  const H = app.clientHeight;
  const left = edgePoints(lq.left, H, clock, 0.3);
  const right = edgePoints(lq.right, H, clock, 1.9).reverse();
  liquid.style.clipPath = `path('${smooth(left, true)}${smooth(right, false)} Z')`;
}

const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const lerp = (a, b, k) => a + (b - a) * k;

function frame(now) {
  const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
  lastFrame = now;
  const paused = app.classList.contains('is-paused');
  if (!paused || tween) clock += dt * (tween ? 2.6 : 1);   // the edge sloshes faster while it moves
  if (tween) {
    const p = !wide.matches || reduced.matches ? 1 : Math.min(1, (now - tween.start) / tween.duration);
    const k = tween.ease(p);
    for (const side of ['left', 'right']) {
      lq[side].base = lerp(tween.from[side].base, tween.to[side].base, k);
      lq[side].amp = lerp(tween.from[side].amp, tween.to[side].amp, k);
    }
    if (p >= 1) { const done = tween.resolve; tween = null; done(); }
  }
  drawLiquid();
  if ((!paused || tween) && wide.matches && !reduced.matches) requestAnimationFrame(frame);
  else running = false;
}

function startLoop() {
  if (running || reduced.matches || !wide.matches) { drawLiquid(); return; }
  running = true;
  lastFrame = 0;
  requestAnimationFrame(frame);
}

function moveLiquid(to, duration, ease) {
  if (!wide.matches || reduced.matches) {
    Object.assign(lq, to);
    drawLiquid();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    tween = {
      from: { left: { ...lq.left }, right: { ...lq.right } },
      to, start: performance.now(), duration, ease, resolve,
    };
    startLoop();
  });
}

// Droplets thrown off an edge: small beads of the liquid that fly, shrink and vanish.
function splash(side, dir, count = 12) {
  if (reduced.matches || !wide.matches) return;
  const H = app.clientHeight;
  const pts = edgePoints(lq[side], H, clock, side === 'left' ? 0.3 : 1.9);
  for (let i = 0; i < count; i++) {
    const [x, y] = pts[1 + Math.floor(Math.random() * (pts.length - 2))];
    const size = 5 + Math.random() * 11;
    const el = document.createElement('span');
    el.className = 'drop';
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    dropsLayer.appendChild(el);
    const dx = dir * (30 + Math.random() * 110);
    const dy = -40 + Math.random() * 90;
    el.animate([
      { transform: `translate(${x - size / 2}px, ${y - size / 2}px) scale(1)`, opacity: 1 },
      { transform: `translate(${x + dx - size / 2}px, ${y + dy - size / 2}px) scale(0.2)`, opacity: 0 },
    ], { duration: 520 + Math.random() * 380, delay: Math.random() * 120, easing: EASE_OUT, fill: 'both' })
      .finished.catch(() => {}).then(() => el.remove());
  }
}

function resetEdges() {
  // Expanding the sign-up rows can resize the page while the liquid still covers it.
  if (modeSwitching) return;
  Object.assign(lq, restEdges(state.mode));
  startLoop();
}
new ResizeObserver(resetEdges).observe(app);
wide.addEventListener('change', resetEdges);
reduced.addEventListener('change', resetEdges);

/* ---------- Collapsible rows ---------- */

function setCollapse(el, open) {
  if (el.classList.contains('is-open') === open) return;
  el.classList.add('is-moving');
  el.classList.toggle('is-open', open);
  el.toggleAttribute('inert', !open);
  el.setAttribute('aria-hidden', String(!open));
  $$('input', el).forEach((input) => {
    input.disabled = !open;
    if (!open) clearError(input);
  });
  const done = () => el.classList.remove('is-moving');
  if (reduced.matches) done(); else setTimeout(done, DUR.long + 40);
}

/* ---------- Mode: sign in or sign up ---------- */

function applyMode(mode, focusTab) {
  app.dataset.mode = mode;
  updateSpotlight();
  tabs.forEach((tab) => {
    const on = tab.dataset.modeTo === mode;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    if (on) {
      authForm.setAttribute('aria-labelledby', tab.id);
      if (focusTab) tab.focus();
    }
  });

  $$('.collapse[data-only]', authForm).forEach((el) => setCollapse(el, el.dataset.only === mode));
  pwInput.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  setSubmitLabel(authForm, `submit.${mode}`);
  setStatus(authForm, '');
}

async function setMode(mode, { focusTab = false, instant = false } = {}) {
  if (modeSwitching) return;
  const prev = state.mode;
  state.mode = mode;
  const rest = restEdges(mode);

  if (instant || prev === mode || !wide.matches || reduced.matches) {
    applyMode(mode, focusTab);
    if (instant || prev === mode) setBrandText(mode); else swapBrand(mode);
    Object.assign(lq.left, rest.left);
    Object.assign(lq.right, rest.right);
    startLoop();
    return;
  }

  // Wide, as in the reference: the liquid floods over the form, the sides swap underneath it,
  // then the liquid's other edge recedes to reveal the form in its new place.
  modeSwitching = true;
  const W = app.clientWidth;
  const pad = 80;
  const wild = Math.min(W * 0.05, 60);                  // the edge sloshes harder while it moves
  const toRight = mode === 'signup';                    // the liquid ends on the right when signing up
  const lead = toRight ? 'right' : 'left';
  const trail = toRight ? 'left' : 'right';
  const dir = toRight ? 1 : -1;

  brand.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });

  // 1. Flood: the free edge surges across the card and past its far side.
  const flood = { left: { ...lq.left }, right: { ...lq.right } };
  flood[lead] = { base: toRight ? W + pad : -pad, amp: wild };
  setTimeout(() => splash(lead, dir), 260);
  await moveLiquid(flood, 560, easeInOut);

  // 2. Covered: swap everything underneath while nothing shows.
  applyMode(mode, false);
  setBrandText(mode);
  await wait(120);

  // 3. Recede: the other edge pulls back to the far side and settles into a ripple.
  const settle = { left: { ...rest.left }, right: { ...rest.right } };
  const recede = moveLiquid(settle, 720, easeOut);
  setTimeout(() => splash(trail, -dir, 9), 120);
  const fadeIn = { duration: 420, delay: 260, easing: EASE_OUT, fill: 'both' };
  const ins = [
    brand.animate([{ opacity: 0 }, { opacity: 1 }], fadeIn),
  ];
  brand.getAnimations().forEach((a) => { if (!ins.includes(a) && a.playState !== 'running') a.cancel(); });
  await Promise.all([recede, ...ins.map((a) => a.finished.catch(() => {}))]);
  ins.forEach((a) => a.cancel());

  modeSwitching = false;
  resetEdges();
  updateSpotlight();
  if (focusTab) tabs.find((tab) => tab.dataset.modeTo === mode)?.focus();
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => setMode(tab.dataset.modeTo));
  tab.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(tab);
    let next = null;
    if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
    if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
    if (e.key === 'Home') next = tabs[0];
    if (e.key === 'End') next = tabs[tabs.length - 1];
    if (next) { e.preventDefault(); setMode(next.dataset.modeTo, { focusTab: true }); }
  });
});

/* ---------- View: the form or the password reset ---------- */

async function setView(view) {
  if (view === state.view) return;
  const from = views[state.view];
  const to = views[view];
  state.view = view;
  await animate(from, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${view === 'forgot' ? -16 : 16}px)` }], { duration: 160, easing: 'cubic-bezier(0.7, 0, 0.84, 0)', fill: 'forwards' });
  from.hidden = true;
  from.getAnimations?.().forEach((a) => a.cancel());
  to.hidden = false;
  swapBrand(view === 'forgot' ? 'forgot' : state.mode);
  animate(to, [{ opacity: 0, transform: `translateX(${view === 'forgot' ? 16 : -16}px)` }, { opacity: 1, transform: 'none' }], { duration: DUR.long });
  if (view === 'forgot') {
    const email = $('#email').value.trim();
    if (email && !$('#forgot-email').value) $('#forgot-email').value = email;
    $('#forgot-email').focus();
  } else {
    $('[data-view-to="forgot"]').focus();
  }
}

$$('[data-view-to]').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.viewTo)));

/* ---------- Password: show or hide, strength ---------- */

pwToggle.addEventListener('click', () => {
  const show = pwInput.type === 'password';
  pwInput.type = show ? 'text' : 'password';
  pwToggle.setAttribute('aria-pressed', String(show));
  pwToggle.dataset.i18nAttr = `aria-label:${show ? 'pw.hide' : 'pw.show'}`;
  pwToggle.setAttribute('aria-label', t(show ? 'pw.hide' : 'pw.show'));
  const [eye, eyeOff] = $$('.ico', pwToggle);
  eye.hidden = show;
  eyeOff.hidden = !show;
  play(show ? eyeOff : eye);
});

function strength(pw) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) s++;
  return Math.max(1, Math.min(4, s));
}

function renderStrength() {
  const score = strength(pwInput.value);
  meter.dataset.score = String(score);
  const key = score ? `strength.${score}` : 'strength.hint';
  meterText.dataset.i18n = key;
  meterText.textContent = t(key);
}
pwInput.addEventListener('input', renderStrength);

/* ---------- Validation ---------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function check(input) {
  if (input.disabled) return null;
  const v = input.type === 'checkbox' ? input.checked : input.value.trim();
  switch (input.name) {
    case 'name': return v ? null : 'err.name';
    case 'email': return !v ? 'err.email.empty' : EMAIL.test(v) ? null : 'err.email.bad';
    case 'password':
      if (!input.value) return 'err.password.empty';
      return state.mode === 'signup' && input.value.length < 8 ? 'err.password.short' : null;
    case 'confirm': return input.value && input.value === pwInput.value ? null : 'err.confirm';
    case 'terms': return v ? null : 'err.terms';
    default: return null;
  }
}

function helpFor(input) { return document.getElementById(input.getAttribute('aria-describedby')); }

function showError(input, key) {
  input.setAttribute('aria-invalid', 'true');
  const help = helpFor(input);
  if (help) { help.dataset.i18n = key; help.textContent = t(key); }
}

function clearError(input) {
  input.removeAttribute('aria-invalid');
  const help = helpFor(input);
  if (help) { delete help.dataset.i18n; help.textContent = ''; }
}

function validate(form) {
  const bad = [];
  $$('input[required]', form).forEach((input) => {
    const key = check(input);
    if (key) { showError(input, key); bad.push(input); } else clearError(input);
  });
  return bad;
}

// Re-check a field once it has been left, and clear its error as soon as it is fixed.
$$('input[required]').forEach((input) => {
  input.addEventListener('blur', () => {
    if (input.type === 'checkbox' || !input.value) return;
    const key = check(input);
    if (key) showError(input, key); else clearError(input);
  });
  input.addEventListener(input.type === 'checkbox' ? 'change' : 'input', () => {
    if (input.getAttribute('aria-invalid') && !check(input)) clearError(input);
  });
});

/* ---------- Status and submit ---------- */

function setStatus(form, key, tone = '', vars = {}) {
  const el = $('.status', form);
  el.dataset.tone = tone;
  el.dataset.key = key;
  el.dataset.vars = JSON.stringify(vars);
  el.textContent = key ? t(key, vars) : '';
}

function setSubmitLabel(form, key) {
  const label = $('.btn__label', form);
  label.dataset.i18n = key;
  label.textContent = t(key);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function submit(form, okKey) {
  const bad = validate(form);
  if (bad.length) {
    setStatus(form, bad.length > 1 ? 'status.fix' : '', 'error', { n: bad.length });
    shake(form.closest('.panel__body'));
    bad[0].focus();
    return;
  }

  const btn = $('button[type="submit"]', form);
  btn.setAttribute('aria-busy', 'true');
  btn.disabled = true;
  setStatus(form, '');

  let ok = false;
  let demo = false;
  const started = performance.now();
  try {
    if (form.dataset.endpoint) {
      const res = await fetch(form.dataset.endpoint, { method: 'POST', body: new FormData(form) });
      ok = res.ok;
    } else {
      // No endpoint yet: run the same motion so the states can be seen, and say plainly that nothing was sent.
      await wait(1100);
      ok = true;
      demo = true;
    }
  } catch {
    ok = false;
  }
  const elapsed = performance.now() - started;
  if (elapsed < 300) await wait(300 - elapsed);

  btn.removeAttribute('aria-busy');
  if (ok) {
    btn.classList.add('is-done');
    setStatus(form, demo ? 'status.demo' : okKey, 'ok');
    await wait(2200);
    btn.classList.remove('is-done');
  } else {
    setStatus(form, 'status.fail', 'error');
    shake(form.closest('.panel__body'));
  }
  btn.disabled = false;
}

authForm.addEventListener('submit', (e) => { e.preventDefault(); submit(authForm, `status.sent.${state.mode}`); });
forgotForm.addEventListener('submit', (e) => { e.preventDefault(); submit(forgotForm, 'status.sent.forgot'); });
$$('button[type="submit"]', app).forEach((btn) => { btn.disabled = false; });

// Keep the circle's origin separate from the spotlight, which follows every move.
$$('.btn--sweep').forEach((btn) => {
  const fill = $('.btn__fill', btn);
  const name = $('.btn__label', btn);
  function positionFill(event) {
    if (event.pointerType !== 'mouse') return;
    const { left, top, width, height } = btn.getBoundingClientRect();
    const text = name.getBoundingClientRect();
    const x = Math.max(0, Math.min(event.clientX - left, width));
    const y = Math.max(0, Math.min(event.clientY - top, height));
    const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    fill.style.setProperty('--x', `${x}px`);
    fill.style.setProperty('--y', `${y}px`);
    fill.style.setProperty('--diameter', `${radius * 2}px`);
    // The same circle expressed in the label's local coordinates.
    name.style.setProperty('--x', `${left + x - text.left}px`);
    name.style.setProperty('--y', `${top + y - text.top}px`);
    name.style.setProperty('--radius', `${radius}px`);
    btn.classList.toggle('is-filled', event.type === 'pointerenter');
  }
  btn.addEventListener('pointerenter', positionFill);
  btn.addEventListener('pointerleave', positionFill);
  btn.addEventListener('click', rebound);
});

// Keep the hit area still while held. A brief release animation also registers
// quick taps and keyboard clicks, without delaying validation or submission.
function rebound(event) {
  animate(event.currentTarget, [
    { scale: '1', translate: '0 0' },
    { scale: '.97 .92', translate: '0 3px', offset: .23 },
    { scale: '1.005 1.025', translate: '0 -1px', offset: .72 },
    { scale: '1', translate: '0 0' },
  ], { duration: 310, easing: 'ease-out' });
}

$$('[data-provider]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setStatus(authForm, 'social.pending', '', { provider: btn.dataset.provider });
  });
});

/* ---------- Background motion: a visible pause ---------- */

const grainBtn = $('#grain-toggle');
grainBtn.addEventListener('click', () => {
  const paused = app.classList.toggle('is-paused');
  if (!paused) startLoop();
  grainBtn.setAttribute('aria-pressed', String(paused));
  const key = paused ? 'grain.play' : 'grain.pause';
  grainBtn.dataset.i18nAttr = `aria-label:${key}`;
  grainBtn.setAttribute('aria-label', t(key));
  const [pauseIco, playIco] = $$('.ico', grainBtn);
  pauseIco.hidden = paused;
  playIco.hidden = !paused;
});

/* ---------- Language ---------- */

function setLang(lang) {
  state.lang = lang;
  t = translator(lang);
  document.documentElement.lang = lang;
  document.title = t('doc.title');
  $('meta[name="description"]').content = t('doc.desc');
  applyStatic(document, t);
  // Live statuses carry their own key and values.
  $$('.status').forEach((el) => { if (el.dataset.key) el.textContent = t(el.dataset.key, JSON.parse(el.dataset.vars || '{}')); });
  try { localStorage.setItem('auth-lang', lang); } catch { /* Session-only language. */ }
}

// Language change in three beats: a solid circle grows from the switch until it covers the page,
// the language swaps underneath it, then the circle folds back into the switch.
const langBtn = $('#lang-toggle');
const veil = $('.veil');
const veilLabel = $('.veil__label', veil);
let switching = false;

langBtn.addEventListener('click', async () => {
  if (switching) return;
  const next = state.lang === 'en' ? 'zh-Hant' : 'en';
  if (reduced.matches || !veil.animate) { setLang(next); return; }

  switching = true;
  const r = langBtn.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
  const small = `circle(0px at ${x}px ${y}px)`;
  const full = `circle(${radius}px at ${x}px ${y}px)`;

  veilLabel.textContent = next === 'en' ? 'English' : '中文';
  veil.classList.add('is-active');

  const cover = veil.animate({ clipPath: [small, full] }, { duration: 560, easing: EASE_IN_OUT, fill: 'forwards' });
  veilLabel.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 260, easing: EASE_OUT, fill: 'both' });
  await cover.finished.catch(() => {});

  setLang(next);
  await wait(220);

  const label = veilLabel.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'cubic-bezier(0.7, 0, 0.84, 0)', fill: 'forwards' });
  const reveal = veil.animate({ clipPath: [full, small] }, { duration: 520, easing: EASE_IN_OUT, fill: 'forwards' });
  await reveal.finished.catch(() => {});

  veil.getAnimations().forEach((a) => a.cancel());
  label.cancel();
  veilLabel.getAnimations().forEach((a) => a.cancel());
  veil.classList.remove('is-active');
  switching = false;
});

/* ---------- Start ---------- */

mountIcons();
setMode('login', { instant: true });
if (state.lang !== 'zh-Hant') setLang(state.lang);
