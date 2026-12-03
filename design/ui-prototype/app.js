// Dekkimon glass UI prototype. Everything is drawn at 1280x800 (the Deck's screen) so the sizes
// port 1:1 to QML. Input: arrows/WASD, Enter (A), Esc/Backspace (B), Tab (R4 menu), mouse, gamepad.
import { makeRenderer } from '../../website/assets/globe-renderer.js';

const $ = (s, el = document) => el.querySelector(s);
const stage = $('#stage');
const layers = { screen: $('#screenLayer'), panel: $('#panelLayer'), modal: $('#modalLayer') };

// ---------------------------------------------------------------------------------------------
// Icons: the Material Symbols Rounded subset the app ships, by code point (gui/src/qml/controls/
// Icon.qml); the app's own SVGs where Material has no icon (console, Options badge).
// ---------------------------------------------------------------------------------------------
const SYMBOLS = {
  controller: '', disconnect: '', gear: '', play: '', power: '', mic: '',
  volume: '', picture: '', quality: '', stats: '', globe: '', user: '',
  box: '', download: '', chevron: '', back: '', check: '', plus: '',
  battery: '', info: '', wifi: '', keyboard: '', update: '',
};
const SVGS = { console: 'console', 'console-filled': 'console-filled', options: 'options-badge' };
const icon = (name) => {
  if (SVGS[name]) return `<span class="icon"><i class="svg" style="--src: url('../../gui/res/portal/${SVGS[name]}.svg')"></i></span>`;
  return SYMBOLS[name] ? `<span class="icon"><i class="ms">${SYMBOLS[name]}</i></span>` : '';
};
// The app's SignalBars (all four lit: "Excellent").
const bars = () => `<svg class="bars" viewBox="0 0 24 20" aria-hidden="true">${[0, 1, 2, 3]
  .map(i => `<rect x="${i * 6.5}" y="${20 - (i + 1) * 5}" width="4.5" height="${(i + 1) * 5}" rx="2"/>`).join('')}</svg>`;
// Console renders from design/generated-assets, as the app bundles them (gui/res/art).
const consoleArt = (name) => `<img class="console-art" src="../../gui/res/art/console-${name}.png" alt="">`;
// Controller glyphs (controls/Glyph.qml): a disc with a letter, shoulder buttons as a key, Options as three lines.
const glyph = (k) => k === '☰'
  ? '<span class="glyph options"><i></i><i></i><i></i></span>'
  : `<span class="glyph${k.length > 1 ? ' shoulder' : ''}">${k}</span>`;
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------
const CHOICES = {
  resHome: { title: 'Resolution', note: 'The picture you get also depends on your connection. Changing the resolution resets the bitrate to automatic.',
    options: [['1080p', 'Sharpest. Needs a strong 5 GHz link.'], ['720p', 'Steadier on a weaker connection.'], ['540p', ''], ['360p', '']] },
  consoleType: { title: 'Console', note: 'PS5 and PS4 keep separate streaming settings.', options: [['PS5', ''], ['PS4', '']] },
  fit: { title: 'Screen fit', options: [['Fit', 'The whole picture, black bars if needed.'], ['Stretch', 'Fills the screen, changes the shape.'], ['Zoom', 'Fills the screen, crops the edges.']] },
  fpsHome: { title: 'Frame rate', options: [['60 fps', 'Smoothest motion.'], ['30 fps', 'Uses about half the data.']] },
  codecHome: { title: 'Video codec', note: 'HDR needs H.265 HDR and the Vulkan renderer.',
    options: [['H.265 HDR', 'Best quality, HDR on the Deck OLED.'], ['H.265', 'Same quality, no HDR.'], ['H.264', 'Works with every console.']] },
  resRemote: { title: 'Resolution', note: 'Away from home the connection is usually the limit, so 720p is the default.',
    options: [['1080p', ''], ['720p', 'Default.'], ['540p', ''], ['360p', '']] },
  fpsRemote: { title: 'Frame rate', options: [['60 fps', ''], ['30 fps', '']] },
  quality: { title: 'Rendering quality', note: 'How the picture is drawn on the Deck. It doesn’t change the stream itself.',
    options: [['Fast', 'Least GPU and battery.'], ['Default', ''], ['High quality', 'Recommended on the Steam Deck OLED.'], ['Spatial upscaling', 'Sharper, uses more battery.'], ['Spatial upscaling +', 'Sharpest, most battery.']] },
  peak: { title: 'Peak brightness', note: 'HDR only. The Steam Deck OLED reaches about 1000 nits; 750 leaves room for Steam’s extra HDR brightness.',
    options: [['Automatic', 'What the display reports.'], ['750 nits', 'Default on the Steam Deck OLED.'], ['1000 nits', '']] },
  disconnectAction: { title: 'When you disconnect', options: [['Leave the console on', ''], ['Put the console in rest mode', ''], ['Ask every time', 'Default.']] },
};
const V = {
  consoleType: 'PS5', fit: 'Fit', resHome: '1080p', fpsHome: '60 fps', codecHome: 'H.265 HDR', resRemote: '720p', fpsRemote: '60 fps', bitrate: 20,
  quality: 'High quality', peak: '750 nits', disconnectAction: 'Ask every time', updateCheck: true, haptics: true,
  streamer: false, mic: true, volume: 78, overlay: true, combo: true, keyboardPad: false,
};
const sec = (label) => ({ kind: 'section', label });
const choice = (key, detail = '') => ({ kind: 'choice', key, title: CHOICES[key].title, detail });
const toggle = (key, title, detail = '') => ({ kind: 'toggle', key, title, detail });
const slider = (key, title, detail, min, max, step, unit) => ({ kind: 'slider', key, title, detail, min, max, step, unit });
const action = (id, title, detail, run, iconName) => ({ kind: 'action', id, title, detail, run, icon: iconName });

