"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Alignment, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";
import { recapArtwork } from "../app/wrapped/story-assets";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const layout = new Layout({ fit: Fit.Cover, alignment: Alignment.Center });

const papers: Record<string, number> = {
  "lead-welcome": 0xff1e162a, welcome: 0xff211529,
  "lead-shares": 0xff25181f, shares: 0xff251821,
  "lead-artists": 0xff1e1634, artists: 0xff20182f,
  "lead-songs": 0xff281522, songs: 0xff231626,
  "lead-genres": 0xff172127, genres: 0xff172529,
  "lead-chapters": 0xff2a1d22, chapters: 0xff251b21,
  "lead-month": 0xff182928, month: 0xff19252c,
  "lead-hit": 0xff281522, hit: 0xff2d1727,
  "lead-received": 0xff21182d, received: 0xff281a2e,
  "lead-given": 0xff182627, given: 0xff18272f,
  "lead-twin": 0xff20172e, twin: 0xff211b32,
  "lead-standout": 0xff2a1d29, standout: 0xff2b1927,
  "lead-persona": 0xff192334, persona: 0xff20243b,
  "lead-recap": 0xff232137, recap: 0xff202033,
};
const blackPaper = 0xff14101b;

export default function WrappedRecapMotion({ buffer, paused, leaving, storyId, artworkId, onIntroComplete, onError }: {
  buffer?: ArrayBuffer;
  paused: boolean;
  leaving: boolean;
  storyId: string;
  artworkId: string;
  onIntroComplete: (storyId: string) => void;
  onError: () => void;
}) {
  const { rive, setCanvasRef, setContainerRef } = useRive({
    ...(buffer ? { buffer } : { src: recapArtwork }),
    artboard: "Story stage",
    stateMachine: "Story motion",
    autoBind: true,
    autoplay: false,
    shouldDisableRiveListeners: true,
    layout,
    onLoadError: onError,
  }, { customDevicePixelRatio: 1 });

  // The decorative Rive canvas is independent of text, cover art and exported PNGs.
  // Sample once per deck. Ignore background tabs and isolated stalls during loading.
  const [lowResolution, setLowResolution] = useState(false);
  useEffect(() => {
    if (!rive || paused || lowResolution) return;
    let previous = 0, frames = 0, slow = 0;
    let frame = requestAnimationFrame(sample);
    function sample(time: number) {
      if (document.hidden) {
        previous = frames = slow = 0;
      } else if (previous) {
        if (time - previous > 35) slow++;
        if (++frames === 8) {
          if (slow >= 6) setLowResolution(true);
          return;
        }
      }
      previous = document.hidden ? 0 : time;
      frame = requestAnimationFrame(sample);
    }
    return () => cancelAnimationFrame(frame);
  }, [rive, paused, lowResolution]);
  const artboards = useRef(new Map<string, NonNullable<ReturnType<NonNullable<typeof rive>["getBindableArtboard"]>>>());
  const settled = useRef(false);
  const current = useRef<{ storyId: string; slot: "A" | "B"; artworkId: string } | null>(null);

  useLayoutEffect(() => {
    const cache = artboards.current;
    return () => { cache.clear(); current.current = null; };
  }, [rive]);

  useLayoutEffect(() => {
    if (!rive || paused || leaving) return;
    const introComplete = rive.viewModelInstance?.trigger("introComplete");
    if (!introComplete) { onError(); return; }
    let settle: number | undefined;
    const complete = () => {
      if (current.current?.storyId !== storyId || settle !== undefined) return;
      onIntroComplete(storyId);
      // Leave the last frame on screen instead of repainting while someone reads.
      settle = window.setTimeout(() => { settled.current = true; rive.pause(); }, 1800);
    };
    introComplete.on(complete);
    return () => {
      clearTimeout(settle);
      introComplete.off(complete);
    };
  }, [rive, paused, leaving, storyId, artworkId, onIntroComplete, onError]);

  useLayoutEffect(() => {
    if (!rive || paused) return;
    const model = rive.viewModelInstance;
    if (!model) { onError(); return; }
    if (leaving) {
      model.trigger("leave")?.trigger();
      return;
    }
    const previous = current.current;
    if (previous?.storyId === storyId) return;
    const slot = previous?.slot === "A" ? "B" : "A";
    const artwork = artboards.current.get(artworkId) ?? rive.getBindableArtboard(artworkId);
    const incoming = model.artboard(`art${slot}`);
    const reveal = model.trigger(previous ? "splice" : "arrive");
    if (!artwork || !incoming || !reveal) { onError(); return; }
    const showA = model.boolean("showA");
    const showB = model.boolean("showB");
    const paper = model.color("paper");
    const previousPaper = model.color("previousPaper");
    if (showA) showA.value = slot === "A";
    if (showB) showB.value = slot === "B";
    if (previousPaper) previousPaper.value = previous ? papers[previous.artworkId] ?? blackPaper : blackPaper;
    if (paper) paper.value = papers[artworkId] ?? blackPaper;
    artboards.current.set(artworkId, artwork);
    incoming.value = artwork;
    current.current = { storyId, slot, artworkId };
    reveal.trigger();
  }, [rive, paused, leaving, storyId, artworkId, onError]);

  useEffect(() => {
    if (!rive) return;
    settled.current = false;
    const update = () => {
      if (paused || document.hidden || settled.current) rive.pause();
      else if (!rive.isPlaying) rive.play();
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [rive, paused, storyId, leaving]);

  return <div ref={setContainerRef} className="cw-recap-motion" data-low-resolution={lowResolution || undefined} data-motion={rive ? (paused ? "paused" : "playing") : "loading"}>
    <canvas ref={setCanvasRef} />
  </div>;
}
