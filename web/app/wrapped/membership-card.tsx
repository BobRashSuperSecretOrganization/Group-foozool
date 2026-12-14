"use client";

import { useState } from "react";
import BlurText from "../../components/BlurText";
import { RollingStat } from "./rolling-stat";

export type MembershipContent = {
  opening: string;
  days: number;
  ending: string;
  tagline: string;
};

export function MembershipCard({ content, animate }: { content: MembershipContent; animate: boolean }) {
  const { opening, days, ending, tagline } = content;
  const [finishedPhrases, setFinishedPhrases] = useState(0);
  const [finishedRoll, setFinishedRoll] = useState(false);
  const rollReady = !animate || finishedPhrases >= 2;
  const taglineReady = !animate || finishedRoll;
  const finishPhrase = () => setFinishedPhrases(count => count + 1);

  return <>
    <div className="liner-heading">
      <h1 aria-label={`${opening} ${days.toLocaleString()} ${ending}`}>
        {animate ? <BlurText as="span" className="liner-title-line" text={opening}
          trigger="load" animateBy="text" onAnimationComplete={finishPhrase} /> : <span className="liner-title-line">{opening}</span>}
        <span className="cw-number" data-roll-ready={rollReady}
          onAnimationEnd={event => { if (event.animationName === 'liner-roll') setFinishedRoll(true); }}>
          <RollingStat value={days} />
        </span>
        {animate ? <BlurText as="span" className="liner-title-line" text={ending}
          trigger="load" animateBy="text" onAnimationComplete={finishPhrase} /> : <span className="liner-title-line">{ending}</span>}
      </h1>
    </div>
    <div className="liner-body">
      <p data-tagline-ready={taglineReady}>
        {animate && taglineReady
          ? <BlurText as="span" text={tagline} trigger="load" animateBy="text" />
          : tagline}
      </p>
    </div>
  </>;
}
