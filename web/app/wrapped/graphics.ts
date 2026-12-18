// Probe once per page. Creating a WebGL context is itself a GPU allocation.
let graphicsAvailable: boolean | undefined;

export function supportsWrappedGraphics() {
  if (graphicsAvailable !== undefined) return graphicsAvailable;

  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  if ((deviceMemory !== undefined && deviceMemory <= 2)
    || (hardwareConcurrency > 0 && hardwareConcurrency <= 2)
    || typeof WebAssembly === 'undefined'
    || typeof ResizeObserver === 'undefined'
    || typeof Element.prototype.animate !== 'function') {
    return graphicsAvailable = false;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    graphicsAvailable = Boolean(gl && !gl.isContextLost());
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    graphicsAvailable = false;
  }
  return graphicsAvailable;
}
