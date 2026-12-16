// The backdrop consists of two CSS lights on the panel. Sample their current
// positions and colors analytically so refraction stays inside the form.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1. - p.y);
  gl_Position = vec4(2. * p - 1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 result;
uniform vec2 size, pointer;
uniform float radius;
uniform vec3 lampA, lampB;
uniform vec4 carbon, amber, stone, tint;

float band(float distance, float spread) {
  float x = distance / spread;
  return exp(-x * x);
}

void main() {
  // Distance and outward normal at the rolled edge of the rounded rectangle.
  vec2 point = uv * size;
  vec2 p = point - .5 * size;
  vec2 q = abs(p) - .5 * size + radius;
  vec2 edge = max(q, 0.);
  float depth = max(0., radius - length(edge) - min(max(q.x, q.y), 0.));
  vec2 normal = sign(p) * edge / max(.001, length(edge));
  float bevel = pow(1. - smoothstep(0., 23., depth), 2.);

  // Magnification grows rapidly across the lip. The light sources are the
  // same two moving circles as .panel__glow, including their soft falloff.
  vec2 tilt = clamp(2. * pointer / size - 1., -1., 1.);
  vec2 ray = point - p * .035 + tilt * 4. - normal * bevel * (68. + 15. * dot(normal, tilt));
  float a = length(ray - lampA.xy) - lampA.z;
  float b = length(ray - lampB.xy) - lampB.z;
  float clearEdge = 1. - smoothstep(0., 70., depth);
  float warm = 1. - smoothstep(-lampA.z, 65., a);
  float cool = 1. - smoothstep(-lampB.z, 65., b);
  vec3 body = mix(carbon.rgb, amber.rgb, amber.a * warm * (.88 + .61 * clearEdge + .96 * bevel));
  body = mix(body, stone.rgb, stone.a * cool * (.49 + .54 * clearEdge + 1.1 * bevel));
  body = mix(body, tint.rgb, tint.a * (1.55 - .56 * (uv.x + uv.y)));

  // Focus the reflected edges of the lights into thin, curved caustics.
  vec3 reflection = amber.rgb * (band(a, 4.) * .58 + band(a, 24.) * .21)
                  + stone.rgb * (band(b, 5.) * .88 + band(b, 26.) * .40);
  body += reflection * (bevel + .10 * clearEdge + .025);
  vec2 light = normalize(vec2(-.62, -.82) + .52 * tilt);
  float spec = pow(abs(dot(light, normal)), 5.);
  float nearPointer = 1. - smoothstep(0., 175., length(pointer - point));
  float glint = .15 + .75 * spec + .28 * nearPointer;
  body *= 1. - .48 * band(depth - 3., 2.);
  body += glint * (band(depth - .7, .94) + .19 * band(depth - 5., 4.5));
  body += .05 * band(depth - 2., 6.);
  body += (.045 + .12 * spec) * band(depth - 6. + 3. * spec, 1.25);
  result = vec4(body, 1.);
}`;

function createLens(gl, card) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniform = name => gl.getUniformLocation(program, name);
  // Let the browser convert the existing OKLCH tokens to sRGB.
  const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const style = getComputedStyle(card);
  function updateColors() {
    for (const [name, token] of Object.entries({
      carbon: '--color-paper-2', amber: '--glow-a', stone: '--glow-b', tint: '--glass-fill',
    })) {
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = style.getPropertyValue(token).trim();
      pixel.fillRect(0, 0, 1, 1);
      gl.uniform4fv(uniform(name), Array.from(pixel.getImageData(0, 0, 1, 1).data, channel => channel / 255));
    }
  }
  updateColors();
  const size = uniform('size'), radius = uniform('radius'), pointer = uniform('pointer');
  const positions = [uniform('lampA'), uniform('lampB')];
  const lights = card.parentElement.querySelectorAll('.panel__glow span');
  function render(lit) {
    const rect = card.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 2);
    const w = Math.round(rect.width * scale), h = Math.round(rect.height * scale);
    if (gl.canvas.width !== w || gl.canvas.height !== h) {
      gl.canvas.width = w;
      gl.canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(size, rect.width, rect.height);
      gl.uniform1f(radius, parseFloat(style.borderTopLeftRadius));
    }
    lights.forEach((lamp, i) => {
      const r = lamp.getBoundingClientRect();
      gl.uniform3f(positions[i], r.left - rect.left + r.width / 2, r.top - rect.top + r.height / 2, r.width / 2);
    });
    // The original orange spotlight is still painted independently by CSS.
    const x = parseFloat(card.style.getPropertyValue('--x'));
    const y = parseFloat(card.style.getPropertyValue('--y'));
    gl.uniform2f(pointer, lit ? x : rect.width / 2, lit ? y : rect.height / 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { render, updateColors };
}

export function mountGlass(card, app) {
  const canvas = document.createElement('canvas');
  canvas.className = 'glass__optics';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let lens, frame, last = 0;
  function draw(now, force = false) {
    if (!lens || document.hidden) return;
    if (force || now - last >= 32) {
      lens.render(!reduced.matches && app.classList.contains('is-lit'));
      last = now;
    }
    if (!reduced.matches && !app.classList.contains('is-paused')) frame = requestAnimationFrame(draw);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    draw(performance.now(), true);
  }
  function init() {
    lens = createLens(gl, card);
    card.prepend(canvas);
    refresh();
  }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    lens = null;
    canvas.remove();
  });
  canvas.addEventListener('webglcontextrestored', init);
  init();
  const observer = new ResizeObserver(refresh);
  observer.observe(card);
  observer.observe(card.parentElement);
  app.querySelector('#grain-toggle').addEventListener('click', refresh);
  document.addEventListener('visibilitychange', refresh);
  reduced.addEventListener('change', refresh);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    lens?.updateColors();
    refresh();
  });
}
