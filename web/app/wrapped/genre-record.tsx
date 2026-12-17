import { useEffect, useEffectEvent, useRef, useState } from "react";
import { genrePrint, patterns, sparkle } from "./genre-print";
import type { WrappedData } from "../../lib/wrapped";

const ink = "#16141b";
const cream = "#fff6dc";

function Boombox() {
  return <g transform="rotate(-13)" stroke={ink} strokeWidth="4" strokeLinejoin="round" fill={cream}>
    <path d="M-48 -26V-54H48V-26M-39 -26V-46H39V-26" />
    <path d="M-60 -34 21 -73" strokeWidth="3" />
    <rect x="-72" y="-34" width="144" height="84" rx="5" fill={ink} transform="translate(4 5)" />
    <rect x="-72" y="-34" width="144" height="84" rx="5" />
    <path d="M-72 -12H72M-63 -23H18M-30 -30V-16" />
    {[30, 44, 58].map(x => <circle key={x} cx={x} cy="-23" r="3" />)}
    {[-41, 41].map(x => <g key={x}>
      <circle cx={x} cy="18" r="24" fill={ink} />
      <circle cx={x} cy="18" r="18" fill="none" stroke={cream} strokeWidth="2" />
      <circle cx={x} cy="18" r="10" />
    </g>)}
    <path d="M-13 6H13V29H-13ZM-13 37H13M-8 20H8" />
    <path d="M-86 -32 -99 -43M-73 -45 -80 -62M86 -26 99 -37M87 -9 106 -10M76 -43 83 -60" strokeWidth="6" strokeLinecap="round" />
  </g>;
}

function Sticker({ name }: { name: string }) {
  if (name === "Hip Hop") return <Boombox />;
  if (name === "Rock") return <g transform="rotate(12)" stroke={ink} strokeWidth="5" strokeLinejoin="round">
    <path d="M-7 -81H49L8 -14H40L-57 89 -19 12H-52Z" fill={ink} transform="translate(7 5)" />
    <path d="M-7 -81H49L8 -14H40L-57 89 -19 12H-52Z" fill={cream} />
    <path d="M-49 -48 -37 -34M-69 -20 -54 -16M47 24 61 34M32 43 40 60" strokeLinecap="round" />
  </g>;
  if (name === "Pop") return <g transform="rotate(-14)" stroke={ink} strokeWidth="5">
    <path d="M0 62C-128 -15 -44 -86 0 -36C44 -86 128 -15 0 62" fill={ink} transform="translate(4 6)" />
    <path d="M0 62C-128 -15 -44 -86 0 -36C44 -86 128 -15 0 62" fill={cream} />
    <path d="M-42 -15Q-40 -32 -25 -33" strokeLinecap="round" strokeWidth="7" fill="none" />
    <path d={sparkle} transform="translate(50 -40) scale(1.7)" fill="#ffda53" strokeWidth="2" />
  </g>;
  return null;
}

export function recordSlices(genres: WrappedData["genres"]) {
  const total = genres.reduce((sum, genre) => sum + genre.count, 0);
  let edge = 0;
  return genres.map(genre => {
    const angle = 360 * genre.count / total;
    const center = edge + angle / 2;
    edge += angle;
    const { paper, color, print } = genrePrint(genre.name);
    const half = angle * Math.PI / 360;
    const x = -282 * Math.cos(half);
    const y = 282 * Math.sin(half);
    const path = angle === 360 ? "M-282 0A282 282 0 1 1 282 0A282 282 0 1 1 -282 0Z"
      : `M0 0L${x} ${y}A282 282 0 ${angle > 180 ? 1 : 0} 1 ${x} ${-y}Z`;
    return { ...genre, paper, color, print, center, path, angle };
  });
}

type Slices = ReturnType<typeof recordSlices>;

function atNeedle(slices: Slices, angle: number) {
  const position = ((-angle % 360) + 360) % 360;
  return slices.findIndex(slice => position < slice.center + slice.angle / 2);
}

