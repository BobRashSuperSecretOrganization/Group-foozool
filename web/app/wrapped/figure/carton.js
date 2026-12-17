import * as T from "three";
import { group } from "./parts.js";

// The entire carton turns, so the back, inside and the underside of the lid
// are finished too. All dimensions use the same units as the figure.
export const W = 2.44,
  H = 3.13,
  D = 1.89;
const ink = "#21192a",
  paper = "#fff4dd";
const panel = new T.BoxGeometry(1, 1, 1);
const label = new T.PlaneGeometry(1, 1);

function record(g, x, y, r, color) {
  g.save();
  g.translate(x, y);
  const circle = (size, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(0, 0, r * size, 0, Math.PI * 2);
    g.fill();
  };
  circle(1, paper);
  circle(0.94, ink);
  for (let i = 0.47; i < 0.92; i += 0.066) {
    g.strokeStyle = "#ffffff3b";
    g.lineWidth = r * 0.011;
    g.beginPath();
    g.arc(0, 0, r * i, 0, Math.PI * 2);
    g.stroke();
  }
  for (const a of [-1.25, Math.PI - 1.25]) {
    g.fillStyle = "#fff4dd40";
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, r * 0.91, a, a + 0.48);
    g.fill();
  }
  circle(0.432, color);
  circle(0.17, ink);
  circle(0.085, paper);
  g.restore();
}

function stripes(g, w, h, accent) {
  g.fillStyle = ink;
  g.fillRect(0, 0, w, h);
  g.fillStyle = accent;
  for (let i = -1; i < 4; i++) {
    const y = h * (0.12 + i * 0.26);
    g.beginPath();
    g.moveTo(-2, y);
    g.bezierCurveTo(
      0.47 * w,
      y + h * 0.94,
      0.57 * w,
      y - h * 0.89,
      w + 2,
      y - h * 0.3,
    );
    g.lineTo(w + 2, y - h * 0.15);
    g.bezierCurveTo(
      0.57 * w,
      y - h * 0.74,
      0.47 * w,
      y + h * 1.09,
      -2,
      y + h * 0.15,
    );
    g.fill();
  }
  g.fillStyle = "#21192a48";
  for (let x = 0; x < w; x += 9)
    for (let y = 0; y < h; y += 9) g.fillRect(x, y, 3, 3);
}

