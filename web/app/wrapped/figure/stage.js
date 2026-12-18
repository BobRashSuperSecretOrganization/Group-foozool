import { setup } from "./model.js";
import { packageFigure } from "./reveal.js";

// This module and its WebGL dependencies load only on the personal reveal.
export function mount(canvas, person, color, previous, onOpen) {
  if (typeof ResizeObserver === "undefined") throw new Error("ResizeObserver is unavailable");
  const view = setup(canvas);
  let box, disposed = false, yaw = previous?.yaw ?? -0.32, pitch = previous?.pitch ?? 0.08;
  function draw() {
    if (box) box.render();
    else view.draw({ yaw, pitch, zoom: 0.915 });
  }
  function resize(force = false) {
    // Animate the box at display size and restore the full image for posing and export.
    const ratio = box ? Math.min(devicePixelRatio, 1.5) : Math.min(Math.max(devicePixelRatio, 2), 3);
    const size = Math.max(1, Math.min(box ? 720 : 1080, Math.round(canvas.clientWidth * ratio)));
    if (!force && canvas.width === size && canvas.height === size) return;
    view.resize(size, size);
    draw();
  }
  const observer = new ResizeObserver(() => resize());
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
        resize(true);
        onOpen();
      });
    }
    resize(true);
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
    dispose,
  };
}
