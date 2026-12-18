import { useEffect, useEffectEvent, useMemo, useState, useLayoutEffect, useRef, type CSSProperties } from "react";
import FavoriteRounded from "@mui/icons-material/FavoriteRounded";
import type { GenreSong, WrappedData } from "../../lib/wrapped";
import { GenreRecord, recordSlices } from "./genre-record";
import { RankArt, coverSource } from "./recap-art";
import { PlayTrack, useStoryPlayback } from "./story-audio";

const interval = 7000;
const format = (count: number) => count.toLocaleString("en");

function GenreSongs({ songs, rows }: { songs: GenreSong[]; rows: number }) {
  return <div className="mix-tracks" data-empty={!songs.length || undefined}>
    <div className="mix-caption"><span>Top songs</span><span>Reactions</span></div>
    <ol style={{ "--mix-track-rows": rows } as CSSProperties}>
      {songs.map(({ title, artist, reactions, deezerId }, i) => {
        const cover = <RankArt artist={artist} title={title}
          catalogUrl={coverSource(deezerId)} />;
        return <li key={i}>
          <span className="mix-position" aria-hidden="true">0{i + 1}</span>
          {deezerId ? <PlayTrack id={deezerId} title={title}>{cover}</PlayTrack> : cover}
          <div className="mix-track-title">
            <strong dir="auto" title={title}>{title}</strong>
            <span dir="auto" title={artist}>{artist}</span>
          </div>
          <span className="mix-reactions" aria-label={`${reactions} reactions`}><FavoriteRounded />{format(reactions)}</span>
        </li>;
      })}
    </ol>
  </div>;
}

export function GenreMix({ data, animate, index, onChange }: {
  data: WrappedData; animate: boolean; index: number; onChange: (index: number) => void;
}) {
  const slices = useMemo(() => recordSlices(data.genres), [data.genres]);
  const [rotation, setRotation] = useState(-slices[index].center);
  const [held, setHeld] = useState(false);
  const playback = useStoryPlayback();
  const active = slices[index];
  const titleRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const heading = titleRef.current;
    const label = heading?.firstElementChild as HTMLSpanElement | null;
    if (!heading || !label) return;
    const fit = () => {
      // Measure the actual glyph widths, including the loaded font and tracking.
      label.style.fontSize = "";
      const available = heading.clientWidth - 2;
      if (available <= 0 || label.offsetWidth <= available) return;
      const fontSize = parseFloat(getComputedStyle(label).fontSize);
      label.style.fontSize = `${fontSize * available / label.offsetWidth}px`;
    };
    fit();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(fit);
    observer?.observe(heading);
    if (!observer) window.addEventListener("resize", fit);
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", fit);
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [active.name]);
  const trackRows = Math.max(0, ...slices.map(slice => slice.topSongs?.length ?? 0));
  const reactionChars = Math.max(1, ...slices.flatMap(slice =>
    (slice.topSongs ?? []).map(song => format(song.reactions).length)));
  const rotating = animate && !held && slices.length > 1 && !playback?.paused && !playback?.manual
    && playback?.preview?.status !== "loading";

  function select(next: number, from = rotation) {
    const target = (next + slices.length) % slices.length;
    // Keep an unwrapped angle so the last-to-first transition crosses the seam.
    const center = slices[target].center;
    setRotation(360 * Math.round((from + center) / 360) - center);
    onChange(target);
  }

  const step = useEffectEvent((direction: number) => select(index + direction));
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => step(1), interval);
    return () => window.clearTimeout(timer);
  }, [rotating, index]);

  return <div className="genre-mix" style={{ "--mix-accent": active.paper, "--mix-reaction-chars": reactionChars } as CSSProperties}
    aria-live={rotating ? "off" : "polite"}>
    <div className="mix-info">
      <div className="mix-result" key={active.name}>
        <h1 ref={titleRef} style={{ fontSize: `min(1em, ${164 / active.name.length}cqi)` }}><span title={active.name}>{active.name}</span></h1>
        <span><b>{format(active.count)}</b> of {format(data.classifiedShares)} classified shares</span>
        <span className="mix-sr">{active.percent}%</span>
      </div>
    </div>
    <GenreRecord slices={slices} index={index} rotation={rotation} select={select} onHold={setHeld} />
    {trackRows > 0 && <GenreSongs key={active.name} songs={active.topSongs ?? []} rows={trackRows} />}
  </div>;
}
