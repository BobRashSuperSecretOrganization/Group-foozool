"use client";

import { useEffect } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const layout = new Layout({ fit: Fit.Cover, alignment: Alignment.Center });

export default function WrappedRecapMotion({ paused, tape }: { paused: boolean; tape: boolean }) {
  const { rive, setCanvasRef, setContainerRef } = useRive({
    src: "/rive/recap-cinema.riv?v=2",
    artboard: "Record light",
    stateMachine: "Ambient",
    autoBind: true,
    autoplay: false,
    shouldDisableRiveListeners: true,
    layout,
  });

  useEffect(() => {
    const showTape = rive?.viewModelInstance?.boolean("tape");
    if (showTape) showTape.value = tape;
  }, [rive, tape]);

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
