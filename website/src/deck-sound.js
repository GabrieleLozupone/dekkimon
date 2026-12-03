// The 3D Deck's sounds: its buttons, D-pad and sticks recorded on a real Steam Deck, and the PS5's
// power-on beep, recorded from a real PS5 (a 4.1 kHz tone of ~120 ms and the room's echo after it;
// only its three harmonics are kept, which leaves out the power button's click).
// They share one sprite (assets/deck-sounds.wav, 32 kHz mono WAV, so offsets are exact: compressed
// formats pad the start by an encoder delay that differs between browsers). The sprite is fetched
// when the pointer or focus first reaches the Deck, and the AudioContext starts on the first press:
// browsers keep audio silent until a gesture, so nothing ever plays on its own.

// [start, duration] in seconds, as tools wrote the sprite.
const SPRITE = {
  faceDown: [[0, 0.104], [0.124, 0.104], [0.248, 0.104], [0.372, 0.104]],
  faceUp: [[0.496, 0.154], [0.67, 0.154], [0.844, 0.154], [1.018, 0.154]],
  dpad: [[1.192, 0.094], [1.306, 0.094], [1.42, 0.094], [1.534, 0.094], [1.648, 0.094], [1.762, 0.094], [1.876, 0.094], [1.99, 0.094], [2.104, 0.094]],
  stick: [[2.218, 0.164], [2.402, 0.164], [2.586, 0.164], [2.7701, 0.164], [2.9541, 0.164]],
  beep: [[3.1381, 0.5]],
};

// What each kind of control sounds like going down and coming up: a pool, a gain and a rate.
// There are no recordings of the trackpads, the stick clicks or the small buttons, so they borrow
// the nearest recorded sound, pitched to suit.
const VOICES = {
  face: { down: ['faceDown', 1, 1], up: ['faceUp', 0.8, 1] },
  dpad: { down: ['dpad', 1, 1], up: ['dpad', 0.4, 1.08] },
  small: { down: ['faceDown', 0.6, 1.12], up: ['faceUp', 0.45, 1.12] },
  stick: { down: ['faceDown', 0.8, 0.82], up: ['faceUp', 0.6, 0.82] },
  pad: { down: ['dpad', 0.7, 0.78], up: ['dpad', 0.3, 0.85] },
};
const MASTER = 0.25;
const BEEP = 0.5;
const STORE = 'dekkimon-sound';

function voiceOf(control) {
  const { kind } = control.part;
  if (kind === 'button') return ['A', 'B', 'X', 'Y'].includes(control.name) ? 'face' : 'small';
  return kind;
}

export function deckSound(url, toggle) {
  let muted = false;
  try { muted = localStorage.getItem(STORE) === 'off'; } catch {}
  let context = null;
  let output = null;
  let bytes = null; // the fetch, started early
  let buffer = null; // the decode, once there is a context
  const last = {}; // the last clip of each pool, so a pool never repeats one back to back

  function fetchSprite() {
    bytes ??= fetch(url).then(response => {
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return response.arrayBuffer();
    });
    bytes.catch(() => {});
  }

  // Called from a gesture: the only moment a browser lets a context start.
  function unlock() {
    if (muted) return;
    fetchSprite();
    if (!context) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) return;
      context = new Context();
      output = context.createGain();
      output.gain.value = MASTER;
      output.connect(context.destination);
      buffer = bytes.then(data => context.decodeAudioData(data.slice(0)));
      buffer.catch(error => console.warn('Deck sounds', error));
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  }

  // Clicks vary a little in pitch and level, as real ones do; the beep never does.
  function play(pool, gain = 1, rate = 1, delay = 0, vary = true) {
    if (muted || !context) return;
    const asked = performance.now();
    buffer.then(sprite => {
      // A sound that arrives late is worse than none: the first press may beat the decode.
      if (performance.now() - asked > 120 || context.state !== 'running') return;
      const clips = SPRITE[pool];
      let i = Math.floor(Math.random() * clips.length);
      if (clips.length > 1 && i === last[pool]) i = (i + 1) % clips.length;
      last[pool] = i;
      const [start, duration] = clips[i];
      const source = context.createBufferSource();
      source.buffer = sprite;
      source.playbackRate.value = vary ? rate * (1 + (Math.random() - 0.5) * 0.06) : rate;
      const level = context.createGain();
      level.gain.value = vary ? gain * (0.88 + Math.random() * 0.12) : gain;
      source.connect(level).connect(output);
      source.start(context.currentTime + delay, start, duration);
    }, () => {});
  }

  function render() {
    if (!toggle) return;
    toggle.hidden = false;
    toggle.toggleAttribute('data-muted', muted);
    toggle.setAttribute('aria-pressed', String(!muted));
    toggle.setAttribute('aria-label', muted ? 'Turn on Deck sounds' : 'Turn off Deck sounds');
  }
  toggle?.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem(STORE, muted ? 'off' : 'on'); } catch {}
    if (muted) context?.suspend().catch(() => {});
    else {
      unlock();
      play('faceDown', 0.7);
    }
    render();
  });
  render();

  return {
    prefetch() {
      if (!muted) fetchSprite();
    },
    unlock,
    down(control) {
      const [pool, gain, rate] = VOICES[voiceOf(control)].down;
      play(pool, gain, rate);
    },
    up(control) {
      const [pool, gain, rate] = VOICES[voiceOf(control)].up;
      play(pool, gain, rate);
    },
    // A finger or click on the touchscreen: no recording of one, so a soft, high D-pad tick.
    touch() {
      unlock(); // the screen hears the press before the stage does
      play('dpad', 0.4, 1.4);
    },
    // A stick pushed against the edge of its gate.
    knock(strength = 1) {
      play('stick', 0.5 * strength, 1);
    },
    beep(delay = 0) {
      play('beep', BEEP, 1, delay, false);
    },
  };
}
