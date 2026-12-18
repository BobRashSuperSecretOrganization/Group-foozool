import * as T from "three";
import { carton, W, H, D } from "./carton.js";
const mix = T.MathUtils.lerp;
const smooth = (t, a = 0, b = 1) => T.MathUtils.smoothstep(t, a, b);
const tau = 2 * Math.PI;
const startingYaw = 1.415;
const facing = -0.475;
const turnRate = 0.53;

export function packageFigure(view, model, name, color, finish) {
  const pack = carton(view.stage, name, color);
  const { root, lid, tabs } = pack;
  const figure = model.root;
  // Fit accessories too. The full-size model returns only after clearing the rim.
  const bounds = new T.Box3().setFromObject(figure, true);
  const size = bounds.getSize(new T.Vector3());
  const center = bounds.getCenter(new T.Vector3());
  const packed = Math.min(
    (H - 0.23) / size.y,
    (W - 0.28) / size.x,
    (D - 0.25) / size.z,
  );
  const restHeight = Math.max(1.75, (model.height || 0) / 2);
  const restHalf = Math.max(2.06, (model.height || 0) * 0.558) / 0.915;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = performance.now();
  let lastSpin = -Infinity,
    frame,
    done = false,
    step = 0,
    requested = 0,
    at = start,
    fromYaw = 0,
    fromLid = 0;
  let half = 2.23,
    focus = 1.75,
    pitch = 0.215;
  figure.visible = false;
  root.position.y = focus;
  root.rotation.y = startingYaw;
  function render() {
    const c = view.renderer.domElement;
    const minHalf = (1.78 * c.height) / c.width;
    view.draw({
      yaw: 0,
      pitch,
      halfHeight: Math.max(minHalf, half),
      focus,
    });
  }
  function close() {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    pack.dispose();
    figure.visible = true;
    figure.position.set(0, 0, 0);
    figure.rotation.set(0, 0, 0);
    figure.scale.setScalar(1);
    finish();
  }
  function tick(now) {
    if (done) return;
    const elapsed = Math.max(0, now - at);
    let moving = false;
    if (step === 0) {
      if (!reduced) {
        if (now - lastSpin < 1000 / 30 - 1) {
          frame = requestAnimationFrame(tick);
          return;
        }
        lastSpin = now;
        // Start after the first visible frame, independent of GPU warm-up.
        const turn = turnRate * Math.max(0, now - spinStart) / 1000;
        root.rotation.y = startingYaw - Math.min(tau, turn);
        moving = turn < tau;
      }
    } else if (step === 1) {
      const t = reduced ? 1 : Math.min(1, elapsed / 620);
      root.rotation.y = mix(fromYaw, facing, smooth(t));
      moving = t < 1;
    } else if (step === 2) {
      const t = reduced ? 1 : Math.min(1, elapsed / 375);
      root.rotation.y = mix(fromYaw, facing, smooth(t));
      root.rotation.z = 0.046 * Math.sin(t * tau) * (1 - t);
      lid.rotation.x = -0.22 * smooth(t) - 0.095 * Math.sin(Math.PI * t);
      half = mix(2.23, 2.38, smooth(t));
      focus = mix(1.75, 1.94, smooth(t));
      moving = t < 1;
    } else if (step === 3) {
      const t = reduced ? 1 : Math.min(1, elapsed / 620);
      root.rotation.y = mix(fromYaw, facing, smooth(t));
      root.rotation.z = 0;
      const open = smooth(t, 0, 0.81);
      lid.rotation.x =
        mix(fromLid, -2.16, open) - 0.065 * Math.sin(Math.PI * open);
      tabs[0].rotation.z = 1.94 * smooth(t, 0.31, 0.93);
      tabs[1].rotation.z = -2.08 * smooth(t, 0.38, 1);
      root.position.y = mix(1.75, 1.28, open);
      half = mix(2.38, 3.04, open);
      focus = mix(1.94, 2.11, open);
      moving = t < 1;
    } else {
      const t = Math.min(1, elapsed / 1200);
      if (t >= 1) {
        close();
        return;
      }
      // The carton drops as the toy springs up, then it lands with a short bounce.
      const drop = smooth(t, 0.12, 0.76);
      const grow = smooth(t, 0.38, 0.79);
      const flight = Math.max(0, Math.min(1, (t - 0.09) / 0.72));
      const bounce = Math.max(0, (t - 0.81) / 0.19);
      const spring = 4 * flight * (1 - flight);
      const settling = Math.sin(bounce * tau) * (1 - bounce);
      const scale = mix(packed, 1, grow);
      const baseY = 1.28 - H / 2 + 0.088;
      const rise = (2.63 - 0.23 * packed * size.y) * spring;
      root.position.y = 1.28 - 6.8 * drop;
      root.rotation.y = facing;
      root.rotation.z = 0.135 * drop;
      lid.rotation.x = -2.16 - 0.37 * drop;
      figure.visible = t >= 0.08;
      figure.scale.set(
        scale * (1 + 0.066 * settling),
        scale * (1 - 0.116 * settling),
        scale,
      );
      figure.rotation.y = mix(facing, -0.32, grow) + 0.24 * spring;
      figure.rotation.z = -0.077 * spring;
      const offset = new T.Vector3(-center.x, 0, -center.z)
        .multiplyScalar(packed * (1 - grow))
        .applyEuler(figure.rotation);
      figure.position.set(offset.x, mix(baseY, 0, flight) + rise, offset.z);
      half = mix(3.04, restHalf, smooth(t, 0.56, 0.98)) + 0.305 * spring;
      focus = mix(2.11, restHeight, smooth(t, 0.48, 0.96)) + 0.2 * spring;
      pitch = mix(0.215, 0.08, smooth(t, 0.15, 0.88));
      moving = true;
    }
    render();
    if (moving) frame = requestAnimationFrame(tick);
    else if (step < requested) advance(now);
    else frame = null;
  }
  function tap() {
    if (done || requested === 4) return;
    requested++;
    if (step === 0 || frame === null) {
      cancelAnimationFrame(frame);
      advance(performance.now());
    }
  }
  function advance(now) {
    at = now;
    fromYaw =
      facing +
      Math.atan2(
        Math.sin(root.rotation.y - facing),
        Math.cos(root.rotation.y - facing),
      );
    fromLid = lid.rotation.x;
    step++;
    if (step === 4 && reduced) {
      close();
      return;
    }
    tick(at);
  }
  // The stage draws the first frame after sizing the canvas.
  const spinStart = performance.now() + 450;
  if (!reduced) frame = requestAnimationFrame(tick);
  return { tap, close, render };
}
