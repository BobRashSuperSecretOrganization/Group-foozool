"use client";

import { useEffect, useState } from "react";
import BlurText from "../../components/BlurText";
import type { WrappedData } from "../../lib/wrapped";
import { GenrePrint } from "./genre-print";
import { Portrait } from "./figure/portrait";
import { RankArt } from "./recap-art";

export type FirstShareContent = {
  title: string;
  artist: string | null;
  genre?: string;
  date: string;
  deezerId?: number;
  coverUrl?: string;
  heading?: string;
  sender?: NonNullable<WrappedData['firstShare']>['sender'];
};

export function FirstShareCard({ content, animate }: { content: FirstShareContent; animate: boolean }) {
  const { title, artist, genre, date, deezerId, coverUrl, heading = "Your first song.", sender } = content;
  const [missingAvatar, setMissingAvatar] = useState(false);
  const [visible, setVisible] = useState(0);
  const [coverReady, setCoverReady] = useState(false);
  const coverSource = coverUrl ?? (deezerId ? `/api/wrapped/cover?id=${deezerId}` : null);
  const titleStep = coverSource ? 2 : 1;
  const dateStep = titleStep + (artist ? 2 : 1);

  useEffect(() => {
    if (!animate || visible !== 1 || !coverSource || coverReady) return;
    // Keep a slow artwork request from holding up the story. RankArt has a printed fallback.
    const timer = window.setTimeout(() => setCoverReady(true), 500);
    return () => window.clearTimeout(timer);
  }, [animate, visible, coverSource, coverReady]);

  const reveal = (text: string, step: number) => <span className="cw-first-share-reveal">
    <span style={{ visibility: animate ? "hidden" : undefined }}>{text}</span>
    {animate && visible >= step && <BlurText as="span" className="cw-first-share-blur"
      text={text} trigger="load" animateBy="text" stepDuration={.12} distance={17}
      onAnimationComplete={() => setVisible(step + 1)} />}
  </span>;

  return <>
    <div className="liner-heading">
      <h1>{reveal(heading, 0)}</h1>
    </div>
    <div className="liner-body cw-first-share-body">
      {coverSource && <div className="cw-first-cover" data-genre={genre} aria-hidden="true"
        data-cover-start={!animate || (visible > 0 && coverReady)}
        onLoadCapture={() => setCoverReady(true)} onErrorCapture={() => setCoverReady(true)}
        onAnimationEnd={event => {
          if (visible === 1 && event.target === event.currentTarget) setVisible(titleStep);
        }}>
        <GenrePrint genre={genre} />
        <RankArt title={title} artist={artist ?? title} imageUrl={coverSource} />
      </div>}
      <div className="cw-first-share-details">
        <h2 dir="auto">{reveal(title, titleStep)}</h2>
        {artist && <p dir="auto">{reveal(artist, titleStep + 1)}</p>}
        <p className="cw-first-share-date">{reveal(`First archived share · ${date}`, dateStep)}</p>
        {sender && <p className="cw-first-share-sender" data-sender-visible={!animate || visible > dateStep}>
          <span className="cw-first-share-avatar" aria-hidden="true">
            {sender.portrait !== undefined ? <Portrait slot={sender.portrait} /> : Array.from(sender.name.trim())[0]?.toLocaleUpperCase() ?? "?"}
            {sender.portrait === undefined && sender.avatarUrl && !missingAvatar && <img src={sender.avatarUrl} alt="" referrerPolicy="no-referrer"
              onError={() => setMissingAvatar(true)} />}
          </span>
          <span>Shared by <strong dir="auto">{sender.name}</strong></span>
        </p>}
      </div>
    </div>
  </>;
}
