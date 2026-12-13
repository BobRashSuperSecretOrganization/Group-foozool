"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";
import { useWrappedRiveSurface } from "./use-wrapped-rive-surface";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

export default function WrappedPeopleMotion({ arriving, onEntranceStart, onEntranceComplete }: {
  arriving: boolean;
  onEntranceStart: () => void;
  onEntranceComplete: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const camera = useRef<Animation | null>(null);
  const { rive, canvas, setCanvasRef } = useRive({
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
    camera.current = animation;
    if (document.hidden) animation.pause();
    const restoreOverflow = () => layout.removeAttribute("data-camera-moving");
    void animation.finished.then(() => {
      restoreOverflow();
      onEntranceComplete();
    }, () => {});
    return () => {
      camera.current = null;
      animation.cancel();
      restoreOverflow();
    };
  }, [rive, failed, arriving, onEntranceStart, onEntranceComplete]);

  useWrappedRiveSurface(rive, canvas, surface);

  useEffect(() => {
    const update = () => {
      if (arriving || document.hidden) rive?.pause();
      else rive?.play("Constellation");
      if (document.hidden && camera.current?.playState === "running") camera.current.pause();
      if (!document.hidden && camera.current?.playState === "paused") camera.current.play();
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