type Drag = {
  id: number; slice?: string; x: number; y: number; cx: number; cy: number; radius: number;
  start: number; angle: number; last: number; time: number; speed: number;
  axis?: "x" | "y"; moved: boolean;
};

export function GenreRecord({ slices, index, rotation, select, onHold }: {
  slices: Slices; index: number; rotation: number; select: (index: number, from?: number) => void;
  onHold: (held: boolean) => void;
}) {
  const drag = useRef<Drag | null>(null);
  const [angle, setAngle] = useState<number | null>(null);
  const preview = angle === null ? index : Math.max(0, atNeedle(slices, angle));
  const active = slices[preview];
  const record = useRef<HTMLDivElement>(null);
  const step = useEffectEvent((direction: number) => select(index + direction));
  useEffect(() => {
    const element = record.current;
    if (!element || slices.length < 2) return;
    let last = -Infinity;
    let distance = 0;
    let stepped = false;
    function wheel(event: WheelEvent) {
      // A page scroll may have already moved the record under the pointer.
      if (drag.current || !event.cancelable || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      // Trackpads emit a long tail of inertial events after a single flick.
      if (event.timeStamp - last > 160 || (distance * delta < 0 && Math.abs(delta) > 4)) {
        distance = 0;
        stepped = false;
      }
      last = event.timeStamp;
      if (stepped) return;
      distance += delta;
      if (Math.abs(distance) >= (event.deltaMode ? 1 : 16)) {
        step(Math.sign(distance));
        stepped = true;
      }
    }
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [slices.length]);
  function release(id: number) {
    if (drag.current?.id !== id) return;
    drag.current = null;
    setAngle(null);
    onHold(false);
  }

  return <div className="mix-turntable"><div className="mix-record" ref={record}
    role="slider" aria-orientation="vertical" tabIndex={0} aria-label="Genre" aria-valuemin={1} aria-valuemax={slices.length}
    data-held={angle !== null} aria-valuenow={preview + 1} aria-valuetext={`${active.name}, ${active.percent}%`}
    onKeyDown={event => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.stopPropagation();
      event.preventDefault();
      if (event.key === "Home") select(0);
      else if (event.key === "End") select(slices.length - 1);
      else select(index + (event.key === "ArrowDown" ? 1 : -1));
    }}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0 || drag.current || slices.length < 2) return;
      event.stopPropagation();
      const slice = (event.target as Element).closest<SVGGElement>("[data-slice]")?.dataset.slice;
      const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
      const cx = left + width / 2, cy = top + height / 2;
      const { clientX: x, clientY: y } = event;
      // Catch a spinning record exactly where the finger lands.
      const rotor = event.currentTarget.querySelector(".mix-rotor")!;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(rotor).transform);
      const visible = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
      const start = visible + 360 * Math.round((rotation - visible) / 360);
      drag.current = {
        id: event.pointerId, x, y, slice, cx, cy, radius: width / 2, angle: start, start,
        last: Math.atan2(y - cy, x - cx), time: event.timeStamp, speed: 0,
        moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      setAngle(start);
      onHold(true);
    }}
    onPointerMove={event => {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      event.stopPropagation();
      const dx = event.clientX - d.x, dy = event.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      const x = event.clientX - d.cx, y = event.clientY - d.cy;
      const next = Math.atan2(y, x);
      // Near the spindle there is no useful polar angle. Follow a straight swipe there.
      if (!d.axis && ((!d.moved && Math.hypot(d.x - d.cx, d.y - d.cy) < d.radius * .32)
        || Math.hypot(x, y) < d.radius * .15)) {
        d.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      }
      d.moved = true;
      const difference = next - d.last;
      const turn = Math.atan2(Math.sin(difference), Math.cos(difference)) * 180 / Math.PI;
      const angle = d.axis ? d.start + (d.axis === "x" ? dx : dy) * 90 / d.radius : d.angle + turn;
      d.speed = (angle - d.angle) / Math.max(8, event.timeStamp - d.time);
      d.last = next;
      d.angle = angle;
      d.time = event.timeStamp;
      setAngle(angle);
    }}
    onPointerCancel={event => release(event.pointerId)}
    onLostPointerCapture={event => release(event.pointerId)}
    onPointerUp={event => {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      event.stopPropagation();
      release(event.pointerId);
      const dx = event.clientX - d.x, dy = event.clientY - d.y;
      const distance = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (!d.moved && Math.abs(distance) < 12) {
        if (d.slice !== undefined) select(Number(d.slice), d.angle);
        return;
      }
      const turn = d.angle - d.start;
      const flick = event.timeStamp - d.time < 75 && Math.abs(d.speed) > .25;
      let target = atNeedle(slices, d.angle);
      // Preserve short flicks even when the current wedge spans most of the disc.
      if (Math.abs(distance) > 30 && Math.abs(turn) < 6) target = index - Math.sign(distance);
      else if (target === index && flick && Math.abs(turn) > 9 && Math.abs(turn) < 180) target -= Math.sign(turn);
      select(target, d.angle);
    }}>
    <svg className="mix-disc" viewBox="-306 -306 612 612" aria-hidden="true">
      <defs>
        {slices.map(({ name, color, print }, i) => {
          const [width, height, shape] = patterns[print];
          return <pattern key={name} id={`mix-print-${i}`} width={width} height={height} patternUnits="userSpaceOnUse">
            <g fill={color}>{shape}</g>
          </pattern>;
        })}
        <linearGradient id="mix-glint" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="white" stopOpacity=".22" /><stop offset=".35" stopColor="white" stopOpacity="0" />
          <stop offset=".61" stopColor={ink} stopOpacity=".08" /><stop offset=".82" stopColor="white" stopOpacity=".16" />
          <stop offset="1" stopColor={ink} stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle r="301" fill="#121016" stroke="#fef4df" strokeOpacity=".36" strokeWidth="2" />
      <circle r="293" fill="none" stroke={cream} strokeOpacity=".7" strokeWidth="7" strokeDasharray="1.5 8.09" />
      <g className="mix-rotor" style={{ transform: `rotate(${angle ?? rotation}deg)` }}>
        {slices.map(({ name, path, center, angle, paper }, i) => <g key={name}
          className="mix-slice" transform={`rotate(${center})`} data-genre={name} data-active={preview === i}
          data-slice={i}>
          <path d={path} fill={paper} />
          <path d={path} fill={`url(#mix-print-${i})`} stroke={ink} strokeWidth={Math.min(3, angle * .35)} />
          {angle > 12 && <g transform={`translate(-186 0) scale(${Math.min(name === "Hip Hop" ? .86 : 1, angle / 65)})`}>
            <g className="mix-sticker"><Sticker name={name} /></g>
          </g>}
        </g>)}
        <g pointerEvents="none" fill="none" stroke={ink}>
          {Array.from({ length: 30 }, (_, i) => <circle key={i} r={98 + i * 6} opacity={i % 5 ? .12 : .27} />)}
          <circle r="282" fill="url(#mix-glint)" />
        </g>
      </g>
      <g className="mix-label">
        <circle r="94" fill={ink} />
        <circle r="86" fill="none" stroke={cream} strokeOpacity=".55" />
        <circle r="79" fill="none" stroke={cream} strokeOpacity=".28" strokeDasharray="1 4" strokeWidth="4" />
        <text y="12" textAnchor="middle" fill={cream} fontSize="44" fontWeight="800" letterSpacing="-2">{active.percent}%</text>
        <path d={sparkle} fill={active.paper} transform="translate(0 -45) scale(.8)" />
        <path d="M-25 40H25" stroke={active.paper} strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
    <svg className="mix-needle" viewBox="0 0 64 58" aria-hidden="true">
      <path d="M7 3Q3 3 3 9V49Q3 56 10 54L59 32Q64 29 59 26L10 4Z" fill={cream} stroke={ink} strokeWidth="4" />
      <circle cx="19" cy="29" r="7" fill={active.paper} stroke={ink} strokeWidth="3" />
    </svg>
  </div></div>;
}
