"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function PickerCopy({ entering, children }: { entering: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const pane = ref.current;
    const layout = pane?.parentElement;
    const search = pane?.querySelector<HTMLDivElement>(".cw-search-content");
    const results = search?.querySelector<HTMLDivElement>(".cw-search-results");
    const body = results?.firstElementChild;
    if (!pane || !layout || !search || !results || !body || entering
      || typeof ResizeObserver === "undefined" || typeof Element.prototype.animate !== "function") return;

    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const desktop = matchMedia("(width > 700px)");
    let target: number | undefined;
    let animation: Animation | undefined;

    const reset = () => {
      animation?.cancel();
      animation = undefined;
      target = undefined;
      delete pane.dataset.sizingResults;
      results.style.removeProperty("height");
    };

    const resize = () => {
      if (!motion.matches) return;
      const from = results.getBoundingClientRect().height;
      const initial = target === undefined;
      pane.dataset.sizingResults = "";

      // Reserve room for the heading and input. On short screens, keep a row
      // reachable through the picker's inner scroll area.
      const resultsTop = results.getBoundingClientRect().top;
      const padding = getComputedStyle(layout);
      const room = desktop.matches
        ? layout.clientHeight - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom)
          - (resultsTop - pane.getBoundingClientRect().top)
        : search.clientHeight - (resultsTop - search.getBoundingClientRect().top);
      const available = Math.max(desktop.matches ? 68 : 0, Math.floor(room));
      const borders = results.offsetHeight - results.clientHeight;
      const next = Math.min(available, Math.ceil(body.getBoundingClientRect().height) + borders);
      if (next === target) return;

      target = next;
      animation?.cancel();
      // Keep the viewport sized independently of the rows, even between animations.
      results.style.height = `${next}px`;
      if (initial || Math.abs(next - from) < 1) return;

      const overshoot = Math.min(available, Math.max(0, next + Math.sign(next - from) * Math.min(14, Math.abs(next - from) * .12)));
      animation = results.animate([
        { height: `${from}px`, easing: "cubic-bezier(.2, .15, .25, 1)" },
        { height: `${overshoot}px`, offset: .72, easing: "ease-in-out" },
        { height: `${next}px` },
      ], { duration: Math.min(500, 280 + Math.abs(next - from)) });
    };

    const observer = new ResizeObserver(resize);
    observer.observe(body);
    observer.observe(layout);
    const updatePreference = () => {
      // On mobile this area is flex-sized beneath the artwork and heading.
      if (desktop.matches || !motion.matches) observer.unobserve(search);
      else observer.observe(search);
      reset();
      resize();
    };
    updatePreference();
    motion.addEventListener("change", updatePreference);
    desktop.addEventListener("change", updatePreference);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", updatePreference);
      desktop.removeEventListener("change", updatePreference);
      reset();
    };
  }, [entering]);

  return <div ref={ref} className="cw-picker-copy">{children}</div>;
}
