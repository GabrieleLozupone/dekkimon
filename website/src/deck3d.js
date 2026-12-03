// The hero's Steam Deck: a three.js model built from Valve's CAD shell (tools/deck-model.mjs).
// Buttons, sticks and trackpads react to the pointer. The Dekkimon screen stays HTML: every frame
// it is mapped onto the model's display with a CSS matrix3d, so the demo keeps working.

import {
  NeutralToneMapping, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Matrix4,
  Mesh, MeshPhysicalMaterial, Object3D, PerspectiveCamera, Plane, PMREMGenerator, Quaternion,
  Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, DirectionalLight, Euler,
  BackSide, DoubleSide, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry,
} from 'three';
import { deckSound } from './deck-sound.js';

// The Steam Deck OLED panel: 7.4" at 16:10 (159.4 x 99.6 mm), centred on the glass, so the bezels
// are thin (7.1 mm at the sides, 3.5 mm above and below) on the CAD shell's 173.6 x 106.6 mm glass.
const DISPLAY = { width: 159.4, height: 99.6 };
const FLOOR = -58.6; // the Deck's lowest point, mm
const PIVOT = new Vector3(0, 0, -14); // the deck turns around its middle
const ELEVATION = 0.13; // the camera looks down a little, as in the photo, so the top edge shows
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// The canvas's drawing buffer, with 4x MSAA, costs about 40 bytes a pixel in GPU memory: at the
// full device pixel ratio of a Retina screen the hero alone took ~370 MB, enough for Safari to
// reload the page. Past 1.5x the grain is filtered out anyway and MSAA keeps the edges clean.
const MAX_RATIO = 1.5;
const MAX_PIXELS = 2.4e6;
// The backdrop's breathing (portal:glow, ~30 times a second) is slow: redraw for it at most this often.
const GLOW_INTERVAL = 66;
// The mouse pointer, over the Deck, is a small sphere resting on it (mm): on a control where it
// touches one, else on the front plate (2.5 mm proud of the glass) or the glass, inside the
// Deck's outline (a rounded rectangle, from the CAD shell's bounds).
const DOT_RADIUS = 3.2;
const GLASS = { x: 86.8, y: 53.3 };
const PLATE_Z = 2.5;
const OUTLINE = { x: 149, y: 59, cy: 0.5, r: 34 };
function onDeck(x, y) {
  const qx = Math.abs(x) - (OUTLINE.x - OUTLINE.r);
  const qy = Math.abs(y - OUTLINE.cy) - (OUTLINE.y - OUTLINE.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) < OUTLINE.r;
}

// ---------------------------------------------------------------------------------------------
// Springs: every moving thing eases toward a target with a little overshoot.

class Spring {
  constructor(value = 0, stiffness = 260, damping = 0.62) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.k = stiffness;
    this.c = 2 * Math.sqrt(stiffness) * damping;
  }
  step(dt) {
    const a = this.k * (this.target - this.value) - this.c * this.velocity;
    this.velocity += a * dt;
    this.value += this.velocity * dt;
    return Math.abs(this.velocity) > 1e-4 || Math.abs(this.target - this.value) > 1e-4;
  }
}

// ---------------------------------------------------------------------------------------------
// Model loading.

// The model's 16-bit arrays are stored as deltas (each value minus the one `stride` before it),
// low bytes then high bytes: tools/deck-model.mjs.
function unplane(buffer, offset, count, stride, Type) {
  const bytes = new Uint8Array(buffer, offset, 2 * count);
  const out = new Type(count);
  for (let i = 0; i < count; i++) {
    const delta = bytes[i] | (bytes[count + i] << 8);
    out[i] = (i >= stride ? out[i - stride] : 0) + delta;
  }
  return out;
}

async function loadModel(base) {
  const [manifest, packed] = await Promise.all([
    fetch(`${base}deck.json`).then(r => r.json()),
    fetch(`${base}deck.bin`).then(r => r.arrayBuffer()),
  ]);
  let bytes = packed;
  const head = new Uint8Array(packed, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) {
    bytes = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const parts = {};
  for (const [name, part] of Object.entries(manifest.parts)) {
    parts[name] = {
      ...part,
      geometries: part.pieces.map(piece => {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(unplane(bytes, piece.position, piece.vertices * 3, 3, Int16Array), 3));
        geometry.setAttribute('normal', new BufferAttribute(unplane(bytes, piece.normal, piece.vertices * 3, 3, Int16Array), 3, true));
        geometry.setAttribute('occlusion', new BufferAttribute(new Uint8Array(bytes, piece.occlusion, piece.vertices), 1, true));
        geometry.setIndex(new BufferAttribute(unplane(bytes, piece.index, piece.triangles * 3, 1, Uint16Array), 1));
        geometry.computeBoundingSphere();
        return geometry;
      }),
    };
  }
  return { scale: manifest.quantization, parts };
}

// Planar UVs across a part's front, so a label can be printed on it: u, v run over `size` mm
// around the part's centre.
function addLabelUVs(geometry, scale, [cx, cy], size) {
  const position = geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[2 * i] = (position.getX(i) * scale - cx) / size + 0.5;
    uv[2 * i + 1] = (position.getY(i) * scale - cy) / size + 0.5;
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}

