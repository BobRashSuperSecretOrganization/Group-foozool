"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import BlurText from "../../components/BlurText";
import { PlayTrack, PreviewCredit } from "./story-audio";

const CoverMotion = dynamic(() => import("../../components/first-share-cover-motion"), { ssr: false });

export type FirstShareContent = {
  title: string;
  artist: string | null;
  date: string;
  deezerId?: number;
  coverUrl?: string;
};

function FirstShareCover({ source, start, animate }: { source: string; start: boolean; animate: boolean }) {
  const [art, setArt] = useState<{ bytes: Uint8Array; url: string }>();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]);
    void fetch(source, { signal }).then(async response => {
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error();
      const blob = await response.blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setArt({ bytes, url });
    }).catch(() => { if (!controller.signal.aborted) setMissing(true); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source]);

  return <div className="cw-first-cover" data-cover-start={start} data-cover-animated={animate}
    data-cover-missing={missing} aria-hidden="true">
    {art && !missing && <>
      <img src={art.url} alt="" className="cw-first-cover-poster" onError={() => setMissing(true)} />
      {animate && start && <CoverMotion bytes={art.bytes} />}
    </>}
  </div>;
}

export function FirstShareCard({ content, animate }: { content: FirstShareContent; animate: boolean }) {
  const { title, artist, date, deezerId, coverUrl } = content;
  const [visible, setVisible] = useState(0);
  const advance = () => setVisible(step => step + 1);
  const reveal = (text: string, step: number) => <span className="cw-first-share-reveal">
    <span style={{ visibility: animate ? "hidden" : undefined }}>{text}</span>
    {animate && visible >= step && <BlurText as="span" className="cw-first-share-blur"
      text={text} trigger="load" animateBy="text" onAnimationComplete={advance} />}
  </span>;
  const detailVisible = !animate || visible > 0;
  const coverSource = coverUrl ?? (deezerId ? `/api/wrapped/cover?id=${deezerId}` : null);

  return <>
    <div className="liner-heading">
      <h1>{reveal("Your first song.", 0)}</h1>
    </div>
    <div className="liner-body cw-first-share-body">
      {coverSource && <FirstShareCover source={coverSource} animate={animate} start={detailVisible} />}
      <div className="cw-first-share-details">
        <h2 dir="auto">{reveal(title, 1)}</h2>
        {artist && <p dir="auto">{reveal(artist, 2)}</p>}
        <p className="cw-first-share-date">{reveal(`First archived share · ${date}`, artist ? 3 : 2)}</p>
        {deezerId && <div className="cw-first-share-play" data-play-visible={detailVisible}>
          <PlayTrack id={deezerId} title={title} iconOnly />
          <PreviewCredit showCredit={false} />
        </div>}
      </div>
    </div>
  </>;
}