const CATEGORIES = [
  { id: 'general', label: 'General', icon: 'gear', rows: () => [
    sec('Updates'),
    toggle('updateCheck', 'Check for updates', 'When Dekkimon starts, look for a new version and offer to install it.'),
    action('checkNow', 'Check for updates now', 'You have version 0.3.0.', () => openModal('update')),
    sec('When you stop playing'),
    choice('disconnectAction', 'What happens to the console.'),
    sec('Steam Deck'),
    toggle('haptics', 'True haptics', 'Better quality vibration, but noisier.'),
    sec('Privacy'),
    toggle('streamer', 'Streamer mode', 'Hides addresses and console IDs on screen.'),
  ] },
  { id: 'video', label: 'Video', icon: 'picture', rows: () => [
    choice('quality'),
    choice('peak', 'HDR'),
    toggle('overlay', 'Performance overlay', 'Bitrate, frame time and packet loss over the stream.'),
  ] },
  { id: 'streaming', label: 'Streaming', icon: 'quality', rows: () => [
    { ...choice('consoleType', 'Settings below are for this console type.'), icon: 'console' },
    sec('At home (same network)'),
    choice('resHome', 'Changing it resets the bitrate to automatic.'),
    choice('fpsHome'),
    slider('bitrate', 'Bitrate', 'Higher is sharper but needs a stronger connection.', 5, 50, 1, 'Mbps'),
    choice('codecHome', 'HDR needs H.265 HDR and the Vulkan renderer.'),
    sec('Away from home (via PSN)'),
    choice('resRemote'),
    choice('fpsRemote'),
  ] },
  { id: 'audio', label: 'Audio & Wi-Fi', icon: 'volume', rows: () => [
    slider('volume', 'Volume', '', 0, 100, 2, '%'),
    toggle('mic', 'Microphone', 'Talk to the console with the Deck’s microphone.'),
    sec('Wi-Fi'),
    action('wifi', 'Connection', '5 GHz · channel 36 · 80 MHz · -61 dBm', () => toast('Excellent · up to 30 Mbps'), 'wifi'),
  ] },
  { id: 'consoles', label: 'Consoles', icon: 'console', rows: () => [
    action('c1', 'Living room PS5', 'Connects automatically when Dekkimon starts.', () => toast('Living room PS5'), 'console'),
    action('c2', 'Bedroom PS4', 'In rest mode.', () => toast('Bedroom PS4'), 'console'),
    action('reg', 'Register a console', 'With the console’s Remote Play code.', () => toast('Registration'), 'plus'),
  ] },
  { id: 'keyboard', label: 'Keyboard', icon: 'options', rows: () => [
    toggle('keyboardPad', 'Keyboard and mouse as a controller', 'Play with a keyboard and mouse plugged in to the Deck.'),
  ] },
  { id: 'controllers', label: 'Controllers', icon: 'controller', rows: () => [
    toggle('combo', 'Stream menu button combo', 'Open the quick menu with L1 + R1 + L3 + R3.'),
    action('layout', 'Button layout', 'Default.', () => toast('Button layout'), 'controller'),
  ] },
  { id: 'remote', label: 'Remote access', icon: 'globe', rows: () => [
    action('psn', 'PlayStation Network', 'Signed in. Play away from home.', () => toast('Signed in'), 'user'),
  ] },
  { id: 'data', label: 'Profiles & data', icon: 'stats', rows: () => [
    action('profiles', 'Profiles', 'Switch between saved setting profiles.', () => toast('Profiles'), 'user'),
    action('about', 'About Dekkimon', 'Version 0.3.0 · based on chiaki-ng', () => toast('Dekkimon 0.3.0'), 'info'),
  ] },
];

// ---------------------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------------------
const S = {
  screen: 'home', tab: 0,           // home tabs: 0 play, 1 consoles
  settings: false, cat: 'streaming', sub: null,
  quick: false, quickSub: [],       // stack: 'connection' | 'picture' | 'choice:key'
  modal: null, update: { state: 'available', progress: 0 },
  connecting: false,
  focus: 'connect', focusStack: [],
};
let prev = {};

