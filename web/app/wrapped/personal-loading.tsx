import { Portrait } from "./figure/portrait";
import { useEffect, useRef, useState } from "react";

const messages = [
  'Getting your Wrapped ready.',
  'Queuing that one song. Again.',
  'Counting reactions. Very scientific.',
  'Checking if it was a phase.',
  'Blaming the repeat button.',
];

export function PersonalLoading({ name, portrait, onCancel }: { name: string; portrait?: number; onCancel: () => void }) {
  const [message, setMessage] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setMessage(index => index + 1), message === 0 ? 2000 : 3000);
    return () => window.clearTimeout(timer);
  }, [message]);

  return <div className="cw-person-loading" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }}>
    <span className="cw-play-spinner" aria-hidden="true" />
    <h1 ref={heading} tabIndex={-1} aria-label="Preparing your Wrapped">
      {message > 0 && <span key={message - 1} className="cw-loading-phrase cw-loading-phrase-out" aria-hidden="true">{messages[(message - 1) % messages.length]}</span>}
      <span key={message} className="cw-loading-phrase cw-loading-phrase-in">{messages[message % messages.length]}</span>
    </h1>
    <p dir="auto">{portrait !== undefined && <Portrait slot={portrait} />}{name}</p>
  </div>;
}
