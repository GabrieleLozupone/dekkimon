// Turns Valve's Steam Deck CAD shell (CC BY-NC-SA 4.0) into the website's 3D model.
//
//   curl -LO https://gitlab.steamos.cloud/SteamDeck/hardware/-/raw/master/steamdeck_step_20220202.stp
//   node tools/deck-model.mjs steamdeck_step_20220202.stp
//
// The CAD file is one closed shell, so every control is fused to the body. The parts below pick
// the faces of each control by where they are: a face belongs to a control when its whole
// bounding box lies within `R` mm of the control's centre (seen from the front), it starts no
// deeper than `zlo`, it rises above `zhi` and, when `ztop` is given, no higher than that. Walls of
// the holes the controls sit in stop at the front plate, so `zhi` keeps them on the body. Faces
// the camera can never see are dropped.
//
// A thumbstick moves as its cap and stem only (faces above z = 5.2 mm). The dome the stem stands
// on and the ring around it are a separate part that stays with the body. The stem tilts around
// the centre of that dome's sphere, so its foot slides over the dome; the hole the stem leaves in
// the dome is closed with a patch of the same sphere, which shows when the stem leans away.
//
// The walls and floor of the gap around each trackpad are a static part (padRimL, padRimR), so the
// page can make them matte black, and each trackpad is narrowed a little to widen that gap.
//
// Each vertex also gets a baked ambient occlusion term (rays against the whole shell), so holes,
// grilles and the gaps around the controls darken as they do on the real thing.
//
// Output: assets/deck/deck.bin (gzip) with quantized positions (0.01 mm), normals, occlusion and indices,
// the 16-bit arrays delta-coded and split into low and high byte planes so they compress well,
// and assets/deck/deck.json describing each part. Units are millimetres, +Y up, +Z out of the
// screen, the glass at z = 0.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import occtimportjs from 'occt-import-js';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = path.join(here, '..', 'assets', 'deck');
const source = process.argv[2];
if (!source) throw new Error('Usage: node tools/deck-model.mjs steamdeck_step_20220202.stp');

const mirror = ([x, y]) => [-x, y];
const sides = (name, spec, extra = {}) => [
  { name: `${name}R`, ...spec, ...extra },
  { name: `${name}L`, ...spec, c: mirror(spec.c), ...extra },
];
const parts = [
  ...sides('stick', { c: [102.8, 34.5], R: 15.8, zlo: 5.2, zhi: 3, kind: 'stick' }),
  ...sides('base', { c: [102.8, 34.5], R: 15.8, zlo: 3.3, zhi: 3, ztop: 5.3 }),
  ...sides('pad', { c: [105.75, 1.35], R: 23.5, zlo: -3.5, zhi: 0.2, kind: 'pad' }),
  ...sides('small', { c: [115.1, 51.8], R: 5, zlo: -3.05, zhi: 0.3, kind: 'button' }),
  ...sides('long', { c: [97.7, -24.1], R: 9, zlo: -1.05, zhi: 0.1, kind: 'button' }),
  { name: 'Y', c: [131.7, 48.3], R: 6.3, zlo: -3.05, zhi: 0.5, kind: 'button' },
  { name: 'A', c: [131.7, 30.8], R: 6.3, zlo: -3.05, zhi: 0.5, kind: 'button' },
  { name: 'X', c: [123, 39.6], R: 6.3, zlo: -3.05, zhi: 0.5, kind: 'button' },
  { name: 'B', c: [140.8, 39.6], R: 6.3, zlo: -3.05, zhi: 0.5, kind: 'button' },
  { name: 'dpad', c: [-131.7, 39.6], R: 14.2, zlo: -4.05, zhi: 0.5, kind: 'dpad' },
];
// Names the page uses: the buttons above the sticks are View (left) and Menu (right), the long
// ones under the trackpads are Steam (left) and Quick Access (right).
const rename = { smallL: 'view', smallR: 'menu', longL: 'steam', longR: 'quick', baseL: 'stickBaseL', baseR: 'stickBaseR' };

