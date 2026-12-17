import { musicLook, hairstyles } from "./music.js";
import { equipment, sleeve } from "./gear.js";
import * as T from "three";
import { traits, hairInks, clay } from "./traits.js";
import {
  oval,
  strand,
  block,
  group,
  disc,
  ring,
  fabric,
  part,
} from "./parts.js";
const ink = "#241b28",
  cream = "#fff0d9";
const skulls = new Map();
function skull(kind) {
  if (skulls.has(kind)) return skulls.get(kind);
  const geo = new T.SphereGeometry(1, 40, 32);
  const pts = geo.attributes.position;
  for (let i = 0; i < pts.count; i++) {
    const y = pts.getY(i);
    const factor = [
      1 - 0.025 * y,
      1 + 0.225 * y,
      1 + 0.04 * y,
      1 - 0.28 * y,
      1.02 + 0.13 * y,
      1,
    ][kind];
    const power = [0.75, 0.95, 0.66, 0.85, 1, 0.99][kind];
    pts.setXYZ(
      i,
      pts.getX(i) * factor,
      Math.sign(y) * Math.pow(Math.abs(y), power),
      pts.getZ(i),
    );
  }
  geo.computeVertexNormals();
  skulls.set(kind, geo);
  return geo;
}
// Ink the features onto the curved face. UV (1/4, 1/2) is the nose.
const paper = document.createElement("canvas");
paper.width = 1024;
paper.height = 1024;
const pen = paper.getContext("2d");
const map = new T.CanvasTexture(paper);
map.anisotropy = 4;
map.repeat.x = 2;
map.colorSpace = T.SRGBColorSpace;
const faceInk = new T.MeshToonMaterial({ map });
let lastFace = "";
function portrait(p) {
  const key = [
    p.key,
    p.mood,
    p.color,
    p.space,
    p.specs,
    p.pin,
    p.tone,
    p.genes.join(","),
  ].join(":");
  if (key === lastFace) return faceInk;
  lastFace = key;
  const g = pen,
    seed = p.genes,
    m = p.mood;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.fillStyle = clay[p.tone];
  g.fillRect(0, 0, 1024, 512);
  g.translate(256, 256);
  g.lineCap = "round";
  g.lineJoin = "round";
  function dot(x, y, w, h, c = ink) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fill();
  }
  function stroke(d, w, c = ink) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.stroke(new Path2D(d));
  }
  function fill(d, c = ink) {
    g.fillStyle = c;
    g.fill(new Path2D(d));
  }
  const gap = 62 + p.space * 2.45,
    dy = (seed[13] % 23) - 4;
  const brow = seed[12] % 3;
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s * gap, dy);
    g.scale(s, 1);
    if (p.pin === 2) dot(17, 30, 18, 8, "#da554e88");
    if (seed[11] % 4 === 2) {
      dot(11, 26, 2, 2);
      dot(21, 29, 2.1, 2.1);
      dot(24, 22, 2, 2);
    }
    if (m === 2 || (m === 4 && s === 1)) {
      stroke("M-16 5 Q0 -17 16 4", 6);
    } else if (m === 1) {
      dot(-1, 4, 10, 9);
      stroke("M-15 -1 L18 2", 6);
    } else if (m === 3) {
      dot(0, 0, 19, 21, "#fff6de");
      dot(-2, 1, 7, 9);
    } else {
      const kind = seed[14] % 4;
      if (kind === 1 || m === 5) {
        dot(0, 0, 17, 14, "#fff6de");
        dot(-3, 0, 8, 11);
      } else dot(0, 0, kind === 3 ? 7 : 11, kind === 0 ? 17 : 11);
      if (m === 5) stroke("M-15 -4 L17 -14", 5);
    }
    g.translate(
      0,
      -(p.specs ? 47 : 29) - (m === 3 ? 9 : 0) - (s === 1 ? seed[15] % 18 : 0),
    );
    g.rotate(
      m === 5 ? -0.28 : m === 1 ? 0.26 : s * (seed[10] / 255 - 0.5) * 0.51,
    );
    stroke(
      brow === 0
        ? "M-19 2 Q-6 -12 19 3"
        : brow === 1
          ? "M-18 0 L18 -2"
          : "M-18 0 L-7 -5 19 0",
      6 + (seed[8] % 9),
      ink,
    );
    g.restore();
  }
  if (p.specs) {
    const rim = p.specs === 1 ? 5 : 8,
      w = Math.min(gap - 9, 38);
    for (const s of [-1, 1]) {
      g.save();
      g.translate(s * gap, dy + 1);
      g.beginPath();
      if (p.specs === 1) g.ellipse(0, 0, w, 36, 0, 0, 7);
      else g.roundRect(-w, -25, w * 2, 50, 10);
      if (p.specs === 3) {
        g.fillStyle = ink;
        g.fill();
        stroke("M-16 10L1 -10M-2 10L15 -10", 4, "#a5acc8");
      }
      g.lineWidth = rim;
      g.strokeStyle = ink;
      g.stroke();
      g.restore();
    }
    g.save();
    g.translate(0, dy - 5);
    g.beginPath();
    g.moveTo(-gap + w, 0);
    g.quadraticCurveTo(0, -9, gap - w, 0);
    g.strokeStyle = ink;
    g.lineWidth = 6;
    g.stroke();
    g.restore();
  }
  g.save();
  g.translate((seed[10] % 17) - 8, dy + 56 + (seed[6] % 17));
  g.scale(0.64 + (seed[8] % 8) * 0.104, 1);
  if (m === 0) stroke("M-27 -5 Q-3 18 27 -6", 6);
  if (m === 1) stroke("M-17 1 L15 -2", 6);
  if (m === 2) {
    fill("M-35 -7 Q-2 3 35 -7 Q16 37 -13 21 Q-28 15 -35 -7");
    fill("M-28 -3Q0 4 28 -3L23 4 Q0 11 -23 4Z", cream);
  }
  if (m === 3) dot(0, 1, 9, 13);
  if (m === 4) {
    stroke("M-17 2 Q10 13 32 -9", 6);
    stroke("M27 -12L36 -5", 4);
  }
  if (m === 5) stroke("M-21 6 Q-9 -4 22 2", 6);
  g.restore();
  map.needsUpdate = true;
  return faceInk;
}
const scalps = new Map();
function makeScalp(kind) {
  if (scalps.has(kind)) return scalps.get(kind);
  const geo = new T.SphereGeometry(
    1,
    52,
    24,
    0,
    Math.PI * 2,
    0,
    Math.PI - 0.01,
  );
  const pts = geo.attributes.position;
  for (let i = 0; i < pts.count; i++) {
    const phi = geo.attributes.uv.getX(i) * Math.PI * 2,
      v = geo.attributes.uv.getY(i);
    const front = Math.max(0, Math.sin(phi));
    const extent = 1.145 + 1.235 * (1 - front) ** 2;
    const a = Math.min(1, ((1 - v) * 24) / 23) * extent;
    const y = Math.cos(a);
    const width = [
      1 - 0.025 * y,
      1 + 0.225 * y,
      1 + 0.04 * y,
      1 - 0.28 * y,
      1.02 + 0.13 * y,
      1,
    ][kind];
    const power = [0.75, 0.95, 0.66, 0.85, 1, 0.99][kind];
    const r = v < 0.001 ? 0.82 : 1.074;
    pts.setXYZ(
      i,
      -Math.cos(phi) * Math.sin(a) * width * r,
      Math.sign(y) * Math.pow(Math.abs(y), power) * r,
      Math.sin(phi) * Math.sin(a) * r,
    );
  }
  geo.computeVertexNormals();
  scalps.set(kind, geo);
  return geo;
}
function coiffure(head, p, t) {
  const c = hairInks[p.color],
    h = group(head, 0, 0, 0);
  h.scale.set(1 + 0.5 * (t.width - 1), 1 + 0.45 * (t.lift - 1), 1);
  part(head, makeScalp(p.jaw), c, 0, 0, 0, 1, 1, 1);
  const lock = (x, y, z, rx, ry, rz, a = 0) =>
    strand(h, c, x, y, z, rx, ry, rz, a);
  for (const s of [-1, 1])
    lock(s * 0.898, 0.28, 0.238, 0.15, 0.39, 0.22, s * 0.16);
  if (p.second === "Electronic" || p.lead === "Electronic") {
    for (const side of [-1, 1]) {
      const cup = group(head, side * 1.075, -0.047, 0.209);
      cup.rotation.y = side * 1.19;
      for (const [z, r, color] of [
        [0, 0.302, ink],
        [0.081, 0.255, "#5295ff"],
        [0.123, 0.191, ink],
      ]) {
        disc(cup, color, 0, 0, z, r, 0.082).rotation.x = Math.PI / 2;
      }
      for (let i = -1; i <= 1; i++)
        block(
          cup,
          "#8afaff",
          0.068 * i,
          0,
          0.17,
          0.036,
          0.215 - 0.097 * Math.abs(i),
          0.022,
        );
    }
  }
  switch (hairstyles[p.cut]) {
    case "Snapback":
      h.rotation.y = (p.genes[0] % 2 ? 1 : -1) * 0.52;
      oval(h, ink, 0, 0.64, -0.02, 1.108, 0.624, 1.109);
      block(h, t.main[0], 0, 0.534, 0.752, 1.839, 0.102, 1.284);
      block(h, t.main[0], 0, 0.834, 0.99, 0.398, 0.224, 0.066);
      break;
    case "Beanie":
      oval(h, ink, 0, 0.688, 0, 1.066, 0.82, 1.071);
      disc(h, t.main[0], 0, 0.635, 0, 1.115, 0.273);
      block(h, ink, 0.355, 0.628, 1.049, 0.212, 0.172, 0.051).rotation.y = 0.31;
      break;
    case "Finger waves":
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.406;
        lock(
          x,
          0.865 + 0.164 * Math.cos(i * 1.81),
          0.346,
          0.393,
          0.282,
          0.607,
          0.265,
        );
        strand(
          h,
          i === 1 ? "#c37647" : c,
          x - 0.05,
          0.783 + 0.13 * Math.cos(i * 1.81),
          0.692,
          0.344,
          0.157,
          0.293,
          0.48,
        );
      }
      for (const s of [-1, 1])
        lock(s * 0.922, 0.259, 0, 0.204, 0.523, 0.458, -s * 0.262);
      break;
    case "High pony":
      lock(0.403, 1.214, -0.434, 0.462, 0.442, 0.453, -0.236);
      lock(0.841, 0.888, -0.538, 0.381, 0.713, 0.433, 0.72);
      lock(-0.318, 0.682, 0.581, 0.734, 0.189, 0.37, 0.31);
      oval(h, t.accent[0], 0.099, 1.082, -0.241, 0.231, 0.218, 0.221);
      break;
    case "Equalizer":
      for (let i = -3; i <= 3; i++) {
        const height = [0.46, 0.75, 0.51, 0.938, 0.63, 0.838, 0.43][i + 3];
        block(
          h,
          c,
          i * 0.262,
          0.644 + height * 0.41,
          0.063,
          0.292,
          height,
          0.97,
        );
        block(
          h,
          t.main[0],
          i * 0.262,
          0.644 + height * 0.77,
          0.565,
          0.202,
          0.078,
          0.04,
        );
      }
      break;
    case "Long layers":
      for (const s of [-1, 1]) {
        lock(s * 0.874, 0, -0.299, 0.32, 1.229, 0.656, s * 0.124);
        lock(s * 0.635, 0.764, 0.383, 0.583, 0.189, 0.543, -s * 0.579);
        lock(s * 0.718, -0.375, -0.45, 0.481, 1.122, 0.38, s * 0.306);
      }
      break;
    case "Braids":
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++)
          lock(
            side * (0.953 + 0.053 * (i % 2)),
            0.215 - i * 0.249,
            0.033,
            0.194 - 0.013 * i,
            0.25,
            0.241,
            side * 0.415,
          );
        oval(h, t.main[0], side * 0.99, -1.15, 0.048, 0.14, 0.123, 0.14);
      }
      lock(-0.233, 0.702, 0.608, 0.853, 0.215, 0.344, 0.278);
      break;
    case "Chignon":
      lock(0, 1.071, -0.542, 0.648, 0.514, 0.603);
      lock(0.275, 0.736, 0.59, 0.79, 0.208, 0.355, -0.282);
      for (let i = -2; i <= 2; i++)
        block(
          h,
          t.main[0],
          i * 0.179,
          1.175,
          0.04,
          0.073,
          0.27,
          0.11,
        ).rotation.z = i * -0.17;
      break;
    case "Pork pie":
      disc(h, ink, 0, 0.719, 0, 1.248, 0.092);
      disc(h, c, 0, 0.932, 0, 0.893, 0.456);
      disc(h, t.main[0], 0, 0.843, 0, 0.905, 0.138);
      break;
    case "Shag":
      for (let i = -3; i <= 3; i++)
        lock(
          i * 0.283,
          0.727 - 0.044 * i * i,
          0.573 - 0.036 * i * i,
          0.257,
          0.445,
          0.325,
          -0.473 - i * 0.114,
        );
      break;
    case "Sweep":
      lock(-0.27, 0.68, 0.59, 0.79, 0.25, 0.355, 0.36);
      lock(0.64, 0.62, 0.48, 0.437, 0.24, 0.31, -0.77);
      break;
    case "Cloud":
      for (let i = -2; i <= 2; i++)
        lock(i * 0.399, 1.055 - 0.096 * i * i, 0.09, 0.484, 0.45, 0.61);
      for (let i = -2; i <= 2; i++)
        lock(i * 0.352, 0.755 - 0.053 * i * i, 0.606, 0.35, 0.302, 0.35);
      break;
    case "Quiff":
      lock(-0.21, 0.95, 0.34, 0.968, 0.431, 0.58, -0.38);
      lock(-0.831, 1.13, 0.37, 0.36, 0.33, 0.41, 0.42);
      break;
    case "Buns":
      for (const s of [-1, 1])
        lock(s * 0.88, 0.86, -0.25, 0.463, 0.51, 0.51, s * 0.35);
      lock(-0.27, 0.698, 0.53, 0.664, 0.27, 0.39, 0.35);
      lock(0.471, 0.668, 0.561, 0.519, 0.24, 0.282, -0.475);
      break;
    case "Crest":
      for (let i = 0; i < 5; i++)
        lock(
          -0.02,
          1.056 - 0.077 * i,
          0.56 - 0.33 * i,
          0.22,
          0.52,
          0.33,
          0.335,
        );
      break;
    case "Bob":
      for (const s of [-1, 1])
        lock(s * 0.946, -0.01, -0.015, 0.247, 0.92, 0.674, s * 0.08);
      lock(0, 0.676, 0.578, 0.943, 0.276, 0.419);
      lock(0, -0.183, -0.58, 1.03, 0.96, 0.56);
      break;
    case "Curls":
      for (let i = -3; i <= 3; i++)
        lock(
          i * 0.29,
          0.786 - 0.05 * i * i,
          0.549 - 0.041 * i * i,
          0.291,
          0.29,
          0.39,
          -i * 0.18,
        );
      for (let i = -2; i <= 2; i++)
        lock(i * 0.352, 1.045 - 0.052 * i * i, 0.04, 0.344, 0.29, 0.46);
      break;
    case "Tuft":
      lock(-0.2, 1.117, 0.025, 0.18, 0.347, 0.206, 0.722);
      lock(0.157, 1.101, 0.042, 0.17, 0.26, 0.241, -0.79);
      break;
    case "Cap":
      oval(h, t.main[0], 0, 0.592, -0.07, 1.13, 0.69, 1.09);
      oval(h, t.main[0], -0.08, 0.5, 0.75, 1.063, 0.09, 0.74);
      oval(h, t.sleeve[0], 0, 1.274, -0.07, 0.124, 0.063, 0.13);
      break;
    case "Spikes":
      for (let i = -2; i <= 2; i++)
        lock(
          0.4 * i,
          0.928 - 0.085 * i * i,
          0.112,
          0.256,
          0.564,
          0.488,
          -i * 0.274 - 0.18,
        );
      break;
  }
}
function headModel(head, p, t) {
  const tone = clay[p.tone];
  part(head, skull(p.jaw), portrait(p), 0, 0, 0, 1, 1, 1);
  for (const s of [-1, 1]) {
    oval(head, tone, s * 1.012, -0.105, 0.195, 0.195, 0.231, 0.173);
    oval(head, "#b76750", s * 1.044, -0.1, 0.331, 0.069, 0.112, 0.04);
    if (
      p.second !== "Electronic" &&
      p.lead !== "Electronic" &&
      (p.pin === 1 || (p.pin === 3 && s === -1))
    )
      ring(head, "#ffb731", s * 1.065, -0.383, 0.238, 0.128);
  }
  const n = p.nose;
  oval(
    head,
    tone,
    0,
    -0.224,
    0.974,
    [0.139, 0.083, 0.201, 0.105][n],
    [0.115, 0.172, 0.143, 0.071][n],
    [0.155, 0.22, 0.262, 0.088][n],
  );
  coiffure(head, p, t);
}
const shapes = [
  [0.84, 0.79, 0.57, 0.53, 0.22, 0.38],
  [0.61, 0.89, 0.49, 0.59, 0.36, 0.62],
  [0.795, 0.626, 0.721, 0.494, 0.122, 0.337],
  [0.72, 0.76, 0.53, 0.55, 0.16, 0.47],
  [0.537, 0.637, 0.397, 0.54, 0.445, 0.815],
  [0.879, 0.898, 0.422, 0.528, 0.133, 0.378],
];
export function buildGuy(raw) {
  const p = musicLook(raw);
  const t = traits(p),
    root = new T.Group(),
    tone = clay[p.tone],
    denim = ["#34324c", "#43496a", "#3e2d3e", "#344551"][p.genes[5] % 4];
  const [wide, tall, waist, chest, neck, shin] = shapes[p.jaw];
  const H = t.height,
    leg = shin * H * p.leg + 0.188,
    mid = leg + chest * H * 0.56;
  const width = waist * t.puff * 0.82,
    preen = p.genes[8] % 5,
    top = mid + 0.36 * H;
  const pants = p.baggy ?? p.genes[11] % 3 === 1;
  for (const s of [-1, 1]) {
    const x = s * width * 0.414;
    const foot = group(root, x, 0.128, 0.03);
    foot.rotation.y = s * (0.11 + 0.32 * (p.genes[13] / 255));
    const size = 0.32 + (p.genes[6] % 6) * 0.021;
    block(foot, cream, 0, -0.066, 0.045, size, 0.112, 0.5);
    block(foot, t.accent[0], 0, 0.025, 0.045, size * 0.95, 0.18, 0.488);
    block(foot, cream, 0, 0.106, 0.08, size * 0.56, 0.045, 0.086);
    const radius = width * (pants ? 0.448 : 0.316);
    const trouser = group(root, x, leg * 0.51, 0);
    trouser.rotation.z = s * 0.054;
    disc(trouser, denim, 0, 0.064, 0, radius, leg - 0.14);
    disc(trouser, ink, 0, -leg * 0.5 + 0.228, 0, radius * 1.04, 0.085);
  }
  oval(root, denim, 0, leg - 0.031, -0.018, width * 0.93, 0.171, 0.29);
  disc(root, tone, 0, top + 0.128, 0, 0.148, neck + 0.38);
  const torso = group(root, 0, mid, 0);
  torso.scale.set(width, 0.636 * H, 0.347);
  block(torso, fabric(t.main), 0, 0, 0, 1.97, 1.21, 1.88);
  if (p.lead ? p.second === "Folk / Singer-Songwriter" : p.genes[3] % 3 === 1) {
    const scarf = t.accent[0];
    disc(root, scarf, 0, top + 0.033, 0, 0.321, 0.128);
    block(
      root,
      scarf,
      -0.133,
      top - 0.175,
      0.351,
      0.158,
      0.52,
      0.064,
    ).rotation.z = -0.194;
  }
  block(torso, ink, 0, -0.558, 0, 1.89, 0.145, 1.82);
  block(torso, ink, 0, 0.03, 0.932, 0.073, 1.05, 0.076);
  block(torso, cream, 0, 0.282, 1, 0.115, 0.132, 0.066);
  for (let i = 0; i < t.bars; i++)
    block(torso, cream, 0.226 + i * 0.081, 0.068, 0.95, 0.041, 0.14, 0.07);
  oval(root, t.sleeve[0], 0, top - 0.041, -0.027, width * 0.8, 0.111, 0.349);
  const body = group(root, 0, mid, 0);
  const grips = p.kit ? equipment(body, p, t, width) : [];
  for (const s of [-1, 1]) {
    const grip = grips[s === -1 ? 0 : 1];
    if (grip) {
      sleeve(body, s, width, grip, t.sleeve[0], tone);
      continue;
    }
    const arm = group(root, s * width * 0.92, mid + 0.192 * H, 0);
    arm.rotation.z =
      s *
      (preen === 0
        ? 0.73
        : preen === 3 && s === 1
          ? 1.14
          : 0.16 + p.genes[7] * 0.0011);
    const r = width * 0.354;
    oval(arm, t.sleeve[0], 0, -0.119, 0, r, 0.281, r * 1.19);
    const elbow = group(arm, 0, -0.262, 0);
    elbow.rotation.z =
      -s * (preen === 0 ? 1.24 : preen === 3 && s === 1 ? -1.35 : 0.177);
    elbow.rotation.x = preen === 0 ? -0.56 : -0.3;
    disc(elbow, t.sleeve[0], 0, -0.108, 0, r * 0.91, 0.286);
    disc(elbow, ink, 0, -0.231, 0, r * 0.97, 0.084);
    oval(elbow, tone, 0, -0.35, 0.016, 0.127, 0.148, 0.144);
  }
  const head = group(root, 0, top + neck + tall * 0.977, 0.024);
  head.rotation.z = t.tilt;
  head.rotation.y = (p.genes[10] / 255 - 0.5) * 0.331;
  head.scale.set(wide, tall, wide * 0.923);
  headModel(head, p, t);
  // Normalize the overall print scale while preserving each silhouette.
  const bounds = new T.Box3().setFromObject(root, true);
  const height = bounds.max.y;
  return { root, head, height };
}
