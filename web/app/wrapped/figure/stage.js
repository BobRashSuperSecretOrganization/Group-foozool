import { setup } from "./model.js";
import { packageFigure } from "./reveal.js";

// This module and its WebGL dependencies load only on the personal reveal.
export function mount(canvas, person, color, previous, onOpen) {
  const view = setup(canvas);
  let box, disposed = false, yaw = previous?.yaw ?? -0.32, pitch = previous?.pitch ?? 0.08;
  function draw() {
    if (box) box.render();
    else view.draw({ yaw, pitch, zoom: 0.915 });
  }
  function resize() {
    const size = Math.max(1, Math.min(1080, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2.5))));
    view.resize(size, size);
    draw();
  }
  const observer = new ResizeObserver(resize);
  function dispose() {
    disposed = true;
    observer.disconnect();
    box?.close();
    view.renderer.dispose();
  }
  try {
    const model = view.show(person);
    if (!previous) {
      box = packageFigure(view, model, person.name, color, () => {
        box = null;
        if (disposed) return;
        draw();
        onOpen();
      });
    }
    resize();
    observer.observe(canvas);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    tap() { box?.tap(); },
    skip() { box?.close(); },
    rotate(delta, tilt = 0) {
      yaw += delta;
      pitch = Math.max(-0.25, Math.min(0.42, pitch + tilt));
      draw();
    },
    remix(next) {
      if (next === person) return;
      person = next;
      view.show(next);
      draw();
    },
    dispose,
  };
}
