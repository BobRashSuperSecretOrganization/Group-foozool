"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { WrappedData } from "../../lib/wrapped";
import { RollingStat } from "./rolling-stat";

const YearMotion = dynamic(() => import("../../components/wrapped-month-motion"), { ssr: false });
const monthLabel = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const monthAndYear = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const motionPreference = "(prefers-reduced-motion: reduce)";

export function PersonalMonthChart({ months, busiest }: {
  months: WrappedData["months"];
  busiest: WrappedData["months"][number];
}) {
  const counts = new Map(months.map(({ month, count }) => [month, count]));
  const years = [...new Set(months.map(({ month }) => month.slice(0, 4)))];
  const [active, setActive] = useState(() => years.indexOf(busiest.month.slice(0, 4)));
  const [swipe, setSwipe] = useState(0);
  const [animate, setAnimate] = useState(false);
  const gesture = useRef<{ id: number; x: number; width: number } | null>(null);
  const frame = useRef<number | null>(null);
  const peakMonth = monthAndYear.format(new Date(`${busiest.month}-01T12:00:00Z`));
  const peaks = months.filter(({ count }) => count === busiest.count).length;
  const canCycle = years.length > 1;

  useEffect(() => {
    const media = matchMedia(motionPreference);
    const updateMotion = () => setAnimate(!media.matches);
    updateMotion();
    media.addEventListener("change", updateMotion);
    return () => {
      media.removeEventListener("change", updateMotion);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, []);

  function settle(from: number, direction = 0) {
    if (!canCycle || frame.current !== null) return;
    function finish() {
      frame.current = null;
      setSwipe(0);
      if (direction) setActive(index => (index + 1) % years.length);
    }
    if (!animate) return finish();
    const destination = direction * 1.22;
    const started = performance.now();
    const duration = direction ? 490 : 250;
    function tick(now: number) {
      const elapsed = Math.min(1, (now - started) / duration);
      if (elapsed === 1) return finish();
      const eased = direction ? elapsed * elapsed * (3 - 2 * elapsed) : 1 - (1 - elapsed) ** 3;
      setSwipe(from + (destination - from) * eased);
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }

  function endGesture(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    event.stopPropagation();
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    gesture.current = null;
    const dx = event.clientX - start.x;
    settle(swipe, !cancelled && Math.abs(dx) >= Math.min(60, start.width * .19) ? Math.sign(dx) : 0);
  }

  return <div className="cw-personal-month" onKeyDown={event => {
    if (!canCycle || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    event.stopPropagation();
    settle(0, event.key === "ArrowLeft" ? -1 : 1);
  }}>
    <div className="cw-year-stack" role="group" aria-label="Monthly shares by year"
      tabIndex={canCycle ? 0 : undefined} data-swipeable={canCycle}
      onPointerDown={event => {
        if (!canCycle) return;
        event.stopPropagation();
        if (!event.isPrimary || event.button !== 0 || frame.current !== null) return;
        gesture.current = { id: event.pointerId, x: event.clientX, width: event.currentTarget.clientWidth };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const start = gesture.current;
        if (!animate || !start || start.id !== event.pointerId) return;
        setSwipe(Math.max(-.75, Math.min(.75, (event.clientX - start.x) / start.width)));
      }}
      onPointerUp={endGesture} onPointerCancel={event => endGesture(event, true)}>
      {Array.from({ length: Math.min(years.length, 3) }, (_, depth) => {
        const year = years[(active + depth) % years.length];
        const isFront = depth === 0;
        const lift = Math.min(1, Math.abs(swipe));
        const layer = Math.max(0, depth - lift);
        const details = Array.from({ length: 12 }, (_, index) => {
          const month = `${year}-${String(index + 1).padStart(2, "0")}`;
          const count = counts.get(month) ?? 0;
          const date = new Date(`${month}-01T12:00:00Z`);
          return { month, count, label: monthLabel.format(date), description: `${monthAndYear.format(date)}: ${count.toLocaleString()} ${count === 1 ? "share" : "shares"}` };
        });
        return <article className="cw-year-card" key={year} aria-label={year} aria-hidden={!isFront}
          style={{
            zIndex: 3 - depth,
            "--year-x": isFront ? `${swipe * 100}%` : `${layer * 5}px`,
            "--year-y": isFront ? `${-lift * 14}px` : `${layer * 10}px`,
            "--year-angle": isFront ? `${swipe * 20}deg` : `${(depth === 1 ? 1 : -1) * layer * 3}deg`,
            "--year-scale": 1 - layer * .026,
            opacity: isFront ? Math.min(1, 1.7 - Math.abs(swipe)) : 1,
          } as CSSProperties}>
          {animate && (isFront || depth === 1) && <YearMotion position={50 + (isFront ? Math.max(-1, Math.min(1, swipe)) * 50 : lift * 19)} />}
          <div className="cw-year-content">
            <h2>{year}</h2>
            <div className="cw-personal-month-plot" role="img"
              aria-label={`Music shares by month. ${details.map(value => value.description).join(". ")}.`}>
              {details.map(({ month, count, label, description }) => <div key={month}
                className="cw-personal-month-column" data-peak={count > 0 && count === busiest.count || undefined} title={description}>
                <div className="cw-personal-month-bar"
                  style={{ "--month-share": `${busiest.count ? count / busiest.count * 100 : 0}%` } as CSSProperties}>
                  <span />
                </div>
                <time dateTime={month}>{label}</time>
              </div>)}
            </div>
          </div>
        </article>;
      })}
    </div>
    {canCycle && <div className="cw-year-controls">
      <span aria-live="polite">{active + 1} / {years.length}</span>
      <button type="button" aria-label="Next year" onClick={() => settle(0, -1)}>›</button>
    </div>}
    <p className="cw-footnote">
      {peaks === 1 ? "Busiest month" : "Joint busiest month"} · {peakMonth} · <RollingStat value={busiest.count} /> {busiest.count === 1 ? "share" : "shares"}
    </p>
  </div>;
}