// ---------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------
function rowHTML(r, idPrefix = 'row') {
  if (r.kind === 'section') return `<div class="section-label">${esc(r.label)}</div>`;
  const id = `${idPrefix}:${r.key || r.id}`;
  const text = `<div class="text"><div class="title">${esc(r.title)}</div>${r.detail ? `<div class="detail">${esc(r.detail)}</div>` : ''}</div>`;
  if (r.kind === 'choice')
    return `<div class="row" data-id="${id}" data-act="choice" data-key="${r.key}">${r.icon ? icon(r.icon) : ''}${text}<div class="value">${esc(V[r.key])}${icon('chevron')}</div></div>`;
  if (r.kind === 'toggle')
    return `<div class="row" data-id="${id}" data-act="toggle" data-key="${r.key}">${text}<div class="switch ${V[r.key] ? 'on' : ''}"></div></div>`;
  if (r.kind === 'slider') {
    const pct = (V[r.key] - r.min) / (r.max - r.min) * 100;
    return `<div class="row slider-row" data-id="${id}" data-act="slider" data-key="${r.key}" data-min="${r.min}" data-max="${r.max}" data-step="${r.step}">
      ${text}<div class="value">${V[r.key]} ${r.unit}</div>
      <div class="slider-line"><div class="slider"><div class="fill" style="width:${pct}%"></div><div class="knob" style="left:${pct}%"></div></div></div></div>`;
  }
  return `<div class="row" data-id="${id}" data-act="action" data-run="${r.id}">${r.icon ? icon(r.icon) : ''}${text}<div class="value">${icon('chevron')}</div></div>`;
}

function choiceListHTML(key, prefix) {
  const c = CHOICES[key];
  return c.options.map(([label, detail]) => `
    <div class="row" data-id="${prefix}:${esc(label)}" data-act="pick" data-key="${key}" data-value="${esc(label)}">
      <div class="text"><div class="title">${esc(label)}</div>${detail ? `<div class="detail">${esc(detail)}</div>` : ''}</div>
      <div class="check ${V[key] === label ? 'on' : ''}">${V[key] === label ? icon('check') : ''}</div>
    </div>`).join('') + (c.note ? `<p class="note">${esc(c.note)}</p>` : '');
}

function homeHTML() {
  const tabs = [['tab:play', 'controller'], ['tab:consoles', 'console'], ['tab:settings', 'gear']]
    .map(([id, ic], i) => `<div class="tab ${S.tab === i ? 'active' : ''}" data-id="${id}" data-act="tab" data-tab="${i}">${icon(ic === 'console' && S.tab === i ? 'console-filled' : ic)}</div>`).join('');
  const top = `<div class="topbar">
      <div class="tabs glass">${tabs}</div>
      <div class="status"><div class="chip glass">${bars()}Excellent</div><span>${clock()}</span></div>
    </div>`;
  let body, hints;
  if (S.tab === 0) {
    body = `<div class="home-title"><small>${S.connecting ? 'Connecting to' : 'Connect to'}</small><h2>Living room PS5</h2>
        <p>${S.connecting ? 'Starting Remote Play' : 'Available on your network'}</p></div>
      ${S.connecting ? '' : `<div class="cta-bar glass"><div class="pill cta" data-id="connect" data-act="connect">${glyph('A')}<span>Connect</span></div></div>`}`;
    hints = `<span class="hint">${glyph('L1')}${glyph('R1')}Switch tabs</span><span class="hint">${glyph('☰')}Quick menu</span>`;
  } else {
    body = `<div class="home-title wide"><h2>Consoles</h2><p>Choose where to play. Consoles in rest mode wake up when you connect.</p></div>
      <div class="consoles">
      <div class="console-card glass" data-id="console:ps5" data-act="connect">${consoleArt('tall-disc-on')}
        <div class="info"><h3>Living room PS5</h3><p><span class="dot"></span>Available on your network</p><p class="sub">Playing Lantern Valley</p>
        <div class="card-button">${glyph('A')}Connect</div></div></div>
      <div class="console-card glass" data-id="console:ps4" data-act="toast" data-msg="Waking Bedroom PS5…">${consoleArt('tall-disc-rest')}
        <div class="info"><h3>Bedroom PS5</h3><p><span class="dot sleep"></span>Rest mode</p>
        <div class="card-button">${glyph('A')}Wake and connect</div></div></div>
      <div class="console-card add" data-id="console:add" data-act="toast" data-msg="Register a console"><img class="add-art" src="../../gui/res/art/add-console.png" alt=""><h3>Add console</h3><p>Sign in to PlayStation Network, find consoles nearby, or enter an address.</p></div>
    </div>`;
    hints = `<span class="hint">${glyph('A')}<b>Connect</b></span><span class="hint">${glyph('X')}Options</span><span class="hint">${glyph('Y')}Add / manage</span><span class="hint">${glyph('B')}Back</span>`;
  }
  return top + body + `<div class="hints glass">${hints}</div>`;
}