// ---------------------------------------------------------------------------------------------
// Materials. The plastic is bead-blasted: a fine, even field of tiny pits (about 0.15 mm) with
// almost no relief. It shows mostly as roughness and small glints under raking light, hardly as
// colour. The grain is procedural, a bump in the fragment shader computed in the model's own
// space, and fades out before a pit gets smaller than a couple of pixels, so it never shimmers as
// the Deck turns; past that point the base roughness stands for it.
//
// Two details are drawn on top. On the trackpads the raised edge (chamfer and wall) is smooth. On
// the body, the seam where the grip shell meets the front plate shows as a thin glossy line: the
// CAD shell has no trace of it, so its path (SEAM, right side, mirrored for the left) was measured
// on photos of the real Deck. It runs in from the outer edge 17 mm above the middle, turns down
// 131 mm out, past the trackpad, and then diagonally to the bottom. Being smooth, it picks up the
// studio's lights where the surface faces them, so it glints and fades as the Deck turns.

// mm, in the front view: from the outer edge inwards and down.
const SEAM = [
  [152, 17], [134.5, 17], [132.6, 16.5], [131.5, 15.2], [131.1, 13], [131.1, -8], [130.6, -11.5],
  [129.4, -14.8], [127.6, -18.2], [125.6, -21.5], [122, -27.5], [117, -36], [112, -44.5], [107.5, -52],
  [104.5, -57], [102.5, -61],
];

const grainChunk = /* glsl */`
  float g_hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float g_noise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(g_hash(i), g_hash(i + vec3(1,0,0)), f.x), mix(g_hash(i + vec3(0,1,0)), g_hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(g_hash(i + vec3(0,0,1)), g_hash(i + vec3(1,0,1)), f.x), mix(g_hash(i + vec3(0,1,1)), g_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // Pits at the grain size, sharpened, and the way they cluster (about 2.5 times larger), each
  // faded out on its own before it gets smaller than two pixels: up close both show, at the size
  // of the hero only the clusters, as the fine sandy noise a camera sees. No larger structure.
  // fw: millimetres per pixel.
  float g_pits(vec3 p, float fw) {
    float fine = 1.0 - smoothstep(0.3, 0.6, fw * uGrainScale);
    return (smoothstep(0.22, 0.78, g_noise(p * uGrainScale) * 0.65 + g_noise(p * uGrainScale * 2.13 + 7.1) * 0.35) - 0.5) * fine;
  }
  float g_height(vec3 p, float fw) {
    float coarse = 1.0 - smoothstep(0.3, 0.6, fw * uGrainScale * 0.4);
    return 0.5 + g_pits(p, fw) + (g_noise(p * uGrainScale * 0.4 + 3.7) - 0.5) * coarse * uGrainCluster;
  }
  // Bump from the pits' gradient only (the clusters show in roughness, not relief), by finite
  // differences in the model's own space with a step of about one pixel, which also filters it,
  // turned into view space.
  vec3 g_perturb(vec3 n, vec3 p, float fw, float fade) {
    float e = max(fw, 0.01);
    float h = g_pits(p, fw);
    vec3 g = vec3(g_pits(p + vec3(e, 0.0, 0.0), fw), g_pits(p + vec3(0.0, e, 0.0), fw), g_pits(p + vec3(0.0, 0.0, e), fw)) - h;
    vec3 gv = normalMatrix * (g / e) * 0.01;
    gv -= dot(gv, n) * n;
    return normalize(n - gv * uGrainDepth * fade);
  }
  // The seam, in the front view: distance (mm), mirrored onto the left.
  const vec2 SEAM[${SEAM.length}] = vec2[${SEAM.length}](${SEAM.map(([x, y]) => `vec2(${x.toFixed(1)}, ${y.toFixed(1)})`).join(', ')});
  float g_seam(vec2 p) {
    p.x = abs(p.x);
    float d = 1e3;
    for (int i = 0; i < ${SEAM.length - 1}; i++) {
      vec2 a = SEAM[i]; vec2 ab = SEAM[i + 1] - a; vec2 ap = p - a;
      d = min(d, length(ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0)));
    }
    return d;
  }
`;

// The hero's glow (two lights, mountDeck sets them) is lit in the shader rather than by three.js
// lights: there are no shadows, so a plain light would also catch every wall inside a recess that
// faces it (the screen's step, the speaker slots, the trackpads' gaps). Here it is masked by the
// baked occlusion, so it reaches only the open surfaces: the outer contours and the top edge.
const glowUniforms = {
  uGlowDir: { value: [new Vector3(), new Vector3()] }, uGlowColor: { value: [new Vector3(), new Vector3()] },
  // The mouse's sphere is a small white light too (mountDeck): its centre in view space and its
  // brightness, 0 while off the Deck.
  uDotPos: { value: new Vector3() }, uDotPower: { value: 0 },
};
// The sphere's light: how bright, and how far (mm) it reaches.
const DOT_LIGHT = 13;
const DOT_REACH = 34;

