import { Rive, RuntimeLoader } from '@rive-app/canvas';
import wasm from '@rive-app/canvas/rive.wasm?url';
import fallbackWasm from '@rive-app/canvas/rive_fallback.wasm?url';
import { beatSeconds } from './audio.js';

RuntimeLoader.setWasmUrl(wasm);
RuntimeLoader.setWasmFallbackUrl(fallbackWasm);

export function mountPlayer(canvas, onError) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = canvas.closest('.stage');
  let ready = false;
  let time = 0;
  let lastPose = -1;

  function draw() {
    const beats = reducedMotion.matches ? 0 : time / beatSeconds;
    stage.dataset.beat = String(Math.floor(beats) % 2);
    // The animation is one second long and contains two heel strikes.
    const pose = (beats % 2) / 2;
    if (ready && lastPose !== pose) {
      scene.scrub('Walk', pose);
      lastPose = pose;
    }
  }
  const scene = new Rive({
    src: './art/walk.riv', canvas, animations: 'Walk', autoplay: false,
    onLoad() {
      ready = true;
      scene.resizeDrawingSurfaceToCanvas();
      draw();
    },
    onLoadError: onError
  });
  const observer = new ResizeObserver(() => {
    if (ready) scene.resizeDrawingSurfaceToCanvas();
  });
  observer.observe(canvas);
  reducedMotion.addEventListener('change', draw);
  return {
    seek(seconds) { time = seconds; draw(); },
    dispose() {
      observer.disconnect();
      reducedMotion.removeEventListener('change', draw);
      scene.cleanup();
    }
  };
}
