"use client";

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { WrappedData } from "../../lib/wrapped";
import CardSwap from "./card-swap";

const monthLabel = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const monthAndYear = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
// React Bits’ Tower preset with more room between the year cards.
const tower = { cardDistance: 0, verticalDistance: 76, depth: 100, skewAmount: 0 };

export function PersonalMonthChart({ months, busiest }: {
  months: WrappedData["months"];
  busiest: WrappedData["months"][number];
}) {
  const peakYear = busiest.month.slice(0, 4);
  const years = useMemo(() => [...new Set(months.map(({ month }) => month.slice(0, 4)))], [months]);
  const first = years.indexOf(peakYear);
  const [size, setSize] = useState({ width: 420, height: 260 });
  const container = useRef<HTMLDivElement>(null);
  const firstContent = useRef<HTMLDivElement>(null);
  const canCycle = years.length > 1;

  useLayoutEffect(() => {
    const root = container.current;
    const content = firstContent.current;
    if (!root || !content) return;
    const measure = () => {
      const contentHeight = content.offsetHeight;
      if (!root.clientWidth || !contentHeight) return;
      const width = Math.max(40, root.clientWidth - 16);
      const height = contentHeight + 2;
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const cards = useMemo(() => {
    const counts = new Map(months.map(({ month, count }) => [month, count]));
    return [...years.slice(first), ...years.slice(0, first)].map((year, position) => {
      const details = Array.from({ length: 12 }, (_, index) => {
        const month = `${year}-${String(index + 1).padStart(2, "0")}`;
        const count = counts.get(month) ?? 0;
        const date = new Date(`${month}-01T12:00:00Z`);
        return { month, count, label: monthLabel.format(date), description: `${monthAndYear.format(date)}: ${count.toLocaleString()} ${count === 1 ? "share" : "shares"}` };
      });
      return <article className="cw-year-card" key={year} aria-label={year}>
        <div className="cw-year-content" ref={position === 0 ? firstContent : undefined}>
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
    });
  }, [months, years, first, busiest.count]);

  return <div className="cw-personal-month" ref={container}>
    <div className="cw-year-stack" onPointerDown={event => {
      if (canCycle && (event.target as Element).closest(".card-swap-slot")) event.stopPropagation();
    }}>
      <CardSwap {...tower} {...size}
        speed={1.35} autoplay={false} draggable={canCycle} intro={false} parallax={0} hoverSpread={0}>
        {cards}
      </CardSwap>
    </div>
  </div>;
}