function material(options, grain) {
  const { reflection, walls, glow = true, ...params } = options;
  const m = new MeshPhysicalMaterial(params);
  m.onBeforeCompile = shader => {
    shader.uniforms.uGrainScale = { value: grain?.scale ?? 1 };
    shader.uniforms.uGrainTone = { value: grain?.tone ?? 0 };
    shader.uniforms.uGrainCluster = { value: grain?.cluster ?? 0.5 };
    shader.uniforms.uGrainDepth = { value: grain?.depth ?? 0 };
    shader.uniforms.uGrainGloss = { value: grain?.gloss ?? 0 };
    shader.uniforms.uEdgeRough = { value: grain?.edge ?? -1 };
    shader.uniforms.uSeamRough = { value: grain?.seam ?? -1 };
    shader.uniforms.uWall = { value: options.walls ? 1 : 0 };
    shader.uniforms.uGlowOn = { value: glow ? 1 : 0 };
    shader.uniforms.uDotOn = { value: reflection ? 0 : 1 };
    Object.assign(shader.uniforms, glowUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float occlusion;\nvarying float vAo;\nvarying vec3 vObjPos;\nvarying vec3 vObjNormal;\nvarying float vWorldY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAo = occlusion;\nvObjPos = position * 0.01;\nvObjNormal = normal;\nvWorldY = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vAo; varying vec3 vObjPos; varying vec3 vObjNormal; varying float vWorldY;
        uniform float uGrainScale; uniform float uGrainCluster; uniform float uGrainDepth; uniform float uGrainTone; uniform float uGrainGloss;
        uniform float uEdgeRough; uniform float uSeamRough; uniform float uWall;
        uniform float uGlowOn; uniform vec3 uGlowDir[2]; uniform vec3 uGlowColor[2];
        uniform float uDotOn; uniform vec3 uDotPos; uniform float uDotPower;
        uniform mat3 normalMatrix;
        float gH = 0.5; float gFade = 0.0; float gFw = 1.0; float gSmooth = 0.0; float gPower = 0.0;
        ${grainChunk}`)
      // The grain is computed once: it barely tints the colour, roughens or polishes and bumps the normal.
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uEdgeRough >= 0.0) gSmooth = 1.0 - smoothstep(0.88, 0.97, normalize(vObjNormal).z);
        if (uSeamRough >= 0.0) {
          // The seam: a thin band (0.9 mm) of smooth, glossy plastic, edges a pixel soft.
          float px = length(fwidth(vObjPos.xy)) * 0.7071; // millimetres per pixel
          gSmooth = 1.0 - smoothstep(0.45 - px * 0.5, 0.45 + px * 0.5, abs(g_seam(vObjPos.xy)));
          // The power button on the top edge, part of the shell in the CAD: orange on the OLED model.
          gPower = (1.0 - smoothstep(3.9, 4.05, length(vObjPos.xz - vec2(76.79, -8.84)))) * step(56.8, vObjPos.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.2, 0.035), gPower);
          gSmooth = max(gSmooth, gPower);
        }
        if (uGrainDepth > 0.0) {
          gFw = length(fwidth(vObjPos)) * 0.7071; // millimetres per pixel
          gH = g_height(vObjPos, gFw);
          gFade = 1.0 - 0.85 * gSmooth;
          diffuseColor.rgb *= 1.0 + (gH - 0.5) * uGrainTone * gFade;
        }
`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (gH - 0.5) * uGrainGloss * gFade, 0.04, 1.0);
        if (gSmooth > 0.0) roughnessFactor = mix(roughnessFactor, uEdgeRough >= 0.0 ? uEdgeRough : uSeamRough, gSmooth);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          if (uSeamRough >= 0.0) material.clearcoat *= gSmooth;
          if (uWall > 0.0) material.clearcoat *= smoothstep(0.2, 0.75, normalize(vObjNormal).z);
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nif (uGrainDepth > 0.0 && gFade > 0.0) normal = g_perturb(normal, vObjPos, gFw, gFade);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\nfloat ao = smoothstep(0.0, 1.0, vAo);\nreflectedLight.indirectDiffuse *= ao;\nreflectedLight.indirectSpecular *= mix(0.2, 1.0, ao);\nreflectedLight.directDiffuse *= mix(0.3, 1.0, ao);\nreflectedLight.directSpecular *= mix(0.15, 1.0, ao);\nif (uWall > 0.0) { float open = mix(0.05, 1.0, smoothstep(0.2, 0.75, normalize(vObjNormal).z)); reflectedLight.indirectSpecular *= open; reflectedLight.directSpecular *= open; reflectedLight.indirectDiffuse *= open; reflectedLight.directDiffuse *= open; }
totalEmissiveRadiance += vec3(0.9, 0.2, 0.035) * 0.06 * gPower;
// The mouse's sphere: a point light with a short, soft reach; like the glow it barely gets into
// recesses (the baked occlusion), so it lights the surface around it and glints on the buttons.
if (uDotOn * uDotPower > 0.0) {
  vec3 toDot = uDotPos - geometryPosition;
  float d = length(toDot);
  vec3 l = toDot / max(d, 1e-3);
  float reach = pow(saturate(1.0 - d / ${DOT_REACH.toFixed(1)}), 2.0);
  vec3 irradiance = vec3(uDotPower * ${DOT_LIGHT.toFixed(1)}) * saturate(dot(geometryNormal, l)) * reach * mix(0.15, 1.0, smoothstep(0.4, 0.9, vAo));
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
  reflectedLight.directSpecular += irradiance * BRDF_GGX(l, geometryViewDir, geometryNormal, material);
}
if (uGlowOn > 0.0) {
  float exposed = pow(smoothstep(0.55, 0.95, vAo), 2.0);
  for (int i = 0; i < 2; i++) {
    float ndl = saturate(dot(geometryNormal, uGlowDir[i]));
    vec3 irradiance = uGlowColor[i] * ndl * exposed;
    reflectedLight.directDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
    reflectedLight.directSpecular += irradiance * BRDF_GGX(uGlowDir[i], geometryViewDir, geometryNormal, material);
  }
}`);
    if (reflection) {
      // The floor reflection fades out within a few centimetres below the Deck.
      shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>',
        `#include <dithering_fragment>\nfloat below = ${FLOOR.toFixed(1)} - vWorldY;\nfloat fade = 0.24 * pow(clamp(1.0 - below / 38.0, 0.0, 1.0), 2.0);\ngl_FragColor *= fade;`);
    }
  };
  m.customProgramCacheKey = () => `deck-${grain ? 'g' : 'n'}-${reflection ? 'r' : 'd'}`;
  if (reflection) {
    m.transparent = true;
    m.depthWrite = false;
  }
  return m;
}

