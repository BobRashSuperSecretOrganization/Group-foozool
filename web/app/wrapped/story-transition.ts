import { flushSync } from "react-dom";

type Direction = 1 | -1;

export function storyMotionEnabled() {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches && typeof Element.prototype.animate === "function";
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

export async function playStoryCut(
  panel: HTMLElement | null,
  direction: Direction,
  outgoing: Element[],
  swap: () => void,
  signal: AbortSignal,
) {
  if (signal.aborted) return;
  if (!panel || !storyMotionEnabled()) {
    swap();
    return;
  }

  const animations: Animation[] = [];
  const cancel = () => animations.forEach(animation => animation.cancel());
  const settled = (animation: Animation) => animation.finished.catch(() => {});
  const position = (x: number) => `translateX(${x}%) skewX(-11deg)`;
  panel.dataset.active = "";
  signal.addEventListener("abort", cancel, { once: true });

  try {
    const cover = panel.animate(
      { transform: [position(110 * direction), position(0)] },
      { duration: 180, easing: "cubic-bezier(.45,0,.7,.42)", fill: "both" },
    );
    const departure = outgoing.map(part => part.animate(
      { transform: ["none", `translateX(${-direction * 14}px)`], opacity: [1, 0] },
      { duration: 160, easing: "ease-in", fill: "forwards" },
    ));
    animations.push(cover, ...departure);
    await settled(cover);
    if (signal.aborted) return;

    // Keep the frame covered until React has committed the next story.
    flushSync(swap);
    departure.forEach(animation => animation.cancel());
    if (!storyMotionEnabled()) return;

    const reveal = panel.animate(
      { transform: [position(0), position(-110 * direction)] },
      { duration: 240, easing: "cubic-bezier(.18,.58,.21,1)", fill: "both" },
    );
    cover.cancel();
    animations.push(reveal);
    await settled(reveal);
  } finally {
    signal.removeEventListener("abort", cancel);
    delete panel.dataset.active;
    cancel();
  }
}
