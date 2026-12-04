import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import PauseRounded from "@mui/icons-material/PauseRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";

type ActivePreview = { id: number; status: 'loading' | 'playing' };

const Playback = createContext<{
  preview: ActivePreview | null;
  toggle: (id: number) => void;
} | null>(null);

export function StoryAudio({ children }: { children: ReactNode }) {
  const player = useRef<HTMLAudioElement>(null);
  const request = useRef(0);
  const [preview, setPreview] = useState<ActivePreview | null>(null);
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
    const loading = preview?.id === id && preview.status === 'loading';
    if (sameTrack && (loading || !audio.paused)) {
      audio.pause();
      if (loading) {
        audio.removeAttribute('src');
        audio.load();
      }
      setPreview(null);
      return;
    }
    if (!sameTrack || audio.error) audio.src = url;
    setFailedId(null);
    setPreview({ id, status: 'loading' });
    try {
      await audio.play();
      if (request.current === attempt && !audio.paused && !audio.ended) {
        setPreview({ id, status: 'playing' });
      }
    } catch {
      if (request.current !== attempt) return;
      setPreview(null);
      setFailedId(id);
    }
  }

  return <Playback.Provider value={{ preview, toggle }}>
    {children}
    <audio preload="none" ref={bindPlayer}
      onPause={event => { if (event.currentTarget.paused) setPreview(null); }}
      onEnded={event => { if (event.currentTarget.ended) setPreview(null); }}
      onError={() => { if (preview) setFailedId(preview.id); setPreview(null); }} />
    {failedId ? <p className="cw-footnote" role="status">Preview unavailable. <a href={`https://www.deezer.com/track/${failedId}`} target="_blank" rel="noreferrer">Open in Deezer</a></p>
      : <p className="cw-footnote">30-second previews from Deezer</p>}
  </Playback.Provider>;
}

export function PlayTrack({ id, title, children }: { id: number; title: string; children?: ReactNode }) {
  const playback = useContext(Playback);
  const status = playback?.preview?.id === id ? playback.preview.status : 'idle';
  const loading = status === 'loading';
  const playing = status === 'playing';
  return <button type="button" className={`cw-play-track${children ? ' cw-play-cover' : ''}`}
    aria-busy={loading || undefined}
    aria-label={loading ? `Loading preview of ${title}. Cancel playback` : `${playing ? 'Pause' : 'Play'} preview of ${title}`}
    onClick={() => playback?.toggle(id)}>
    {children}
    <span className="cw-play-icon" aria-hidden="true">
      {loading ? <span className="cw-play-spinner" /> : playing ? <PauseRounded /> : <PlayArrowRounded />}
    </span>
    {!children && (loading ? 'Loading preview…' : playing ? 'Pause' : 'Play preview')}
  </button>;
}
