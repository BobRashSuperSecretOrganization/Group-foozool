import { supportsWrappedGraphics } from "./graphics";

export function storyMotionEnabled() {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches && supportsWrappedGraphics();
}

export async function playStoryOutro(outgoing: Element[], signal: AbortSignal, duration = 340) {
  if (signal.aborted || document.hidden || !storyMotionEnabled()) return;
  const animations = outgoing.map(part => part.animate(
    { opacity: [1, 0] },
    { duration, easing: "cubic-bezier(.45,0,.7,.42)", fill: "both" },
  ));
  const cancel = () => animations.forEach(animation => animation.cancel());
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  preference.addEventListener("change", cancel);
  document.addEventListener("visibilitychange", cancel);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await Promise.allSettled(animations.map(animation => animation.finished));
  } finally {
    signal.removeEventListener("abort", cancel);
    preference.removeEventListener("change", cancel);
    document.removeEventListener("visibilitychange", cancel);
    cancel();
  }
}

export function waitForStorySplice(signal: AbortSignal) {
  if (signal.aborted || document.hidden || !storyMotionEnabled()) return Promise.resolve();
  return new Promise<void>(resolve => {
    // The artwork and paper fades share 72 frames at 60fps.
    const timer = window.setTimeout(finish, 1225);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      document.removeEventListener("visibilitychange", finish);
      resolve();
    }
    signal.addEventListener("abort", finish, { once: true });
    document.addEventListener("visibilitychange", finish);
  });
}