function labelTexture(draw, background, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = `#${new Color(background).getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = ctx.strokeStyle = '#b4b5b8'; // the printed labels are light grey, not white
  ctx.translate(size / 2, size / 2);
  draw(ctx, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const labels = {
  // [label size in mm (the texture spans it), drawing]
  A: [7.6, (c, s) => letter(c, s, 'A')],
  B: [7.6, (c, s) => letter(c, s, 'B')],
  X: [7.6, (c, s) => letter(c, s, 'X')],
  Y: [7.6, (c, s) => letter(c, s, 'Y')],
  steam: [16, (c, s) => {
    c.font = `600 ${s * 0.135}px Sora, Inter, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if ('letterSpacing' in c) c.letterSpacing = `${s * 0.012}px`;
    c.fillText('STEAM', 0, s * 0.005);
  }],
  quick: [16, (c, s) => {
    for (const x of [-1, 0, 1]) {
      c.beginPath();
      c.arc(x * s * 0.115, 0, s * 0.034, 0, Math.PI * 2);
      c.fill();
    }
  }],
  view: [7.7, (c, s) => {
    c.lineWidth = s * 0.035;
    c.strokeRect(-s * 0.2, -s * 0.1, s * 0.24, s * 0.16);
    c.fillRect(-s * 0.06, -s * 0.0, s * 0.26, s * 0.13);
  }],
  menu: [7.7, (c, s) => {
    for (const y of [-1, 0, 1]) c.fillRect(-s * 0.17, y * s * 0.075 - s * 0.017, s * 0.34, s * 0.034);
  }],
};

function letter(c, s, text) {
  c.font = `600 ${s * 0.8}px Sora, Inter, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 0, s * 0.04);
}

// ---------------------------------------------------------------------------------------------
// A product-shot studio for reflections, lit the way Valve's product photos are: a dark grey
// sweep, every light a large softbox with feathered edges, so highlights roll off gradually
// instead of drawing lines. A broad box overhead and a wide one low behind the Deck give the top
// edge a soft glow (seen from a little above, the top face reflects the horizon behind), boxes
// behind both sides trace the contours in a cool tint, a large panel above the camera and a card below it lift
// the front evenly, and a key on the upper left shades the grips.

function studio() {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(100, 32, 16), new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vDir; void main() { float y = vDir.y; vec3 c = mix(vec3(0.012), vec3(0.05), smoothstep(-0.3, 0.9, y)); gl_FragColor = vec4(c, 1.0); }',
  })));
  const box = (w, h, intensity, position, feather = 0.6, tint = [1, 1, 1]) => {
    const panel = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
      side: DoubleSide,
      depthWrite: false,
      uniforms: { intensity: { value: intensity }, feather: { value: feather }, tint: { value: new Vector3(...tint) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float intensity; uniform float feather; uniform vec3 tint; varying vec2 vUv;
        void main() { vec2 d = abs(vUv - 0.5) * 2.0; float f = (1.0 - smoothstep(1.0 - feather, 1.0, d.x)) * (1.0 - smoothstep(1.0 - feather, 1.0, d.y));
        gl_FragColor = vec4(tint * intensity * f, 1.0); }`,
    }));
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  box(200, 120, 2.2, [0, 92, -10]); // overhead: the top edge's broad glow
  box(240, 60, 3.0, [0, 18, -92]); // low behind: the top face reflects it
  box(170, 80, 1.4, [0, 50, 75]); // above the camera: the front's sheen
  box(170, 50, 0.7, [0, -12, 88]); // card below the camera
  box(26, 110, 3.6, [-86, 10, -30], 0.8, [0.7, 0.82, 1.25]); // behind the sides: cool contours
  box(26, 110, 3.6, [86, 10, -30], 0.8, [0.7, 0.82, 1.25]);
  box(60, 90, 1.7, [-75, 40, 40]); // key, upper left
  return room;
}

// ---------------------------------------------------------------------------------------------
// The CSS matrix3d that maps the rectangle (0,0)-(w,h) onto four screen points.

