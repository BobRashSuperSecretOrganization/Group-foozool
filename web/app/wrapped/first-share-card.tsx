"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import BlurText from "../../components/BlurText";
import type { WrappedData } from "../../lib/wrapped";

const CoverMotion = dynamic(() => import("../../components/first-share-cover-motion"), { ssr: false });

export type FirstShareContent = {
  title: string;
  artist: string | null;
  date: string;
  deezerId?: number;
  coverUrl?: string;
  heading?: string;
  sender?: NonNullable<WrappedData['firstShare']>['sender'];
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
  const { title, artist, date, deezerId, coverUrl, heading = "Your first song.", sender } = content;
  const [missingAvatar, setMissingAvatar] = useState(false);
  const [missingCover, setMissingCover] = useState(false);
  const [visible, setVisible] = useState(0);
  const advance = () => setVisible(step => step + 1);
  const reveal = (text: string, step: number) => <span className="cw-first-share-reveal">
    <span style={{ visibility: animate ? "hidden" : undefined }}>{text}</span>
    {animate && visible >= step && <BlurText as="span" className="cw-first-share-blur"
      text={text} trigger="load" animateBy="text" onAnimationComplete={advance} />}
  </span>;
  const dateStep = artist ? 3 : 2;
  const detailVisible = !animate || visible > 0;
  const coverSource = coverUrl ?? (deezerId ? `/api/wrapped/cover?id=${deezerId}` : null);

  return <>
    <div className="liner-heading">
      <h1>{reveal(heading, 0)}</h1>
    </div>
    <div className="liner-body cw-first-share-body">
      {coverSource && (animate
        ? <FirstShareCover source={coverSource} animate start={detailVisible} />
        : !missingCover && <div className="cw-first-cover" aria-hidden="true">
          <img src={coverSource} alt="" className="cw-first-cover-poster" onError={() => setMissingCover(true)} />
        </div>)}
      <div className="cw-first-share-details">
        <h2 dir="auto">{reveal(title, 1)}</h2>
        {artist && <p dir="auto">{reveal(artist, 2)}</p>}
        <p className="cw-first-share-date">{reveal(`First archived share · ${date}`, dateStep)}</p>
        {sender && <p className="cw-first-share-sender" data-sender-visible={!animate || visible > dateStep}>
          <span className="cw-first-share-avatar" aria-hidden="true">
            {Array.from(sender.name.trim())[0]?.toLocaleUpperCase() ?? "?"}
            {sender.avatarUrl && !missingAvatar && <img src={sender.avatarUrl} alt="" referrerPolicy="no-referrer"
              onError={() => setMissingAvatar(true)} />}
          </span>
          <span>Shared by <strong dir="auto">{sender.name}</strong></span>
        </p>}
      </div>
    </div>
  </>;
}
