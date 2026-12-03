import { makeRenderer } from './globe-renderer.js';

const panel = document.querySelector('[data-portal]');
const light = panel.querySelector('.hero-light');
const display = panel.querySelector('.portal-stage');
const canvas = panel.querySelector('canvas');
const status = panel.querySelector('[role="status"]');
const motion = panel.querySelector('.motion-button');
const stage = panel.querySelector('.deck-stage');
const toast = panel.querySelector('.screen-say');
const tiles = [...panel.querySelectorAll('.qm-tile')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const scene = { time: 0, spin: 0.6, pulse: 1.1, energy: 0, reveal: 0 };
let draw;
let raf = 0;
let last = 0;
let connecting = false;
let elapsed = 0;
let connected = false;
let paused = false;
let visible = true;
let menuOpen = false;
let menuFocus = 0;
let menuArmed = 0;
let statusTimer = 0;

function setStep(step) {
  panel.dataset.step = step;
}

// A message on the Deck's screen for a moment, read out by screen readers too.
function say(text) {
  clearTimeout(statusTimer);
  status.textContent = toast.textContent = text;
  toast.classList.add('is-shown');
  statusTimer = setTimeout(() => toast.classList.remove('is-shown'), 2600);
}

function focusTile(index) {
  menuFocus = index;
  tiles.forEach((tile, i) => tile.classList.toggle('is-focused', i === index));
}

function setMenu(open) {
  menuOpen = open;
  panel.toggleAttribute('data-menu', open);
  status.textContent = open ? 'Quick menu open' : 'Streaming';
  // As in PortalQuickMenu.qml: focus starts on Return to game, and a press right after the
  // menu opens doesn't close it again.
  if (open) {
    focusTile(0);
    menuArmed = performance.now() + 350;
  }
  setStep(open ? 'menu' : 'play');
}

function isRunning() {
  return draw && !connected && !paused && !reducedMotion.matches && !document.hidden && visible;
}

function schedule() {
  if (!isRunning()) {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  } else if (!raf) {
    raf = requestAnimationFrame(tick);
  }
}

function resize() {
  const { clientWidth, clientHeight } = display;
  if (!draw || !clientWidth || !clientHeight) return;
  const scale = Math.min(devicePixelRatio, 1.5, 960 / clientWidth);
  canvas.width = Math.round(clientWidth * scale);
  canvas.height = Math.round(clientHeight * scale);
  draw(scene);
}

function configureMotion() {
  motion.hidden = !draw || reducedMotion.matches || connected;
  motion.toggleAttribute('data-paused', paused);
  motion.setAttribute('aria-label', paused ? 'Resume portal animation' : 'Pause portal animation');
  panel.toggleAttribute('data-webgl', Boolean(draw) && !reducedMotion.matches);
  canvas.hidden = !draw || reducedMotion.matches;
  schedule();
}

function init() {
  if (reducedMotion.matches) return;
  try {
    draw = makeRenderer(canvas);
    resize();
  } catch {
    draw = null;
  }
  configureMotion();
}

function setConnected(value) {
  clearTimeout(statusTimer);
  toast.classList.remove('is-shown');
  connected = value;
  menuOpen = false;
  panel.removeAttribute('data-menu');
  panel.style.removeProperty('--energy');
  connecting = false;
  panel.removeAttribute('data-connecting');
  panel.removeAttribute('data-opening');
  panel.toggleAttribute('data-connected', value);
  if (value) {
    setMenu(false);
    status.textContent = 'Connected. Streaming the demo PS5';
  } else {
    setStep('connect');
    scene.energy = 0;
    scene.reveal = 0;
    status.textContent = 'Disconnected';
    draw?.(scene);
  }
  configureMotion();
}

function tick(now) {
  raf = 0;
  if (!isRunning()) return;
  const interval = connecting ? 15 : 31;
  if (!last || now - last >= interval) {
    const step = last ? Math.min((now - last) / 1000, 0.1) : interval / 1000;
    last = now;
    if (connecting) {
      elapsed += step;
      const charge = Math.min(elapsed / 0.9, 1);
      scene.energy = (1 - Math.cos(charge * Math.PI)) / 2;
      const opening = Math.max(0, (elapsed - 1.25) / 1.15);
      if (opening >= 1) {
        setConnected(true);
        return;
      }
      if (opening > 0 && !panel.hasAttribute('data-opening')) {
        panel.setAttribute('data-opening', '');
        status.textContent = 'Starting Remote Play…';
      }
      scene.reveal = opening ** 4;
      panel.style.setProperty('--energy', scene.energy.toFixed(3));
    }
    scene.time += step;
    scene.spin += step * (0.07 + scene.energy * 0.65);
    scene.pulse += step * (1.9 + scene.energy * 2.9);
    draw(scene);
    glow();
  }
  schedule();
}

// The hero's light drifts slowly and breathes with the globe; the 3D Deck (src/deck3d.js) catches
// the same light, so it hears about it too.
function glow() {
  const breathe = 0.5 + 0.5 * Math.sin(scene.pulse);
  const drift = Math.sin(scene.time * 0.35);
  light?.style.setProperty('--breathe', breathe.toFixed(3));
  light?.style.setProperty('--drift', drift.toFixed(3));
  panel.dispatchEvent(new CustomEvent('portal:glow', { detail: { breathe, drift } }));
}

function startConnection() {
  if (connecting) return;
  // The 3D Deck (src/deck3d.js) plays the PS5's power-on beep.
  panel.dispatchEvent(new CustomEvent('portal:wake'));
  if (!draw || paused || reducedMotion.matches) {
    setConnected(true);
    return;
  }
  connecting = true;
  panel.setAttribute('data-connecting', '');
  elapsed = 0;
  status.textContent = 'Connecting to “Living room PS5”…';
  schedule();
}

// The 3D Deck's buttons (src/deck3d.js) drive the demo the way the Steam Deck drives the app
// with Dekkimon's Steam Input layout (docs/controls.md): in the app's menus A selects or connects,
// B goes back and Menu toggles the quick menu; while streaming, every button goes to the console,
// and the quick menu is on R4 (a back grip, so here the hint on the screen, or Q). STEAM and ••• open
// Steam's own menus. deck3d sends `deck:press` with the button; the demo answers `deck:pulse` when
// one of its own controls stands for a Deck button, so the model presses it too.
const playStation = { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', view: 'Create', menu: 'Options', stickL: 'L3', stickR: 'R3', padL: 'Touchpad press' };
const pulse = button => panel.dispatchEvent(new CustomEvent('deck:pulse', { detail: { button } }));

function press(button, direction) {
  if (button === 'steam' || button === 'quick') {
    say(`${button === 'steam' ? 'STEAM' : '•••'} opens Steam’s own menu. It never reaches the console.`);
  } else if (connecting) {
    // The connection is under way: nothing to do until it's up.
  } else if (!connected) {
    if (button === 'A') startConnection();
    else if (button === 'menu') say('The quick menu opens here too. Connect first with A');
    else say('Press A to connect to the demo PS5');
  } else if (button === 'R4') {
    if (!menuOpen || performance.now() >= menuArmed) setMenu(!menuOpen);
  } else if (menuOpen) {
    if (performance.now() < menuArmed) return;
    if (button === 'B' || button === 'menu') setMenu(false);
    else if (button === 'A') {
      if (menuFocus === 0) setMenu(false);
      else leave();
    } else if (button === 'dpad' && (direction === 'left' || direction === 'right')) {
      focusTile(direction === 'left' ? 0 : 1);
    }
  } else if (playStation[button] || button === 'dpad') {
    say(`${button === 'dpad' ? `D-pad ${direction ?? ''}`.trim() : playStation[button]} → sent to your PS5`);
  } else {
    say('Sent to your PS5. The quick menu is on R4');
  }
}

function leave() {
  setConnected(false);
}

panel.addEventListener('deck:press', event => press(event.detail.button, event.detail.direction));

setStep('connect');
// The screen is the app: its Connect pill and globe connect (a touch, not A: the Deck's A stays up),
// the R4 hint and the stream open the quick menu, and the menu's two tiles act as A on them.
display.addEventListener('click', event => {
  const tile = event.target.closest('.qm-tile');
  if (!connected && !connecting && event.target.closest('[data-connect-target]')) {
    startConnection();
  } else if (tile && menuOpen) {
    focusTile(tiles.indexOf(tile));
    pulse('A');
    press('A');
  } else if (connected && !event.target.closest('.quick-menu')) {
    press('R4');
  }
});

// The keyboard drives the Deck while it has focus.
const keys = { Enter: 'A', ' ': 'A', a: 'A', Escape: 'B', Backspace: 'B', b: 'B', x: 'X', y: 'Y', q: 'R4', r: 'R4', m: 'menu' };
const arrows = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
stage.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const button = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  const direction = arrows[event.key];
  if (!button && !direction) return;
  event.preventDefault();
  pulse(direction ? 'dpad' : button);
  press(direction ? 'dpad' : button, direction);
});

motion.addEventListener('click', () => {
  paused = !paused;
  if (paused && connecting) setConnected(true);
  configureMotion();
});

canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  draw = null;
  if (connecting) setConnected(true);
  configureMotion();
});
canvas.addEventListener('webglcontextrestored', init);
reducedMotion.addEventListener('change', ({ matches }) => {
  if (matches && connecting) setConnected(true);
  if (!matches && !draw) init();
  configureMotion();
});
document.addEventListener('visibilitychange', schedule);
new ResizeObserver(resize).observe(display);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  schedule();
}).observe(display);
init();
