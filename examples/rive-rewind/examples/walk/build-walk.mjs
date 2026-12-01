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
  path: 16, vertex: 5, fill: 20, stroke: 24, solid: 18, timeline: 31, target: 25, channel: 26, keyframe: 30
};
const fields = {
  name: [4, string], parent: [5, uint], width: [7, float], height: [8, float],
  x: [13, float], y: [14, float], rotation: [15, float],
  pathWidth: [20, float], pathHeight: [21, float], ink: [37, color],
  closed: [32, uint], vx: [24, float], vy: [25, float], opacity: [18, float],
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
component('artboard', { name: 'Downbeat', width: 400, height: 264 });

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

const ink = '141319', paper = 'FFFDF8';
const body = joint('Hips', 0, 195, 144);
const chest = joint('Chest', body, 0, -2);
const head = joint('Head pivot', chest, 1, -39);

function polygon(parent, name, points, fill) {
  const shapeId = component('shape', { parent, name });
  const path = component('path', { parent: shapeId, closed: 1 });
  for (const [vx, vy] of points) component('vertex', { parent: path, vx, vy });
  const paint = component('fill', { parent: shapeId });
  component('solid', { parent: paint, ink: 'FF' + fill });
}
function line(parent, name, x1, y1, x2, y2, width, color = ink) {
  const dx = x2 - x1, dy = y2 - y1;
  box(parent, name, (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(dx, dy), width, color, Math.atan2(dy, dx));
  oval(parent, 'Round cap', x1, y1, width, width, color);
  oval(parent, 'Round cap', x2, y2, width, width, color);
}
function arm(side, x) {
  const shoulder = joint(side + ' shoulder', chest, x, -29);
  const elbow = joint(side + ' elbow', shoulder, 0, 20);
  line(elbow, 'Forearm', 0, 0, 0, 20, 4.5);
  line(shoulder, 'Upper arm', 0, 0, 0, 20, 4.5);
  return { shoulder, elbow };
}
const legLength = 39;
function leg(side, x) {
  const hip = joint(side + ' hip', body, x, 0);
  const knee = joint(side + ' knee', hip, 0, legLength);
  const ankle = joint(side + ' ankle', knee, 0, legLength);
  line(ankle, 'Foot', -2, 0, 12, 0, 6);
  line(knee, 'Shin', 0, 0, 0, legLength, 5);
  line(hip, 'Thigh', 0, 0, 0, legLength, 5);
  return { hip, knee, ankle, x };
}

// The two dots and the mouth stay deadpan even in the deepest recoil.
oval(head, 'Eye', 9, -27, 4, 5, ink);
oval(head, 'Eye', 21, -27, 4, 5, ink);
line(head, 'Mouth', 13, -17, 21, -17, 2.4);
polygon(head, 'Fringe', [[-23,-36],[-13,-46],[6,-48],[14,-43],[3,-35],[3,-40],[-8,-34],[-9,-39]], ink);
oval(head, 'Face', 0, -24, 55, 51, paper);
oval(head, 'Head outline', 0, -24, 62, 58, ink);
const hair = joint('Ponytail', head, -24, -36);
polygon(hair, 'Ponytail', [[2,-1],[-7,-7],[-14,-5],[-19,7],[-27,12],[-18,14],[-22,19],[-10,16],[-4,10]], ink);

const nearArm = arm('Near', -3);
polygon(chest, 'Shift', [[-8,-34],[6,-34],[15,1],[-16,1]], paper);
polygon(chest, 'Shift outline', [[-11,-38],[9,-38],[20,5],[-21,5]], ink);
const nearLeg = leg('Near', 3);
const farLeg = leg('Far', -3);
const farArm = arm('Far', 4);

const floorY = 218;
const impact = joint('Contact marks', 0, 219, floorY);
line(impact, 'Left contact tick', -16, -3, -23, -10, 3);
line(impact, 'Right contact tick', 16, -3, 24, -11, 3);
line(impact, 'Floor accent', -11, 1, 13, 1, 3);

const floor = joint('Scrolling floor', 0, 0, 0);
for (let x = -120; x < 640; x += 60) {
  polygon(floor, 'Dance floor tile', [[x,219],[x+30,219],[x+19,231],[x-11,231]], ink);
  polygon(floor, 'Dance floor tile', [[x+19,231],[x+49,231],[x+32,250],[x+2,250]], ink);
}
box(0, 'Floor top', 200, floorY, 560, 3, ink);
box(0, 'Floor base', 200, 235, 560, 32, paper);
box(0, 'Stage edge', 200, 252, 560, 4, ink);

const fps = 60;
object('timeline', { timelineName: 'Walk', fps, duration: fps, loop: 1 });
function animate(id, property, at) {
  object('target', { objectId: id });
  object('channel', { property: fields[property][0] });
  for (let frame = 0; frame <= fps; frame++) {
    object('keyframe', { frame, interpolation: 1, value: at(frame) });
  }
}
function sample(keys, frame) {
  for (let i = 1; i < keys.length; i++) {
    const [end, b] = keys[i];
    if (frame > end) continue;
    const [start, a] = keys[i - 1];
    return a + (b - a) * (frame - start) / (end - start);
  }
  return keys.at(-1)[1];
}
// At 120 BPM the kick lands every 30 frames. Draw the contact, catch the
// weight two frames later, hold it, then unwind into the next anticipation.
const hipPose = [[0,145],[2,156],[6,156],[10,148],[15,143],[22,143],[26,142],[28,143],[30,145]];
const lean = [[0,0.07],[2,0.19],[6,0.19],[13,-0.05],[21,-0.05],[27,-0.10],[30,0.07]];
const headDrag = [[0,-0.09],[2,-0.14],[5,0.06],[8,0.06],[15,0],[24,0],[29,-0.11],[30,-0.09]];
const hairDrag = [[0,0.04],[3,0.48],[6,0.48],[12,-0.21],[19,0.04],[27,0.04],[30,0.04]];
const travel = [[0,0],[2,3],[6,3],[15,26],[24,49],[28,57],[30,60]];
const heelLift = [[0,0],[4,0],[9,15],[15,31],[20,32],[25,32],[27,30],[28,24],[29,14],[30,0]];
const swingX = [[0,-30],[5,-34],[10,-30],[16,-6],[21,20],[25,26],[27,27],[30,30]];

animate(body, 'y', f => sample(hipPose, f % 30));
animate(chest, 'rotation', f => sample(lean, f % 30));
animate(head, 'rotation', f => sample(headDrag, f % 30));
animate(hair, 'rotation', f => sample(hairDrag, f % 30));
animate(floor, 'x', f => -60 * Math.floor(f / 30) - sample(travel, f % 30));
animate(impact, 'x', f => 225 - sample(travel, f % 30));
animate(impact, 'opacity', f => f % 30 < 4 ? 1 : 0);

function legPose(frame, offset, hipX) {
  const phase = (frame + offset) % 60;
  const f = phase % 30;
  const planted = phase < 30;
  const x = planted ? 30 - sample(travel, f) : sample(swingX, f);
  const y = floorY - 3 - (planted ? 0 : sample(heelLift, f));
  const dx = x - hipX, dy = y - sample(hipPose, f);
  const knee = 2 * Math.acos(Math.min(1, Math.hypot(dx, dy) / (2 * legLength)));
  const hip = -Math.atan2(dx, dy) - knee / 2;
  const toeAngle = planted ? 0 : sample([[0,0],[9,0.55],[17,0.65],[25,-0.16],[30,0]], f);
  return { hip, knee, ankle: toeAngle - hip - knee };
}
for (const [limb, offset] of [[nearLeg, 0], [farLeg, 30]]) {
  for (const part of ['hip','knee','ankle']) {
    animate(limb[part], 'rotation', frame => legPose(frame, offset, limb.x)[part]);
  }
}
const armSwing = [[0,0.48],[3,0.63],[7,0.63],[17,-0.12],[24,-0.43],[30,-0.48]];
for (const [limb, sign] of [[nearArm, 1],[farArm,-1]]) {
  const swing = frame => (frame % 60 < 30 ? 1 : -1) * sign * sample(armSwing, frame % 30);
  animate(limb.shoulder, 'rotation', swing);
  animate(limb.elbow, 'rotation', frame => -0.5 + 0.26 * swing(frame));
}
writeFileSync(new URL('../../public/art/walk.riv', import.meta.url), Buffer.from(bytes));
