import { memo, useId, useLayoutEffect, useMemo, useEffect, useEffectEvent, useRef, useState } from "react";
import { genrePrint, patterns, sparkle } from "./genre-print";
import type { WrappedData } from "../../lib/wrapped";

const ink = "#16141b";
const cream = "#fff6dc";

// A 30-degree arc centered on the record spindle, 29 units beyond the rim.
const hintRadius = 330;
const hintHalfRadius = hintRadius / 2;
const hintDiagonal = hintHalfRadius * Math.sqrt(3);
const spinArrow = `M${-hintDiagonal} ${-hintHalfRadius} A${hintRadius} ${hintRadius} 0 0 1 ${-hintHalfRadius} ${-hintDiagonal} l-15.6 1 M${-hintHalfRadius} ${-hintDiagonal} l-8.6 13`;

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

function motif(name: string) {
  switch (name) {
    case "R&B / Soul": return <>
      <path d="M-45 -8V3a45 45 0 0 0 90 0V-8M0 49V66M-25 66H25" strokeWidth="12" fill="none" />
      <rect x="-32" y="-70" width="64" height="104" rx="31" />
      {[-43,-27,-11,5].map(y => <path key={y} d={`M-29 ${y}h19m20 0h19`} strokeWidth="7" />)}
    </>;
    case "Electronic": return <>
      <rect x="-64" y="-67" width="128" height="134" rx="13" />
      <path d="M-47 -46H3M-47 -32H-12M23 -40h20" strokeWidth="9" />
      {[-1,0,1].flatMap(x => [-1,0,1].map(y =>
        <rect key={x*3+y} x={x*34-13} y={y*27+8} width="26" height="20" rx="4" fill={(x+y)%2 ? ink : "#ffda53"} />))}
    </>;
    case "Metal": return <>
      <path d="M-32 31C-82 21 -73 -64 0 -64S82 21 32 31V56Q0 68 -32 56Z" />
      <path fill={ink} d="M-47 -19L-10 -6C-18 25 -55 14 -47 -19M47 -19L10 -6C18 25 55 14 47 -19M-5 27L0 15L5 27Z" />
      <path d="M-16 46V59M0 46V60M16 46V59" />
    </>;
    case "Soundtrack": return <>
      <rect x="-66" y="-16" width="132" height="75" rx="5" />
      <path d="M-66 -16V-42H66V-16ZM-66 -17l-7 -24L54 -77l7 24Z" />
      {[-50,-12,26].map(x => <path key={x} d={`M${x} -36l12 14M${x-4} ${-51-(x+50)*.28}l7 -17`} strokeWidth="13" />)}
      <path d="M-12 0L22 20L-12 40Z" fill={ink} />
    </>;
    case "Indie / Alternative": return <>
      {Array.from({ length: 8 }, (_, i) => <ellipse key={i} cy="-43" rx="17" ry="28" transform={`rotate(${i * 45})`} />)}
      <circle r="30" fill="#ffda53" />
      <path d="M-10 -9v6M10 -9v6M-12 9Q0 22 12 9" fill="none" />
    </>;
    case "Persian Pop": return <>
      <path d="M0 -77L19 -46L54 -54L46 -19L77 0L46 19L54 54L19 46L0 77L-19 46L-54 54L-46 19L-77 0L-46 -19L-54 -54L-19 -46Z" />
      <circle r="35" fill="#ffda53" />
      <path d={sparkle} transform="scale(1.55)" fill={ink} />
    </>;
    case "Folk / Singer-Songwriter": return <g transform="rotate(42)">
      <path d="M-32 20C-64 70 -19 78 0 78S64 70 32 20C17 -1 52 -31 0 -31S-17 -1 -32 20Z" />
      <path d="M-8 9V-50L-15 -54V-79H15V-54L8 -50V9M-21 -71H21M-21 -59H21" />
      <circle cy="17" r="13" fill={ink} /><path d="M-16 52H16" strokeWidth="8" />
    </g>;
    case "Classical": return <>
      <rect x="-73" y="-46" width="146" height="92" rx="6" />
      {[-48,-24,0,24,48].map(x => <path key={x} d={`M${x} -43V44`} />)}
      {[-48,-24,24,48].map(x => <rect key={x} x={x-6} y="-46" width="12" height="53" fill={ink} />)}
    </>;
    case "Jazz": return <>
      <path d="M-44 4V30Q-44 46 -28 46H10Q26 46 26 30V0H10V26H-28V0Z" />
      <path d="M-76 -12H15Q43 -12 64 -47V47Q43 10 15 10H-76ZM-76 -21V19M64 -49V49" />
      {[-35,-15,5].map(x => <path key={x} d={`M${x} -32V23m-6 -55h12`} strokeWidth="8" />)}
    </>;
    case "Latin": return <>
      {[-1,1].map(side => <g key={side} transform={`rotate(${32*side})`}>
        <rect x="-8" y="-10" width="16" height="86" rx="8" />
        <ellipse cy="-39" rx="29" ry="40" />
        <path d="M-25 -37L-14 -48L0 -37L14 -48L25 -37M-24 -25H24" strokeWidth="7" fill="none" />
      </g>)}
    </>;
    case "World": return <>
      <circle r="66" /><ellipse rx="29" ry="66" />
      <path d="M-65 0H65M-55 -35Q0 -20 55 -35M-55 35Q0 20 55 35M0 -66V66" fill="none" />
    </>;
    case "Blues": return <g transform="rotate(-14)">
      <path d="M-72 -18L-53 -40H72V20L53 40H-72Z" />
      <path d="M-72 -18H53L72 -40M53 -18V40M-52 -1H33" />
      {[-58,-38,-18,2,22].map(x => <rect key={x} x={x} y="14" width="10" height="12" fill={ink} />)}
    </g>;
    case "Persian Traditional": return <>
      <path d="M45 -74C-76 -54 -76 66 0 66C68 66 59 12 32 -17Q10 -42 45 -74Z" />
      <path d="M-6 -25Q-57 43 2 44Q41 44 14 5Q0 -9 -6 -25Z" fill={ink} />
      <path d={sparkle} transform="translate(-2 19)" stroke="none" />
    </>;
    default: return <path d="M-40 20V-48L46 -67V25a23 18 0 1 1 -12 -16V-38L-28 -24V40a23 18 0 1 1 -12 -20Z" />;
  }
}

