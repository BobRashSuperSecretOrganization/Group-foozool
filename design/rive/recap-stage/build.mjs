// Rebuild the slide artwork with: node design/rive/recap-stage/build.mjs
// Binary schema: https://github.com/rive-app/rive-runtime/tree/main/dev/defs
import { writeFileSync } from 'node:fs';

const bytes = [];
function uint(value) {
  while (value >= 128) {
    bytes.push((value % 128) + 128);
    value = Math.floor(value / 128);
  }
  bytes.push(value);
}
function float(value) {
  const block = Buffer.alloc(4);
  block.writeFloatLE(value);
  bytes.push(...block);
}
function color(value) {
  const block = Buffer.alloc(4);
  block.writeUInt32LE(value);
  bytes.push(...block);
}
function string(value) {
  const content = Buffer.from(value, 'utf8');
  uint(content.length);
  bytes.push(...content);
}

const types = {
  backboard: 23, artboard: 1, node: 2, shape: 3, path: 16, vertex: 5,
  fill: 20, solid: 18, timeline: 31, target: 25, channel: 26, keyframe: 30,
};
const properties = {
  name: [4, string], parent: [5, uint], width: [7, float], height: [8, float],
  x: [13, float], y: [14, float], rotation: [15, float],
  scaleX: [16, float], scaleY: [17, float], opacity: [18, float],
  vx: [24, float], vy: [25, float], closed: [32, uint], ink: [37, color],
  objectId: [51, uint], property: [53, uint], timelineName: [55, string],
  fps: [56, uint], duration: [57, uint], loop: [59, uint],
  frame: [67, uint], interpolation: [68, uint], value: [70, float],
};
function object(type, fields = {}) {
  uint(types[type]);
  for (const [field, value] of Object.entries(fields)) {
    const [key, write] = properties[field];
    uint(key);
    write(value);
  }
  uint(0);
}
let nextId = 0;
function component(type, fields) {
  object(type, fields);
  return nextId++;
}
function group(name, x, y, opacity, parent = 0) {
  return component('node', { parent, name, x, y, opacity });
}
function polygon(parent, name, points, alpha, tint) {
  const shape = component('shape', { parent, name });
  const path = component('path', { parent: shape, closed: 1 });
  for (const [vx, vy] of points) component('vertex', { parent: path, vx, vy });
  const paint = component('fill', { parent: shape });
  component('solid', { parent: paint, ink: alpha * 0x1000000 + tint });
}
function strip(parent, name, samples, edge, alpha, tint) {
  const upper = [], lower = [];
  for (let i = 0; i <= samples; i++) {
    upper.push(edge(i / samples, 1));
    lower.push(edge(i / samples, -1));
  }
  polygon(parent, name, upper.concat(lower.reverse()), alpha, tint);
}

bytes.push(...Buffer.from('RIVE'), 7, 0, 0, 0);
object('backboard');
component('artboard', { name: 'Recap stage', width: 512, height: 512 });
const tau = Math.PI * 2;
const rose = [0xffe6f4, 0xffb7e0, 0xf889ce, 0xe45b9f, 0xba3f7b];
const orchid = [0xffe8fa, 0xf6b9f4, 0xe798e4, 0xda79db, 0xab63c2];
const coral = [0xffe7de, 0xffb9c9, 0xff8eae, 0xec668b, 0xc8446d];

// Stacked, off-axis ellipses curl around two open seams like grooves on a
// record. The changing eccentricity gives the band a twist in projection.
const orbit = group('Record grooves', 256, 256, 1);
for (let lane = 0; lane < 13; lane++) {
  for (const [start, extent] of [[0.10, 3.92], [4.12, 1.99]]) {
    strip(orbit, 'Groove ' + lane, Math.ceil(extent * 14), (t, side) => {
      const a = start + extent * t + lane * 0.021;
      const r = 95 + lane * 9.5 + side * (lane % 4 === 0 ? 3.1 : 1.65);
      const x = r * Math.cos(a) + 15 * Math.cos(2 * a + lane / 9);
      const y = r * (0.50 + lane * 0.018) * Math.sin(a);
      return [x * 0.925 + y * 0.38, y * 0.925 - x * 0.38];
    }, lane % 4 === 0 ? 250 : 182, orchid[lane % orchid.length]);
  }
}

