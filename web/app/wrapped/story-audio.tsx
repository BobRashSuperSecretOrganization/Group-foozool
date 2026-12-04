import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import PauseRounded from "@mui/icons-material/PauseRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";

const Playback = createContext<{
  activeId: number | null;
  toggle: (id: number) => void;
} | null>(null);

export function StoryAudio({ children }: { children: ReactNode }) {
  const player = useRef<HTMLAudioElement>(null);
  const request = useRef(0);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [failedId, setFailedId] = useState<number | null>(null);
  const bindPlayer = useCallback((audio: HTMLAudioElement | null) => {
    player.current = audio;
    if (!audio) return;
    return () => {
      request.current++;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      player.current = null;
    };
  }, []);

  async function toggle(id: number) {
    const audio = player.current;
    if (!audio) return;
    const attempt = ++request.current;
    const url = `/api/wrapped/preview?id=${id}`;
    const sameTrack = audio.getAttribute('src') === url;
    if (sameTrack && !audio.paused) {
      audio.pause();
      setActiveId(null);
      return;
    }
    if (!sameTrack || audio.error) audio.src = url;
    setFailedId(null);
    setActiveId(id);
    try {
      await audio.play();
    } catch {
      if (request.current !== attempt) return;
      setActiveId(null);
      setFailedId(id);
    }
  }

  return <Playback.Provider value={{ activeId, toggle }}>
    {children}
    <audio preload="none" ref={bindPlayer}
      onPause={event => { if (event.currentTarget.paused) setActiveId(null); }}
      onEnded={() => setActiveId(null)}
      onError={() => { if (activeId) setFailedId(activeId); setActiveId(null); }} />
    {failedId ? <p className="cw-footnote" role="status">Preview unavailable. <a href={`https://www.deezer.com/track/${failedId}`} target="_blank" rel="noreferrer">Open in Deezer</a></p>
      : <p className="cw-footnote">30-second previews from Deezer</p>}
  </Playback.Provider>;
}

export function PlayTrack({ id, title, children }: { id: number; title: string; children?: ReactNode }) {
  const playback = useContext(Playback);
  const active = playback?.activeId === id;
  return <button type="button" className={`cw-play-track${children ? ' cw-play-cover' : ''}`}
    aria-label={`${active ? 'Pause' : 'Play'} preview of ${title}`} onClick={() => playback?.toggle(id)}>
    {children}
    <span className="cw-play-icon" aria-hidden="true">{active ? <PauseRounded /> : <PlayArrowRounded />}</span>
    {!children && (active ? 'Pause' : 'Play preview')}
  </button>;
}
