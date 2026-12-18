"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import AutoAwesomeRounded from "@mui/icons-material/AutoAwesomeRounded";
import IosShareRounded from "@mui/icons-material/IosShareRounded";
import type { WrappedData } from "../../../lib/wrapped";
import { create, genres, traits } from "./traits";
import { genrePrint } from "../genre-print";
import { Concert, Disc, Spark, scenes, type Scene } from "./concert";
import { recoverMissingStage } from "./recovery";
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

export type Pose = { scene: Scene; data: WrappedData; image: string; origin?: DOMRect; yaw: number; pitch: number };

export function FigureCard({ data, previous, onPose, actionRef, allowRefresh }: {
  allowRefresh: boolean;
  actionRef: Ref<HTMLButtonElement>;
  data: WrappedData;
  previous?: Pose;
  onPose: (pose: Pose) => void;
}) {
  const [opened, setOpened] = useState(Boolean(previous));
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "css">("loading");
  const person = useMemo(() => profile(data), [data]);
  const look = traits(person);
  const slot = data.figure!.slot;

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const controller = new AbortController();
    function cleanup() {
      controller.abort();
      stage.current?.dispose();
      stage.current = null;
    }
    function fallback() {
      if (controller.signal.aborted) return;
      cleanup();
      setStep(n => Math.min(n, 3));
      setStatus("css");
    }
    node.addEventListener("webglcontextlost", fallback);
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font-anton");
    const loadStage = async () => {
      try {
        return await import("./stage");
      } catch (error) {
        if (controller.signal.aborted) throw error;
        if (allowRefresh && await recoverMissingStage(error, data.person.id, controller.signal).catch(() => false)) return;
        // Webpack clears failed downloads. Retry a transient failure in place.
        if (controller.signal.aborted) throw error;
        return import("./stage");
      }
    };
    void Promise.all([loadStage(), document.fonts.load("40px " + font).catch(() => {})])
      .then(([module]) => {
        if (!module || controller.signal.aborted) return;
        stage.current = module.mount(node, person, traits(person).main[0], previous, () => setOpened(true));
        setStatus("ready");
      }).catch(fallback);
    return () => {
      node.removeEventListener("webglcontextlost", fallback);
      cleanup();
    };
  }, [person, previous, allowRefresh, data.person.id]);

  function tap() {
    if (status === "loading") return;
    if (opened) stage.current?.rotate(Math.PI / 4);
    else if (status === "css" && step >= 3) setOpened(true);
    else {
      setStep(n => Math.min(4, n + 1));
      stage.current?.tap();
    }
  }

  return <article className="cg-card" style={{ "--cg-ink": look.main[0] } as CSSProperties}>
    <header className="cg-heading">
      <h1 dir="auto">{opened ? data.person.name : "Your CompGuy"}</h1>
    </header>
    <div className="cg-scene">
      {status === "css" ? opened ? <Portrait slot={slot} full /> :
        <button type="button" className="cg-sealed" onClick={tap} aria-label={prompts[step]}>
          <span className="cg-carton" data-step={step}>
            <span className="cg-carton-record"><Disc /></span>
            <span className="cg-side" />
            <span className="cg-window"><span dir="auto">{data.person.name}</span></span>
            <span className="cg-lid"><Disc /></span>
          </span>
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
      {status === "ready" && <span className="cg-drag">
        <svg width="26" height="16" viewBox="0 0 26 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 3C-3 5.5 0 12 13 12S29 5.5 18 3M5 6l3-3-4-2m10 8 3 3-3 3" />
        </svg>Drag to pose
      </span>}
      <button ref={actionRef} type="button" className="cg-action" disabled={status === "loading"} onClick={() => onPose({
        data, scene: previous?.scene ?? scenes[0], origin: canvas.current?.getBoundingClientRect(), image: canvas.current?.toDataURL() ?? "", yaw: stage.current?.yaw ?? -0.32, pitch: stage.current?.pitch ?? 0.08,
      })}>Make my card</button>
    </div> : <div className="cg-controls">
      <button ref={actionRef} type="button" className="cg-action" disabled={status === "loading" || (status === "ready" && step === 4)} onClick={tap}>
        {status === "loading" ? "Loading…" : prompts[step]}
      </button>
      {status !== "loading" && <button type="button" onClick={() => status === "css" ? setOpened(true) : stage.current?.skip()}>Skip</button>}
    </div>}
  </article>;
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

export function PersonalCard({ pose, edit, share, onStyle }: {
  pose: Pose; edit?: () => void; share?: () => void; onStyle?: (scene: Scene) => void;
}) {
  return <TicketCard data={pose.data} pose={pose} edit={edit} share={share} onStyle={onStyle} />;
}

export function GroupCard({ data }: { data: WrappedData }) {
  return <TicketCard data={data} />;
}