function settingsHTML(enter) {
  const cat = CATEGORIES.find(c => c.id === S.cat);
  const rail = CATEGORIES.map(c => `<div class="rail-item ${c.id === S.cat ? 'current' : ''}" data-id="cat:${c.id}" data-act="cat" data-cat="${c.id}">${icon(c.icon)}${esc(c.label)}</div>`).join('');
  let content;
  if (S.sub) {
    content = `<div class="pane ${enter.sub ? 'enter-sub' : ''}">
      <div class="content-head"><div class="back" data-id="back" data-act="back">${icon('back')}</div><h2>${esc(CHOICES[S.sub].title)}</h2></div>
      <div class="scroll" data-scroll="sub">${choiceListHTML(S.sub, 'opt')}</div></div>`;
  } else {
    content = `<div class="pane ${enter.cat ? 'enter-sub' : ''}"><div class="content-head"><h2>${esc(cat.label)}</h2></div>
      <div class="scroll" data-scroll="cat:${cat.id}">${cat.rows().map(r => rowHTML(r)).join('')}</div></div>`;
  }
  return `<div class="settings ${enter.open ? 'enter-fade' : ''}">
      <div class="rail"><h1>Settings</h1>${rail}</div>
      <div class="content">${content}
        <div class="footer-hints"><span class="hint">${glyph('A')}Select</span><span class="hint">${glyph('B')}Back</span></div></div>
    </div>`;
}

function quickHTML(enter) {
  const sub = S.quickSub[S.quickSub.length - 1];
  const head = `<div class="quick-status"><span>${clock()}</span><span class="link">Excellent ${bars()}</span></div>`;
  let body;
  if (!sub) {
    const stream = S.screen === 'stream';
    const tiles = stream
      ? `<div class="tile big" data-id="q:return" data-act="closeQuick">${icon('controller')}<div>Return to game</div></div>
         <div class="tile big" data-id="q:disconnect" data-act="modal" data-modal="disconnect">${icon('disconnect')}<div>Disconnect<small>Leave Remote Play</small></div></div>`
      : `<div class="tile big" data-id="q:wake" data-act="toast" data-msg="Waking Living room PS5…">${icon('power')}<div>Wake console<small>Living room PS5</small></div></div>
         <div class="tile big" data-id="q:consoles" data-act="gotoConsoles">${icon('console')}<div>Consoles</div></div>`;
    const conn = `<div class="row" data-id="q:conn" data-act="quickSub" data-sub="connection">${icon('wifi')}<div class="text"><div class="title">Excellent · up to 30 Mbps</div><div class="detail">${stream ? 'Stream 38.6 Mbps · 0.2% loss' : '5 GHz · channel 36 · 80 MHz'}</div></div><div class="value">${icon('chevron')}</div></div>`;
    const vol = `<div class="row" data-id="q:volume" data-act="slider" data-key="volume" data-min="0" data-max="100" data-step="2">${icon('volume')}<div class="slider"><div class="fill" style="width:${V.volume}%"></div><div class="knob" style="left:${V.volume}%"></div></div></div>`;
    const mic = `<div class="row" data-id="q:mic" data-act="toggle" data-key="mic">${icon('mic')}<div class="text"><div class="title">Microphone</div></div><div class="switch ${V.mic ? 'on' : ''}"></div></div>`;
    const pic = `<div class="row" data-id="q:picture" data-act="quickSub" data-sub="picture">${icon('picture')}<div class="text"><div class="title">Picture &amp; HDR</div></div><div class="value">${esc(V.fit)}${icon('chevron')}</div></div>`;
    const overlay = `<div class="row" data-id="q:overlay" data-act="toggle" data-key="overlay">${icon('stats')}<div class="text"><div class="title">Performance overlay</div></div><div class="switch ${V.overlay ? 'on' : ''}"></div></div>`;
    const set = `<div class="row" data-id="q:settings" data-act="openSettings">${icon('gear')}<div class="text"><div class="title">Settings</div></div><div class="value">${icon('chevron')}</div></div>`;
    const close = `<div class="row" data-id="q:quit" data-act="toast" data-msg="Dekkimon would close here">${icon('power')}<div class="text"><div class="title">Close Dekkimon</div></div></div>`;
    body = `<div class="tiles">${tiles}</div>${conn}${stream ? vol + mic + pic + overlay : set + close}`;
  } else {
    let title, inner;
    if (sub === 'connection') {
      title = 'Connection';
      inner = `<div class="stat-grid"><span>Signal</span><span>-61 dBm</span><span>Wi-Fi</span><span>5 GHz · ch 36 · 80 MHz</span>
        <span>Link speed</span><span>288 Mbit/s</span><span>Your bitrate</span><span>${V.bitrate} Mbps</span>
        ${S.screen === 'stream' ? '<span>Stream now</span><span>38.6 Mbps · 0.2% loss</span>' : ''}</div>
        <p class="note">Ready for 1080p60 at up to 30 Mbps, sharp even in fast motion. Keep the stream under about a fifth of the link speed.</p>`;
    } else if (sub === 'picture') {
      title = 'Picture & HDR';
      inner = [choice('fit'), choice('quality'), choice('peak', 'HDR'), { ...choice('resHome'), detail: 'Applies when you reconnect.' }, toggle('overlay', 'Performance overlay')]
        .map(r => rowHTML(r, 'qp')).join('');
    } else {
      const key = sub.slice(7);
      title = CHOICES[key].title;
      inner = choiceListHTML(key, 'qopt') + (key === 'resHome' && S.screen === 'stream'
        ? `<div class="pill" data-id="q:apply" data-act="toast" data-msg="Reconnecting at ${esc(V.resHome)}…">Apply and reconnect</div>` : '');
    }
    body = `<div class="quick-sub ${enter.sub ? 'enter-sub' : ''}"><div class="content-head"><div class="back" data-id="back" data-act="back">${icon('back')}</div><h2>${esc(title)}</h2></div>
      <div class="scroll" data-scroll="q:${sub}">${inner}</div></div>`;
  }
  return `<div class="quick glass ${enter.open ? 'enter-right' : ''}">${head}${body}</div>`;
}

