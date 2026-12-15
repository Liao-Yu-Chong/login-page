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

const state = {
  mode: 'login',
  view: 'auth',
  lang: localStorage.getItem('auth-lang') || (navigator.language?.toLowerCase().startsWith('zh') ? 'zh-Hant' : 'en'),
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

/* ---------- The band: the form's slate side, cut from the brand side by an S edge ---------- */

const bandSvg = $('.band');
const bandPath = $('.band__path');
let bandMoving = false;

// Each edge is one cubic from the top of the card to the bottom: [x0,y0, x1,y1, x2,y2, x3,y3].
// A straight edge uses the same four points on one vertical line, so any edge can morph into any other.
function bandGeometry(mode) {
  const W = app.clientWidth;
  const H = app.clientHeight;
  const bend = Math.min(W * 0.18, 260);
  const line = (x) => [x, 0, x, H / 3, x, (2 * H) / 3, x, H];
  const s = (top, bottom) => { const mid = (top + bottom) / 2; return [top, 0, mid, H * 0.06, mid, H * 0.94, bottom, H]; };
  if (mode === 'signup') {
    const edge = (W * 5) / 12;                         // the form column's right edge
    return { W, H, left: line(-2), right: s(edge, edge + bend) };
  }
  const edge = (W * 7) / 12;                           // the form column's left edge
  return { W, H, left: s(edge, edge - bend), right: line(W + 2) };
}

function bandD({ left: l, right: r }) {
  const p = (a, i) => `${a[i].toFixed(1)},${a[i + 1].toFixed(1)}`;
  return `M${p(l, 0)} C${p(l, 2)} ${p(l, 4)} ${p(l, 6)} L${p(r, 6)} C${p(r, 4)} ${p(r, 2)} ${p(r, 0)} Z`;
}

function drawBand(g) {
  bandSvg.setAttribute('viewBox', `0 0 ${g.W} ${g.H}`);
  bandPath.setAttribute('d', bandD(g));
}

const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerpArr = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// The band slides across: its leading edge sets off first and straightens against the far wall,
// the trailing edge follows and bends into the new S. Both sides of the card trade places behind it.
function sweepBand(from, to, leading, duration = 900) {
  return new Promise((resolve) => {
    const start = performance.now();
    const lag = 0.06;
    const frame = (now) => {
      const p = clamp01((now - start) / duration);
      const lead = easeInOut(clamp01(p / (1 - lag)));
      const trail = easeInOut(clamp01((p - lag) / (1 - lag)));
      const kl = leading === 'left' ? lead : trail;
      const kr = leading === 'left' ? trail : lead;
      drawBand({ W: to.W, H: to.H, left: lerpArr(from.left, to.left, kl), right: lerpArr(from.right, to.right, kr) });
      if (p < 1) requestAnimationFrame(frame); else resolve();
    };
    requestAnimationFrame(frame);
  });
}

new ResizeObserver(() => { if (!bandMoving) drawBand(bandGeometry(state.mode)); }).observe(app);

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
  if (bandMoving) return;
  const prev = state.mode;
  state.mode = mode;

  if (instant || prev === mode) {
    applyMode(mode, focusTab);
    setBrandText(mode);
    drawBand(bandGeometry(mode));
    return;
  }

  // Narrow screens and reduced motion: no sweep, the brand line simply swaps.
  if (!wide.matches || reduced.matches) {
    applyMode(mode, focusTab);
    drawBand(bandGeometry(mode));
    swapBrand(mode);
    return;
  }

  // Wide: the band sweeps across while both sides fade out, trade places, and fade back in.
  bandMoving = true;
  const toLeft = mode === 'signup';                    // the form travels left when signing up
  const dir = toLeft ? -1 : 1;
  const sweep = sweepBand(bandGeometry(prev), bandGeometry(mode), toLeft ? 'left' : 'right');
  const outOpts = { duration: 260, easing: 'cubic-bezier(0.7, 0, 0.84, 0)', fill: 'forwards' };
  const outs = [
    panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${dir * 40}px)` }], outOpts),
    brand.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * 40}px)` }], outOpts),
  ];
  await Promise.all(outs.map((a) => a.finished.catch(() => {})));

  applyMode(mode, false);
  setBrandText(mode);
  await wait(240);

  const inOpts = { duration: 460, easing: EASE_OUT, fill: 'both' };
  const ins = [
    panel.animate([{ opacity: 0, transform: `translateX(${-dir * 40}px)` }, { opacity: 1, transform: 'none' }], inOpts),
    brand.animate([{ opacity: 0, transform: `translateX(${dir * 40}px)` }, { opacity: 1, transform: 'none' }], inOpts),
  ];
  outs.forEach((a) => a.cancel());
  await Promise.all([sweep, ...ins.map((a) => a.finished.catch(() => {}))]);
  ins.forEach((a) => a.cancel());

  bandMoving = false;
  drawBand(bandGeometry(mode));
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

$$('[data-provider]').forEach((btn) => btn.addEventListener('click', () => {
  setStatus(authForm, 'social.pending', '', { provider: btn.dataset.provider });
}));

/* ---------- Background motion: a visible pause ---------- */

const grainBtn = $('#grain-toggle');
grainBtn.addEventListener('click', () => {
  const paused = app.classList.toggle('is-paused');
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
  localStorage.setItem('auth-lang', lang);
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
