"use client";

import { useEffect, useState } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive, useViewModelInstanceNumber } from "@rive-app/react-webgl2";
import { useWrappedRiveSurface } from "./use-wrapped-rive-surface";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const artworkLabels = [
  ["Exit Music (For A Film)", "Radiohead"],
  ["Kheyli Vaghte", "Mehrad Hidden"],
  ["Highway", "Behzad Leito"],
  ["Salvatore", "Lana Del Rey"],
  ["Sweater Weather", "The Neighbourhood"],
  ["Mehrad Hidden", "One of our most-shared artists"],
  ["Ebi", "One of our most-shared artists"],
  ["Hayedeh", "One of our most-shared artists"],
  ["Fadaei", "One of our most-shared artists"],
  ["Muse", "One of our most-shared artists"],
];

export default function WrappedCoversMotion({ departing, start, onReady, onError }: { departing: boolean; start: boolean; onReady: () => void; onError: () => void }) {
  const [ready, setReady] = useState(false);
  const { rive, canvas, setCanvasRef } = useRive({
    src: "/rive/wrapped-covers.riv",
    stateMachine: "Collection",
    autoBind: true,
    autoplay: false,
    enableSettling: true,
    layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
    onRiveReady: () => setReady(true),
    onLoadError: () => { setReady(false); onError(); },
  }, { shouldResizeCanvasToContainer: false });
  useWrappedRiveSurface(rive, canvas);
  const { value: hoveredCover } = useViewModelInstanceNumber("hoveredCover", rive?.viewModelInstance);
  const label = !departing && hoveredCover !== null && hoveredCover !== undefined ? artworkLabels[hoveredCover] : undefined;

  useEffect(() => {
    if (!rive) return;
    let presented = 0;
    const prepare = requestAnimationFrame(() => {
      // Warm the renderer at its real size without playing the entrance off-screen.
      rive.drawFrame();
      presented = requestAnimationFrame(onReady);
    });
    return () => { cancelAnimationFrame(prepare); cancelAnimationFrame(presented); };
  }, [rive, onReady]);

  useEffect(() => {
    if (!rive) return;
    const update = () => {
      if (!start || document.hidden) rive.pause();
      else rive.play("Collection");
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [rive, start]);

  useEffect(() => {
    const depart = rive?.viewModelInstance?.boolean("depart");
    if (depart) depart.value = departing;
    if (departing) {
      const hover = rive?.viewModelInstance?.number("hoveredCover");
      if (hover) hover.value = -1;
    }
  }, [rive, departing]);

  return <div className={`cw-home-animation${ready && start ? " is-ready" : ""}`} data-hovered={hoveredCover ?? -1} data-motion={ready ? start ? departing ? "gathering" : "playing" : "ready" : "loading"}>
    <canvas ref={setCanvasRef} aria-hidden="true" tabIndex={-1} />
    {label && <div className="cw-cover-caption"><strong>{label[0]}</strong><span>{label[1]}</span></div>}
  </div>;
}
