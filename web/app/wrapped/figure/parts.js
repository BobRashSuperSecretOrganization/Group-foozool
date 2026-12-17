import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const paint = new Map();
const sphere = new T.SphereGeometry(1, 24, 16);
const box = new RoundedBoxGeometry(1, 1, 1, 3, 0.24);
const puck = new T.CylinderGeometry(1, 1, 1, 36);
const loop = new T.TorusGeometry(1, 0.105, 8, 36);
function pigment(color) {
  if (paint.has(color)) return paint.get(color);
  const mat = new T.MeshToonMaterial({ color });
  paint.set(color, mat);
  return mat;
}
// Motifs are painted once onto small repeatable maps.
function fabric([base, ink, kind]) {
  if (paint.has(kind)) return paint.get(kind);
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = g.strokeStyle = ink;
  g.lineWidth = 9;
  const shape = (d) => g.fill(new Path2D(d));
  if (kind === "dots" || kind === "sun") {
    g.beginPath();
    g.arc(32, 32, 16, 0, 7);
    g.fill();
  } else if (kind === "teeth") shape("M0 0 L32 45 64 0V19L32 64 0 19Z");
  else if (kind === "sparkles" || kind === "swing")
    shape("M32 1Q36 28 62 32Q36 36 32 63Q28 36 2 32Q28 28 32 1");
  else if (kind === "flowers" || kind === "petals" || kind === "leaves") {
    g.translate(32, 32);
    for (let i = 0; i < 5; i++) {
      g.rotate(1.25663);
      g.beginPath();
      g.ellipse(0, 16, 8, 13, 0, 0, 7);
      g.fill();
    }
  } else if (kind === "pixels" || kind === "grid") {
    g.fillRect(0, 0, 32, 32);
    g.fillRect(32, 32, 32, 32);
  } else if (kind === "tile")
    shape("M32 0L45 18 64 32 45 46 32 64 19 46 0 32 19 18Z");
  else if (kind === "waves") g.stroke(new Path2D("M0 32Q16 10 32 32T64 32"));
  else if (kind === "keys" || kind === "film")
    shape("M5 0H19V36H5ZM34 27H55V64H34Z");
  else g.stroke(new Path2D("M-8 8L8 -8M-8 72L72 -8M56 72L72 56"));
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(6, 5);
  const mat = new T.MeshToonMaterial({ map });
  paint.set(kind, mat);
  return mat;
}
export function group(parent, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function part(parent, geometry, color, x, y, z, w, h, d) {
  const o = new T.Mesh(
    geometry,
    typeof color === "string" ? pigment(color) : color,
  );
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  parent.add(o);
  return o;
}
const oval = (p, c, x, y, z, w, h, d) => part(p, sphere, c, x, y, z, w, h, d);
export const block = (p, c, x, y, z, w, h, d) =>
  part(p, box, c, x, y, z, w, h, d);
function ring(p, c, x, y, z, r) {
  return part(p, loop, c, x, y, z, r, r, r);
}
function disc(p, c, x, y, z, r, h) {
  return part(p, puck, c, x, y, z, r, h, r);
}
function strand(p, c, x, y, z, rx, ry, rz, a = 0) {
  const s = oval(p, c, x, y, z, rx, ry, rz);
  s.rotation.z = a;
  return s;
}
export { oval, strand, disc, ring, fabric, part };
