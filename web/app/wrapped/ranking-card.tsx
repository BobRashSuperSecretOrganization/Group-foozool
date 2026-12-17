"use client";

import { useState, type CSSProperties } from "react";
import BlurText from "../../components/BlurText";
import { GenrePrint, genrePrint } from "./genre-print";
import { Portrait } from "./figure/portrait";
import { RankArt } from "./recap-art";
import { RollingStat } from "./rolling-stat";
import { PlayTrack } from "./story-audio";

type RankedEntry = {
  name: string;
  portrait?: number;
  artist?: string;
  genre?: string | null;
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

export function RankingCard({ content, animate, staticArtwork = false }: {
  content: RankingContent; animate: boolean; staticArtwork?: boolean;
}) {
  const { kind, entries, heading, note, compact } = content;
  const [phase, setPhase] = useState(0);
  const title = heading ?? `Your top ${kind}.`;
  const people = kind === "people";

  return <>
    <div className="liner-heading cw-ranked-heading">
      <h1 className="cw-ranked-text">{animate ? <BlurText as="span" text={title}
        trigger="load" animateBy="text" stepDuration={.13} distance={17} onAnimationComplete={() => setPhase(1)} /> : title}</h1>
    </div>
    <div className="liner-body cw-ranked-card">
      <ol className="cw-ranked-list" data-kind={kind}>
        {entries.map(({ name, portrait, artist, genre, imageUrl, deezerId, count, rank }, index) => {
          const step = index + 1;
          const ready = !animate || phase >= step;
          const catalogUrl = imageUrl ? undefined : artist
            ? deezerId ? `/api/wrapped/cover?id=${deezerId}` : undefined
            : people ? undefined : `/api/wrapped/artist-image?name=${encodeURIComponent(name)}`;
          const art = people && portrait !== undefined ? <Portrait slot={portrait} /> : <RankArt artist={artist ?? name} title={artist ? name : undefined}
            imageUrl={imageUrl} catalogUrl={catalogUrl} blurLoading={!people && !staticArtwork} />;
          const unit = kind === "artists" ? count === 1 ? "share" : "shares" : count === 1 ? "reaction" : "reactions";
          return <li key={step} value={rank} data-rank-ready={ready} data-podium-place={step}
            className="cw-ranked-podium" data-genre={genre}
            style={people ? undefined : { "--genre-paper": genrePrint(genre).paper } as CSSProperties}>
            <div className="cw-ranked-art">
              {!people && <GenrePrint genre={genre} />}
              <span className="cw-ranked-thumb">
                {deezerId ? <PlayTrack id={deezerId} title={name}>{art}</PlayTrack> : art}
              </span>
              {!compact && <span className="cw-ranked-index" aria-hidden="true">#{rank}</span>}
            </div>
            <div className="cw-ranked-name">
              <strong dir="auto">{name}</strong>
              {artist && <small dir="auto">{artist}</small>}
            </div>
            <div className="cw-ranked-stat" onAnimationEnd={event => {
              // All digits share a timeline. Multiple end events advance to the same step.
              if (phase === step && event.animationName === "liner-roll") setPhase(step + 1);
            }}>
              <RollingStat value={count} />
              <span className="cw-ranked-text">{unit}</span>
            </div>
          </li>;
        })}
      </ol>
      {note && <p className="cw-footnote" style={{ visibility: animate && phase <= entries.length ? "hidden" : undefined }}>{note}</p>}
    </div>
  </>;
}