function nameplate(g, w, h, accent, name) {
  g.fillStyle = ink;
  g.fillRect(0, 0, w, h);
  // Keep handwritten display names, including RTL, independent of the UI font.
  const title = name.trim().toUpperCase();
  const extended = /[^\u0020-\u007e]/u.test(title);
  const size = extended ? 151 : 173;
  g.font = extended
    ? "900 " + size + "px system-ui, sans-serif"
    : size + "px " + getComputedStyle(document.documentElement).getPropertyValue("--font-anton") + ", sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const m = g.measureText(title);
  const width = Math.min(w * 0.86, m.width);
  const y = (h + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.fillStyle = accent;
  const run = Math.max(0, (w - width) / 2 - 68);
  for (const x of [30, w - run - 30]) g.fillRect(x, h / 2 - 5, run, 10);
  g.fillText(title, w / 2 + 4, y + 5, width);
  g.fillStyle = paper;
  g.fillText(title, w / 2, y, width);
}

// Dark, opaque acetate with broad studio light reflections. Reflect the
// view direction instead of painting a highlight that rotates with the box.
function smoked() {
  return new T.ShaderMaterial({
    vertexShader: `
 varying vec2 coord;
 varying vec3 normalView;
 void main(){
  coord=uv;
  normalView=normalMatrix*normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 varying vec2 coord;
 varying vec3 normalView;
 void main(){
  vec3 n=normalize(normalView);
  float grazing=1.-abs(n.z);
  float edge=min(min(coord.x,1.-coord.x),min(coord.y,1.-coord.y));
  float u=coord.x-.57*coord.y+.85*n.x+.50-.78*smoothstep(.57,.84,n.z);
  float sweep=fract(u*.56+.56);
  float stripe=smoothstep(.15,.16,sweep)*(1.-smoothstep(.16,.42,sweep));
  float line=smoothstep(.10,.105,sweep)*(1.-smoothstep(.108,.116,sweep));
  float soft=pow(max(0.,cos(4.1*u+1.6)),4.);
  vec3 c=mix(vec3(.006,.004,.012),vec3(.024,.017,.037),coord.y);
  c+=vec3(.069,.067,.088)*(stripe+.64*soft+.5*line);
  c+=vec3(.067,.057,.086)*grazing;
  c*=.53+.47*smoothstep(0.,.061,edge);
  c+=vec3(.12,.115,.15)*(1.-smoothstep(0.,.0045,edge));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`,
  });
}

export function carton(stage, name, color) {
  const root = group(stage),
    materials = [];
  const stock = new T.MeshLambertMaterial({ color: paper });
  const inside = new T.MeshLambertMaterial({ color: ink });
  const glass = smoked();
  materials.push(stock, inside, glass);
  function board(parent, x, y, z, w, h, d, m = stock) {
    const piece = new T.Mesh(panel, m);
    piece.position.set(x, y, z);
    piece.scale.set(w, h, d);
    parent.add(piece);
    return piece;
  }
  function print(width, height, paint) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    paint(c.getContext("2d"), width, height, color);
    const texture = new T.CanvasTexture(c);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new T.MeshLambertMaterial({ map: texture });
    materials.push(material);
    return material;
  }
  function face(parent, material, x, y, z, w, h, spin = 0) {
    const mesh = new T.Mesh(label, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    mesh.rotation.y = spin;
    parent.add(mesh);
    return mesh;
  }
  const band = print(900, 200, stripes);
  const text = print(1152, 225, (g, w, h, c) => nameplate(g, w, h, c, name));
  const badge = print(320, 320, (g, w, h, c) =>
    record(g, w / 2, h / 2, w / 2, c),
  );
  badge.alphaTest = 0.5;
  const sleeve = print(768, 960, (g, w, h, c) => {
    stripes(g, w, h, c);
    record(g, w * 0.5, h * 0.46, w * 0.424, c);
  });
  const roof = print(640, 480, (g, w, h, c) => {
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    record(g, w / 2, h / 2, h * 0.45, c);
  });
  const front = D / 2,
    right = W / 2,
    top = H / 2;
  const high = top - 0.49,
    low = -top + 0.634,
    wy = (high + low) / 2;
  // Paperboard, with the opening continuing across the right corner.
  board(root, 0, -top + 0.025, 0, W, 0.05, D);
  board(root, 0, 0, -front + 0.027, W, H, 0.054);
  board(root, -right + 0.027, 0, 0, 0.054, H, D);
  for (const [y, height] of [
    [top - 0.245, 0.49],
    [-top + 0.317, 0.634],
  ]) {
    board(root, 0, y, front - 0.027, W, height, 0.054);
    board(root, right - 0.027, y, 0, 0.054, height, D);
  }
  board(root, -right + 0.115, wy, front - 0.027, 0.23, high - low, 0.054);
  board(root, right - 0.027, wy, -front + 0.12, 0.054, high - low, 0.24);
  board(root, 0, wy, front - 0.074, W - 0.085, high - low, 0.04, inside);
  board(root, right - 0.074, wy, 0, 0.04, high - low, D - 0.086, inside);
  const paneX = right - 0.044,
    paneZ = front - 0.044;
  face(root, glass, 0.093, wy, paneZ, W - 0.274, high - low);
  face(root, glass, paneX, wy, 0.098, D - 0.284, high - low, Math.PI / 2);
  // Inner liner in the opening.
  board(root, 0, 0, -front + 0.063, W - 0.115, H - 0.028, 0.02, inside);
  board(root, -right + 0.064, 0, 0, 0.02, H - 0.028, D - 0.1, inside);
  board(root, 0, -top + 0.063, 0, W - 0.12, 0.022, D - 0.11, inside);
  face(root, band, 0, top - 0.248, front + 0.002, W - 0.122, 0.358);
  face(root, badge, -right + 0.434, top - 0.449, front + 0.01, 0.763, 0.763);
  face(root, text, 0, -top + 0.319, front + 0.003, W - 0.121, 0.505);
  face(root, band, right + 0.003, top - 0.248, 0, D - 0.12, 0.358, Math.PI / 2);
  face(root, badge, right + 0.009, -top + 0.319, 0, 0.517, 0.517, Math.PI / 2);
  face(root, sleeve, 0, 0, -front - 0.002, W - 0.14, H - 0.146, Math.PI);
  face(root, sleeve, -right - 0.002, 0, 0, D - 0.14, H - 0.146, -Math.PI / 2);
  const lid = group(root, 0, top, -front);
  board(lid, 0, 0.022, D / 2, W + 0.012, 0.044, D + 0.012);
  face(lid, roof, 0, 0.046, D / 2, W - 0.061, D - 0.061).rotation.x =
    -Math.PI / 2;
  board(lid, 0, -0.013, D / 2, W - 0.095, 0.023, D - 0.085, inside);
  const tabs = [-1, 1].map((s) => {
    const hinge = group(root, s * (right - 0.045), top - 0.051, 0);
    board(hinge, -s * 0.364, 0, 0, 0.728, 0.032, D - 0.139);
    return hinge;
  });
  function dispose() {
    stage.remove(root);
    for (const mat of materials) {
      mat.map?.dispose();
      mat.dispose();
    }
  }
  return { root, lid, tabs, dispose };
}