function modalHTML(enter) {
  const m = S.modal;
  let inner = '';
  if (m === 'disconnect') {
    inner = `<h2>Leave Remote Play?</h2><p>Living room PS5 stays on, so you can come back quickly.</p>
      <div class="actions">
        <div class="pill" data-id="m:disc" data-act="disconnect">Disconnect</div>
        <div class="pill" data-id="m:rest" data-act="disconnect" data-rest="1">Disconnect and put the console in rest mode</div>
        <div class="pill" data-id="m:cancel" data-act="back">Cancel</div></div>`;
  } else if (m === 'update') {
    const u = S.update;
    if (u.state === 'available') {
      inner = `<h2>Dekkimon 0.3.1 is available</h2><p>You have 0.3.0. It downloads and installs here, without leaving Gaming Mode.</p>
        <div class="notes"><b>What’s new</b><br>• (Sample release notes.)<br>• Fixes and smaller improvements.</div>
        <div class="actions row-actions">
          <div class="pill" data-id="m:update" data-act="startUpdate">${icon('download')}Update</div>
          <div class="pill" data-id="m:later" data-act="back">Later</div>
          <div class="pill" data-id="m:skip" data-act="back">Skip this version</div></div>`;
    } else if (u.state === 'downloading') {
      inner = `<h2>Downloading Dekkimon 0.3.1</h2><p>${Math.round(u.progress * 100)}%</p>
        <div class="progress"><div style="width:${u.progress * 100}%"></div></div>
        <div class="actions row-actions"><div class="pill" data-id="m:cancel" data-act="cancelUpdate">Cancel</div></div>`;
    } else if (u.state === 'installing') {
      inner = `<h2>Installing Dekkimon 0.3.1</h2><p>Almost done…</p><div class="spinner"></div>`;
    } else {
      inner = `<h2>Dekkimon 0.3.1 is installed</h2><p>Restart Dekkimon to use the new version. Your consoles and settings stay as they are.</p>
        <div class="actions row-actions"><div class="pill" data-id="m:restart" data-act="restart">Restart now</div>
        <div class="pill" data-id="m:later2" data-act="back">Later</div></div>`;
    }
  }
  return `<div class="scrim ${enter ? 'enter-fade' : ''}" data-act-click="back"></div><div class="modal ${enter ? 'enter-pop' : ''}">${inner}</div>`;
}

