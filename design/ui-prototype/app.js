// Dekkimon glass UI prototype. Everything is drawn at 1280x800 (the Deck's screen) so the sizes
// port 1:1 to QML. Input: arrows/WASD, Enter (A), Esc/Backspace (B), Tab (R4 menu), mouse, gamepad.
import { makeRenderer } from '../../website/assets/globe-renderer.js';

const $ = (s, el = document) => el.querySelector(s);
const stage = $('#stage');
const layers = { screen: $('#screenLayer'), panel: $('#panelLayer'), modal: $('#modalLayer') };

// ---------------------------------------------------------------------------------------------
// Icons (24x24, stroke). Generic shapes, no platform logos.
// ---------------------------------------------------------------------------------------------
const P = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const ICONS = {
  // Controller: rounded body with grips, D-pad, four face buttons, two sticks.
  controller: P('<path d="M8.1 6.6h7.8c2.2 0 4.1 1.5 4.6 3.6l1.3 5.6c.5 2.2-1.2 4.3-3.4 4.3-1.1 0-2.1-.6-2.7-1.5l-.9-1.4H9.2l-.9 1.4c-.6.9-1.6 1.5-2.7 1.5-2.2 0-3.9-2.1-3.4-4.3l1.3-5.6c.5-2.1 2.4-3.6 4.6-3.6Z"/><path d="M7.4 9.6v3.2M5.8 11.2H9"/><circle cx="9.6" cy="14.6" r="1.1"/><circle cx="14.4" cy="14.6" r="1.1"/><circle cx="16.6" cy="9.4" r=".75" fill="currentColor" stroke="none"/><circle cx="16.6" cy="12.6" r=".75" fill="currentColor" stroke="none"/><circle cx="15" cy="11" r=".75" fill="currentColor" stroke="none"/><circle cx="18.2" cy="11" r=".75" fill="currentColor" stroke="none"/>'),
  disconnect: P('<path d="M7 9h8.5a4.2 4.2 0 0 1 4 3l.3 1"/><path d="M11.7 16H8.4l-1.8 1.8a2.6 2.6 0 0 1-4.4-2.5l1-3.6A4.4 4.4 0 0 1 4.7 9.6"/><path d="M16 15.5l4.5 4.5M20.5 15.5 16 20"/><path d="M12 3.5v2.5"/>'),
  // Console standing upright: two side panels that flare at the top, a narrow core between them.
  console: P('<path d="M10.6 3.2 6.4 2.4c.4 6.4 1.7 12.4 2.3 16.4.2 1.2-.1 2.2-.5 2.9h2.4Z"/><path d="M13.4 3.2l4.2-.8c-.4 6.4-1.7 12.4-2.3 16.4-.2 1.2.1 2.2.5 2.9h-2.4Z"/><path d="M11.2 3.4h1.6v18h-1.6Z" fill="currentColor" stroke="none"/>'),
  // Cog with eight rounded teeth.
  gear: P('<path d="M10.3 2.9h3.4l.5 2.4c.6.2 1.2.5 1.7.9l2.3-.8 1.7 2.9-1.8 1.6c.1.7.1 1.3 0 2l1.8 1.6-1.7 2.9-2.3-.8c-.5.4-1.1.7-1.7.9l-.5 2.4h-3.4l-.5-2.4c-.6-.2-1.2-.5-1.7-.9l-2.3.8-1.7-2.9 1.8-1.6c-.1-.7-.1-1.3 0-2L4.1 8.3l1.7-2.9 2.3.8c.5-.4 1.1-.7 1.7-.9Z"/><circle cx="12" cy="12" r="2.9"/>'),
  play: P('<path d="M8 5.5v13l10.5-6.5Z"/>'),
  power: P('<path d="M12 3v8"/><path d="M6.6 6.6a7.5 7.5 0 1 0 10.8 0"/>'),
  mic: P('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  volume: P('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  picture: P('<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>'),
  chart: P('<path d="M5 20V10M10 20V5M15 20v-8M20 20v-4"/>'),
  globe: P('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.8 2.6 14.2 0 17M12 3.5c-2.6 2.8-2.6 14.2 0 17"/>'),
  user: P('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
  box: P('<path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4Z"/><path d="M4 7.5l8 4 8-4M12 11.5v9"/>'),
  download: P('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>'),
  chevron: P('<path d="m9.5 6 6 6-6 6"/>'),
  back: P('<path d="m14.5 6-6 6 6 6"/>'),
  check: P('<path d="m5.5 12.5 4.2 4.2 8.8-9.4"/>', 'stroke-width="2.4"'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  battery: P('<rect x="3" y="7.5" width="16" height="9" rx="2.2"/><path d="M21 10.5v3"/><rect x="5" y="9.5" width="10" height="5" rx="1" fill="currentColor" stroke="none"/>'),
  keyboard: P('<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10h0M10 10h0M13 10h0M16 10h0M8 14h8"/>'),
  info: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h0"/>'),
};
function wifiIcon(level = 4) {
  const bars = [0, 1, 2, 3].map(i => `<rect x="${3 + i * 5}" y="${16 - i * 4}" width="3" height="${4 + i * 4}" rx="1" fill="currentColor" opacity="${i < level ? 1 : .3}"/>`).join('');
  return `<svg viewBox="0 0 24 24">${bars}</svg>`;
}
// Larger console illustration for the console cards: white side panels, black core, status light.
function consoleArt(light = '#3d8bff', small = false) {
  if (small) return `<svg viewBox="0 0 120 300" aria-hidden="true"><path d="M44.6 12 9 4c3 70 15 150 21.6 214 1.6 15.6-1.4 34-6.2 72h19.2Z M75.4 12 111 4c-3 70-15 150-21.6 214-1.6 15.6 1.4 34 6.2 72H76.2Z" fill="currentColor"/><path d="M50 16h20l-1 270H51Z" fill="currentColor" opacity=".45"/></svg>`;
  return `<svg class="console-art" viewBox="0 0 120 300" aria-hidden="true">
    <defs>
      <linearGradient id="finL" x1="0" x2="1"><stop offset="0" stop-color="#c9ced8"/><stop offset=".55" stop-color="#f6f7fa"/><stop offset="1" stop-color="#e4e7ee"/></linearGradient>
      <linearGradient id="finR" x1="1" x2="0"><stop offset="0" stop-color="#b9bfca"/><stop offset=".55" stop-color="#eef0f4"/><stop offset="1" stop-color="#dde1e8"/></linearGradient>
      <linearGradient id="core" x1="0" x2="1"><stop offset="0" stop-color="#05060a"/><stop offset=".5" stop-color="#1c2029"/><stop offset="1" stop-color="#06070b"/></linearGradient>
      <filter id="glow" x="-2" y="-.1" width="5" height="1.2"><feGaussianBlur stdDeviation="1.6"/></filter>
    </defs>
    <ellipse cx="60" cy="293" rx="40" ry="5" fill="#000" opacity=".45"/>
    <path d="M47 14h26l-1.2 276H48.2Z" fill="url(#core)"/>
    <path d="M46.5 18 45.4 286" stroke="${light}" stroke-width="2.4" filter="url(#glow)" opacity=".9"/>
    <path d="M73.5 18l1.1 268" stroke="${light}" stroke-width="2.4" filter="url(#glow)" opacity=".9"/>
    <path d="M46.5 18 45.4 286M73.5 18l1.1 268" stroke="${light}" stroke-width=".9"/>
    <path d="M44.6 12 9 4c3 70 15 150 21.6 214 1.6 15.6-1.4 34-6.2 72h19.2Z" fill="url(#finL)"/>
    <path d="M75.4 12 111 4c-3 70-15 150-21.6 214-1.6 15.6 1.4 34 6.2 72H76.2Z" fill="url(#finR)"/>
    <path d="M44.6 12 9 4c3 70 15 150 21.6 214" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/>
  </svg>`;
}
// Icon sets. Same names everywhere in the UI; each set maps them to its own glyph.
const SETS = {
  material: {
    controller: 'sports_esports', disconnect: 'videogame_asset_off', gear: 'settings', play: 'play_arrow', power: 'power_settings_new',
    mic: 'mic', volume: 'volume_up', picture: 'tune', chart: 'equalizer', globe: 'public', user: 'person', box: 'inventory_2',
    download: 'download', chevron: 'chevron_right', back: 'arrow_back', check: 'check', plus: 'add', battery: 'battery_horiz_075',
    info: 'info', wifi: 'signal_cellular_alt', keyboard: 'keyboard',
  },
  phosphor: {
    controller: 'game-controller', disconnect: 'sign-out', gear: 'gear-six', play: 'play', power: 'power',
    mic: 'microphone', volume: 'speaker-high', picture: 'sliders-horizontal', chart: 'chart-bar', globe: 'globe-simple', user: 'user',
    box: 'archive', download: 'download-simple', chevron: 'caret-right', back: 'arrow-left', check: 'check', plus: 'plus',
    battery: 'battery-high', info: 'info', wifi: 'cell-signal-full', keyboard: 'keyboard',
  },
};
let iconSet = 'material';
const icon = (name) => {
  if (name === 'console') return `<span class="icon console-icon">${consoleArt('currentColor', true)}</span>`;
  const g = SETS[iconSet][name];
  if (!g) return '';
  return iconSet === 'material'
    ? `<span class="icon"><i class="ms">${g}</i></span>`
    : `<span class="icon"><i class="ph ph-${g}"></i><i class="ph-fill ph-${g}"></i></span>`;
};
const glyph = (k) => `<span class="glyph${k.length > 1 ? ' shoulder' : ''}">${k}</span>`;
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------
const CHOICES = {
  resHome: { title: 'Resolution', note: 'The picture you get also depends on your connection. Changing the resolution resets the bitrate to automatic.',
    options: [['1080p', 'Sharpest. Needs a strong 5 GHz link.'], ['720p', 'Steadier on a weaker connection.'], ['540p', ''], ['360p', '']] },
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
  resHome: '1080p', fpsHome: '60 fps', codecHome: 'H.265 HDR', resRemote: '720p', fpsRemote: '60 fps', bitrate: 20,
  quality: 'High quality', peak: '750 nits', disconnectAction: 'Ask every time', updateCheck: true, haptics: true,
  streamer: false, mic: true, volume: 78, overlay: false, combo: true,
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
    action('checkNow', 'Check for updates now', 'You have version 0.2.1.', () => openModal('update')),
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
  { id: 'streaming', label: 'Streaming', icon: 'chart', rows: () => [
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
  { id: 'controllers', label: 'Controllers', icon: 'controller', rows: () => [
    toggle('combo', 'Stream menu button combo', 'Open the quick menu with L1 + R1 + L3 + R3.'),
    action('layout', 'Button layout', 'Default.', () => toast('Button layout'), 'controller'),
  ] },
  { id: 'remote', label: 'Remote access', icon: 'globe', rows: () => [
    action('psn', 'PlayStation Network', 'Signed in. Play away from home.', () => toast('Signed in'), 'user'),
  ] },
  { id: 'data', label: 'Profiles & data', icon: 'box', rows: () => [
    action('profiles', 'Profiles', 'Switch between saved setting profiles.', () => toast('Profiles'), 'user'),
    action('about', 'About Dekkimon', 'Version 0.2.1 · based on chiaki-ng', () => toast('Dekkimon 0.2.1'), 'info'),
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
    return `<div class="row" data-id="${id}" data-act="choice" data-key="${r.key}">${text}<div class="value">${esc(V[r.key])}${icon('chevron')}</div></div>`;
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
    .map(([id, ic], i) => `<div class="tab ${S.tab === i ? 'active' : ''}" data-id="${id}" data-act="tab" data-tab="${i}">${icon(ic)}</div>`).join('');
  const top = `<div class="topbar">
      <div class="tabs glass">${tabs}</div>
      <div class="status"><div class="chip glass">${icon('wifi')}Excellent</div><span>${clock()}</span></div>
    </div>`;
  let body;
  if (S.tab === 0) {
    body = `<div class="home-title"><h2>${S.connecting ? 'Connecting to' : 'Connect to'} “Living room PS5”</h2>
        <p>${S.connecting ? 'Starting Remote Play…' : 'Available on your network'}</p></div>
      ${S.connecting ? '' : `<div class="connect-cta"><div class="pill cta glass" data-id="connect" data-act="connect">${glyph('A')}<span>Connect</span></div></div>`}`;
  } else {
    body = `<div class="home-title"><h2>Consoles</h2><p>Choose where to play. Consoles in rest mode wake up when you connect.</p></div>
      <div class="consoles">
      <div class="console-card glass" data-id="console:ps5" data-act="connect">${consoleArt('#3d8bff')}
        <div class="info"><h3>Living room PS5</h3><p><span class="dot"></span>Available on your network</p><p class="sub">Playing Lantern Valley</p>
        <div class="card-button">${glyph('A')}Connect</div></div></div>
      <div class="console-card glass" data-id="console:ps4" data-act="toast" data-msg="Waking Bedroom PS5…">${consoleArt('#f3a33a')}
        <div class="info"><h3>Bedroom PS5</h3><p><span class="dot sleep"></span>Rest mode</p>
        <div class="card-button">${glyph('A')}Wake and connect</div></div></div>
      <div class="console-card add" data-id="console:add" data-act="toast" data-msg="Register a console"><div class="plus">${icon('plus')}</div><h3>Add console</h3><p>Sign in to PlayStation Network, find consoles nearby, or enter an address.</p></div>
    </div>`;
  }
  const hints = `<div class="hints glass">
      ${S.tab === 1 ? `<span class="hint">${glyph('A')}<b>Connect</b></span>` : ''}
      <span class="hint">${glyph('L1')}${glyph('R1')}Switch tabs</span>
      <span class="hint">${glyph('☰')}Quick menu</span></div>`;
  return top + body + hints;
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
  const head = `<div class="quick-status"><span>${clock()}</span><span class="icons">${icon('wifi')}${icon('battery')}</span></div>`;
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
    const pic = `<div class="row" data-id="q:picture" data-act="quickSub" data-sub="picture">${icon('picture')}<div class="text"><div class="title">Picture &amp; HDR</div></div><div class="value">${esc(V.quality)}${icon('chevron')}</div></div>`;
    const set = `<div class="row" data-id="q:settings" data-act="openSettings">${icon('gear')}<div class="text"><div class="title">Settings</div></div><div class="value">${icon('chevron')}</div></div>`;
    const close = `<div class="row" data-id="q:quit" data-act="toast" data-msg="Dekkimon would close here">${icon('power')}<div class="text"><div class="title">Close Dekkimon</div></div></div>`;
    body = `<div class="tiles">${tiles}</div>${conn}${stream ? vol + mic + pic + set : set + close}`;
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
      inner = [choice('quality'), choice('peak', 'HDR'), { ...choice('resHome'), detail: 'Applies when you reconnect.' }, toggle('overlay', 'Performance overlay')]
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
      inner = `<h2>Dekkimon 0.3.0 is available</h2><p>You have 0.2.1. It downloads and installs here, without leaving Gaming Mode.</p>
        <div class="notes"><b>What’s new</b><br>• A new look: glass panels, menus and dialogs, made for the controller.<br>• Smoother picture on the Steam Deck OLED.<br>• Fixes for Wi-Fi stalls when the signal is weak.</div>
        <div class="actions row-actions">
          <div class="pill" data-id="m:update" data-act="startUpdate">${icon('download')}Update</div>
          <div class="pill" data-id="m:later" data-act="back">Later</div>
          <div class="pill" data-id="m:skip" data-act="back">Skip this version</div></div>`;
    } else if (u.state === 'downloading') {
      inner = `<h2>Downloading Dekkimon 0.3.0</h2><p>${Math.round(u.progress * 100)}%</p>
        <div class="progress"><div style="width:${u.progress * 100}%"></div></div>
        <div class="actions row-actions"><div class="pill" data-id="m:cancel" data-act="cancelUpdate">Cancel</div></div>`;
    } else if (u.state === 'installing') {
      inner = `<h2>Installing Dekkimon 0.3.0</h2><p>Almost done…</p><div class="spinner"></div>`;
    } else {
      inner = `<h2>Dekkimon 0.3.0 is installed</h2><p>Restart Dekkimon to use the new version. Your consoles and settings stay as they are.</p>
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
    case 'restart': closeModal(); toast('Dekkimon restarted on 0.3.0'); break;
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
    if (S.screen !== 'home' || S.settings || S.quick || S.modal) return;
    const t = Math.max(0, Math.min(2, S.tab + (cmd === 'r1' ? 1 : -1)));
    if (t === 2) openSettings(); else { S.tab = t; S.focus = t ? 'console:ps5' : 'connect'; render(); }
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
document.querySelectorAll('[data-iconset]').forEach(b => b.addEventListener('click', () => {
  iconSet = b.dataset.iconset;
  document.querySelectorAll('[data-iconset]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  render();
}));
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
