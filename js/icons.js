// Draws PulsoIcon icons into every [data-icon] host and wires their motion.
import { iconFrame } from '../vendor/pulsoicon-core/frame.js';
import { playIcon } from '../vendor/pulsoicon-core/dom.js';
import { Mail } from '../vendor/pulsoicon-core/icons/mail.js';
import { Lock } from '../vendor/pulsoicon-core/icons/lock.js';
import { User } from '../vendor/pulsoicon-core/icons/user.js';
import { Eye } from '../vendor/pulsoicon-core/icons/eye.js';
import { EyeOff } from '../vendor/pulsoicon-core/icons/eye-off.js';
import { Languages } from '../vendor/pulsoicon-core/icons/languages.js';
import { Pause } from '../vendor/pulsoicon-core/icons/pause.js';
import { Play } from '../vendor/pulsoicon-core/icons/play.js';
import { ArrowLeft } from '../vendor/pulsoicon-core/icons/arrow-left.js';
import { BrandGoogle } from '../vendor/pulsoicon-core/icons/brand-google.js';
import { BrandApple } from '../vendor/pulsoicon-core/icons/brand-apple.js';
import { BrandGithub } from '../vendor/pulsoicon-core/icons/brand-github.js';

const ICONS = {
  'mail': Mail, 'lock': Lock, 'user': User, 'eye': Eye, 'eye-off': EyeOff,
  'languages': Languages, 'pause': Pause, 'play': Play, 'arrow-left': ArrowLeft,
  'brand-google': BrandGoogle, 'brand-apple': BrandApple, 'brand-github': BrandGithub,
};

const SVG_NS = 'http://www.w3.org/2000/svg';
let count = 0;

function build(el) {
  const node = document.createElementNS(SVG_NS, el.tag);
  for (const [k, v] of Object.entries(el.attrs)) node.setAttribute(k, v);
  for (const child of el.children) node.appendChild(build(child));
  return node;
}

export function mountIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((host) => {
    const data = ICONS[host.dataset.icon];
    if (!data || host.firstElementChild) return;
    const frame = iconFrame(data, { size: 20, strokeWidth: 1.75, maskId: `pi-${count++}` });
    const svg = build(frame);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    host.appendChild(svg);
    try {
      host.player = playIcon(svg, frame);
    } catch {
      // Motion missing: the icon stays still, which is fine.
    }
  });
}

// Plays one icon's motion on demand (the eye toggle, the pause button).
export function play(host) {
  host?.player?.startAnimation?.();
}