function clock() {
  return new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function render() {
  const keep = {};
  stage.querySelectorAll('[data-scroll]').forEach(el => { keep[el.dataset.scroll] = el.scrollTop; });

  stage.dataset.screen = S.screen;
  stage.toggleAttribute('data-settings', S.settings);
  stage.toggleAttribute('data-quick', S.quick);
  stage.toggleAttribute('data-modal', !!S.modal);

  const subTop = S.quickSub[S.quickSub.length - 1];
  const enterSettings = { open: S.settings && !prev.settings, sub: S.sub && S.sub !== prev.sub, cat: !S.sub && (prev.sub || S.cat !== prev.cat) && prev.settings };
  const enterQuick = { open: S.quick && !prev.quick, sub: subTop !== prev.subTop };

  if (S.settings) layers.screen.innerHTML = settingsHTML(enterSettings);
  else if (S.screen === 'home') layers.screen.innerHTML = homeHTML();
  else layers.screen.innerHTML = `<div class="stream-hint glass">${glyph('R4')}Quick menu</div>${S.toastStream ? `<div class="toast glass">${icon('wifi')}Connected · 1080p · 60 fps · HDR</div>` : ''}`;
  S.toastStream = false;

  layers.panel.innerHTML = S.quick && !S.settings ? quickHTML(enterQuick) : '';
  layers.modal.innerHTML = S.modal ? modalHTML(S.modal !== prev.modal) : '';

  stage.querySelectorAll('[data-scroll]').forEach(el => {
    if (keep[el.dataset.scroll] != null) { el.style.scrollBehavior = 'auto'; el.scrollTop = keep[el.dataset.scroll]; el.style.scrollBehavior = ''; }
  });
  prev = { settings: S.settings, sub: S.sub, cat: S.cat, quick: S.quick, subTop, modal: S.modal, updateState: S.update.state };
  applyFocus(false);
}

// ---------------------------------------------------------------------------------------------
// Focus and spatial navigation
// ---------------------------------------------------------------------------------------------
function scope() {
  if (S.modal) return $('.modal', layers.modal);
  if (S.quick && !S.settings) return $('.quick', layers.panel);
  return layers.screen;
}
const focusables = () => { const sc = scope(); return sc ? [...sc.querySelectorAll('[data-id]')] : []; };
function current() { return focusables().find(e => e.dataset.id === S.focus); }

function applyFocus(scroll = true) {
  stage.querySelectorAll('.focused').forEach(e => e.classList.remove('focused'));
  let el = current();
  if (!el) {
    const all = focusables();
    el = all.find(e => e.querySelector('.check.on')) || all.find(e => e.dataset.id === 'connect') || all.find(e => !e.classList.contains('back') && !e.classList.contains('tab')) || all[0];
    if (el) S.focus = el.dataset.id;
  }
  if (!el) return;
  el.classList.add('focused');
  if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function setFocus(id) {
  S.focus = id;
  const el = current();
  // Moving through the settings rail shows that category, like the console's own settings.
  if (el?.dataset.act === 'cat' && S.cat !== el.dataset.cat && !S.sub) { S.cat = el.dataset.cat; render(); }
  if (el?.dataset.act === 'tab' && +el.dataset.tab < 2 && S.tab !== +el.dataset.tab) { S.tab = +el.dataset.tab; render(); }
  applyFocus();
}

function move(dir) {
  const cur = current();
  if (!cur) { applyFocus(); return; }
  if (cur.dataset.act === 'slider' && (dir === 'left' || dir === 'right')) {
    const k = cur.dataset.key, step = +cur.dataset.step * (dir === 'left' ? -1 : 1);
    V[k] = Math.max(+cur.dataset.min, Math.min(+cur.dataset.max, V[k] + step));
    render();
    return;
  }
  // Settings: ← from the list goes back to the current category, never to a neighbouring one.
  let pool = focusables();
  if (S.settings && !S.focus.startsWith('cat:')) {
    pool = pool.filter(e => !e.dataset.id.startsWith('cat:'));
    if (dir === 'left' && !pool.some(e => e !== cur && e.getBoundingClientRect().right <= cur.getBoundingClientRect().left + 4)) {
      setFocus(`cat:${S.cat}`);
      return;
    }
  }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of pool) {
    if (el === cur) continue;
    const q = el.getBoundingClientRect();
    const ex = q.left + q.width / 2, ey = q.top + q.height / 2;
    const dx = ex - cx, dy = ey - cy;
    let primary, secondary;
    if (dir === 'right') { if (q.left < r.right - 4 && dx <= 4) continue; primary = Math.max(0, q.left - r.right); secondary = Math.abs(dy); if (dx <= 0) continue; }
    if (dir === 'left') { if (q.right > r.left + 4 && dx >= -4) continue; primary = Math.max(0, r.left - q.right); secondary = Math.abs(dy); if (dx >= 0) continue; }
    if (dir === 'down') { if (dy <= 4) continue; primary = Math.max(0, q.top - r.bottom); secondary = Math.abs(dx); }
    if (dir === 'up') { if (dy >= -4) continue; primary = Math.max(0, r.top - q.bottom); secondary = Math.abs(dx); }
    const score = primary + secondary * 1.6;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) setFocus(best.dataset.id);
}

// ---------------------------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------------------------
function pushFocus() { S.focusStack.push(S.focus); }
function popFocus(fallback) { S.focus = S.focusStack.pop() || fallback; }

function openSettings() {
  pushFocus();
  S.settings = true; S.sub = null; S.focus = `cat:${S.cat}`;
  render();
}
function openQuick() {
  if (S.modal || S.settings || S.connecting) return;
  if (S.quick) { closeQuick(); return; }
  pushFocus(); S.quick = true; S.quickSub = []; S.focus = S.screen === 'stream' ? 'q:return' : 'q:wake';
  render();
}
function closeQuick() { S.quick = false; S.quickSub = []; popFocus('connect'); render(); }
function openModal(type) {
  pushFocus(); S.modal = type;
  if (type === 'update') S.update = { state: 'available', progress: 0 };
  S.focus = null; render();
}
function closeModal() { S.modal = null; clearInterval(updateTimer); popFocus(); render(); }

function back() {
  if (S.modal) { if (S.modal === 'update' && S.update.state === 'installing') return; closeModal(); return; }
  if (S.quick && !S.settings) {
    if (S.quickSub.length) {
      const leaving = S.quickSub.pop();
      const parent = S.quickSub[S.quickSub.length - 1];
      S.focus = leaving.startsWith('choice:') ? `qp:${leaving.slice(7)}` : leaving === 'picture' ? 'q:picture' : 'q:conn';
      if (!parent && leaving.startsWith('choice:')) S.focus = 'q:picture';
      render();
    } else closeQuick();
    return;
  }
  if (S.settings) {
    if (S.sub) { const k = S.sub; S.sub = null; S.focus = `row:${k}`; render(); return; }
    if (!S.focus?.startsWith('cat:')) { setFocus(`cat:${S.cat}`); return; }
    S.settings = false; popFocus('tab:settings');
    if (S.screen === 'home' && S.focus.startsWith('q:')) S.focus = 'connect';
    render(); return;
  }
  if (S.screen === 'home' && S.tab !== 0) { S.tab = 0; S.focus = 'tab:play'; render(); }
}

let updateTimer = 0;
function activate(el) {
  if (!el) return;
  const a = el.dataset.act;
  switch (a) {
    case 'tab':
      if (+el.dataset.tab === 2) openSettings(); else { S.tab = +el.dataset.tab; render(); }
      break;
    case 'connect': startConnect(); break;
    case 'cat': setFocus(firstRowId()); break;
    case 'choice':
      if (S.quick && !S.settings) { S.quickSub.push(`choice:${el.dataset.key}`); S.focus = null; render(); }
      else { S.sub = el.dataset.key; S.focus = null; render(); }
      break;
    case 'pick': V[el.dataset.key] = el.dataset.value; render(); break;
    case 'toggle': V[el.dataset.key] = !V[el.dataset.key]; render(); break;
    case 'slider': break;
    case 'action': CATEGORIES.flatMap(c => c.rows()).find(r => r.id === el.dataset.run)?.run(); break;
    case 'back': back(); break;
    case 'closeQuick': closeQuick(); break;
    case 'quickSub': S.quickSub.push(el.dataset.sub); S.focus = null; render(); break;
    case 'openSettings': S.quick = false; S.quickSub = []; openSettings(); break;
    case 'gotoConsoles': S.quick = false; S.quickSub = []; S.focusStack = []; S.tab = 1; S.focus = 'console:ps5'; render(); break;
    case 'modal': openModal(el.dataset.modal); break;
    case 'toast': toast(el.dataset.msg); break;
    case 'disconnect':
      S.modal = null; S.quick = false; S.quickSub = []; S.focusStack = []; S.screen = 'home'; S.tab = 0; S.focus = 'connect';
      scene.reveal = 0; scene.energy = 0; render();
      toast(el.dataset.rest ? 'Living room PS5 is going into rest mode' : 'Disconnected');
      break;
    case 'startUpdate':
      S.update = { state: 'downloading', progress: 0 }; S.focus = 'm:cancel'; render();
      updateTimer = setInterval(() => {
        S.update.progress = Math.min(1, S.update.progress + 0.035);
        if (S.update.progress >= 1) {
          clearInterval(updateTimer); S.update.state = 'installing'; render();
          setTimeout(() => { if (S.modal === 'update') { S.update.state = 'ready'; S.focus = 'm:restart'; render(); } }, 1400);
        } else render();
      }, 90);
      break;
    case 'cancelUpdate': clearInterval(updateTimer); S.update = { state: 'available', progress: 0 }; S.focus = 'm:update'; render(); break;
    case 'restart': closeModal(); toast('Dekkimon restarted on 0.3.1'); break;
  }
}
function firstRowId() { const el = $('.content [data-id]:not(.back)', layers.screen); return el ? el.dataset.id : S.focus; }

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast glass';
  t.innerHTML = `${icon('info')}${esc(msg)}`;
  layers.modal.parentElement.appendChild(t);
  setTimeout(() => t.remove(), 3300);
}

