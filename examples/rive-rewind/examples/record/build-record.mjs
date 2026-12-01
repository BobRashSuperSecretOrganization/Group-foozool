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
component('artboard', { name: 'Rewind', width: 320, height: 320 });
const disc = component('node', { parent: 0, name: 'Record', x: 160, y: 160 });

function mark(name, geometry, width, height, ink, { x = 0, y = 0, rotation = 0, stroke = 0 } = {}) {
  const shape = component('shape', { parent: disc, name, x, y, rotation });
  component(geometry, { parent: shape, pathWidth: width, pathHeight: height });
  const paint = stroke ? component('stroke', { parent: shape, thickness: stroke })
                       : component('fill', { parent: shape });
  component('solid', { parent: paint, ink });
}

// Runtime drawables are stored front to back.
mark('Spindle', 'ellipse', 10, 10, 'FF1A1920');
mark('Label highlight', 'ellipse', 14, 14, 'FFFFF6DF', { x: 10, y: -28 });
for (let i = 0; i < 3; i++) {
  mark('Label stripe ' + i, 'rectangle', 17 - i * 3, 3, 'FF242128', { x: -18, y: 17 + 5 * i });
}
mark('Orange label', 'ellipse', 86, 86, 'FFFF8058');
mark('Label rim', 'ellipse', 94, 94, 'FFFFE3B7');
for (const size of [118, 148, 181, 207, 240, 260]) {
  mark('Pressed groove ' + size, 'ellipse', size, size, 'FF595566', { stroke: 1.6 });
}
mark('Vinyl', 'ellipse', 278, 278, 'FF26232D');
mark('Record edge', 'ellipse', 284, 284, 'FF15141A');

object('timeline', { timelineName: 'Turn', fps: 60, duration: 180, loop: 1 });
object('target', { objectId: disc });
object('channel', { property: fields.rotation[0] });
object('keyframe', { frame: 0, interpolation: 1, value: 0 });
object('keyframe', { frame: 180, value: Math.PI * 2 });

writeFileSync(new URL('../../public/art/record.riv', import.meta.url), Buffer.from(bytes));
