import type { Viewport } from "next";
import WrappedPlayer from "./wrapped-player";

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function WrappedPage() {
  return <>
    <link rel="preload" href="/fonts/dm-mono/regular.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
    <link rel="preload" href="/fonts/dm-mono/medium.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
    <WrappedPlayer />
  </>;
}