// ---------------------------------------------------------------------------------------------
// Globe (website renderer) and the connect animation
// ---------------------------------------------------------------------------------------------
const canvas = $('#globe');
canvas.width = 1280; canvas.height = 800;
let draw = null;
try { draw = makeRenderer(canvas); } catch { draw = null; }
const scene = { time: 0, spin: 0.6, pulse: 1.1, energy: 0, reveal: 0 };
let last = 0, connectT = 0;
function frame(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
  last = now;
  if (S.connecting) {
    connectT += dt;
    const charge = Math.min(connectT / 0.9, 1);
    scene.energy = (1 - Math.cos(charge * Math.PI)) / 2;
    const opening = Math.max(0, (connectT - 1.25) / 1.15);
    scene.reveal = Math.min(1, opening) ** 4;
    if (opening >= 1) {
      S.connecting = false; S.screen = 'stream'; S.toastStream = true; S.focus = null;
      render();
    }
  } else if (S.screen === 'home') {
    scene.energy *= 0.95;
  }
  if (draw && S.screen === 'home') {
    scene.time += dt; scene.spin += dt * (0.07 + scene.energy * 0.65); scene.pulse += dt * (1.9 + scene.energy * 2.9);
    draw(scene);
  }
  pollPad(now);
  requestAnimationFrame(frame);
}
function startConnect() {
  if (S.connecting) return;
  S.tab = 0; S.connecting = true; connectT = 0; scene.reveal = 0; S.focus = null;
  render();
}

