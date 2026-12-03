"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

// The home artwork uses the same WASM build.
RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const timelines = {
  orbit: "Orbit", pulse: "Pulse", sweep: "Sweep",
  portrait: "Portrait", pressing: "Pressing", signal: "Signal", archive: "Archive",
} as const;
type Variant = keyof typeof timelines;

type Props = {
  paused: boolean;
  reducedMotion: boolean;
  variant?: Variant;
  scene?: string;
  cue?: boolean;
};

const stageStyle: CSSProperties = {
  position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden",
  backgroundPosition: "center", backgroundSize: "cover", backgroundRepeat: "no-repeat",
};
const surfaceStyle: CSSProperties = { width: "100%", height: "100%", display: "block" };
const layout = new Layout({ fit: Fit.Cover, alignment: Alignment.Center });

function posterStyle(variant: Variant): CSSProperties {
  return { ...stageStyle, backgroundImage: `url("/rive/recap-${variant}.png")` };
}

function AnimatedStage({ variant, paused, scene, cue }: { variant: Variant; paused: boolean; scene: string; cue: boolean }) {
  const timeline = timelines[variant] + (cue ? " Cue" : "");
  const { rive, setCanvasRef, setContainerRef } = useRive({
    src: "/rive/recap-stage.riv?v=2",
    artboard: "Recap stage",
    autoplay: false,
    shouldDisableRiveListeners: true,
    layout,
  });

  // Reset on navigation so revisiting a cue replays its opening.
  useEffect(() => {
    if (!rive) return;
    rive.stop();
    rive.play(timeline);
    rive.scrub(timeline, 0);
  }, [rive, timeline, scene]);

  useEffect(() => {
    if (!rive) return;
    const update = () => {
      if (paused || document.hidden) rive.pause(timeline);
      else rive.play(timeline);
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [rive, timeline, scene, paused]);

  // A slide first visited while paused opens on its own first frame. Keep the
  // live canvas frozen for the slide on which the listener pressed pause.
  const lastPlayingScene = useRef<string | null>(null);
  useEffect(() => {
    if (!paused) lastPlayingScene.current = scene;
    else if (lastPlayingScene.current !== scene) lastPlayingScene.current = null;
  }, [paused, scene]);
  const showPoster = !rive || (paused && lastPlayingScene.current !== scene);

  return (
    <div
      ref={setContainerRef}
      className="cw-recap-motion"
      aria-hidden="true"
      data-variant={variant}
      data-motion={rive ? (paused ? "paused" : "playing") : "fallback"}
      style={showPoster ? posterStyle(variant) : stageStyle}
    >
      <canvas ref={setCanvasRef} style={showPoster ? { ...surfaceStyle, visibility: "hidden" } : surfaceStyle} />
    </div>
  );
}

export default function WrappedRecapMotion({ paused, reducedMotion, variant = "orbit", scene = variant, cue = false }: Props) {
  if (reducedMotion) {
    return <div className="cw-recap-motion" aria-hidden="true" data-variant={variant}
      data-motion="still" style={posterStyle(variant)} />;
  }
  return <AnimatedStage variant={variant} paused={paused} scene={scene} cue={cue} />;
}
