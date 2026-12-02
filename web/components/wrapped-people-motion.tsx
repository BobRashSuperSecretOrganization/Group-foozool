"use client";

import { useEffect, useRef, useState } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

export default function WrappedPeopleMotion({ paused, arriving, onEntranceComplete }: { paused: boolean; arriving: boolean; onEntranceComplete: () => void }) {
  const [failed, setFailed] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const { rive, RiveComponent } = useRive({
    src: "/rive/wrapped-people.riv",
    stateMachine: "Constellation",
    autoplay: false,
    shouldDisableRiveListeners: true,
    layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
    onLoadError: () => setFailed(true),
  });

  useEffect(() => {
    if ((!rive && !failed) || arriving) return;
    const incoming = surface.current?.parentElement;
    if (!incoming) return;
    const target = incoming.getBoundingClientRect();
    const from = `translate(${window.innerWidth / 2 - target.left - target.width / 2}px, ${window.innerHeight / 2 - target.top - target.height / 2}px) scale(1.8)`;
    const animation = incoming.animate([{ transform: from }, { transform: 'translate(0, 0) scale(1)' }], {
      duration: 1200, easing: 'cubic-bezier(.22,.6,.22,1)',
    });
    void animation.finished.then(onEntranceComplete, () => {});
    return () => animation.cancel();
  }, [rive, failed, arriving, onEntranceComplete]);

  useEffect(() => {
    if (!rive) return;
    const update = () => {
      if (arriving || paused || document.hidden) rive.pause();
      else { rive.play("Constellation"); setHasPlayed(true); }
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [rive, arriving, paused]);

  const showPoster = failed || (!rive && !arriving) || (paused && !hasPlayed);
  return <div ref={surface} className="cw-people-motion" aria-hidden="true" style={{ visibility: arriving ? "hidden" : "visible" }}
    data-entrance={!arriving && (rive || failed) ? "started" : "waiting"}
    data-motion={arriving ? "waiting" : failed ? "fallback" : !rive ? "loading" : paused ? "paused" : "playing"}>
    {showPoster && <img className="cw-people-poster" src="/rive/wrapped-people-still.png" alt="" />}
    {!failed && <RiveComponent tabIndex={-1} style={{ visibility: arriving || showPoster ? "hidden" : "visible" }} />}
  </div>;
}
