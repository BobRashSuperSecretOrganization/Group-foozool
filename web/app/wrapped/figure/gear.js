import * as T from "three";
import { group, part, oval, block, disc, ring } from "./parts.js";
const ink = "#241d31",
  ivory = "#fff1cd",
  gold = "#ffc24a",
  silver = "#b7c8db",
  wood = "#894731";
const molds = new Map();
function cutout(parent, path, c, x, y, z, d = 0.08) {
  if (!molds.has(path)) {
    const shape = new T.Shape();
    for (const [i, pt] of path.entries())
      if (i === 0) shape.moveTo(...pt);
      else if (pt.length === 2) shape.lineTo(...pt);
      else shape.bezierCurveTo(...pt);
    shape.closePath();
    molds.set(
      path,
      new T.ExtrudeGeometry(shape, {
        depth: 1,
        bevelEnabled: false,
        curveSegments: 9,
      }),
    );
  }
  return part(parent, molds.get(path), c, x, y, z, 1, 1, d);
}
function rod(p, c, a, b, r) {
  const v = new T.Vector3(...a),
    w = new T.Vector3(...b),
    m = v.clone().lerp(w, 0.5);
  const obj = disc(p, c, ...m.toArray(), r, v.distanceTo(w));
  obj.quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    w.sub(v).normalize(),
  );
  return obj;
}
function faceDisc(p, c, x, y, z, r, d = 0.026) {
  disc(p, c, x, y, z, r, d).rotation.x = Math.PI / 2;
}
const electric = [
  [-0.42, 0],
  [-0.42, 0.51, -0.08, 0.27, 0.11, 0.32],
  [0.56, 0.5, 0.49, 0.25, 0.26, 0.17],
  [0.15, 0.095, 0.16, -0.115, 0.28, -0.141],
  [0.55, -0.15, 0.31, -0.34, 0.08, -0.255],
  [-0.12, -0.2, -0.41, -0.49, -0.42, 0],
];
const vBody = [
  [-0.52, 0.42],
  [0.34, 0.11],
  [0.34, -0.11],
  [-0.52, -0.42],
  [-0.24, 0],
];
const acoustic = [
  [-0.45, 0],
  [-0.45, 0.38, -0.16, 0.41, 0.026, 0.26],
  [0.17, 0.155, 0.39, 0.45, 0.39, 0],
  [0.39, -0.45, 0.17, -0.155, 0.026, -0.26],
  [-0.16, -0.41, -0.45, -0.38, -0.45, 0],
];
const pear = [
  [-0.44, 0],
  [-0.44, 0.52, 0.06, 0.36, 0.53, 0],
  [0.06, -0.36, -0.44, -0.52, -0.44, 0],
];
const headstock = [
  [0, 0.08],
  [0.34, 0.13],
  [0.39, 0.03],
  [0.33, -0.07],
  [0, -0.07],
];
const star = Array.from({ length: 10 }, (_, i) => [
  Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.14 : 0.24),
  Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.14 : 0.24),
]);
function guitar(root, p, t, width) {
  const violin = p.lead === "Classical",
    metal = p.lead === "Metal",
    folk = p.lead === "Folk / Singer-Songwriter",
    lute = p.lead === "Persian Traditional",
    blues = p.lead === "Blues";
  const shape = metal
    ? vBody
    : lute
      ? pear
      : folk || blues || violin
        ? acoustic
        : electric;
  const color = metal
    ? ink
    : violin
      ? wood
      : folk || lute
        ? "#e59b4f"
        : blues
          ? "#334695"
          : "#e22e35";
  const g = group(root, -0.38, -0.225, 0.543);
  const scale = violin ? 0.72 : lute ? 0.85 : 1;
  g.scale.setScalar(scale);
  g.rotation.z = violin ? 0.68 : 0.39;
  const pos = (x, y, z) =>
    new T.Vector3(x, y, z)
      .multiplyScalar(scale)
      .applyQuaternion(g.quaternion)
      .add(g.position)
      .toArray();
  if (!violin)
    rod(root, ink, [-width * 0.71, 0.33, 0.23], pos(0.17, 0.18, -0.045), 0.055);
  cutout(g, shape, metal ? t.main[0] : ink, 0, 0, -0.08, 0.155);
  cutout(g, shape, color, 0, 0, 0.074, 0.017).scale.set(0.93, 0.91, 0.017);
  block(g, wood, 0.842, 0, 0.045, 1.22, 0.173, 0.13);
  block(g, ink, 0.842, 0, 0.109, 1.22, 0.147, 0.025);
  if (!violin && !lute)
    for (let i = 0; i < 9; i++)
      block(g, silver, 0.4 + i * 0.115, 0, 0.125, 0.012, 0.14, 0.012);
  cutout(g, headstock, color, 1.395, 0, -0.026, 0.127);
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1])
      faceDisc(g, ivory, 1.45 + i * 0.115, s * 0.113, 0.04, 0.034, 0.057);
  if (folk || lute) {
    faceDisc(g, ink, 0.074, 0, 0.095, 0.122);
    ring(g, ivory, 0.074, 0, 0.11, 0.136);
  } else {
    if (!violin && !blues)
      cutout(g, shape, ivory, 0.084, 0, 0.095, 0.01).scale.set(0.5, 0.53, 0.01);
    for (const x of [-0.04, 0.19])
      block(g, violin ? gold : ink, x, 0, 0.11, 0.059, 0.19, 0.035);
    if (blues || violin)
      for (const s of [-1, 1])
        block(g, ink, -0.094, s * 0.202, 0.106, 0.205, 0.035, 0.02).rotation.z =
          s * 0.32;
  }
  block(g, ink, -0.21, 0, 0.11, 0.055, 0.218, 0.048);
  for (let i = -1; i <= 1; i++)
    block(g, ivory, 0.645, i * 0.036, 0.145, 1.693, 0.009, 0.01);
  if (!violin && !lute && !folk && !metal)
    for (const x of [-0.19, -0.085]) faceDisc(g, gold, x, -0.19, 0.12, 0.034);
  if (violin)
    rod(root, wood, [-0.79, -0.47, 0.73], [0.066, 0.654, 0.73], 0.026);
  return [
    violin ? [-0.635, -0.245, 0.72] : pos(-0.05, -0.015, 0.207),
    pos(violin ? 1.06 : 0.92, 0, 0.17),
  ];
}
function keyboard(root, t) {
  const g = group(root, 0, -0.155, 0.546);
  g.rotation.z = 0.286;
  block(g, ink, 0, 0, 0, 1.46, 0.53, 0.2);
  block(g, t.main[0], 0.786, 0.105, 0, 0.61, 0.164, 0.147);
  for (let i = 0; i < 11; i++) {
    const x = -0.6 + i * 0.107;
    block(g, ivory, x, -0.05, 0.115, 0.098, 0.279, 0.045);
    if (i % 7 !== 2 && i % 7 !== 6 && i < 10)
      block(g, ink, x + 0.053, 0.021, 0.156, 0.061, 0.142, 0.046);
  }
  for (let i = 0; i < 7; i++)
    block(
      g,
      i % 2 ? t.sleeve[0] : t.main[0],
      -0.57 + 0.101 * i,
      0.161,
      0.124,
      0.069,
      0.056,
      0.03,
    );
  return [
    [-0.43, -0.117, 0.714],
    [0.762, 0.205, 0.591],
  ];
}
function mic(root, p, t, width) {
  const x = -Math.max(0.55, width + 0.094);
  const g = group(root, x, 0, 0.53);
  if (p.lead === "R&B / Soul") {
    disc(g, ink, 0, -0.14, 0, 0.037, 0.97);
    disc(g, silver, 0, 0.12, 0, 0.068, 0.122);
    block(g, silver, 0, 0.413, 0, 0.382, 0.485, 0.32);
    for (let i = -2; i <= 2; i++)
      block(g, ink, 0, 0.412 + i * 0.074, 0.158, 0.309, 0.035, 0.02);
    block(g, ivory, 0, 0.41, 0.168, 0.041, 0.403, 0.025);
    block(g, ink, 0, 0.15, 0, 0.48, 0.061, 0.082);
    for (const s of [-1, 1])
      block(g, ink, s * 0.217, 0.269, 0, 0.047, 0.265, 0.083);
  } else {
    g.rotation.z = -0.29;
    disc(g, ink, 0, 0.028, 0, 0.084, 0.631);
    disc(g, gold, 0, 0.31, 0, 0.119, 0.086);
    oval(g, ivory, 0, 0.424, 0, 0.158, 0.178, 0.158);
    if (p.lead === "Pop") cutout(g, star, gold, 0, 0.366, 0.12, 0.057);
    else
      for (let i = 0; i < 3; i++)
        disc(g, t.main[0], 0, 0.371 + i * 0.068, 0, 0.163, 0.025);
  }
  return [[x, -0.024, 0.56], null];
}
function deck(root, p, t) {
  const g = group(root, 0, -0.115, 0.552);
  const tape = p.lead === "Indie / Alternative",
    film = p.lead === "Soundtrack";
  block(g, ink, 0, 0, 0, 1.224, 0.663, 0.243);
  if (film) {
    for (const s of [0, 1]) {
      const bar = group(g, -0.576, 0.276 + s * 0.111, 0);
      bar.rotation.z = s * 0.25;
      block(bar, ink, 0.576, 0, 0, 1.196, 0.127, 0.262);
      for (let i = 0; i < 6; i++)
        block(
          bar,
          ivory,
          0.086 + 0.187 * i,
          0,
          0.133,
          0.085,
          0.114,
          0.016,
        ).rotation.z = -0.47;
    }
    for (let i = 0; i < 3; i++)
      block(g, ivory, 0, 0.085 - i * 0.13, 0.124, 0.875, 0.016, 0.018);
  } else if (tape) {
    block(g, t.main[0], 0, 0.02, 0.132, 1.055, 0.474, 0.03);
    block(g, ink, 0, 0.02, 0.156, 0.729, 0.242, 0.043);
    for (const s of [-1, 1]) faceDisc(g, ivory, 0.228 * s, 0.021, 0.19, 0.085);
  } else {
    for (const s of [-1, 1]) {
      ring(g, gold, 0.354 * s, -0.013, 0.129, 0.19);
      faceDisc(g, "#56485e", 0.354 * s, -0.013, 0.138, 0.157);
      faceDisc(g, ink, 0.354 * s, -0.013, 0.167, 0.089);
      block(g, ink, 0.415 * s, 0.393, 0, 0.06, 0.19, 0.111);
    }
    block(g, ink, 0, 0.48, 0, 0.884, 0.074, 0.114);
    for (let i = 0; i < 4; i++)
      block(
        g,
        i === 3 ? "#ff6449" : gold,
        0,
        -0.141 + i * 0.085,
        0.126,
        0.184,
        0.042,
        0.027,
      );
  }
  return [
    [-0.568, -0.198, 0.647],
    [0.568, -0.198, 0.647],
  ];
}
function extras(root, p, t) {
  if (p.lead === "Latin") {
    return [-1, 1].map((s) => {
      const g = group(root, s * 0.652, 0, 0.414);
      g.rotation.z = -s * 0.35;
      disc(g, wood, 0, 0.042, 0, 0.061, 0.523);
      oval(g, t.main[0], 0, 0.382, 0, 0.18, 0.226, 0.18);
      disc(g, gold, 0, 0.407, 0, 0.186, 0.08);
      return [s * 0.652, 0, 0.417];
    });
  }
  if (p.lead === "Jazz") {
    rod(root, gold, [-0.28, 0.232, 0.55], [0.064, -0.462, 0.578], 0.091);
    rod(root, ink, [-0.28, 0.232, 0.55], [-0.144, 0.422, 0.465], 0.044);
    ring(root, gold, 0.305, -0.325, 0.551, 0.257).scale.set(0.254, 0.254, 0.88);
    disc(root, gold, 0.557, -0.175, 0.552, 0.12, 0.35);
    for (let i = 0; i < 4; i++)
      disc(
        root,
        gold,
        0.557,
        0.024 + i * 0.052,
        0.552,
        0.128 + i * 0.038,
        0.06,
      );
    for (let i = 0; i < 4; i++)
      faceDisc(
        root,
        ivory,
        -0.215 + i * 0.062,
        0.082 - i * 0.123,
        0.642,
        0.042,
      );
    return [
      [-0.25, 0.079, 0.631],
      [0.539, -0.181, 0.612],
    ];
  }
  disc(root, wood, 0, -0.212, 0.638, 0.412, 0.544);
  disc(root, ivory, 0, 0.073, 0.638, 0.454, 0.078);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    rod(
      root,
      t.main[0],
      [Math.cos(a) * 0.41, 0.03, 0.638 + Math.sin(a) * 0.41],
      [Math.cos(a + 0.24) * 0.41, -0.477, 0.638 + Math.sin(a + 0.24) * 0.41],
      0.027,
    );
  }
  return [
    [-0.317, 0.135, 0.636],
    [0.317, 0.135, 0.636],
  ];
}
export function equipment(body, p, t, width) {
  switch (p.lead) {
    case "Hip Hop":
    case "Indie / Alternative":
    case "Soundtrack":
      return deck(body, p, t);
    case "Pop":
    case "Persian Pop":
    case "R&B / Soul":
      return mic(body, p, t, width);
    case "Electronic":
      return keyboard(body, t);
    case "Jazz":
    case "Latin":
    case "World":
      return extras(body, p, t);
    default:
      return guitar(body, p, t, width);
  }
}
export function sleeve(body, s, width, target, color, tone) {
  const shoulder = [s * width * 0.91, 0.184, 0];
  const elbow = [
    s * Math.max(width + 0.09, Math.abs(target[0]) + 0.064),
    Math.min(-0.107, target[1] + 0.015),
    0.301,
  ];
  const r = Math.min(0.181, width * 0.35);
  rod(body, color, shoulder, elbow, r);
  oval(body, color, ...shoulder, r, r, r);
  oval(body, color, ...elbow, r, r, r);
  rod(body, color, elbow, target, r * 0.902);
  const wrist = elbow.map((v, i) => v * 0.24 + target[i] * 0.76);
  rod(body, ink, wrist, target, r * 0.94);
  oval(body, tone, ...target, 0.127, 0.131, 0.119);
}