// ---------------------------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------------------------
function handle(cmd) {
  if (S.connecting && cmd !== 'b') return;
  if (S.connecting && cmd === 'b') { S.connecting = false; scene.reveal = 0; render(); return; }
  if (['up', 'down', 'left', 'right'].includes(cmd)) move(cmd);
  else if (cmd === 'a') {
    const el = current();
    const homePlay = S.screen === 'home' && S.tab === 0 && !S.settings && !S.quick && !S.modal;
    if (homePlay && (!el || el.dataset.id === 'tab:play')) startConnect(); else activate(el);
  }
  else if (cmd === 'b') back();
  else if (cmd === 'menu') openQuick();
  else if (cmd === 'l1' || cmd === 'r1') {
    // Remote Play, Consoles, Settings; also from inside Settings (not while a slider is focused,
    // where L1 / R1 fine-tune the value in the app).
    if (S.screen !== 'home' || S.quick || S.modal || (S.settings && current()?.dataset.act === 'slider')) return;
    const from = S.settings ? 2 : S.tab;
    const t = Math.max(0, Math.min(2, from + (cmd === 'r1' ? 1 : -1)));
    if (t === from) return;
    if (t === 2) { openSettings(); return; }
    S.settings = false; S.sub = null; S.focusStack = [];
    S.tab = t; S.focus = t ? 'console:ps5' : 'connect'; render();
  }
}
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right',
  Enter: 'a', ' ': 'a', Escape: 'b', Backspace: 'b', Tab: 'menu', m: 'menu', q: 'l1', e: 'r1' };
addEventListener('keydown', e => {
  const cmd = KEYS[e.key];
  if (!cmd) return;
  e.preventDefault();
  handle(cmd);
});
stage.addEventListener('click', e => {
  const el = e.target.closest('[data-id]');
  if (el && scope()?.contains(el)) { setFocus(el.dataset.id); activate(current()); return; }
  if (e.target.closest('[data-act-click="back"]')) back();
  else if (S.screen === 'stream' && !S.quick && !S.modal && !S.settings) openQuick();
});

// Gamepad: D-pad / left stick, A, B, Start or R4-like button for the menu, L1/R1.
const padState = {};
function pollPad(now) {
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (!pad) return;
  const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
  const map = {
    up: pad.buttons[12]?.pressed || ay < -0.6, down: pad.buttons[13]?.pressed || ay > 0.6,
    left: pad.buttons[14]?.pressed || ax < -0.6, right: pad.buttons[15]?.pressed || ax > 0.6,
    a: pad.buttons[0]?.pressed, b: pad.buttons[1]?.pressed, menu: pad.buttons[9]?.pressed || pad.buttons[3]?.pressed,
    l1: pad.buttons[4]?.pressed, r1: pad.buttons[5]?.pressed,
  };
  for (const [cmd, down] of Object.entries(map)) {
    const st = padState[cmd] || (padState[cmd] = { down: false, next: 0 });
    if (down && !st.down) { handle(cmd); st.next = now + 380; }
    else if (down && ['up', 'down', 'left', 'right'].includes(cmd) && now >= st.next) { handle(cmd); st.next = now + 110; }
    st.down = !!down;
  }
}

// Page controls
document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => jump(b.dataset.jump)));
function reset(screen) {
  clearInterval(updateTimer);
  Object.assign(S, { screen, tab: 0, settings: false, sub: null, quick: false, quickSub: [], modal: null, connecting: false, focusStack: [], focus: null });
  scene.reveal = 0; scene.energy = 0;
}
function jump(where) {
  switch (where) {
    case 'home': reset('home'); break;
    case 'consoles': reset('home'); S.tab = 1; break;
    case 'settings': reset('home'); S.settings = true; S.focus = `cat:${S.cat}`; break;
    case 'homeQuick': reset('home'); S.quick = true; break;
    case 'stream': reset('stream'); break;
    case 'quick': reset('stream'); S.quick = true; break;
    case 'picture': reset('stream'); S.quick = true; S.quickSub = ['picture']; break;
    case 'update': reset('home'); render(); openModal('update'); return;
    case 'disconnect': reset('stream'); S.quick = true; S.focus = 'q:disconnect'; render(); openModal('disconnect'); return;
  }
  render();
}
$('#blurToggle').addEventListener('change', e => stage.classList.toggle('no-blur', !e.target.checked));

// Scale the 1280x800 stage to the Deck's screen.
const screenEl = $('#screen');
// The photo's screen area isn't exactly 16:10: fit inside it and center, like the Deck's bezel.
new ResizeObserver(() => {
  const s = Math.min(screenEl.clientWidth / 1280, screenEl.clientHeight / 800);
  const x = (screenEl.clientWidth - 1280 * s) / 2, y = (screenEl.clientHeight - 800 * s) / 2;
  stage.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}).observe(screenEl);
setInterval(() => { if (!S.settings) document.querySelectorAll('.status > span:last-child, .quick-status > span:first-child').forEach(e => { e.textContent = clock(); }); }, 15000);

render();
requestAnimationFrame(frame);
