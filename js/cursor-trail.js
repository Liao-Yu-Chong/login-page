// The canvas tracks the mouse in viewport coordinates, separate from the moving panels.
const canvas = document.querySelector('.cursor-trail');
const ctx = canvas.getContext('2d');
const root = document.documentElement;
const nativeCursor = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const theme = getComputedStyle(root);
const accent = theme.getPropertyValue('--color-accent').trim();
const shade = theme.getPropertyValue('--color-accent-ink').trim();
const points = [];
const limit = 28;
const restingRadius = 4;
let frame = 0;
let x, y, scale;
let clickable = false;
let pressed = false;
let pressUntil = 0;
let radius = restingRadius;
let velocity = 0;
let lastFrame = 0;

function resize() {
  scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineCap = 'round';
  ctx.strokeStyle = accent;
  ctx.fillStyle = theme.getPropertyValue('--color-ink').trim();
}

// Damped spring. Keep a short compression even if down and up share one frame.
function animateDot(now) {
  const target = pressed || now < pressUntil ? 2.5 : clickable ? 7 : restingRadius;
  const dt = Math.min(1.5, Math.max(0, now - lastFrame) / (1000 / 60));
  lastFrame = now;
  velocity = (velocity + (target - radius) * .28 * dt) * .56 ** dt;
  radius += velocity * dt;
  if (Math.abs(target - radius) + Math.abs(velocity) < .01) {
    radius = target;
    velocity = 0;
  }
  return radius !== target || velocity !== 0 || now < pressUntil;
}

function draw(now = performance.now()) {
  frame = 0;
  const animating = animateDot(now);
  if (scale !== window.devicePixelRatio) resize();
  ctx.clearRect(0, 0, innerWidth, innerHeight);

  // Pull even a short, fast flick back toward the dot as its samples expire.
  const last = points.at(-1);
  if (last && x === last.x && y === last.y) {
    for (const p of points) {
      p.x += (x - p.x) * .09;
      p.y += (y - p.y) * .09;
    }
  }
  points.push({ x, y });
  if (points.length > limit) points.shift();

  // Adjacent curves share a midpoint and tangent, including on tight turns.
  let start = points[0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const next = points[i + 1] || p;
    const end = { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 };
    const t = i / (points.length - 1);
    ctx.globalAlpha = .9 * t ** 1.5;
    ctx.lineWidth = .2 + 4 * t;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(p.x, p.y, end.x, end.y);
    ctx.stroke();
    start = end;
  }

  ctx.globalAlpha = 1;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.shadowColor = shade;
  ctx.shadowBlur = 3 * scale;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  if (points.length === 1) root.classList.add('has-trail');

  // Leave the dot painted without running an idle animation loop.
  if (animating || points.some(p => p.x !== x || p.y !== y)) frame = requestAnimationFrame(draw);
}

function reset() {
  cancelAnimationFrame(frame);
  frame = 0;
  points.length = 0;
  clickable = pressed = false;
  radius = restingRadius;
  velocity = pressUntil = lastFrame = 0;
  root.classList.remove('has-trail');
  ctx.clearRect(0, 0, innerWidth, innerHeight);
}

function follow(event) {
  const target = event.target;
  if (event.pointerType !== 'mouse' || nativeCursor.matches || target.closest('.field__input, textarea, [contenteditable="true"]')) {
    if (frame || points.length) reset();
    return;
  }
  const action = target.closest('button, a[href], .check, [role="button"]');
  clickable = action && !action.matches(':disabled, [aria-disabled="true"], :has(input:disabled)');
  pressed = (event.buttons & 1) !== 0;
  if (event.type === 'pointerdown' && pressed) pressUntil = performance.now() + 100;
  x = event.clientX;
  y = event.clientY;
  if (!frame) frame = requestAnimationFrame(draw);
}

if (ctx) {
  document.addEventListener('pointerover', follow);
  document.addEventListener('pointermove', follow);
  document.addEventListener('pointerdown', follow);
  document.addEventListener('pointerup', follow);
  root.addEventListener('pointerleave', reset);
  document.addEventListener('pointercancel', reset);
  document.addEventListener('visibilitychange', reset);
  window.addEventListener('blur', reset);
  nativeCursor.addEventListener('change', reset);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    resize();
    if (points.length && !frame) frame = requestAnimationFrame(draw);
  });
  window.addEventListener('resize', () => {
    scale = undefined;
    if (!points.length) return;
    reset();
    draw();
  });
}
