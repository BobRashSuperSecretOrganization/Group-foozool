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
function group(name, x, y, opacity) {
  return component('node', { parent: 0, name, x, y, opacity });
}
function polygon(parent, name, points, alpha = 255) {
  const shape = component('shape', { parent, name });
  const path = component('path', { parent: shape, closed: 1 });
  for (const [vx, vy] of points) component('vertex', { parent: path, vx, vy });
  const paint = component('fill', { parent: shape });
  component('solid', { parent: paint, ink: alpha * 0x1000000 + 0xffffff });
}
function strip(parent, name, samples, edge, alpha) {
  const upper = [], lower = [];
  for (let i = 0; i <= samples; i++) {
    upper.push(edge(i / samples, 1));
    lower.push(edge(i / samples, -1));
  }
  polygon(parent, name, upper.concat(lower.reverse()), alpha);
}

bytes.push(...Buffer.from('RIVE'), 7, 0, 0, 0);
object('backboard');
component('artboard', { name: 'Recap stage', width: 512, height: 512 });
const tau = Math.PI * 2;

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
    }, lane % 4 === 0 ? 250 : 182);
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
  }, index % 5 === 0 ? 170 : 244);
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
  }, lane % 4 === 0 ? 251 : 193);
}

const groups = [orbit, pulse, sweep];
function timeline(name, active, duration) {
  object('timeline', { timelineName: name, fps: 60, duration, loop: 1 });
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
waveTrack(orbit, 'rotation', 480, a => 0.18 * Math.sin(a));
waveTrack(orbit, 'scaleY', 480, a => 1.05 - 0.10 * Math.cos(a));

timeline('Pulse', pulse, 540);
track(pulse, 'rotation', [[0, 0], [540, tau]]);
for (const field of ['scaleX', 'scaleY']) {
  waveTrack(pulse, field, 540, a => 0.98 + 0.08 * Math.cos(3 * a));
}

timeline('Sweep', sweep, 360);
waveTrack(sweep, 'x', 360, a => 256 + 34 * Math.sin(a));
waveTrack(sweep, 'rotation', 360, a => -0.22 + 0.12 * Math.cos(a));
waveTrack(sweep, 'scaleY', 360, a => 1 + 0.12 * Math.sin(a));

const output = new URL('../../../web/public/rive/recap-stage.riv', import.meta.url);
writeFileSync(output, Buffer.from(bytes));
