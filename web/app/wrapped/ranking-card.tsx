"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import BlurText from "../../components/BlurText";
import { RankArt } from "./recap-art";
import { RollingStat } from "./rolling-stat";
import { PlayTrack, PreviewCredit } from "./story-audio";

const RankingMotion = dynamic(() => import("../../components/wrapped-ranking-motion"), { ssr: false });

type RankedEntry = {
  name: string;
  artist?: string;
  imageUrl?: string | null;
  deezerId?: number;
  count: number;
  rank: number;
};

export type RankingContent = {
  kind: "artists" | "songs" | "people";
  heading?: string;
  entries: RankedEntry[];
  note?: string;
  compact?: boolean;
};

export function RankingCard({ content, animate }: { content: RankingContent; animate: boolean }) {
  const { kind, entries, heading, note, compact } = content;
  const [phase, setPhase] = useState(0);
  const advance = () => setPhase(step => step + 1);
  const reveal = (text: string, step: number, advances = false) => <span className="cw-ranked-text">
    <span style={{ visibility: animate ? "hidden" : undefined }}>{text}</span>
    {animate && phase >= step && <BlurText as="span" className="cw-ranked-blur" text={text}
      trigger="load" animateBy="text" stepDuration={.21} onAnimationComplete={advances ? advance : undefined} />}
  </span>;

  return <>
    <div className="liner-heading cw-ranked-heading">
      <h1>{reveal(heading ?? `Your top ${kind}.`, 0, true)}</h1>
    </div>
    <div className="liner-body cw-ranked-card">
      <ol className="cw-ranked-list">
        {entries.map((entry, index) => {
          const { name, artist, imageUrl, deezerId, count, rank } = entry;
          const step = index + 1;
          const ready = !animate || phase >= step;
          const podium = index < 3;
          const people = kind === "people";
          const catalogUrl = imageUrl ? undefined : artist
            ? deezerId ? `/api/wrapped/cover?id=${deezerId}` : undefined
            : people ? undefined : `/api/wrapped/artist-image?name=${encodeURIComponent(name)}`;
          const art = <RankArt artist={artist ?? name} title={artist ? name : undefined}
            imageUrl={imageUrl} catalogUrl={catalogUrl} blurLoading={!people} />;
          const unit = kind === "artists" ? count === 1 ? "share" : "shares" : count === 1 ? "reaction" : "reactions";
          return <li key={step} value={rank} data-rank-ready={ready} data-podium-place={podium ? step : undefined}
            className={podium ? "cw-ranked-podium" : "cw-ranked-row"}>
            {!compact && <span className="cw-ranked-index" aria-hidden="true">{reveal(`#${rank}`, step)}</span>}
            <div className="cw-ranked-art">
              <span className="cw-ranked-thumb">
                {deezerId ? <PlayTrack id={deezerId} title={name}>{art}</PlayTrack> : art}
              </span>
              {podium && animate && ready && <RankingMotion />}
            </div>
            <div className="cw-ranked-name">
              <strong dir="auto">{reveal(name, step, true)}</strong>
              {artist && <small dir="auto">{reveal(artist, step)}</small>}
            </div>
            <div className="cw-ranked-stat">
              <RollingStat value={count} />
              {reveal(unit, step)}
            </div>
          </li>;
        })}
      </ol>
      {note && <p className="cw-footnote">{reveal(note, entries.length + 1)}</p>}
      {kind === "songs" && !compact && <PreviewCredit showCredit={false} />}
    </div>
  </>;
}
