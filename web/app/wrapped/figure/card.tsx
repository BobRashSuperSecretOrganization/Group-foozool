"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { WrappedData } from "../../../lib/wrapped";
import { create, genres, traits } from "./traits";
import { musicLook } from "./music";
import { GenrePrint, genrePrint } from "../genre-print";
import { Portrait } from "./portrait";

type Stage = ReturnType<typeof import("./stage").mount>;
const prompts = ["Tap to turn", "Tap to lift the lid", "Tap to open", "Tap to pop out", "Opening…"];

function profile(data: WrappedData) {
  return create({
    ...data.figure, key: data.person.id, name: data.person.name,
    genres: Object.fromEntries(data.genres.map(g => [g.name, g.count])),
    days: data.membership?.days ?? 0,
    months: data.months.filter(m => m.count > 0).length,
    shares: data.sharedCount,
  });
}

function topGenres(person: ReturnType<typeof profile>) {
  return traits(person).order.slice(0, 3).map((i: number) => genres[i]);
}

export type Pose = { data: WrappedData; image: string; remix: string; yaw: number; pitch: number };

export function FigureCard({ data, previous, onPose }: {
  data: WrappedData;
  previous?: Pose;
  onPose: (pose: Pose) => void;
}) {
  const [opened, setOpened] = useState(Boolean(previous));
  const [remix, onRemix] = useState(previous?.remix ?? "");
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "flat">("loading");
  const original = useMemo(() => profile(data), [data]);
  const person = useMemo(() => {
    if (!remix) return original;
    const weights = [...original.weights];
    weights[genres.indexOf(remix)] = Math.max(1, original.shares * 2);
    return { ...original, weights };
  }, [original, remix]);
  const look = traits(person);
  const kit = musicLook(person).kit;
  const top = topGenres(person);
  const slot = data.figure!.slot;

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    let stopped = false;
    function cleanup() {
      stopped = true;
      stage.current?.dispose();
      stage.current = null;
    }
    function fallback() {
      if (stopped) return;
      cleanup();
      setStatus("flat");
      onRemix("");
    }
    node.addEventListener("webglcontextlost", fallback);
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font-anton");
    void Promise.all([import("./stage"), document.fonts.load("40px " + font).catch(() => {})])
      .then(([{ mount }]) => {
        if (stopped) return;
        stage.current = mount(node, original, traits(original).main[0], previous, () => setOpened(true));
        setStatus("ready");
      }).catch(fallback);
    return () => {
      node.removeEventListener("webglcontextlost", fallback);
      cleanup();
    };
  }, [original, previous]);

  useEffect(() => {
    if (status === "ready" && opened) stage.current?.remix(person);
  }, [person, opened, status]);

  function tap() {
    if (status === "flat") setOpened(true);
    else if (opened) stage.current?.rotate(Math.PI / 4);
    else if (stage.current) {
      setStep(n => Math.min(4, n + 1));
      stage.current.tap();
    }
  }

  return <article className="cg-card" style={{ "--cg-ink": look.main[0] } as CSSProperties}>
    <header className="cg-heading">
      <span>{remix ? "Remix" : "All time"} · Nº {String(slot + 1).padStart(3, "0")}</span>
      <h1 dir="auto">{opened ? data.person.name : "Your Comp Guy."}</h1>
    </header>
    <div className="cg-scene">
      {status === "flat" ? opened ? <Portrait slot={slot} full /> :
        <button type="button" className="cg-sealed" onClick={() => setOpened(true)} aria-label="Open box">
          <span dir="auto">{data.person.name}</span>
        </button> :
        <button type="button" className="cg-stage" aria-label={opened ? "Rotate figure" : prompts[step]}
          disabled={status !== "ready"} onClick={e => { if (!opened || e.detail === 0) tap(); }}
          onPointerDown={e => {
            if (!opened) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={e => {
            if (drag.current === null) return;
            stage.current?.rotate((e.clientX - drag.current.x) * 0.018, (e.clientY - drag.current.y) * 0.006);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onLostPointerCapture={() => { drag.current = null; }}>
          <canvas ref={canvas} />
        </button>}
    </div>
    {opened ? <div className="cg-details">
      <strong>{remix ? remix + " remix" : top.join(" · ") || "Listener edition"}</strong>
      <span>{kit && kit + " · "}{data.sharedCount.toLocaleString()} {data.sharedCount === 1 ? "share" : "shares"}
        {data.artists[0] && <> · <bdi>{data.artists[0].name}</bdi></>}</span>
      {status === "ready" && <div className="cg-controls">
        <span>Drag to turn</span>
        <select value={remix} onChange={e => onRemix(e.target.value)} aria-label="Remix figure by genre">
          <option value="">{remix ? "Original mix" : "Remix genre"}</option>
          {genres.map(name => <option key={name}>{name}</option>)}
        </select>
      </div>}
      <button type="button" className="cg-action" disabled={status === "loading"} onClick={() => onPose({
        data, remix, image: canvas.current?.toDataURL() ?? "", yaw: stage.current?.yaw ?? -0.32, pitch: stage.current?.pitch ?? 0.08,
      })}>Make my card</button>
    </div> : <div className="cg-controls">
      <button type="button" className="cg-action" disabled={status === "loading" || (status === "ready" && step === 4)} onClick={tap}>
        {status === "loading" ? "Packing your figure…" : status === "flat" ? "Tap to open" : prompts[step]}
      </button>
      {status === "ready" && <button type="button" onClick={() => stage.current?.skip()}>Skip</button>}
    </div>}
  </article>;
}

export function PersonalCard({ pose, edit, share, exporting = false }: {
  pose: Pose; edit?: () => void; share?: () => void; exporting?: boolean;
}) {
  const { data, image, remix } = pose;
  const top = topGenres(profile(data));
  const genre = remix || top[0];
  const color = genrePrint(genre).paper;
  // The SVG snapshot can apply browser heading defaults when it lays out the clone.
  const Name = exporting ? "div" : "h1";
  return <div className="cg-finish">
    <article className="cg-ticket" style={{ "--cg-ink": color } as CSSProperties}>
      <header>
        <span>Compusic · All time</span><span>Nº {String(data.figure!.slot + 1).padStart(3, "0")}</span>
      </header>
      <div className="cg-print">
        <GenrePrint genre={genre} />
        <div className="cg-scene">{image ? <img src={image} alt="" /> : <Portrait slot={data.figure!.slot} full />}</div>
      </div>
      <section className="cg-identity">
        <Name className="cg-name" dir="auto">{data.person.name}</Name>
        {data.persona && <strong>{data.persona.title}</strong>}
        {remix ? <span>{remix} remix</span> : <span>{top.join(" · ")}</span>}
      </section>
      <div className="cg-stats">
        <span><b>{data.sharedCount.toLocaleString()}</b>music shares</span>
        <span><b>{data.reactions.toLocaleString()}</b>reactions</span>
      </div>
      {(data.artists[0] || data.tracks[0]) && <dl>
        {data.artists[0] && <div><dt>Top artist</dt><dd dir="auto">{data.artists[0].name}</dd></div>}
        {data.tracks[0] && <div><dt>Most reacted-to song</dt><dd dir="auto">{data.tracks[0].title}</dd></div>}
      </dl>}
    </article>
    {edit && <div className="cg-controls">
      {image && <button type="button" onClick={edit}>Change pose</button>}
      <button type="button" className="cg-action" onClick={share}>Share card</button>
    </div>}
  </div>;
}

export function Crowd() {
  const [zoom, setZoom] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const poster = <img src="/figures/crowd.webp" width="2500" height="1855" alt="All 420 Compusic figures standing together" />;
  return <article className="cg-group">
    <h1>All of us.</h1>
    <div className="cg-crowd" ref={viewport} data-zoom={zoom}>
      <button type="button" onClick={() => {
        setZoom(!zoom);
        if (!zoom) requestAnimationFrame(() => {
          const el = viewport.current;
          if (el) el.scrollTo((el.scrollWidth - el.clientWidth) / 2, el.scrollHeight);
        });
      }} aria-label={zoom ? "Zoom out" : "Zoom in"}>{poster}</button>
    </div>
    <span>{zoom ? "Scroll to explore · Tap to zoom out" : "Tap to zoom in"}</span>
  </article>;
}