const occt = await occtimportjs();
const step = await readFile(source);
const result = occt.ReadStepFile(new Uint8Array(step), {
  linearUnit: 'millimeter',
  linearDeflectionType: 'absolute_value',
  linearDeflection: 0.05,
  angularDeflection: 0.25,
});
if (!result.success || result.meshes.length !== 1) throw new Error('Unexpected STEP contents');
const mesh = result.meshes[0];
// Plain arrays: the stick domes get a patch appended below.
const P = Array.from(mesh.attributes.position.array);
const N = Array.from(mesh.attributes.normal.array);
const I = Array.from(mesh.index.array);

// Per-face bounds, area-weighted normal and the vertices it uses.
const faces = mesh.brep_faces.map(({ first, last }) => {
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  const n = [0, 0, 0];
  let area = 0;
  for (let t = first; t <= last; t++) {
    const [a, b, c] = [I[3 * t], I[3 * t + 1], I[3 * t + 2]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k], P[3 * v + k]);
      mx[k] = Math.max(mx[k], P[3 * v + k]);
    }
    const e1 = [0, 1, 2].map(k => P[3 * b + k] - P[3 * a + k]);
    const e2 = [0, 1, 2].map(k => P[3 * c + k] - P[3 * a + k]);
    const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    area += Math.hypot(...cross) / 2;
    for (let k = 0; k < 3; k++) n[k] += cross[k] / 2;
  }
  return { first, last, mn, mx, area, n: n.map(x => x / (area || 1)) };
});

const owner = new Array(faces.length).fill('body');
for (const part of parts) {
  const [x, y] = part.c;
  let count = 0;
  faces.forEach((face, index) => {
    const dx = Math.max(Math.abs(face.mn[0] - x), Math.abs(face.mx[0] - x));
    const dy = Math.max(Math.abs(face.mn[1] - y), Math.abs(face.mx[1] - y));
    if (Math.hypot(dx, dy) <= part.R && face.mn[2] >= part.zlo && face.mx[2] > part.zhi && !(face.mx[2] > part.ztop)) {
      if (owner[index] !== 'body') throw new Error(`Face ${index} is in ${owner[index]} and ${part.name}`);
      owner[index] = part.name;
      count++;
    }
  });
  if (!count) throw new Error(`No faces for ${part.name}`);
}

// The screen glass: the big flat face at z = 0 in the middle.
const glass = faces.findIndex(f => f.area > 15000 && f.n[2] > 0.99 && Math.abs(f.mx[2]) < 0.01);
owner[glass] = 'glass';

// The gap around each trackpad: the walls and floor of its hole in the front plate (0.3 mm wide,
// 1 mm deep), a static part of its own so it can be darker than the body.
for (const side of ['L', 'R']) {
  const [x, y] = side === 'R' ? [105.75, 1.35] : [-105.75, 1.35];
  faces.forEach((face, index) => {
    const dx = Math.max(Math.abs(face.mn[0] - x), Math.abs(face.mx[0] - x));
    const dy = Math.max(Math.abs(face.mn[1] - y), Math.abs(face.mx[1] - y));
    if (owner[index] === 'body' && Math.hypot(dx, dy) <= 23.5 && face.mn[2] >= -1.05 && face.mx[2] <= 0.05) owner[index] = `padRim${side}`;
  });
}

// The CAD leaves a 0.3 mm gap around each trackpad; on the real Deck it reads as a dark line about
// twice as wide. Each pad is narrowed by PAD_INSET mm on every side (in x and y, about its
// centre), and the inner edge of the gap's floor, where the pad's walls stand, moves with it.
const PAD_INSET = 0.35;
for (const side of ['L', 'R']) {
  const pad = parts.find(p => p.name === `pad${side}`);
  const [cx, cy] = pad.c;
  const half = 16.25; // the pad is 32.5 mm square
  const k = (half - PAD_INSET) / half;
  const key = v => `${P[3 * v].toFixed(3)},${P[3 * v + 1].toFixed(3)},${P[3 * v + 2].toFixed(3)}`;
  const moved = new Set();
  const padVerts = new Set();
  faces.forEach(({ first, last }, index) => {
    if (owner[index] !== `pad${side}`) return;
    for (let t = first; t <= last; t++) for (let j = 0; j < 3; j++) padVerts.add(I[3 * t + j]);
  });
  const shared = new Set([...padVerts].map(key));
  const floorVerts = new Set();
  faces.forEach(({ first, last }, index) => {
    if (owner[index] !== `padRim${side}`) return;
    for (let t = first; t <= last; t++) for (let j = 0; j < 3; j++) {
      const v = I[3 * t + j];
      if (shared.has(key(v))) floorVerts.add(v);
    }
  });
  for (const v of [...padVerts, ...floorVerts]) {
    if (moved.has(v)) continue;
    moved.add(v);
    P[3 * v] = cx + (P[3 * v] - cx) * k;
    P[3 * v + 1] = cy + (P[3 * v + 1] - cy) * k;
  }
  console.log(`pad${side}: ${padVerts.size} vertices narrowed, ${floorVerts.size} floor vertices follow`);
}

