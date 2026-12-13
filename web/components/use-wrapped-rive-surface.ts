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
    const resize = () => {
      // Layout dimensions exclude the camera and keyboard transforms.
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(maxPixels / (width * height)),
        maxDimension / Math.max(width, height),
      );
      const pixelWidth = Math.max(1, Math.floor(width * dpr));
      const pixelHeight = Math.max(1, Math.floor(height * dpr));
      const anchorWidth = anchor?.current?.clientWidth ?? width;
      const anchorHeight = anchor?.current?.clientHeight ?? height;
      const minX = (width - anchorWidth) * pixelWidth / width / 2;
      const minY = (height - anchorHeight) * pixelHeight / height / 2;
      const size = [pixelWidth, pixelHeight, minX, minY].join();
      if (size === previousSize) return;
      previousSize = size;

      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      rive.devicePixelRatioUsed = dpr;
      rive.layout = rive.layout.copyWith({
        minX, minY, maxX: pixelWidth - minX, maxY: pixelHeight - minY,
      });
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
