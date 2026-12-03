import { flushSync } from "react-dom";

type Direction = 1 | -1;

export function storyMotionEnabled() {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches && typeof Element.prototype.animate === "function";
}

export function animateStoryParts(parts: Element[], direction: Direction, entering: boolean) {
  return parts.map(part => {
    const art = part.matches(".liner-art, .cw-picker-art");
    const resting = { opacity: 1, transform: "none" };
    const travel = {
      opacity: 0,
      transform: `translateX(${direction * (entering ? 1 : -1) * (art ? 34 : 18)}px) scale(${art ? .92 : 1})`,
    };
    return part.animate(entering ? [travel, resting] : [resting, travel], {
      duration: entering ? (art ? 460 : 380) : 180,
      delay: entering && !art ? (part.matches(".liner-body") ? 100 : 55) : 0,
      easing: entering ? "cubic-bezier(.16,.76,.25,1)" : "cubic-bezier(.55,.05,.85,.55)",
      fill: entering ? "backwards" : "forwards",
    });
  });
}

export async function playStoryCut(
  panel: HTMLElement | null,
  direction: Direction,
  outgoing: Element[],
  swap: () => void,
  incoming: () => Element[],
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
      { duration: 230, easing: "cubic-bezier(.45,0,.7,.42)", fill: "both" },
    );
    const departure = animateStoryParts(outgoing, direction, false);
    animations.push(cover, ...departure);
    await settled(cover);
    if (signal.aborted) return;

    // Keep the frame covered until React has committed the next story.
    flushSync(swap);
    departure.forEach(animation => animation.cancel());
    if (!storyMotionEnabled()) return;

    const reveal = panel.animate(
      { transform: [position(0), position(-110 * direction)] },
      { duration: 320, easing: "cubic-bezier(.18,.58,.21,1)", fill: "both" },
    );
    cover.cancel();
    const arrival = [reveal, ...animateStoryParts(incoming(), direction, true)];
    animations.push(...arrival);
    await Promise.all(arrival.map(settled));
  } finally {
    signal.removeEventListener("abort", cancel);
    delete panel.dataset.active;
    cancel();
  }
}