// The camera stays in front (it turns at most ~35 degrees), so faces on the back half that look
// backwards are never seen, not even in the floor reflection.
const hidden = face => face.n[2] < -0.35 && face.mx[2] < -10;

// A least-squares sphere through a face: centre and radius.
function sphereFit(faceIndex) {
  const { first, last } = faces[faceIndex];
  const rows = [];
  for (let t = first; t <= last; t++) for (let j = 0; j < 3; j++) {
    const v = I[3 * t + j];
    const [x, y, z] = [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
    rows.push([2 * x, 2 * y, 2 * z, 1, x * x + y * y + z * z]);
  }
  // Normal equations for [cx, cy, cz, d].
  const A = Array.from({ length: 4 }, () => new Array(5).fill(0));
  for (const r of rows) for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) A[i][j] += r[i] * r[j];
    A[i][4] += r[i] * r[4];
  }
  for (let i = 0; i < 4; i++) {
    let pivot = i;
    for (let k = i + 1; k < 4; k++) if (Math.abs(A[k][i]) > Math.abs(A[pivot][i])) pivot = k;
    [A[i], A[pivot]] = [A[pivot], A[i]];
    for (let k = 0; k < 4; k++) if (k !== i) {
      const f = A[k][i] / A[i][i];
      for (let j = i; j < 5; j++) A[k][j] -= f * A[i][j];
    }
  }
  const c = [0, 1, 2].map(i => A[i][4] / A[i][i]);
  const d = A[3][4] / A[3][3];
  return { c, r: Math.sqrt(d + c[0] ** 2 + c[1] ** 2 + c[2] ** 2) };
}

// Each stick tilts around the centre of the dome its stem stands on: the base's topmost face.
// The dome has a hole where the stem meets it; a patch of the same sphere (a hair inside it, and
// a little wider than the hole, so it tucks under the dome) closes it, so the dome looks whole
// when the stem leans away. Its occlusion is the dome's average, since the stem that hides it at
// rest moves away whenever it shows.
const pivots = {};
const patchAo = new Map(); // first patch vertex -> dome face, for the occlusion below
for (const side of ['L', 'R']) {
  const base = owner.flatMap((name, index) => (name === `base${side}` ? [index] : []));
  const dome = base.reduce((best, f) => (faces[f].mx[2] > faces[best].mx[2] ? f : best));
  const { c, r } = sphereFit(dome);
  pivots[`stick${side}`] = c;
  let hole = Infinity;
  const { first, last } = faces[dome];
  for (let t = first; t <= last; t++) for (let j = 0; j < 3; j++) {
    const v = I[3 * t + j];
    hole = Math.min(hole, Math.hypot(P[3 * v] - c[0], P[3 * v + 1] - c[1]));
  }
  const rings = 8;
  const segments = 64;
  const radius = r - 0.03;
  const reach = Math.asin(Math.min(1, (hole + 0.6) / radius));
  const start = P.length / 3;
  P.push(c[0], c[1], c[2] + radius);
  N.push(0, 0, 1);
  for (let i = 1; i <= rings; i++) {
    const polar = (reach * i) / rings;
    for (let j = 0; j < segments; j++) {
      const a = (2 * Math.PI * j) / segments;
      const n = [Math.sin(polar) * Math.cos(a), Math.sin(polar) * Math.sin(a), Math.cos(polar)];
      P.push(c[0] + radius * n[0], c[1] + radius * n[1], c[2] + radius * n[2]);
      N.push(...n);
    }
  }
  const firstTriangle = I.length / 3;
  const at = (i, j) => start + 1 + (i - 1) * segments + (j % segments);
  for (let j = 0; j < segments; j++) I.push(start, at(1, j), at(1, j + 1));
  for (let i = 1; i < rings; i++) for (let j = 0; j < segments; j++) {
    I.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
  }
  const top = c[2] + radius;
  const rim = radius * Math.sin(reach);
  faces.push({
    first: firstTriangle,
    last: I.length / 3 - 1,
    mn: [c[0] - rim, c[1] - rim, c[2] + radius * Math.cos(reach)],
    mx: [c[0] + rim, c[1] + rim, top],
    area: Math.PI * rim * rim,
    n: [0, 0, 1],
  });
  owner.push(`base${side}`);
  patchAo.set(start, dome);
  console.log(`stick${side}: dome sphere r ${r.toFixed(2)} at ${c.map(x => x.toFixed(2))}, hole r ${hole.toFixed(2)}`);
}