function TicketCard({ data, pose, edit, share, onStyle }: {
  data: WrappedData; pose?: Pose; edit?: () => void; share?: () => void; onStyle?: (scene: Scene) => void;
}) {
  const { image, origin, scene = scenes[0] } = pose ?? {};
  const group = data.scope === "group";
  const Name = group ? "h1" : "strong";
  const toy = useRef<HTMLImageElement>(null);
  const interactive = !!edit;
  const top = group ? data.genres.slice(0, 3).map(genre => genre.name) : topGenres(profile(data));
  const color = genrePrint(top[0]).paper;
  const second = genrePrint(top[1] ?? "Indie / Alternative").paper;
  const artist = data.artists[0];
  const song = data.tracks[0];
  const name = data.person.name;
  const stats = group || data.sharedCount ? [
    [data.sharedCount, "Shares"], [data.uniqueTracks, "Tracks"], [data.reactions, "Reactions"],
  ] : [
    [data.reactionPeople.givenCount, "Reactions"], [data.reactionPeople.givenPosts, "Posts"], [data.reactionPeople.givenPeople, "People"],
  ];

  useLayoutEffect(() => {
    const node = toy.current;
    if (!interactive || !node || !origin || typeof node.animate !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dest = node.getBoundingClientRect();
    if (!dest.width || !origin.width) return;
    // The story viewport can itself be scaled on short screens.
    const unit = node.offsetWidth / dest.width;
    const x = (origin.x - dest.x + (origin.width - dest.width) / 2) * unit;
    const y = (origin.y - dest.y + (origin.height - dest.height) / 2) * unit;
    const motion = node.animate([
      { transform: `translate(${x}px,${y}px) scale(${origin.width / dest.width})` },
      { transform: "translateY(-5%) scale(1.07)", offset: .68 },
      { transform: "translateY(1%) scale(.99)", offset: .9 },
      { transform: "none" },
    ], { duration: 770, easing: "cubic-bezier(.22,.62,.22,1)" });
    return () => motion.cancel();
  }, [origin, interactive]);

  return <article className="cg-finish">
    <div className="cg-ticket" data-group={group || undefined} data-crowd={group && data.crowd || undefined} data-scene={group && data.crowd ? "Midnight" : scene} data-enter={interactive} style={{ "--cg-ink": color } as CSSProperties}>
      <div className="cg-foil">
        <div className="cg-print">
          {group && data.crowd
            ? <img className="cg-concert" src="/figures/midnight.webp" width="1800" height="1900" alt="" />
            : <Concert scene={scene} color={color} second={second} />}
          <div className="cg-billing">
            <div>
              <Name dir="auto" style={{ fontSize: Math.min(9.4, 116 / name.length) + "cqi" }}>{name}</Name>
              <span>{group ? "Group Wrapped" : data.persona?.title || "Listener edition"}</span>
            </div>
            {data.membership && <div className="cg-days">
              <b>{data.membership.days.toLocaleString("en")}</b>Days
            </div>}
          </div>
          {group && data.crowd && <img className="cg-ensemble" src="/figures/ensemble.webp" width={2000} height={2160} alt="All 420 Compusic figures on the record stage" />}
          <div className="cg-podium">
            <div className="cg-vinyl" aria-hidden="true" />
            <div className="cg-stats">
              {stats.map(([value, label]) => <div key={label}><b>{value.toLocaleString("en")}</b>{label}</div>)}
            </div>
          </div>
          <div className="cg-favorites">
            {top.length > 0 && <div className="cg-sounds">
              {top.map((genre: string) => <span key={genre}><i style={{ color: genrePrint(genre).paper }}><Spark /></i>{genre}</span>)}
            </div>}
            {artist && <div className="cg-credit"><Disc /><div><span>Top artist</span><strong dir="auto">{artist.name}</strong></div><b>{artist.count}×</b></div>}
            {song && <div className="cg-credit"><Disc /><div><span>Most reacted-to song</span><strong dir="auto">{song.title}</strong></div><b>♥ {song.reactions}</b></div>}
            {!artist && !song && <div className="cg-credit"><Disc /><div><span>First recorded activity</span><strong>{data.membership?.date || "All time"}</strong></div></div>}
          </div>
          <div className="cg-serial"><span>Compusic</span><Spark /><span>All time</span><b>{group ? `${(data.memberCount ?? 0).toLocaleString("en")} contributors` : `Nº ${String(data.figure!.slot + 1).padStart(3, "0")}`}</b></div>
        </div>
      </div>
      {!group && (image ? <img ref={toy} className="cg-toy" src={image} alt="" /> : <Portrait slot={data.figure!.slot} full />)}
    </div>
    {edit && <div className="cg-controls">
      {onStyle && <button type="button" className="cg-style-action" aria-label="Change card style" title={`Change card style · ${scene}`}
        onClick={() => onStyle(scenes[(scenes.indexOf(scene) + 1) % scenes.length])}><AutoAwesomeRounded aria-hidden="true" /></button>}
      {image && <button type="button" onClick={edit}>Change pose</button>}
      <button type="button" className="cg-action" aria-haspopup="dialog" onClick={share}>
        <IosShareRounded aria-hidden="true" />Share card
      </button>
    </div>}
  </article>;
}
