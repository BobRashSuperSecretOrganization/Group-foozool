import { buildGuy } from "./guy.js";
import * as T from "three";
import { group } from "./parts.js";

export function setup(container) {
  const renderer = new T.WebGLRenderer({
    canvas: container,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: "low-power",
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
  scene.add(new T.HemisphereLight(0xfffaff, 0x927faf, 1.91));
  const key = new T.DirectionalLight(0xfff6e8, 2.1);
  key.position.set(4, 8, 5);
  scene.add(key);
  const edge = new T.DirectionalLight(0xd0d5ff, 1.08);
  edge.position.set(-5, 3, -4);
  scene.add(edge);
  const stage = group(scene);
  let current;
  function show(person) {
    stage.clear();
    current = buildGuy(person);
    stage.add(current.root);
    return current;
  }
  function draw({
    yaw = -0.28,
    pitch = 0.08,
    zoom = 1,
    halfHeight,
    focus,
  } = {}) {
    const ratio = container.width / container.height;
    const half = halfHeight ?? Math.max(2.06, current.height * 0.558) / zoom;
    camera.left = -half * ratio;
    camera.right = half * ratio;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    const center = focus ?? Math.max(1.75, current.height / 2);
    camera.position.set(0, center + 8 * Math.sin(pitch), 8 * Math.cos(pitch));
    camera.lookAt(0, center, 0);
    stage.rotation.y = yaw;
    renderer.render(scene, camera);
  }
  function resize(w, h) {
    renderer.setSize(w, h, false);
  }
  return { show, draw, resize, stage, renderer };
}
