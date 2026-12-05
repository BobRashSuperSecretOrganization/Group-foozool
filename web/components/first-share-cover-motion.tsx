"use client";

import { useEffect, useRef, useState } from "react";
import { decodeImage, Fit, Layout, RuntimeLoader, useRive } from "@rive-app/react-webgl2";

RuntimeLoader.setWasmUrl("/rive/rive.wasm");
RuntimeLoader.setWasmFallbackUrl("/rive/rive_fallback.wasm");

const layout = new Layout({ fit: Fit.Contain });

export default function FirstShareCoverMotion({ bytes }: { bytes: Uint8Array }) {
  const bound = useRef(false);
  const firstFramePending = useRef(false);
  const [visible, setVisible] = useState(false);
  const { rive, RiveComponent } = useRive({
    src: "/rive/wrapped-first-share.riv",
    artboard: "First share sleeve",
    stateMachines: "Sleeve reveal",
    autoBind: true,
    autoplay: false,
    layout,
    onAdvance: () => {
      if (!firstFramePending.current) return;
      firstFramePending.current = false;
      setVisible(true);
    },
    onLoadError: () => setVisible(false),
  });

  useEffect(() => {
    const cover = rive?.viewModelInstance?.image("cover");
    if (!rive || !cover) return;
    let active = true;
    function syncPlayback() {
      if (document.hidden) rive?.pause();
      else if (bound.current) rive?.play();
    }
    void decodeImage(bytes).then(image => {
      if (active) {
        cover.value = image;
        bound.current = true;
        firstFramePending.current = true;
        syncPlayback();
      }
      image.unref();
    }).catch(() => setVisible(false));

    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      active = false;
      bound.current = false;
      firstFramePending.current = false;
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [bytes, rive]);

  return <div className="cw-first-cover-motion" data-cover-ready={visible} aria-hidden="true">
    <RiveComponent />
  </div>;
}
