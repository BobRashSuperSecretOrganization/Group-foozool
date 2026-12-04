import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import PauseRounded from "@mui/icons-material/PauseRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";

export type StoryTrack = { deezerId: number; title: string };
type PreviewStatus = 'loading' | 'playing';
type ActivePreview = { id: number; status: PreviewStatus };
const previewSource = (id: number) => `/api/wrapped/preview?id=${id}`;

const Playback = createContext<{
  track: StoryTrack | null;
  preview: ActivePreview | null;
  failedId: number | null;
  toggle: (track: StoryTrack) => void;
} | null>(null);

export function StoryAudio({ track, preloadId, storyId, suspended, children }: {
  track: StoryTrack | null;
  preloadId?: number;
  storyId?: string;
  suspended: boolean;
  children: ReactNode;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const request = useRef(0);
  const [preview, setPreview] = useState<ActivePreview | null>(null);
  const [failedId, setFailedId] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [override, setOverride] = useState<{ storyId?: string; track: StoryTrack }>();
  const selected = override && override.storyId === storyId ? override.track : track;
  const selectedId = selected?.deezerId;

  const bindPlayer = useCallback((audio: HTMLAudioElement | null) => {
    player.current = audio;
    if (!audio) return;
    audio.volume = .55;
    return () => {
      player.current = null;
      // Strict Mode can reconnect the same node before the commit finishes.
      queueMicrotask(() => {
        if (player.current === audio) return;
        request.current++;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      });
    };
  }, []);

  const stop = useCallback((release = false) => {
    request.current++;
    const audio = player.current;
    audio?.pause();
    if (release && audio?.hasAttribute('src')) {
      audio.removeAttribute('src');
      audio.load();
    }
    setPreview(null);
  }, []);

  const start = useCallback(async (id: number) => {
    const audio = player.current;
    if (!audio) return;
    const url = previewSource(id);
    const sameTrack = audio.getAttribute('src') === url;
    if (sameTrack && !audio.paused && !audio.error) return;

    const attempt = ++request.current;
    if (!sameTrack || audio.error) audio.src = url;
    setFailedId(null);
    setPreview({ id, status: 'loading' });
    const deadline = window.setTimeout(() => {
      if (request.current !== attempt) return;
      stop(true);
      setFailedId(id);
    }, 12000);
    try {
      await audio.play();
      if (request.current === attempt && !audio.paused) setPreview({ id, status: 'playing' });
    } catch (error) {
      if (request.current !== attempt) return;
      setPreview(null);
      if (error instanceof DOMException && error.name === 'NotAllowedError') setPaused(true);
      else setFailedId(id);
    } finally {
      window.clearTimeout(deadline);
    }
  }, [stop]);

  // Keep the buffered opening clip on the player as the loading screen becomes the first story.
  useEffect(() => {
    if (preloadId && player.current) {
      const url = previewSource(preloadId);
      if (player.current.getAttribute('src') !== url) player.current.src = url;
    } else if (suspended || !selectedId) stop(true);
    else if (!paused) void start(selectedId);
  }, [preloadId, selectedId, paused, suspended, start, stop]);

  function toggle(chosen: StoryTrack) {
    if (suspended) return;
    if (preview?.id === chosen.deezerId) {
      setPaused(true);
      stop(preview.status === 'loading');
      return;
    }
    if (chosen.deezerId !== selectedId) setOverride({ storyId, track: chosen });
    setPaused(false);
    void start(chosen.deezerId);
  }

  return <Playback.Provider value={{ track: selected, preview, failedId, toggle }}>
    {children}
    {(selectedId || preloadId) && <audio hidden loop preload="auto" ref={bindPlayer}
      onPause={event => { if (event.currentTarget.paused) setPreview(null); }}
      onError={event => {
        if (event.currentTarget.error && preview) {
          setFailedId(preview.id);
          setPreview(null);
        }
      }} />}
  </Playback.Provider>;
}

export function PreviewCredit() {
  const failedId = useContext(Playback)?.failedId;
  return failedId ? <p className="cw-footnote" role="status">Preview unavailable. <a href={`https://www.deezer.com/track/${failedId}`} target="_blank" rel="noreferrer">Open in Deezer</a></p>
    : <p className="cw-footnote">30-second previews from Deezer</p>;
}

export function NowPlaying() {
  const playback = useContext(Playback);
  const track = playback?.track;
  if (!track) return null;
  return <PlayTrack id={track.deezerId} title={track.title} pill />;
}

export function PlayTrack({ id, title, children, pill = false }: {
  id: number;
  title: string;
  children?: ReactNode;
  pill?: boolean;
}) {
  const playback = useContext(Playback);
  const status = playback?.preview?.id === id ? playback.preview.status : 'idle';
  const loading = status === 'loading';
  const playing = status === 'playing';
  const action = playing ? 'Pause' : pill && playback?.failedId === id ? 'Retry' : 'Play';
  return <button type="button" className={pill ? 'cw-now-playing' : `cw-play-track${children ? ' cw-play-cover' : ''}`}
    aria-busy={loading || undefined}
    aria-label={loading ? `Loading preview of ${title}. Cancel playback` : `${action} preview of ${title}`}
    onClick={() => playback?.toggle({ deezerId: id, title })}>
    {children}
    <span className="cw-play-icon" aria-hidden="true">
      {loading ? <span className="cw-play-spinner" /> : playing ? <PauseRounded /> : <PlayArrowRounded />}
    </span>
    {pill ? <bdi title={title}>{title}</bdi> : !children && (loading ? 'Loading preview…' : playing ? 'Pause' : 'Play preview')}
  </button>;
}
