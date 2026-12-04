import { useEffect, useState } from "react";

const messages = [
  'Getting your Wrapped ready.',
  'Queuing that one song. Again.',
  'Counting reactions. Very scientific.',
  'Checking if it was a phase.',
  'Blaming the repeat button.',
];

export function PersonalLoading({ name, onCancel }: { name: string; onCancel: () => void }) {
  const [message, setMessage] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setMessage(index => index + 1), 1400);
    return () => window.clearInterval(timer);
  }, []);

  return <div className="cw-person-loading" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  }}>
    <span className="cw-play-spinner" aria-hidden="true" />
    <h1 aria-label="Preparing your Wrapped">
      {message > 0 && <span key={message - 1} className="cw-loading-phrase cw-loading-phrase-out" aria-hidden="true">{messages[(message - 1) % messages.length]}</span>}
      <span key={message} className="cw-loading-phrase cw-loading-phrase-in">{messages[message % messages.length]}</span>
    </h1>
    <p dir="auto">{name}</p>
    <button type="button" autoFocus onClick={onCancel}>Cancel</button>
  </div>;
}
