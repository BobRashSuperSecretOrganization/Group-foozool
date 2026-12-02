"use client";

import { useEffect, useState } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

// Serve the matching runtime locally so animation never depends on a third-party CDN.
RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

export default function WrappedHomeMotion({ paused }: { paused: boolean }) {
  const [ready, setReady] = useState(false);
  const { rive, RiveComponent } = useRive({
    src: "/rive/wrapped-home.riv",
    stateMachine: "Ambient",
    autoplay: false,
    layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
    onRiveReady: () => setReady(true),
    onLoadError: () => setReady(false),
  });

  useEffect(() => {
    if (!rive) return;
    const update = () => {
      if (paused || document.hidden) rive.pause();
      else rive.play("Ambient");
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [rive, paused]);

  return <div className={`cw-home-animation${ready ? " is-ready" : ""}`} data-motion={ready ? paused ? "paused" : "playing" : "loading"}>
    <RiveComponent aria-hidden="true" tabIndex={-1} />
  </div>;
}
