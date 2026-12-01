// A small writer for this illustration. Type and property IDs come from
// https://github.com/rive-app/rive-runtime/tree/main/dev/defs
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
  block.writeUInt32LE(parseInt(value, 16));
  bytes.push(...block);
}
function string(value) {
  const encoded = Buffer.from(value, 'utf8');
  uint(encoded.length);
  bytes.push(...encoded);
}
const types = {
  backboard: 23, artboard: 1, node: 2, shape: 3, ellipse: 4, rectangle: 7,
  fill: 20, stroke: 24, solid: 18, timeline: 31, target: 25, channel: 26, keyframe: 30
};
const fields = {
  name: [4, string], parent: [5, uint], width: [7, float], height: [8, float],
  x: [13, float], y: [14, float], rotation: [15, float],
  pathWidth: [20, float], pathHeight: [21, float], ink: [37, color],
  thickness: [47, float], objectId: [51, uint], property: [53, uint],
  timelineName: [55, string], fps: [56, uint], duration: [57, uint], loop: [59, uint],
  frame: [67, uint], interpolation: [68, uint], value: [70, float]
};
function object(type, properties = {}) {
  uint(types[type]);
  for (const [name, value] of Object.entries(properties)) {
    const [key, write] = fields[name];
    uint(key);
    write(value);
  }
  uint(0);
}

bytes.push(...Buffer.from('RIVE'), 7, 0, 0, 0); // Version 7.0, local ID, empty extension table.
object('backboard');
let componentCount = 0;
function component(type, properties) {
  object(type, properties);
  return componentCount++;
}
component('artboard', { name: 'Evening walk', width: 400, height: 264 });

function joint(name, parent, x, y) {
  return component('node', { parent, name, x, y });
}
function shape(parent, name, geometry, x, y, width, height, ink, rotation = 0) {
  const shapeId = component('shape', { parent, name, x, y, rotation });
  component(geometry, { parent: shapeId, pathWidth: width, pathHeight: height });
  const paint = component('fill', { parent: shapeId });
  component('solid', { parent: paint, ink: 'FF' + ink });
}
function oval(parent, name, x, y, width, height, ink, rotation = 0) {
  shape(parent, name, 'ellipse', x, y, width, height, ink, rotation);
}
function box(parent, name, x, y, width, height, ink, rotation = 0) {
  shape(parent, name, 'rectangle', x, y, width, height, ink, rotation);
}

const ink = '2A233A', jacket = 'FF754D', skin = 'AF674C', mint = 'DDF68A';
const body = joint('Walker', 0, 195, 146);
// Frontmost shapes come first. The knees, ankles and elbows inherit the
// rotation of the joint above them.
function arm(side, x, sleeve, hand) {
  const shoulder = joint(side + ' shoulder', body, x, -38);
  const elbow = joint(side + ' elbow', shoulder, 0, 23);
  oval(elbow, 'Hand', 3, 21, 12, 14, hand);
  oval(elbow, 'Cuff', 1, 16, 13, 9, ink);
  oval(elbow, 'Sleeve', 0, 10, 15, 25, sleeve);
  oval(shoulder, 'Upper sleeve', 0, 12, 19, 34, sleeve);
  return { shoulder, elbow };
}
function leg(side, x, denim, shoeColor) {
  const hip = joint(side + ' hip', body, x, 0);
  const knee = joint(side + ' knee', hip, 0, 34);
  const ankle = joint(side + ' ankle', knee, 0, 34);
  oval(ankle, 'Sole', 5, 3, 27, 8, ink);
  oval(ankle, 'Trainer', 5, 0, 26, 10, shoeColor);
  box(ankle, 'Sock', 0, -6, 10, 9, 'FAEBCA');
  oval(knee, 'Trouser leg', 0, 13, 15, 41, denim);
  oval(hip, 'Trouser leg', 0, 15, 21, 47, denim);
  return { hip, knee, ankle, x };
}
const nearArm = arm('Near', -3, jacket, skin);
oval(body, 'Eye', 15, -64, 3, 3, ink);
oval(body, 'Nose', 19, -60, 9, 6, skin);
oval(body, 'Ear pad', -5, -63, 13, 16, mint, -0.15);
oval(body, 'Headphone cup', -6, -63, 17, 20, ink, -0.15);
oval(body, 'Fringe', 3, -77, 34, 15, ink, -0.14);
oval(body, 'Face', 6, -63, 30, 34, skin);
oval(body, 'Hair', -2, -69, 39, 38, ink);
oval(body, 'Hair tie', -17, -77, 13, 13, jacket);
oval(body, 'Hair bun', -24, -80, 22, 23, ink);
box(body, 'Neck', 4, -46, 13, 17, skin);
oval(body, 'Jacket hem', 0, -2, 33, 13, ink);
oval(body, 'Bomber jacket', 0, -23, 40, 55, jacket, -0.10);
const nearLeg = leg('Near', 1, '363758', 'FF8658');
const farLeg = leg('Far', 0, '5B5270', 'DDC7AB');
const farArm = arm('Far', 4, 'C64F3D', '945541');

