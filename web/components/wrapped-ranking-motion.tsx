"use client";

import { useEffect, useRef, useState } from "react";
import { Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const layout = new Layout({ fit: Fit.Contain });

export default function WrappedRankingMotion() {
  const painted = useRef(false);
  const [ready, setReady] = useState(false);
  const { rive, RiveComponent } = useRive({
    src: "/rive/wrapped-ranking.riv",
    artboard: "Ranking spotlight",
    stateMachines: "Spotlight entrance",
    autoplay: false,
    useOffscreenRenderer: true,
    shouldDisableRiveListeners: true,
    layout,
    onAdvance: () => {
      if (painted.current) return;
      painted.current = true;
      setReady(true);
    },
  });

  useEffect(() => {
    if (!rive) return;
    const sync = () => { if (document.hidden) rive.pause(); else rive.play(); };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [rive]);

  return <div className="cw-ranked-motion" data-ranking-motion={ready ? "ready" : "loading"} aria-hidden="true">
    <RiveComponent />
  </div>;
}
