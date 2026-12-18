"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { captureArtwork, imagePixels, SharedArtwork } from "./recap-art";
import { savingData } from "./preload";
import Button from "@mui/material/Button";
import SwipeableDrawer from "@mui/material/SwipeableDrawer";
import IconButton from "@mui/material/IconButton";
import useMediaQuery from "@mui/material/useMediaQuery";
import CloseRounded from "@mui/icons-material/CloseRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import IosShareRounded from "@mui/icons-material/IosShareRounded";

type Preparation = { revision: object | undefined; artwork: Map<string, string | null> };
type StoryImage = { file: File; url: string; revision: object | undefined };
const loadRenderer = () => import("modern-screenshot");
// Capture decoded pixels before the DOM renderer clones the story. In particular,
// a second request for a catalog redirect can time out even after it was painted.
async function decodedArtwork(target: HTMLElement, signal: AbortSignal) {
  const sources = new Map<string, HTMLImageElement>();
  const ready = async () => {
    const visited = new Set<HTMLImageElement>();
    // A failed primary photo can cause RankArt to mount a catalog fallback.
    // Include that replacement in the same readiness check before cloning.
    while (true) {
      signal.throwIfAborted();
      const images = Array.from(target.querySelectorAll("img")).filter(img => !visited.has(img));
      if (!images.length) return;
      await Promise.all(images.map(async img => {
        visited.add(img);
        try {
          await img.decode();
        } catch (error) {
          if (!img.closest(".rank-art, .cw-first-share-avatar") && target.contains(img)) throw error;
          await new Promise(requestAnimationFrame);
          return;
        }
        signal.throwIfAborted();
        if (img.closest(".rank-art")) img.dataset.loaded = "";
        sources.set(img.currentSrc || img.src, img);
      }));
    }
  };
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(18000)]);
  await Promise.race([
    Promise.all([ready(), document.fonts.ready]),
    new Promise((_, reject) => {
      deadline.throwIfAborted();
      deadline.addEventListener("abort", () => reject(deadline.reason), { once: true });
    }),
  ]);

  return async (url: string) => {
    const img = sources.get(url);
    // Keep the large, already compressed crowd poster in its original format.
    if (!img || img.classList.contains("cg-poster")) return false;
    return imagePixels(img);
  };
}

export function warmStoryImageRenderer() {
  void loadRenderer().catch(() => {});
}