oval(0, 'Ground shadow', 196, 216, 76, 8, 'A791A0');
const street = joint('Passing pavement', 0, 0, 0);
for (let x = -76; x <= 532; x += 76) {
  box(street, 'Paving joint', x, 230, 2, 40, 'AF9BAB', 0.60);
  box(street, 'Curb joint', x - 12, 252, 2, 12, '8D7E93');
}
box(0, 'Curb edge', 200, 245, 550, 3, ink);
box(0, 'Curb', 200, 259, 550, 27, 'C5B2BB');
box(0, 'Walkway', 200, 228, 550, 35, 'F4DECE');
box(0, 'Rail top', 200, 165, 550, 3, '706580');
for (const x of [27, 99, 171, 243, 315, 387]) box(0, 'Railing', x, 187, 3, 45, '706580');
box(0, 'Horizon', 200, 207, 550, 10, '827895');
for (const [x, w, h] of [[17,42,44],[48,18,62],[78,46,34],[125,39,51],[157,18,30],[239,40,44],[277,25,72],[310,42,54],[351,27,34],[385,39,64]]) {
  box(0, 'Distant building', x, 207 - h / 2, w, h, '9889A7');
}
oval(0, 'Evening sun', 302, 70, 67, 67, 'FFE9BC');

// One 60-frame loop, with opposite heels contacting at frames 0 and 30.
const fps = 60;
object('timeline', { timelineName: 'Walk', fps, duration: fps, loop: 1 });
function animate(id, property, at) {
  object('target', { objectId: id });
  object('channel', { property: fields[property][0] });
  for (let frame = 0; frame <= fps; frame += 2) {
    object('keyframe', { frame, interpolation: 1, value: at(frame / fps) });
  }
}
const tau = Math.PI * 2;
const hipY = t => 146 - 2 * Math.sin(tau * t) ** 2;
animate(body, 'y', hipY);
animate(street, 'x', t => -76 * t);

function angles(t, offset, hipX) {
  const phase = (t + offset) % 1;
  const stance = phase < 0.5;
  const u = stance ? phase * 2 : (phase - 0.5) * 2;
  const footX = stance ? 19 - 38 * u : -19 + 38 * u * u * (3 - 2 * u);
  const lift = stance ? 0 : 17 * Math.sin(Math.PI * u) ** 2;
  const dx = footX - hipX, dy = 208 - lift - hipY(t);
  const knee = 2 * Math.acos(Math.min(1, Math.hypot(dx, dy) / 68));
  const hip = -Math.atan2(dx, dy) - knee / 2;
  return { hip, knee, ankle: -hip - knee };
}
for (const [limb, offset] of [[nearLeg, 0], [farLeg, 0.5]]) {
  for (const part of ['hip', 'knee', 'ankle']) {
    animate(limb[part], 'rotation', t => angles(t, offset, limb.x)[part]);
  }
}
for (const [limb, sign] of [[nearArm, 1], [farArm, -1]]) {
  animate(limb.shoulder, 'rotation', t => sign * 0.46 * Math.cos(tau * t));
  animate(limb.elbow, 'rotation', t => -0.62 + sign * 0.12 * Math.cos(tau * t));
}
writeFileSync(new URL('../../public/art/walk.riv', import.meta.url), Buffer.from(bytes));
