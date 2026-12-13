"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

export default function WrappedPeopleMotion({ arriving, onEntranceStart, onEntranceComplete }: {
  arriving: boolean;
  onEntranceStart: () => void;
  onEntranceComplete: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const { rive, setCanvasRef } = useRive({
    src: process.env.NEXT_PUBLIC_WRAPPED_PEOPLE_SRC || "/rive/wrapped-people.riv",
    stateMachine: "Constellation",
    autoplay: false,
    shouldDisableRiveListeners: true,
    layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
    onLoadError: () => setFailed(true),
  }, { shouldResizeCanvasToContainer: false });

  useLayoutEffect(() => {
    if ((!rive && !failed) || arriving) return;
    const incoming = surface.current?.parentElement;
    const layout = incoming?.closest(".cw-picker-layout");
    if (!incoming || !layout) return;
    onEntranceStart();
    layout.setAttribute("data-camera-moving", "");
    const target = incoming.getBoundingClientRect();
    const from = `translate(${window.innerWidth / 2 - target.left - target.width / 2}px, ${window.innerHeight / 2 - target.top - target.height / 2}px) scale(1.8)`;
    const animation = incoming.animate([{ transform: from }, { transform: 'translate(0, 0) scale(1)' }], {
      duration: 1200, easing: 'cubic-bezier(.22,.6,.22,1)',
    });
    const restoreOverflow = () => layout.removeAttribute("data-camera-moving");
    void animation.finished.then(() => {
      restoreOverflow();
      onEntranceComplete();
    }, () => {});
    return () => {
      animation.cancel();
      restoreOverflow();
    };
  }, [rive, failed, arriving, onEntranceStart, onEntranceComplete]);

  useLayoutEffect(() => {
    const anchor = surface.current;
    const canvas = anchor?.querySelector("canvas");
    if (!rive || !anchor || !canvas) return;

    const resize = () => {
      // Measure before the camera and keyboard transforms so they never resize the buffer.
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 4096 / Math.max(width, height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const minX = (canvas.width - anchor.clientWidth * dpr) / 2;
      const minY = (canvas.height - anchor.clientHeight * dpr) / 2;
      rive.layout = rive.layout.copyWith({
        minX, minY, maxX: canvas.width - minX, maxY: canvas.height - minY,
      });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [rive, failed, arriving]);

  useEffect(() => {
    if (!rive) return;
    const update = () => {
      if (arriving || document.hidden) rive.pause();
      else rive.play("Constellation");
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [rive, arriving]);

  const showPoster = failed || (!rive && !arriving);
  return <div ref={surface} className="cw-people-motion" aria-hidden="true" style={{ visibility: arriving ? "hidden" : "visible" }}
    data-entrance={!arriving && (rive || failed) ? "started" : "waiting"}
    data-motion={arriving ? "waiting" : failed ? "fallback" : !rive ? "loading" : "playing"}>
    {showPoster && <img className="cw-people-poster" src={process.env.NEXT_PUBLIC_WRAPPED_PEOPLE_POSTER || "/rive/wrapped-people-still.png"} alt="" />}
    {!failed && <canvas ref={setCanvasRef} tabIndex={-1} style={{ visibility: arriving || showPoster ? "hidden" : "visible" }} />}
  </div>;
}