const Sticker = memo(function Sticker({ name }: { name: string }) {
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
  return <g transform="rotate(-10)" fill={cream} stroke={ink} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
    {motif(name)}
  </g>;
});

// Move small stickers toward the rim, where narrow wedges have more room.
// Fit the artwork between both edges even when the mobile layout rotates it.
function stickerTransform(name: string, angle: number) {
  const radius = name === "Hip Hop" || name === "Rock" ? 112 : 96;
  const distance = 186 + Math.max(0, 52 - angle);
  const halfWidth = distance * Math.sin(Math.min(angle, 180) * Math.PI / 360);
  const scale = Math.min(90, 277 - distance, halfWidth * .92) / radius;
  return `translate(${-distance} 0) scale(${scale})`;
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
  const id = useId();
  const drag = useRef<Drag | null>(null);
  const rotorRef = useRef<HTMLDivElement>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const preview = dragIndex ?? index;
  const held = dragIndex !== null;
  // While held, the pointer owns the transform. Restore snapping after the
  // transition is enabled again, even if we released on the original slice.
  useLayoutEffect(() => {
    if (!held && rotorRef.current) rotorRef.current.style.transform = `rotate(${rotation}deg)`;
  }, [held, rotation]);
  const active = slices[preview];
  const record = useRef<HTMLDivElement>(null);
  const step = useEffectEvent((direction: number) => select(index + direction));
  useEffect(() => {
    const element = record.current;
    if (!element || slices.length < 2) return;
    let last = -Infinity;
    let distance = 0;
    let lastStep: number | undefined;
    function wheel(event: WheelEvent) {
      // A page scroll may have already moved the record under the pointer.
      if (drag.current || !event.cancelable || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      // Trackpads emit a long tail of inertial events after a single flick.
      if (event.timeStamp - last > 160 || (distance * delta < 0 && Math.abs(delta) > 4)) {
        distance = 0;
        lastStep = undefined;
      }
      last = event.timeStamp;
      // Allow sustained scrolling and successive mouse notches, ignoring inertial tails.
      if (lastStep !== undefined && (last - lastStep < 110 || (!event.deltaMode && Math.abs(delta) < 5))) return;
      distance += delta;
      if (Math.abs(distance) >= (event.deltaMode ? 1 : lastStep === undefined ? 16 : 60)) {
        step(Math.sign(distance));
        lastStep = last;
        distance = 0;
      }
    }
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [slices.length]);
  function release(id: number) {
    if (drag.current?.id !== id) return;
    drag.current = null;
    setDragIndex(null);
    onHold(false);
  }

  const artwork = useMemo(() => (
    <svg viewBox="-306 -306 612 612" aria-hidden="true">
      <defs>
        {slices.map(({ name, color, print }, i) => {
          const [width, height, shape] = patterns[print];
          return <pattern key={name} id={`${id}-print-${i}`} width={width} height={height} patternUnits="userSpaceOnUse">
            <g fill={color}>{shape}</g>
          </pattern>;
        })}
        <linearGradient id={`${id}-glint`} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="white" stopOpacity=".22" /><stop offset=".35" stopColor="white" stopOpacity="0" />
          <stop offset=".61" stopColor={ink} stopOpacity=".08" /><stop offset=".82" stopColor="white" stopOpacity=".16" />
          <stop offset="1" stopColor={ink} stopOpacity="0" />
        </linearGradient>
      </defs>
      {slices.map(({ name, path, center, angle, paper }, i) => <g key={name}
        className="mix-slice" transform={`rotate(${center})`} data-genre={name}
        data-slice={i}>
        <path d={path} fill={paper} />
        <path d={path} fill={`url(#${id}-print-${i})`} stroke={ink} strokeWidth={Math.min(3, angle * .35)} />
        <g transform={stickerTransform(name, angle)}>
          <g className="mix-sticker"><Sticker name={name} /></g>
        </g>
      </g>)}
      <g pointerEvents="none" fill="none" stroke={ink}>
        {Array.from({ length: 30 }, (_, i) => <circle key={i} r={98 + i * 6} opacity={i % 5 ? .12 : .27} />)}
        <circle r="282" fill={`url(#${id}-glint)`} />
      </g>
    </svg>
  ), [id, slices]);

  return <div className="mix-turntable"><div className="mix-record" ref={record}
    role="slider" aria-orientation="vertical" tabIndex={0} aria-label="Genre" aria-valuemin={1} aria-valuemax={slices.length}
    aria-description={slices.length > 1 ? "Drag to spin the wheel" : undefined}
    data-held={held} aria-valuenow={preview + 1} aria-valuetext={`${active.name}, ${active.percent}%`}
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
      const rotor = rotorRef.current!;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(rotor).transform);
      const visible = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
      const start = visible + 360 * Math.round((rotation - visible) / 360);
      drag.current = {
        id: event.pointerId, x, y, slice, cx, cy, radius: width / 2, angle: start, start,
        last: Math.atan2(y - cy, x - cx), time: event.timeStamp, speed: 0,
        moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      rotor.style.transform = `rotate(${start}deg)`;
      setDragIndex(Math.max(0, atNeedle(slices, start)));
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
      rotorRef.current!.style.transform = `rotate(${angle}deg)`;
      setDragIndex(Math.max(0, atNeedle(slices, angle)));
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
    <div className="mix-disc" aria-hidden="true">
      <svg viewBox="-306 -306 612 612" aria-hidden="true">
        <circle r="301" fill="#121016" stroke="#fef4df" strokeOpacity=".36" strokeWidth="2" />
        <circle r="293" fill="none" stroke={cream} strokeOpacity=".7" strokeWidth="7" strokeDasharray="1.5 8.09" />
      </svg>
      <div className="mix-rotor" ref={rotorRef} style={{ transform: `rotate(${rotation}deg)` }}>{artwork}</div>
      <svg className="mix-center" viewBox="-306 -306 612 612">
        <g className="mix-label">
          <circle r="94" fill={ink} />
          <circle r="86" fill="none" stroke={cream} strokeOpacity=".55" />
          <circle r="79" fill="none" stroke={cream} strokeOpacity=".28" strokeDasharray="1 4" strokeWidth="4" />
          <text y="12" textAnchor="middle" fill={cream} fontSize="44" fontWeight="800" letterSpacing="-2">{active.percent}%</text>
          {active.angle < 22
            ? <g className="mix-active-icon" transform="translate(0 -49) scale(.3)"><Sticker name={active.name} /></g>
            : <path d={sparkle} fill={active.paper} transform="translate(0 -45) scale(.8)" />}
          <path d="M-25 40H25" stroke={active.paper} strokeWidth="4" strokeLinecap="round" />
        </g>
      </svg>
    </div>
    {slices.length > 1 && <div className="mix-spin-hint" aria-hidden="true">
      <span>SPIN ME</span>
      <svg viewBox="-306 -306 612 612">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={spinArrow} stroke={ink} strokeWidth="3.5" vectorEffect="non-scaling-stroke" />
          <path d={spinArrow} stroke={cream} strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
    </div>}
    <svg className="mix-needle" viewBox="0 0 64 58" aria-hidden="true">
      <path d="M7 3Q3 3 3 9V49Q3 56 10 54L59 32Q64 29 59 26L10 4Z" fill={cream} stroke={ink} strokeWidth="4" />
      <circle cx="19" cy="29" r="7" fill={active.paper} stroke={ink} strokeWidth="3" />
    </svg>
  </div></div>;
}
