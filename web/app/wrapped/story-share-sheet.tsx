"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Button from "@mui/material/Button";
import SwipeableDrawer from "@mui/material/SwipeableDrawer";
import IconButton from "@mui/material/IconButton";
import useMediaQuery from "@mui/material/useMediaQuery";
import CloseRounded from "@mui/icons-material/CloseRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import IosShareRounded from "@mui/icons-material/IosShareRounded";

type StoryImage = { file: File; url: string };
const emptyImage = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function StoryShareSheet({ open, onClose, filename, artwork }: {
  open: boolean;
  onClose: () => void;
  filename: string;
  artwork: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [attempt, setAttempt] = useState(0);
  const [image, setImage] = useState<StoryImage | null>(null);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    const node = stage.current;
    if (!open || !node) return;
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    setImage(null);
    setError("");

    async function prepareImage(target: HTMLElement) {
      const { domToBlob } = await import("modern-screenshot");
      if (signal.aborted) return;
      const images = Array.from(target.querySelectorAll("img"));
      for (const img of images) img.loading = "eager";
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          Promise.allSettled([document.fonts.ready, ...images.map(img => img.decode())]),
          new Promise<void>(resolve => { timer = setTimeout(resolve, 1600); }),
        ]);
      } finally {
        clearTimeout(timer);
      }
      if (signal.aborted) return;
      const blob = await domToBlob(target, {
        scale: 2,
        timeout: 6000,
        fetch: { placeholderImage: emptyImage, requestInit: { signal } },
      });
      if (signal.aborted) return;
      if (!blob?.size) throw new Error("Image generation failed");
      const file = new File([blob], filename, { type: "image/png" });
      url = URL.createObjectURL(file);
      setImage({ file, url });
    }

    void prepareImage(node).catch(() => {
      if (!signal.aborted) setError("Couldn’t create the image. Try again.");
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, attempt, filename]);

  const canShare = image && typeof navigator.share === "function" && navigator.canShare?.({ files: [image.file] });

  async function shareImage() {
    if (!image || sharing) return;
    setSharing(true);
    setError("");
    try {
      await navigator.share({ files: [image.file] });
      onClose();
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError")) {
        setError("Couldn’t share the image. You can download it below.");
      }
    } finally {
      setSharing(false);
    }
  }

  return <>
    {open && <div className="cw-share-export-stage" aria-hidden="true" inert>
      <div ref={stage}>{artwork}</div>
    </div>}
    <SwipeableDrawer anchor="bottom" open={open} onClose={onClose} onOpen={() => {}}
      disableSwipeToOpen disableDiscovery ModalProps={{ keepMounted: false }}
      transitionDuration={reduceMotion ? 0 : { enter: 360, exit: 220 }}
      slotProps={{
        paper: { className: "cw-share-sheet", role: "dialog", "aria-modal": true, "aria-labelledby": "cw-share-title" },
        backdrop: { className: "cw-share-scrim" },
      }}>
      <div className="cw-share-handle" aria-hidden="true" />
      <header className="cw-share-header">
        <h2 id="cw-share-title">Share story</h2>
        <IconButton className="cw-share-close" aria-label="Close share sheet" onClick={onClose} autoFocus>
          <CloseRounded />
        </IconButton>
      </header>
      <div className="cw-share-preview" aria-busy={!image && !error}>
        {image ? <img src={image.url} alt="Preview of the story image" /> : <div className="cw-share-placeholder" role="status">
          {!error && <span className="cw-share-spinner" aria-hidden="true" />}
          {error ? <Button onClick={() => setAttempt(value => value + 1)}>Try again</Button> : "Preparing image…"}
        </div>}
      </div>
      {error && <p className="cw-share-error" role="status">{error}</p>}
      <div className="cw-share-actions">
        {canShare ? <Button variant="contained" className="cw-share-primary" disabled={sharing}
          startIcon={<IosShareRounded />} onClick={() => void shareImage()}>Share image</Button>
          : <Button variant="contained" className="cw-share-primary"
            component="a" download={filename} href={image?.url} disabled={!image}
            startIcon={<DownloadRounded />}>Download PNG</Button>}
      </div>
      {canShare && <Button className="cw-share-download" component="a" download={filename}
        href={image.url} disabled={sharing} startIcon={<DownloadRounded />}>Download PNG</Button>}
    </SwipeableDrawer>
  </>;
}
