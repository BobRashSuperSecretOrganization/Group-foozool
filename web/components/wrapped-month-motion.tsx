"use client";

import { useEffect, useState } from "react";
import { Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const layout = new Layout({ fit: Fit.Fill });

export default function WrappedMonthMotion({ position }: { position: number }) {
  const [ready, setReady] = useState(false);
  const { rive, RiveComponent } = useRive({
    src: "/rive/wrapped-month.riv",
    stateMachine: "Film transport",
    autoBind: true,
    autoplay: true,
    useOffscreenRenderer: true,
    shouldDisableRiveListeners: true,
    layout,
    onRiveReady: () => setReady(true),
  });

  useEffect(() => {
    const input = rive?.viewModelInstance?.number("position");
    if (input) input.value = position;
  }, [rive, position]);

  return <div className="cw-year-motion" data-ready={ready} aria-hidden="true"><RiveComponent /></div>;
}
