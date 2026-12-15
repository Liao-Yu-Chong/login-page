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
const panelTop = $('.panel__top');
const panelBody = $('.panel__body');
let modeSwitching = false;

// The band is drawn once, for sign in: everything right of an S that runs from the form column's
// left edge at the top to a bend into the brand side at the bottom. Both ends carry on along their
// own tangents far past the card, so when the band turns, no corner ever shows inside the card.
// Sign up is the same shape turned 180° about the card's centre (CSS: .auth[data-band="signup"]).
function drawBand() {
  const W = app.clientWidth;
  const H = app.clientHeight;
  const E = 2 * (W + H);
  const top = (W * 7) / 12;
  const bottom = top - Math.min(W * 0.18, 260);
  const mid = (top + bottom) / 2;
  const P0 = [top, 0], P1 = [mid, H * 0.06], P2 = [mid, H * 0.94], P3 = [bottom, H];
  const unit = (dx, dy) => { const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const tTop = unit(P0[0] - P1[0], P0[1] - P1[1]);   // continue up and out of the top end
  const tBot = unit(P3[0] - P2[0], P3[1] - P2[1]);   // continue down and out of the bottom end
  const T = [P0[0] + tTop[0] * E, P0[1] + tTop[1] * E];
  const B = [P3[0] + tBot[0] * E, P3[1] + tBot[1] * E];
  const f = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  bandSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  bandPath.setAttribute('d', `M${f(T)} L${f(P0)} C${f(P1)} ${f(P2)} ${f(P3)} L${f(B)} L${f([W + E, H + E])} L${f([W + E, -E])} Z`);
}

new ResizeObserver(drawBand).observe(app);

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

// The form gathers down into a point and grows back up out of one: a funnel drawn with clip-path.
const GATHER = [
  { clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', transform: 'none', opacity: 1 },
  { clipPath: 'polygon(16% 34%, 84% 34%, 60% 100%, 40% 100%)', transform: 'translateY(6%) scaleX(0.92)', opacity: 1, offset: 0.55 },
  { clipPath: 'polygon(49% 88%, 51% 88%, 50% 100%, 50% 100%)', transform: 'translateY(26%) scaleX(0.6)', opacity: 0 },
];
const SPREAD = [...GATHER].reverse().map((k, i, a) => ({ ...k, offset: i === 0 ? 0 : i === a.length - 1 ? 1 : 0.45 }));

async function setMode(mode, { focusTab = false, instant = false } = {}) {
  if (modeSwitching) return;
  const prev = state.mode;
  state.mode = mode;

  if (instant || prev === mode) {
    app.dataset.band = mode;
    applyMode(mode, focusTab);
    setBrandText(mode);
    return;
  }

  // Narrow screens and reduced motion: no turn, the brand line simply swaps.
  if (!wide.matches || reduced.matches) {
    app.dataset.band = mode;
    applyMode(mode, focusTab);
    swapBrand(mode);
    return;
  }

  // Wide, in three beats that overlap:
  // the form gathers down into a point while the S edge starts turning about the card's centre,
  // the two sides trade places while the band is mid-turn, then the form grows back up out of a point.
  modeSwitching = true;
  app.dataset.band = mode;                             // the band's 180° turn is a CSS transition (900ms)
  const fade = (el, from, to, opts) => el.animate([{ opacity: from }, { opacity: to }], opts);
  const outs = [
    panelBody.animate(GATHER, { duration: 380, easing: 'cubic-bezier(0.7, 0, 0.84, 0)', fill: 'forwards' }),
    fade(panelTop, 1, 0, { duration: 200, fill: 'forwards' }),
    fade(brand, 1, 0, { duration: 260, fill: 'forwards' }),
  ];
  await Promise.all(outs.map((a) => a.finished.catch(() => {})));

  applyMode(mode, false);
  setBrandText(mode);
  await wait(300);

  const ins = [
    panelBody.animate(SPREAD, { duration: 520, easing: EASE_OUT, fill: 'both' }),
    fade(panelTop, 0, 1, { duration: 320, delay: 200, fill: 'both' }),
    fade(brand, 0, 1, { duration: 420, delay: 120, fill: 'both' }),
  ];
  outs.forEach((a) => a.cancel());
  await Promise.all(ins.map((a) => a.finished.catch(() => {})));
  ins.forEach((a) => a.cancel());

  modeSwitching = false;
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
