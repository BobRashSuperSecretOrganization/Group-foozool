"use client";

import { useEffect } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const layout = new Layout({ fit: Fit.Cover, alignment: Alignment.Center });

export default function WrappedRecapMotion({ paused, cool, storyId }: { paused: boolean; cool: boolean; storyId: string }) {
  const { rive, setCanvasRef, setContainerRef } = useRive({
    src: "/rive/recap-spectrum.riv",
    artboard: "Spectrum",
    stateMachine: "Ambient",
    autoBind: true,
    autoplay: false,
    shouldDisableRiveListeners: true,
    layout,
  });

  useEffect(() => {
    const colorway = rive?.viewModelInstance?.boolean("cool");
    if (colorway) colorway.value = cool;
  }, [rive, cool]);

  useEffect(() => {
    if (!paused) rive?.viewModelInstance?.trigger("cut")?.trigger();
  }, [rive, paused, storyId]);

  useEffect(() => {
    if (!rive) return;
    const update = () => {
      if (paused || document.hidden) rive.pause();
      else rive.play();
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [rive, paused]);

  return <div ref={setContainerRef} className="cw-recap-motion" data-motion={rive ? (paused ? "paused" : "playing") : "loading"}>
    <canvas ref={setCanvasRef} />
  </div>;
}