// A die-cut rosette with flared blades, alternating dense and open
// sectors. The hollow centre is available for album art or a numeral.
const pulse = group('Cut-paper rosette', 256, 256, 0);
for (let index = 0; index < 38; index++) {
  const base = (index / 38) * tau;
  const envelope = (Math.cos(base * 3 - 0.6) + 1) / 2;
  const inner = 82 + 32 * envelope;
  const outer = 183 + 54 * envelope;
  strip(pulse, 'Radial cut ' + index, 10, (t, side) => {
    const radius = inner + (outer - inner) * t;
    const spread = 0.016 + 0.028 * t;
    const angle = base + 0.21 * t * t + side * spread;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  }, index % 5 === 0 ? 170 : 244, rose[index % rose.length]);
}

// Each band follows the same folded S, offset along its normal. Wider centre
// lanes provide a second line weight that holds up at small phone sizes.
const sweep = group('Folded tape', 256, 256, 0);
for (let lane = 0; lane < 13; lane++) {
  strip(sweep, 'Tape stripe ' + lane, 84, (t, side) => {
    const a = t * tau;
    const x = -306 + t * 612;
    const y = 30 - 112 * Math.sin(a - 0.55) - 48 * t;
    const dy = -112 * tau * Math.cos(a - 0.55) - 48;
    const length = Math.hypot(612, dy);
    const offset = (lane - 6) * (4 + 8 * Math.sin(Math.PI * t) ** 2)
      + side * (lane % 4 === 0 ? 3 : 1.6);
    return [x - offset * dy / length, y + offset * 612 / length];
  }, lane % 4 === 0 ? 251 : 193, coral[lane % coral.length]);
}

const glints = group('Cue glints', 256, 256, 0);
for (let index = 0; index < 17; index++) {
  const angle = index * tau / 17;
  const radius = 158 + (index % 4) * 22;
  const x = radius * Math.cos(angle);
  const y = radius * Math.sin(angle);
  const size = 2 + (index % 3) * 3;
  polygon(glints, 'Signal glint ' + index, [
    [x, y - size * 2.5], [x + size * .5, y - size * .35],
    [x + size, y], [x + size * .5, y + size * .35],
    [x, y + size * 2.5], [x - size * .5, y + size * .35],
    [x - size, y], [x - size * .5, y - size * .35],
  ], 255, index % 3 === 0 ? 0xffc8ad : 0xffe3f7);
}

function arc(parent, name, radius, width, start, extent, tint, alpha = 255) {
  strip(parent, name, Math.ceil(extent * 12), (t, side) => {
    const angle = start + extent * t;
    const edge = radius + side * width / 2;
    return [edge * Math.cos(angle), edge * Math.sin(angle)];
  }, alpha, tint);
}
function box(parent, name, x, y, w, h, tint, alpha = 255) {
  polygon(parent, name, [[x,y], [x + w,y], [x + w,y + h], [x,y + h]], alpha, tint);
}

// The portrait sits at the intersection of two offset contact sheets.
const portrait = group('Contact sheets', 256, 256, 0);
const portraitFrames = [
  group('Back exposure', 0, 0, 1, portrait),
  group('Front exposure', 0, 0, 1, portrait),
];
for (const [index, sheet] of portraitFrames.entries()) {
  const paper = index === 0 ? 0x976ac9 : 0xe7bdff;
  for (const [y, direction] of [[-144, 1], [144, -1]]) {
    for (let x = -115; x <= 105; x += 22) {
      box(sheet, 'Sprocket hole', x, y + 6 * direction, 10, 5 * direction, 0x251936);
    }
    box(sheet, 'Film rail', -128, y, 256, 18 * direction, paper, 210);
  }
  for (let y = -108; y <= 108; y += 12) {
    box(sheet, 'Contact print grain', -109, y, 218, 1, paper, 40);
  }
  box(sheet, 'Left edge', -128, -132, 2, 264, paper, 224);
  box(sheet, 'Right edge', 126, -132, 2, 264, paper, 224);
}
for (const y of [-170, 170]) {
  for (const x of [-170, 170]) {
    const dx = x < 0 ? 1 : -1;
    const dy = y < 0 ? 1 : -1;
    box(portrait, 'Registration corner', x, y, 25 * dx, 2 * dy, 0xcda6eb);
    box(portrait, 'Registration corner', x, y, 2 * dx, 25 * dy, 0xcda6eb);
  }
}