function homography(w, h, [p0, p1, p2, p3]) {
  // Solve for the 3x3 projective map from the unit square, then scale to w x h.
  const [x0, y0] = p0; const [x1, y1] = p1; const [x2, y2] = p2; const [x3, y3] = p3;
  const dx1 = x1 - x2; const dx2 = x3 - x2; const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2; const dy2 = y3 - y2; const dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const hh = (dx1 * dy3 - dx3 * dy1) / det;
  const a = x1 - x0 + g * x1; const b = x3 - x0 + hh * x3; const c = x0;
  const d = y1 - y0 + g * y1; const e = y3 - y0 + hh * y3; const f = y0;
  // Points: p0 = (0,0), p1 = (w,0), p2 = (w,h), p3 = (0,h).
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, hh / h, 0, 0, 1, 0, c, f, 0, 1].map(n => +n.toFixed(8)).join(',')})`;
}

// ---------------------------------------------------------------------------------------------

export async function mountDeck(stage, { base }) {
  const gl = document.createElement('canvas');
  gl.className = 'deck-canvas';
  gl.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas: gl, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  const model = await loadModel(base);
  await document.fonts?.load('600 40px Sora').catch(() => {});

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.5;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio(), 0.02).texture;
  scene.environmentIntensity = 0.5; // the studio, a little dimmer than the room it models
  pmrem.dispose();

  // Direct light only adds what the studio can't: a soft key from the upper left that shades the
  // grips and rakes across the grain, a rim from behind, and glows from behind and above in the
  // hero's colours (the .hero-light behind the Deck): blue at rest, brighter while the demo
  // connects, amber once it streams.
  const key = new DirectionalLight(0xffffff, 1.2);
  key.position.set(-300, 420, 380);
  const rim = new DirectionalLight(0xffffff, 1.0);
  rim.position.set(160, 420, -380);
  // [direction, weight] of the glow (glowUniforms): mostly from the right, as the .hero-light
  // washes the backdrop, a little from the left so the whole top edge catches it; low and from
  // behind, so it traces the contours.
  const glows = [[[460, 170, -420], 1], [[-460, 170, -460], 0.3]].map(([position, weight]) => ({ position, weight }));
  // The backdrop's light drifts and breathes with the globe (assets/portal.js sends both).
  const sway = { breathe: 0.5, drift: 0 };
  scene.add(key, rim);
  const glowDir = new Vector3();
  const BLUE = new Color(0x3a6cff);
  const AMBER = new Color(0xe0782f);
  const glowTint = new Color();

  // [material, grain]: grain scale is per millimetre (pits about 1 / scale across).
  const palette = {
    body: [{ color: 0x2a2a2b, roughness: 0.62, metalness: 0, sheen: 0.25, sheenRoughness: 0.8, sheenColor: 0x7a7a7c, clearcoat: 0.6, clearcoatRoughness: 0.12 },
      { scale: 6.5, depth: 0.05, tone: 0.7, gloss: 0.15, cluster: 0.7, seam: 0.2 }],
    // Trackpads: a little lighter and more matte, a slightly coarser grain, a smooth raised edge.
    pad: [{ color: 0x353536, roughness: 0.74, metalness: 0 }, { scale: 5, depth: 0.07, tone: 0.12, gloss: 0.35, cluster: 0.7, edge: 0.3 }],
    // The gap around each trackpad: matte black.
    rim: [{ glow: false, color: 0x060606, roughness: 0.9, metalness: 0 }],
    // Buttons sit in holes: their walls, which face sideways, stay dark down to the body (`walls`).
    gloss: [{ color: 0x070708, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.16, envMapIntensity: 0.55, walls: true }],
    soft: [{ color: 0x1e1e1f, roughness: 0.5, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4, walls: true }],
    stick: [{ color: 0x19191a, roughness: 0.45, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.35 }, { scale: 6, depth: 0.04, tone: 0.1 }],
    // The dome and ring around each stick: they stay put while the stick moves.
    base: [{ color: 0x1d1d1e, roughness: 0.6, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.4 }, { scale: 6.5, depth: 0.04, tone: 0.1 }],
    glass: [{ glow: false, color: 0x000000, roughness: 0.04, metalness: 0, envMapIntensity: 0.1 }],
  };
  const finish = name => {
    if (name === 'body') return 'body';
    if (name.startsWith('padRim')) return 'rim';
    if (name.startsWith('pad')) return 'pad';
    if (name.startsWith('stickBase')) return 'base';
    if (name.startsWith('stick')) return 'stick';
    if (name === 'glass') return 'glass';
    if (['A', 'B', 'X', 'Y', 'dpad'].includes(name)) return 'gloss';
    return 'soft';
  };

  const deck = new Group(); // rotated by the pointer
  const mirror = new Group(); // the same parts, flipped under the floor
  scene.add(deck, mirror);
  const controls = [];

  for (const [name, part] of Object.entries(model.parts)) {
    const [params, grain] = palette[finish(name)];
    const extra = {};
    if (labels[name]) {
      const [size, draw] = labels[name];
      for (const g of part.geometries) addLabelUVs(g, model.scale, part.center, size);
      extra.map = labelTexture(draw, params.color);
      extra.color = 0xffffff;
    }
    const front = material({ ...params, ...extra }, grain);
    const back = material({ ...params, ...extra, reflection: true }, grain);
    const holder = new Object3D(); // moves the control
    const flipped = new Object3D();
    for (const geometry of part.geometries) {
      const mesh = new Mesh(geometry, front);
      mesh.scale.setScalar(model.scale);
      mesh.userData.control = name;
      holder.add(mesh);
      const copy = new Mesh(geometry, back);
      copy.scale.setScalar(model.scale);
      flipped.add(copy);
    }
    deck.add(holder);
    mirror.add(flipped);
    if (part.kind) {
      controls.push({
        name, part, holder, flipped,
        press: new Spring(0, 520, 0.55),
        tiltX: new Spring(0, 220, 0.5),
        tiltY: new Spring(0, 220, 0.5),
        axis: new Vector3(...part.axis),
        center: new Vector3(...part.center),
        pivot: part.pivot ? new Vector3(...part.pivot) : new Vector3(part.center[0], part.center[1], part.min[2]),
      });
    }
  }

  const camera = new PerspectiveCamera(16, 1, 50, 5000);
  const yaw = new Spring(0, 60, 0.9);
  const pitch = new Spring(0, 60, 0.9);
  const charge = new Spring(0, 40, 1); // the demo's --energy while it connects
  const heat = new Spring(0, 8, 1); // 0 blue, 1 amber once connected
  const shine = new Spring(0, 90, 1); // the sphere's light, fading in and out
  const shineAt = new Vector3(); // where it last was, in the Deck's own space
  // Only the controls are hit-tested: each mesh's bounding sphere rules most of them out at once,
  // and the body (127k triangles) never needs a test.
  const hits = controls.flatMap(control => control.holder.children);

  // ---- layout ---------------------------------------------------------------------------------
  const frame = stage.querySelector('.portal-frame');
  let width = 0;
  let height = 0;
  function layout() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    // tools/deck-poster.mjs renders the still at the full pixel ratio (data-ratio).
    const ratio = Number(stage.dataset.ratio) || Math.min(devicePixelRatio, MAX_RATIO, Math.sqrt(MAX_PIXELS / (width * height)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The Deck spans 89% of the stage's width, its middle 43.6% from the top, as in the photo.
    const span = 298.3 / 0.89;
    const halfH = Math.tan((camera.fov * Math.PI) / 360);
    const distance = span / 2 / (halfH * camera.aspect);
    const visibleH = 2 * distance * halfH;
    const lift = (0.5 - 0.436) * visibleH;
    camera.position.set(0, 0.56 - lift + distance * Math.sin(ELEVATION), distance * Math.cos(ELEVATION));
    camera.lookAt(0, 0.56 - lift, 0);
    camera.updateProjectionMatrix();
    if (frame) {
      // Rest size of the display, so the app's container units match the rest pose exactly.
      const w = (DISPLAY.width / span) * width;
      frame.style.width = `${w}px`;
      frame.style.height = `${(w * DISPLAY.height) / DISPLAY.width}px`;
    }
    draw();
  }

  // ---- pointer --------------------------------------------------------------------------------
  const ray = new Raycaster();
  const ndc = new Vector2();
  let pointer = null; // { x, y } in stage pixels
  let hovered = null;
  let pressed = null;
  let direction = null; // the d-pad arm under the pointer
  let pressedBy = ''; // pointerType of the press
  let pointerKind = 'mouse';
  // The demo (assets/portal.js) listens to the Deck through events on the hero.
  const demo = stage.closest('[data-portal]') ?? stage;
  const sound = deckSound(new URL('../deck-sounds.wav', base).href, demo.querySelector('.sound-button'));
  const local = new Vector3();
  const plane = new Plane();
  const inverse = new Matrix4();
  const dot = document.createElement('div');
  dot.className = 'deck-dot';
  dot.setAttribute('aria-hidden', 'true');
  let dotAt = null; // the sphere's centre in the Deck's own space, or null when off the Deck
  // A still mouse lets the sphere and its light fade away; the next move brings them back.
  const DOT_IDLE = 1600; // ms
  let dotIdle = false;
  let idleTimer = 0;
  function wake() {
    clearTimeout(idleTimer);
    if (dotIdle) {
      dotIdle = false;
      dot.classList.remove('is-idle');
    }
    idleTimer = setTimeout(() => {
      dotIdle = true;
      dot.classList.add('is-idle');
      request();
    }, DOT_IDLE);
  }
  const dotPoint = new Vector3();
  const facePlane = new Plane();

  function pointerAt(event) {
    const r = stage.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  }

  function aim() {
    hovered = null;
    if (!pointer) return;
    ndc.set((pointer.x / width) * 2 - 1, -(pointer.y / height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hits, false)[0];
    hovered = hit ? controls.find(c => c.name === hit.object.userData.control) ?? null : null;
    deck.updateMatrixWorld();
    inverse.copy(deck.matrixWorld).invert();
    dotAt = null;
    if (pointerKind !== 'touch') {
      if (hit) {
        dotAt = dotPoint.copy(hit.point).applyMatrix4(inverse);
      } else {
        // The glass first, then the plate around it.
        for (const z of [0, PLATE_Z]) {
          facePlane.set(new Vector3(0, 0, 1), -z).applyMatrix4(deck.matrixWorld);
          const p = ray.ray.intersectPlane(facePlane, dotPoint);
          if (!p) continue;
          p.applyMatrix4(inverse);
          const inGlass = Math.abs(p.x) < GLASS.x && Math.abs(p.y) < GLASS.y;
          if (z === 0 ? inGlass : onDeck(p.x, p.y)) { dotAt = p; break; }
        }
      }
      dotAt?.setZ(dotAt.z + DOT_RADIUS);
    }
    stage.classList.toggle('has-dot', Boolean(dotAt));
    for (const control of controls) {
      const { part } = control;
      if (part.kind === 'stick') {
        // Where the pointer crosses the plane of the stick's cap, in the Deck's own space.
        plane.set(new Vector3(0, 0, 1), -part.max[2]).applyMatrix4(deck.matrixWorld);
        const point = ray.ray.intersectPlane(plane, local);
        let tx = 0;
        let ty = 0;
        let lean = 0;
        if (point) {
          point.applyMatrix4(inverse);
          const dx = point.x - control.center.x;
          const dy = point.y - control.center.y;
          const reach = 30;
          const d = Math.hypot(dx, dy);
          if (d < reach) {
            const k = Math.min(d / 11, 1) * (1 - Math.max(0, (d - 18) / (reach - 18)));
            lean = k;
            const tilt = 0.3 * k; // radians, ~17 degrees at most
            tx = d ? (-dy / d) * tilt : 0;
            ty = d ? (dx / d) * tilt : 0;
          }
        }
        control.tiltX.target = tx;
        control.tiltY.target = ty;
        // Pushed all the way, the stick knocks against its gate; it has to come back first to knock again.
        if (lean > 0.97 && !control.atEdge && pointerKind !== 'touch') {
          control.atEdge = true;
          sound.knock();
        } else if (lean < 0.6) {
          control.atEdge = false;
        }
      } else if (part.kind === 'dpad' || part.kind === 'pad') {
        let tx = 0;
        let ty = 0;
        if (hovered === control) {
          const point = ray.intersectObjects(control.holder.children, false)[0]?.point;
          if (point) {
            const p = point.clone().applyMatrix4(inverse);
            const dx = p.x - control.center.x;
            const dy = p.y - control.center.y;
            const lean = part.kind === 'dpad' ? 0.075 : 0.022;
            const along = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
            if (part.kind === 'dpad') direction = along[0] ? (along[0] > 0 ? 'right' : 'left') : along[1] > 0 ? 'up' : 'down';
            const [ax, ay] = part.kind === 'dpad' ? along : [dx / 16, dy / 16];
            tx = -ay * lean;
            ty = ax * lean;
          }
        }
        control.tiltX.target = tx;
        control.tiltY.target = ty;
      }
      const depth = { button: 0.75, dpad: 0.45, pad: 0.2, stick: 0.6 }[part.kind];
      control.press.target = (pressed === control && pressedBy !== 'touch') || control.held ? depth * 2.1 : hovered === control && part.kind !== 'stick' ? depth : 0;
    }
    stage.classList.toggle('is-over-control', Boolean(hovered));
  }

  function look(event) {
    if (event.pointerType !== 'mouse' || calm.matches) return;
    const r = stage.getBoundingClientRect();
    const nx = Math.max(-1.4, Math.min(1.4, (event.clientX - (r.left + r.width / 2)) / (r.width / 2)));
    const ny = Math.max(-1.4, Math.min(1.4, (event.clientY - (r.top + r.height * 0.44)) / (r.height / 2)));
    yaw.target = nx * 0.24;
    pitch.target = ny * 0.2;
  }

  stage.addEventListener('pointermove', event => {
    pointerKind = event.pointerType;
    wake();
    pointer = pointerAt(event);
    aim();
    request();
  });
  stage.addEventListener('pointerleave', () => {
    pointer = null;
    pressed = null;
    aim();
    request();
  });
  // A press drives the demo (assets/portal.js) through events on the hero. With a mouse or pen
  // the button goes down and acts at once; with a finger it acts on release, unless the touch
  // became a scroll (pointercancel), and then it gives a short press. Each press sounds as it goes
  // down and again as it comes up (src/deck-sound.js).
  const send = control => demo.dispatchEvent(new CustomEvent('deck:press', {
    detail: { button: control.name, direction: control.part.kind === 'dpad' ? direction : undefined },
  }));
  function tap(control) {
    clearTimeout(control.release);
    sound.unlock();
    if (!control.held) sound.down(control);
    control.held = true;
    control.release = setTimeout(() => {
      control.held = false;
      sound.up(control);
      aim();
      reset(control);
      request();
    }, 150);
    aim();
    reset(control);
    request();
  }
  // aim() sets press targets only while there is a pointer; without one, set this control's.
  function reset(control) {
    if (pointer) return;
    const depth = { button: 0.75, dpad: 0.45, pad: 0.2, stick: 0.6 }[control.part.kind];
    control.press.target = control.held ? depth * 2.1 : 0;
  }
  demo.addEventListener('deck:pulse', event => {
    const control = controls.find(c => c.name === event.detail.button);
    if (control) tap(control);
  });

  stage.addEventListener('pointerdown', event => {
    pointerKind = event.pointerType;
    sound.unlock();
    wake();
    dot.classList.add('is-pressing');
    pointer = pointerAt(event);
    aim();
    pressed = hovered;
    pressedBy = event.pointerType;
    aim();
    request();
    if (pressed && pressedBy !== 'touch') {
      sound.down(pressed);
      send(pressed);
    }
  });
  const release = event => {
    dot.classList.remove('is-pressing');
    if (!pressed) return;
    const control = pressed;
    pressed = null;
    if (event.pointerType === 'touch') {
      if (event.type === 'pointerup') {
        send(control);
        tap(control);
      }
    } else {
      sound.up(control);
    }
    // A finger leaves no hover behind.
    if (event.pointerType !== 'mouse') pointer = null;
    aim();
    request();
  };
  addEventListener('pointerup', release);
  // The sounds load once the Deck is in reach, so the first press finds them ready.
  stage.addEventListener('pointerenter', sound.prefetch);
  stage.addEventListener('focusin', sound.prefetch);
  // The touchscreen ticks too: at once for a mouse or pen, on release for a finger (as a press does).
  // Not where a touch connects: that starts the stream, and the PS5's beep is all it makes.
  const connects = event => !demo.hasAttribute('data-connected') && event.target.closest('[data-connect-target]');
  frame?.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' && !connects(event)) sound.touch();
  });
  frame?.addEventListener('click', event => {
    if (event.pointerType === 'touch' && !connects(event)) sound.touch();
  });
  // A on the Deck wakes the demo PS5, which beeps as a console does when it powers on: a moment
  // later, so A's own click has died away.
  demo.addEventListener('portal:wake', () => {
    sound.unlock(); // a finger's touch on the screen may be the first gesture
    sound.beep(0.8);
  });
  addEventListener('pointercancel', release);
  addEventListener('pointermove', event => { look(event); request(); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { yaw.target = pitch.target = 0; request(); });

  // ---- frame ----------------------------------------------------------------------------------
  const quat = new Quaternion();
  const turn = new Matrix4();
  const euler = new Euler();
  const toPivot = new Matrix4().makeTranslation(PIVOT.x, PIVOT.y, PIVOT.z);
  const offset = new Vector3();
  const mirrorMatrix = new Matrix4().makeScale(1, -1, 1).premultiply(new Matrix4().makeTranslation(0, 2 * FLOOR, 0));
  const corners = [
    new Vector3(-DISPLAY.width / 2, DISPLAY.height / 2, 0.05),
    new Vector3(DISPLAY.width / 2, DISPLAY.height / 2, 0.05),
    new Vector3(DISPLAY.width / 2, -DISPLAY.height / 2, 0.05),
    new Vector3(-DISPLAY.width / 2, -DISPLAY.height / 2, 0.05),
  ];
  const projected = new Vector3();

  function place(control) {
    const { holder, part } = control;
    holder.position.set(0, 0, 0);
    holder.quaternion.identity();
    if (part.kind === 'stick' || part.kind === 'dpad' || part.kind === 'pad') {
      // Rotate about the pivot: p' = R (p - pivot) + pivot.
      quat.setFromAxisAngle(new Vector3(1, 0, 0), control.tiltX.value)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), control.tiltY.value));
      holder.quaternion.copy(quat);
      offset.copy(control.pivot).applyQuaternion(quat).negate().add(control.pivot);
      holder.position.copy(offset);
    }
    holder.position.addScaledVector(control.axis, -control.press.value);
    control.flipped.position.copy(holder.position);
    control.flipped.quaternion.copy(holder.quaternion);
  }

  let raf = 0;
  let last = 0;
  let visible = true;
  function request() {
    if (!raf && visible) raf = requestAnimationFrame(frameTick);
  }

  function frameTick(now) {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    let moving = false;
    shine.target = dotAt && !dotIdle ? 1 : 0;
    for (const s of [yaw, pitch, charge, heat, shine]) moving = s.step(dt) || moving;
    for (const c of controls) for (const s of [c.press, c.tiltX, c.tiltY]) moving = s.step(dt) || moving;
    draw();
    if (moving) request();
    else last = 0;
    if (pointer && moving) aim();
  }

  function draw() {
    for (const c of controls) place(c);
    glowTint.copy(BLUE).lerp(AMBER, heat.value);
    glows.forEach(({ position: [x, y, z], weight }, i) => {
      const k = (3 + charge.value * 3 - heat.value * 0.4) * weight * (0.75 + sway.breathe * 0.4);
      glowUniforms.uGlowColor.value[i].set(glowTint.r * k, glowTint.g * k, glowTint.b * k);
      // Fixed in the room, like the other lights: into view space for the shader.
      glowDir.set(x + sway.drift * 140, y + sway.drift * 30, z).normalize().transformDirection(camera.matrixWorldInverse);
      glowUniforms.uGlowDir.value[i].copy(glowDir);
    });
    turn.makeRotationFromEuler(euler.set(pitch.value, yaw.value, 0, 'YXZ'));
    deck.matrixAutoUpdate = false;
    deck.matrix.makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z).premultiply(turn).premultiply(toPivot);
    deck.matrixWorldNeedsUpdate = true;
    mirror.matrixAutoUpdate = false;
    mirror.matrix.copy(deck.matrix).premultiply(mirrorMatrix);
    mirror.matrixWorldNeedsUpdate = true;
    scene.updateMatrixWorld();
    if (dotAt) shineAt.copy(dotAt);
    glowUniforms.uDotPower.value = Math.max(0, shine.value);
    glowUniforms.uDotPos.value.copy(shineAt).applyMatrix4(deck.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    renderer.render(scene, camera);

    if (frame) {
      const points = corners.map(corner => {
        projected.copy(corner).applyMatrix4(deck.matrixWorld).project(camera);
        return [(projected.x + 1) / 2 * width, (1 - projected.y) / 2 * height];
      });
      const w = frame.offsetWidth;
      const h = frame.offsetHeight;
      frame.style.transform = homography(w, h, points);
      // The glass sheen slides as the Deck turns.
      frame.style.setProperty('--sheen', `${(yaw.value * 140).toFixed(1)}%`);
      // The screen is HTML, out of WebGL's reach: it gets the sphere's light as a faint glow.
      frame.style.setProperty('--dot-x', `${((shineAt.x / DISPLAY.width + 0.5) * 100).toFixed(2)}%`);
      frame.style.setProperty('--dot-y', `${((0.5 - shineAt.y / DISPLAY.height) * 100).toFixed(2)}%`);
      frame.style.setProperty('--dot-light', Math.max(0, shine.value).toFixed(3));
    }
    if (dotAt) {
      // Where the sphere's centre lands, and how large it looks from there.
      projected.copy(dotAt).applyMatrix4(deck.matrixWorld);
      const depth = -projected.clone().applyMatrix4(camera.matrixWorldInverse).z;
      const size = (2 * DOT_RADIUS * height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * depth);
      projected.project(camera);
      const x = (projected.x + 1) / 2 * width;
      const y = (1 - projected.y) / 2 * height;
      dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(size / 40).toFixed(3)})`;
    }
  }

  // The first frame is drawn before the canvas replaces the poster, which shows the same pose.
  layout();
  stage.prepend(gl);
  stage.append(dot);
  stage.setAttribute('data-3d', '');
  new ResizeObserver(layout).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) request();
  }).observe(stage);
  // The glows follow the demo (assets/portal.js), which marks the hero as it connects and streams.
  const follow = () => {
    charge.target = Number(demo.style.getPropertyValue('--energy')) || 0;
    heat.target = demo.hasAttribute('data-connected') ? 1 : 0;
    request();
  };
  let glowDrawn = 0;
  demo.addEventListener('portal:glow', event => {
    Object.assign(sway, event.detail);
    if (event.timeStamp - glowDrawn < GLOW_INTERVAL) return;
    glowDrawn = event.timeStamp;
    request();
  });
  new MutationObserver(follow).observe(demo, { attributes: true, attributeFilter: ['style', 'data-connected'] });
  calm.addEventListener('change', () => { yaw.target = pitch.target = 0; request(); });
  return { renderer, scene, camera, deck };
}

const hero = document.querySelector('#portal-preview');
if (hero) mountDeck(hero, { base: new URL('deck/', import.meta.url).href }).catch(error => console.error('3D Deck', error));