// Ambient occlusion per vertex: the share of a cosine-weighted hemisphere that stays open within
// a few millimetres.
const bvhGeometry = new BufferGeometry();
bvhGeometry.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
bvhGeometry.setIndex(new BufferAttribute(new Uint32Array(I.slice(0, mesh.index.array.length)), 1));
const bvh = new MeshBVH(bvhGeometry);
const SAMPLES = 64;
const REACH = 7;
const hemisphere = [];
for (let i = 0; i < SAMPLES; i++) {
  // Fibonacci points on the disc, lifted to the hemisphere: cosine weighted.
  const r = Math.sqrt((i + 0.5) / SAMPLES);
  const a = i * 2.399963229728653;
  hemisphere.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]);
}
const occlusion = new Float32Array(P.length / 3);
{
  const ray = new Ray();
  const n = new Vector3();
  const t = new Vector3();
  const b = new Vector3();
  const started = Date.now();
  for (let v = 0; v < mesh.attributes.position.array.length / 3; v++) {
    n.set(N[3 * v], N[3 * v + 1], N[3 * v + 2]).normalize();
    t.set(Math.abs(n.x) > 0.9 ? 0 : 1, Math.abs(n.x) > 0.9 ? 1 : 0, 0).cross(n).normalize();
    b.crossVectors(n, t);
    let open = 0;
    for (const [x, y, z] of hemisphere) {
      ray.direction.set(0, 0, 0).addScaledVector(t, x).addScaledVector(b, y).addScaledVector(n, z);
      ray.origin.set(P[3 * v], P[3 * v + 1], P[3 * v + 2]).addScaledVector(n, 0.02);
      const hit = bvh.raycastFirst(ray, DoubleSide, 0, REACH);
      open += hit ? Math.min(1, hit.distance / REACH) ** 0.5 : 1;
    }
    occlusion[v] = open / SAMPLES;
  }
  console.log(`occlusion baked in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  const vertexCount = occlusion.length;
  for (const [start, dome] of patchAo) {
    const { first, last } = faces[dome];
    let sum = 0;
    for (let t = first; t <= last; t++) for (let j = 0; j < 3; j++) sum += occlusion[I[3 * t + j]];
    const mean = sum / (3 * (last - first + 1));
    const next = [...patchAo.keys()].filter(k => k > start).sort((a, b) => a - b)[0] ?? vertexCount;
    occlusion.fill(mean, start, next);
  }
}

// Gather each part's triangles, re-indexing its vertices.
const groups = new Map();
faces.forEach((face, index) => {
  if (hidden(face) && owner[index] === 'body') return;
  const name = rename[owner[index]] ?? owner[index];
  if (!groups.has(name)) groups.set(name, { faces: [] });
  groups.get(name).faces.push(index);
});

const chunks = [];
let offset = 0;
// Each value minus the one `stride` before it (mod 2^16), low bytes first, then high bytes.
const planes = (values, stride) => {
  const out = new Uint8Array(2 * values.length);
  for (let i = 0; i < values.length; i++) {
    const delta = (values[i] - (i >= stride ? values[i - stride] : 0)) & 0xffff;
    out[i] = delta & 0xff;
    out[values.length + i] = delta >> 8;
  }
  return out;
};
const push = typed => {
  const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
  const pad = (4 - (offset % 4)) % 4;
  if (pad) { chunks.push(new Uint8Array(pad)); offset += pad; }
  const at = offset;
  chunks.push(bytes);
  offset += bytes.byteLength;
  return at;
};

const manifest = { units: 'mm', quantization: 0.01, source: 'Valve Steam Deck CAD (steamdeck_step_20220202), CC BY-NC-SA 4.0', parts: {} };
let triangles = 0;
let vertices = 0;
for (const [name, { faces: list }] of groups) {
  // Pieces of at most 65536 vertices, so every index fits in 16 bits.
  const pieces = [];
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  let piece;
  const flush = () => {
    if (!piece?.idx.length) return;
    pieces.push({
      vertices: piece.remap.size,
      triangles: piece.idx.length / 3,
      position: push(planes(piece.pos, 3)),
      normal: push(planes(piece.nor, 3)),
      occlusion: push(Uint8Array.from(piece.ao)),
      index: push(planes(piece.idx, 1)),
    });
  };
  for (const f of list) {
    const { first, last } = faces[f];
    if (!piece || piece.remap.size + 3 * (last - first + 1) > 65536) {
      flush();
      piece = { remap: new Map(), pos: [], nor: [], ao: [], idx: [] };
    }
    for (let t = first; t <= last; t++) for (let j = 0; j < 3; j++) {
      const v = I[3 * t + j];
      if (!piece.remap.has(v)) {
        piece.remap.set(v, piece.remap.size);
        piece.ao.push(Math.round(occlusion[v] * 255));
        for (let k = 0; k < 3; k++) {
          piece.pos.push(Math.round(P[3 * v + k] / manifest.quantization));
          piece.nor.push(Math.round(N[3 * v + k] * 32767));
          mn[k] = Math.min(mn[k], P[3 * v + k]);
          mx[k] = Math.max(mx[k], P[3 * v + k]);
        }
      }
      piece.idx.push(piece.remap.get(v));
    }
  }
  flush();
  const entry = {
    vertices: pieces.reduce((sum, p) => sum + p.vertices, 0),
    triangles: pieces.reduce((sum, p) => sum + p.triangles, 0),
    pieces,
    min: mn.map(x => +x.toFixed(2)),
    max: mx.map(x => +x.toFixed(2)),
  };
  const spec = parts.find(p => (rename[p.name] ?? p.name) === name);
  if (spec?.kind) {
    entry.kind = spec.kind;
    entry.center = [...spec.c, +mx[2].toFixed(2)];
    // Buttons press along the normal of their top face (B sits on the curved edge).
    const top = list.reduce((best, f) => (faces[f].n[2] > 0.5 && faces[f].mx[2] >= faces[best].mx[2] - 0.05 && faces[f].area > faces[best].area ? f : best), list[0]);
    const n = faces[top].n;
    const len = Math.hypot(...n);
    entry.axis = n.map(x => +(x / len).toFixed(3));
    if (spec.kind === 'stick') entry.pivot = pivots[name].map(x => +x.toFixed(2));
  }
  manifest.parts[name] = entry;
  triangles += entry.triangles;
  vertices += entry.vertices;
}

const raw = Buffer.concat(chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
manifest.bytes = raw.byteLength;
await mkdir(out, { recursive: true });
const packed = gzipSync(raw, { level: 9 });
await writeFile(path.join(out, 'deck.bin'), packed);
await writeFile(path.join(out, 'deck.json'), `${JSON.stringify(manifest, null, 1)}\n`);
console.log(`${groups.size} parts, ${vertices} vertices, ${triangles} triangles, ${(raw.byteLength / 1e6).toFixed(2)} MB raw, ${(packed.byteLength / 1e6).toFixed(2)} MB gzip`);
for (const [name, entry] of Object.entries(manifest.parts)) console.log(name.padEnd(8), entry.triangles, entry.pivot ?? '');