// The album jacket stays legible while the pressing spins behind it.
const pressing = group('Record pressing', 256, 256, 0);
const vinyl = group('Vinyl', 44, -15, 1, pressing);
for (const [start, extent] of [[-.43, .56], [2.41, .47]]) {
  for (let r = 78; r <= 157; r += 7) arc(vinyl, 'Light across groove', r, 2.3, start + r * .003, extent, r % 2 ? 0xffc6ae : 0xff9fbb, 200);
}
for (let r = 66; r <= 163; r += 7) arc(vinyl, 'Cut groove', r, r === 157 ? 2 : 1, 0, tau, 0xc587a1, r > 154 ? 210 : 92);
arc(vinyl, 'Center label', 46, 22, 0, tau, 0xc95e83);
arc(vinyl, 'Spindle', 7, 3, 0, tau, 0xffd5df);
polygon(vinyl, 'Disc', Array.from({ length: 96 }, (_, i) =>
  [164 * Math.cos(tau * i / 96), 164 * Math.sin(tau * i / 96)]), 255, 0x271920);

// Two signals meet in the centre and lock to the same rhythm.
const signal = group('Paired signals', 256, 256, 0);
const channels = [group('Left signal', 0, 0, 1, signal), group('Right signal', 0, 0, 1, signal)];
for (const [index, channel] of channels.entries()) {
  const tint = index ? 0xa2e5d7 : 0xe6b5ff;
  for (let band = 0; band < 7; band++) {
    strip(channel, 'Oscilloscope trace', 60, (t, side) => {
      const envelope = Math.sin(Math.PI * t);
      return [
        -200 + 400 * t,
        Math.sin(t * tau * 2.25 + index * .85) * envelope * (36 + band * 11)
          + (band - 3) * 13 + side * (band === 3 ? 2 : .8),
      ];
    }, band === 3 ? 255 : 142, tint);
  }
}

const archive = group('Sleeve stack', 256, 256, 0);
// The Rive draw order puts earlier shapes on top.
const sleeves = [0xf6bda8, 0xd683b0, 0x815eab].map((paper, i) => {
  const sleeve = group('Printed sleeve ' + (3 - i), 0, 0, 1, archive);
  for (let r = 22; r <= 91; r += 9) arc(sleeve, 'Printed ring', r, r === 58 ? 3 : 1.4, i * .8, 5.4, paper, 235);
  box(sleeve, 'Catalog strip', -92, 83, 64, 7, paper);
  for (let x = 70; x < 94; x += 6) box(sleeve, 'Catalog mark', x, 76, 2, 14, paper);
  box(sleeve, 'Printed panel', -103, -103, 206, 206, 0x291e32);
  box(sleeve, 'Card stock', -116, -116, 232, 232, paper);
  return sleeve;
}).reverse();

const groups = [orbit, pulse, sweep, glints, portrait, pressing, signal, archive];
function timeline(name, active, duration, loop = 1) {
  object('timeline', { timelineName: name, fps: 60, duration, loop });
  for (const id of groups) {
    // All variants establish their own visibility, even when switching from
    // a different timeline on an already-instantiated artboard.
    track(id, 'opacity', [[0, id === active ? 1 : 0]]);
  }
}
function track(id, field, keys) {
  object('target', { objectId: id });
  object('channel', { property: properties[field][0] });
  for (const [frame, value] of keys) {
    object('keyframe', { frame, interpolation: 1, value });
  }
}
function waveTrack(id, field, duration, value) {
  const intervals = 24;
  const keys = Array.from({ length: intervals + 1 }, (_, i) =>
    [Math.round(i * duration / intervals), value(i / intervals * tau)]);
  track(id, field, keys);
}
timeline('Orbit', orbit, 480);
track(orbit, 'scaleX', [[0, 1]]);
waveTrack(orbit, 'rotation', 480, a => 0.18 * Math.sin(a));
waveTrack(orbit, 'scaleY', 480, a => 1.05 - 0.10 * Math.cos(a));

timeline('Pulse', pulse, 540);
track(pulse, 'rotation', [[0, 0], [540, tau]]);
for (const field of ['scaleX', 'scaleY']) {
  waveTrack(pulse, field, 540, a => 0.98 + 0.08 * Math.cos(3 * a));
}

timeline('Sweep', sweep, 360);
track(sweep, 'scaleX', [[0, 1]]);
waveTrack(sweep, 'x', 360, a => 256 + 34 * Math.sin(a));
waveTrack(sweep, 'rotation', 360, a => -0.22 + 0.12 * Math.cos(a));
waveTrack(sweep, 'scaleY', 360, a => 1 + 0.12 * Math.sin(a));