export function StoryShareSheet({ open, onClose, filename, artwork, revision, source, canPrepare }: {
  open: boolean;
  onClose: () => void;
  filename: string;
  artwork: ReactNode;
  revision?: object;
  source: RefObject<HTMLDivElement | null>;
  canPrepare: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const requested = useRef(false);
  const mobile = useMediaQuery("(pointer: coarse), (max-width: 700px)");
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [attempt, setAttempt] = useState(0);
  const [preparation, setPreparation] = useState<Preparation | null>(null);
  const prepared = preparation?.revision === revision ? preparation : null;
  const [cachedImage, setImage] = useState<StoryImage | null>(null);
  const image = cachedImage?.revision === revision ? cachedImage : null;
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!cachedImage) return;
    return () => URL.revokeObjectURL(cachedImage.url);
  }, [cachedImage]);

  // Prepare only the current, settled story. Opening the drawer takes priority
  // over the idle delay and can reuse an in-flight or completed export.
  useEffect(() => {
    if (open) {
      // A speculative failure gets one fresh attempt when the user asks to share.
      if (!requested.current && error && prepared && !image) {
        setError("");
        setAttempt(value => value + 1);
      }
      requested.current = true;
      if (!image && !prepared) {
        setError("");
        setPreparation({ revision, artwork: captureArtwork(source.current) });
      }
      return;
    }
    if (!canPrepare && prepared) setPreparation(null);
    if (image || prepared || requested.current || !canPrepare || savingData()) return;
    let idle: number | undefined;
    const timer = window.setTimeout(() => {
      const prepare = () => {
        if (document.hidden || !source.current || Array.from(source.current.querySelectorAll("img")).some(img => !img.complete)) return;
        setError("");
        setPreparation({ revision, artwork: captureArtwork(source.current) });
      };
      if (typeof requestIdleCallback === "function") idle = requestIdleCallback(prepare);
      else prepare();
    }, 2500);
    return () => {
      window.clearTimeout(timer);
      if (idle !== undefined) cancelIdleCallback(idle);
    };
  }, [open, canPrepare, image, prepared, revision, source, error]);

  useEffect(() => {
    const node = stage.current;
    if (!prepared || !node || image) return;
    setError("");
    const controller = new AbortController();
    const { signal } = controller;

    async function prepareImage(target: HTMLElement) {
      const [{ domToBlob }, fetchFn] = await Promise.all([loadRenderer(), decodedArtwork(target, signal)]);
      if (signal.aborted) return;

      const blob = await domToBlob(target, {
        scale: 2,
        // Keep WebKit’s redraw workaround, with frame-sized waits instead of
        // the default 100ms delay for every embedded image/gradient.
        drawImageInterval: 20,
        timeout: 18000,
        fetchFn,
        fetch: { requestInit: { cache: "force-cache", signal } },
        features: { copyScrollbar: false },
        filter: child => !(child instanceof Element && child.matches(".cw-reel-display")),
        onCloneEachNode: () => signal.throwIfAborted(),
        onCloneNode: () => signal.throwIfAborted(),
        onEmbedNode: () => signal.throwIfAborted(),
      });
      if (signal.aborted) return;
      if (!blob?.size) throw new Error("Image generation failed");
      const file = new File([blob], filename, { type: "image/png" });
      setImage({ file, url: URL.createObjectURL(file), revision });
      setPreparation(null);
    }

    void prepareImage(node).catch((reason) => {
      if (signal.aborted) return;
      console.warn("Story image generation failed", reason);
      setError("Couldn’t create the image. Try again.");
      controller.abort();
    });
    return () => controller.abort();
  }, [prepared, attempt, filename, image, revision]);

  function closeSheet() {
    if (!image) setPreparation(null);
    setError("");
    onClose();
  }

  const canShare = image && typeof navigator.share === "function" && navigator.canShare?.({ files: [image.file] });

  async function shareImage() {
    if (!image || sharing) return;
    setSharing(true);
    setError("");
    try {
      await navigator.share({ files: [image.file] });
      window.dispatchEvent(new Event("cw-saved"));
      closeSheet();
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError")) {
        setError(mobile ? "Couldn’t share. Press and hold the preview to save it." : "Couldn’t share the image. You can download it below.");
      }
    } finally {
      setSharing(false);
    }
  }

  return <>
    {prepared && !image && !error && <div className="cw-share-export-stage" aria-hidden="true" inert>
      <div ref={stage} key={attempt}><SharedArtwork.Provider value={prepared.artwork}>{artwork}</SharedArtwork.Provider></div>
    </div>}
    <SwipeableDrawer anchor="bottom" open={open} onClose={closeSheet} onOpen={() => {}}
      disableSwipeToOpen disableDiscovery ModalProps={{ keepMounted: false }}
      transitionDuration={reduceMotion ? 0 : { enter: 360, exit: 220 }}
      slotProps={{
        paper: { className: "cw-share-sheet", role: "dialog", "aria-modal": true, "aria-labelledby": "cw-share-title" },
        backdrop: { className: "cw-share-scrim" },
      }}>
      <div className="cw-share-handle" aria-hidden="true" />
      <header className="cw-share-header">
        <h2 id="cw-share-title">Share story</h2>
        <IconButton className="cw-share-close" aria-label="Close share sheet" onClick={closeSheet} autoFocus>
          <CloseRounded />
        </IconButton>
      </header>
      <div className="cw-share-preview" aria-busy={!image && !error}>
        {image ? <img src={image.url} alt="Preview of the story image" /> : <div className="cw-share-placeholder" role="status">
          {!error && <span className="cw-share-spinner" aria-hidden="true" />}
          {error ? <Button onClick={() => { setError(""); setAttempt(value => value + 1); }}>Try again</Button> : "Preparing image…"}
        </div>}
      </div>
      {error && <p className="cw-share-error" role="status">{error}</p>}
      <div className="cw-share-actions">
        {canShare || (mobile && !image) ? <Button variant="contained" className="cw-share-primary" disabled={sharing || !image}
          startIcon={<IosShareRounded />} onClick={() => void shareImage()}>Share image</Button>
          : mobile ? <p role="status">Press and hold the image to save or share it.</p>
          : <Button variant="contained" className="cw-share-primary"
            component="a" onClick={() => window.dispatchEvent(new Event("cw-saved"))} download={filename} href={image?.url} disabled={!image}
            startIcon={<DownloadRounded />}>Download PNG</Button>}
      </div>
      {!mobile && canShare && <Button className="cw-share-download" component="a" onClick={() => window.dispatchEvent(new Event("cw-saved"))} download={filename}
        href={image.url} disabled={sharing} startIcon={<DownloadRounded />}>Download PNG</Button>}
    </SwipeableDrawer>
  </>;
}
