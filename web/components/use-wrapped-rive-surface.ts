import { useLayoutEffect, type RefObject } from "react";
import type { Rive } from "@rive-app/react-webgl2";

const maxPixels = 2_000_000;
const maxDimension = 4096;

export function useWrappedRiveSurface(
  rive: Rive | null,
  canvas: HTMLCanvasElement | null,
  anchor?: RefObject<HTMLDivElement | null>,
) {
  useLayoutEffect(() => {
    if (!rive || !canvas) return;

    let previousSize = "";
    let overscanDensity: { width: number; height: number; dpr: number } | undefined;
    const resize = () => {
      // Layout dimensions exclude the camera and keyboard transforms.
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const anchorWidth = anchor?.current?.clientWidth ?? width;
      const anchorHeight = anchor?.current?.clientHeight ?? height;
      let dpr = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(maxPixels / (width * height)),
        maxDimension / Math.max(width, height),
      );
      if (width > anchorWidth || height > anchorHeight) {
        overscanDensity = { width: anchorWidth, height: anchorHeight, dpr };
      } else if (overscanDensity?.width === anchorWidth && overscanDensity.height === anchorHeight) {
        // Shrink the drawing area after arrival without changing portrait density.
        dpr = Math.min(dpr, overscanDensity.dpr);
      } else {
        overscanDensity = undefined;
      }
      const pixelWidth = Math.max(1, Math.floor(width * dpr));
      const pixelHeight = Math.max(1, Math.floor(height * dpr));
      const minX = (width - anchorWidth) * pixelWidth / width / 2;
      const minY = (height - anchorHeight) * pixelHeight / height / 2;
      const size = [pixelWidth, pixelHeight, minX, minY].join();
      if (size === previousSize) return;
      previousSize = size;

      const bufferChanged = canvas.width !== pixelWidth || canvas.height !== pixelHeight;
      // Changing either canvas dimension clears it. Cancel the queued frame so
      // the runtime can draw the current pose into the new buffer before paint.
      if (bufferChanged) {
        rive.stopRendering();
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      }
      rive.devicePixelRatioUsed = dpr;
      rive.layout = rive.layout.copyWith({
        minX, minY, maxX: pixelWidth - minX, maxY: pixelHeight - minY,
      });
      if (bufferChanged) rive.startRendering();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    if (anchor?.current) observer.observe(anchor.current);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [rive, canvas, anchor]);
}
