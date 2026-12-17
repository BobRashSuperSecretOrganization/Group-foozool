import type { Viewport } from "next";
import WrappedPlayer from "./wrapped-player";

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function WrappedPage() {
  return <WrappedPlayer />;
}