// Each cue has a distinct entrance followed by a slower, readable hold.
// The timed story player advances separately and can be paused mid-cue.
function cue(name, motif, tracks) {
  timeline(name, motif, 360, 0);
  for (const [field, keys] of Object.entries(tracks)) track(motif, field, keys);
  track(glints, 'opacity', [[0, 0], [24, 0], [50, .92], [84, .24], [127, .64], [240, .24], [360, .12]]);
  track(glints, 'rotation', [[0, -.62], [84, .08], [360, .44]]);
  track(glints, 'scaleX', [[0, .35], [55, 1.1], [115, .94], [360, 1.03]]);
  track(glints, 'scaleY', [[0, .35], [55, 1.1], [115, .94], [360, 1.03]]);
}

cue('Orbit Cue', orbit, {
  rotation: [[0, -1.6], [18, -.95], [42, -.14], [75, .12], [360, .42]],
  scaleX: [[0, .29], [18, .64], [42, 1.03], [75, .94], [360, 1.04]],
  scaleY: [[0, .08], [18, .29], [42, 1.11], [75, .89], [360, .98]],
});
cue('Pulse Cue', pulse, {
  rotation: [[0, -1.35], [22, -.43], [52, .12], [100, .29], [360, 1.32]],
  scaleX: [[0, .15], [25, .48], [47, 1.16], [68, .87], [98, 1], [360, 1.09]],
  scaleY: [[0, .15], [25, .48], [47, 1.16], [68, .87], [98, 1], [360, 1.09]],
});
cue('Sweep Cue', sweep, {
  x: [[0, -225], [24, 56], [49, 293], [90, 256], [360, 277]],
  rotation: [[0, -.93], [32, -.53], [58, -.12], [360, -.33]],
  scaleX: [[0, 1.35], [65, 1], [360, 1.09]],
  scaleY: [[0, .12], [28, .31], [60, 1.14], [110, .91], [360, 1.04]],
});

// Hold timelines share the same composition as the end of their cue.
for (const isCue of [false, true]) {
  const label = isCue ? ' Cue' : '';
  timeline('Portrait' + label, portrait, 360, 0);
  for (const [i, sheet] of portraitFrames.entries()) {
    const side = i === 0 ? -1 : 1;
    track(sheet, 'x', isCue ? [[0, 190 * side], [52, 48 * side], [92, 35 * side]] : [[0, 35 * side]]);
    track(sheet, 'rotation', isCue ? [[0, .63 * side], [62, .31 * side], [100, .19 * side]] : [[0, .19 * side]]);
  }
  waveTrack(portrait, 'scaleY', 360, angle => 1 + .035 * Math.sin(angle));

  timeline('Pressing' + label, pressing, 420, isCue ? 0 : 1);
  track(vinyl, 'rotation', [[0, 0], [420, tau]]);
  track(pressing, 'scaleX', isCue ? [[0, .41], [40, 1.08], [85, 1]] : [[0, 1]]);
  track(pressing, 'scaleY', isCue ? [[0, .41], [40, 1.08], [85, 1]] : [[0, 1]]);
  track(pressing, 'x', isCue ? [[0, 292], [85, 256]] : [[0, 256]]);

  timeline('Signal' + label, signal, 360, 0);
  for (const [i, channel] of channels.entries()) {
    const sign = i === 0 ? -1 : 1;
    track(channel, 'y', isCue ? [[0, sign * 118], [88, 0], [180, sign * 10], [360, 0]] : [[0, sign * 10], [180, 0], [360, sign * 10]]);
    track(channel, 'rotation', isCue ? [[0, sign * .58], [120, -sign * .26]] : [[0, -sign * .26], [180, -sign * .42], [360, -sign * .26]]);
  }
}

timeline('Archive', archive, 240, 0);
for (const [i, sleeve] of sleeves.entries()) {
  const start = 10 * i;
  const end = 57 + 12 * i;
  const x = (i - 1) * 70;
  track(sleeve, 'opacity', [[0, 0], [start + 1, 0], [end - 20, 1]]);
  track(sleeve, 'x', [[0, 198], [start + 1, 198], [end, x - 9], [end + 22, x]]);
  track(sleeve, 'y', [[0, 122], [start + 1, 122], [end, 18 * (i - 1)]]);
  track(sleeve, 'rotation', [[0, .46], [start + 1, .46], [end, -.25 + i * .19]]);
}

const output = new URL('../../../web/public/rive/recap-stage.riv', import.meta.url);
writeFileSync(output, Buffer.from(bytes));
