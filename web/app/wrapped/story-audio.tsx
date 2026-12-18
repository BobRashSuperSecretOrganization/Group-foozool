import { createContext, useCallback, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import PauseRounded from "@mui/icons-material/PauseRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";
import ReplayRounded from "@mui/icons-material/ReplayRounded";

export type StoryTrack = { deezerId: number; title: string };
// This specific recording of Nothing Else Matters has no Deezer preview.
// Keep the real ranking and artwork, but don't offer or preload a broken clip.
export function hasPreview(id?: number): id is number {
  return !!id && id !== 1483825282;
}

type PreviewStatus = 'loading' | 'playing';
type ActivePreview = { id: number; status: PreviewStatus };
type PreviewStart = 'automatic' | 'opening' | 'manual' | 'retry';
const previewSource = (id: number) => `/api/wrapped/preview?id=${id}`;
// Four milliseconds of silent PCM, available before the Wrapped request finishes.
const silentClip = 'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
const storyVolume = .55;
const fadeInDuration = 440;
export const fadeOutDuration = 220;

function fadeVolume(audio: HTMLAudioElement, volume: number, duration: number, current: () => boolean) {
  const initial = audio.volume;
  if (initial === volume || document.hidden) {
    audio.volume = volume;
    return Promise.resolve();
  }
  return new Promise<void>(resolve => {
    const started = performance.now();
    let frame = window.requestAnimationFrame(update);
    const deadline = window.setTimeout(finish, duration);
    function finish() {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(deadline);
      if (current()) audio.volume = volume;
      resolve();
    }
    function update(now: number) {
      if (!current() || now - started >= duration) { finish(); return; }
      const progress = Math.max(0, (now - started) / duration);
      audio.volume = initial + (volume - initial) * progress;
      frame = window.requestAnimationFrame(update);
    }
  });
}

const Playback = createContext<{
  paused: boolean;
  manual: boolean;
  track: StoryTrack | null;
  preview: ActivePreview | null;
  failedId: number | null;
  toggle: (track: StoryTrack) => void;
} | null>(null);

export function useStoryPlayback() {
  return useContext(Playback);
}

export type StoryAudioHandle = {
  prime: () => void;
  playOpening: (id: number) => Promise<void>;
};

export function StoryAudio({ tracks, nextTrackId, preloadId, preparing, storyId, suspended, children, ref }: {
  tracks?: StoryTrack[];
  nextTrackId?: number;
  preloadId?: number;
  preparing: boolean;
  storyId?: string;
  suspended: boolean;
  children: ReactNode;
  ref?: Ref<StoryAudioHandle>;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const prefetched = useRef<{ id: number; blob: Blob } | null>(null);
  const bufferedSource = useRef<{ id: number; url: string } | null>(null);
  const request = useRef(0);
  const requestedId = useRef<number | null>(null);
  const supportsVolume = useRef(false);
  const [preview, setPreview] = useState<ActivePreview | null>(null);
  const [failedId, setFailedId] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [override, setOverride] = useState<{ storyId?: string; track: StoryTrack }>();
  // A manual song choice only lasts until the next story or genre.
  const [backup, setBackup] = useState<{ tracks: StoryTrack[]; index: number }>();
  useEffect(() => setOverride(undefined), [storyId]);
  // Each block shares one list, so crossing a slide boundary keeps a working fallback.
  useEffect(() => setBackup(undefined), [tracks]);
  const index = backup && backup.tracks === tracks ? backup.index : 0;
  const manual = Boolean(override && override.storyId === storyId);
  const selected = manual && override ? override.track : tracks?.[index] ?? null;
  const selectedId = selected?.deezerId;

  const bindPlayer = useCallback((audio: HTMLAudioElement | null) => {
    player.current = audio;
    if (!audio) return;
    audio.volume = storyVolume;
    supportsVolume.current = audio.volume === storyVolume;
    return () => {
      player.current = null;
      // Strict Mode can reconnect the same node before the commit finishes.
      queueMicrotask(() => {
        if (player.current === audio) return;
        request.current++;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        if (bufferedSource.current) {
          URL.revokeObjectURL(bufferedSource.current.url);
          bufferedSource.current = null;
        }
      });
    };
  }, []);

  const fade = useCallback((audio: HTMLAudioElement, volume: number, duration: number, attempt: number) => {
    return fadeVolume(audio, volume, duration, () => request.current === attempt && player.current === audio);
  }, []);

  const stop = useCallback(async (release = false, smooth = false) => {
    const attempt = ++request.current;
    requestedId.current = null;
    const audio = player.current;
    setPreview(null);
    if (smooth && supportsVolume.current && audio && !audio.paused && audio.volume > 0) {
      await fade(audio, 0, fadeOutDuration, attempt);
      if (request.current !== attempt) return;
    }
    audio?.pause();
    if (release && audio?.hasAttribute('src')) {
      audio.removeAttribute('src');
      audio.load();
    }
  }, [fade]);

  const start = useCallback(async (id: number, mode: PreviewStart) => {
    const audio = player.current;
    if (!audio || requestedId.current === id) return;
    const url = previewSource(id);
    const source = audio.getAttribute('src');
    const sameTrack = mode !== 'retry' && (source?.split('&retry=')[0] === url ||
      (bufferedSource.current?.id === id && bufferedSource.current.url === source));
    const attempt = ++request.current;
    const freshSource = `${url}&retry=${attempt}`;
    requestedId.current = id;
    setFailedId(null);
    setPreview({ id, status: 'loading' });
    const fadeSupported = supportsVolume.current;
    if (!sameTrack && source !== silentClip && fadeSupported && !audio.paused && audio.volume > 0) {
      await fade(audio, 0, fadeOutDuration, attempt);
      if (request.current !== attempt) return;
    }
    if (fadeSupported && (!sameTrack || audio.paused)) audio.volume = 0;
    if (!sameTrack) {
      const previous = bufferedSource.current;
      const cached = mode !== 'retry' && prefetched.current?.id === id ? prefetched.current : null;
      bufferedSource.current = cached ? { id, url: URL.createObjectURL(cached.blob) } : null;
      if (cached) prefetched.current = null;
      audio.src = bufferedSource.current?.url ?? (mode === 'retry' ? freshSource : url);
      if (previous) URL.revokeObjectURL(previous.url);
    } else if (audio.error) audio.load();
    const deadline = window.setTimeout(() => {
      if (request.current !== attempt) return;
      void stop(true);
      setFailedId(id);
    }, 12000);
    try {
      try {
        await audio.play();
      } catch (error) {
        const automatic = mode === 'automatic' || mode === 'opening';
        const blocked = error instanceof DOMException && error.name === 'NotAllowedError';
        if (!automatic || blocked || request.current !== attempt || player.current !== audio) throw error;

        // A preloaded or redirected source can fail before the story is visible.
        // Give automatic playback one fresh request without flashing Retry.
        audio.src = freshSource;
        await audio.play();
      }
      if (request.current === attempt && !audio.paused) {
        setPreview({ id, status: 'playing' });
        if (fadeSupported) void fade(audio, storyVolume, fadeInDuration, attempt);
      }
    } catch (error) {
      if (request.current !== attempt) return;
      requestedId.current = null;
      setPreview(null);
      if (error instanceof DOMException && error.name === 'NotAllowedError') setPaused(true);
      else {
        setFailedId(id);
      }
    } finally {
      window.clearTimeout(deadline);
    }
  }, [fade, stop]);

  useImperativeHandle(ref, () => ({
    prime() {
      const audio = player.current;
      if (!audio) return;
      // WebKit grants playback permission to the element used in the opening gesture.
      audio.src = silentClip;
      void audio.play().then(() => {
        if (audio.getAttribute('src') === silentClip) audio.pause();
      }, () => {});
    },
    playOpening: id => start(id, 'opening'),
  }), [start]);

  // Only substitute automatic music. Explicit song choices keep their Retry control.
  useEffect(() => {
    if (!tracks || manual || paused || suspended || !failedId || failedId !== selectedId) return;
    if (index + 1 < tracks.length) setBackup({ tracks, index: index + 1 });
  }, [tracks, index, failedId, selectedId, manual, paused, suspended]);

  // Keep the buffered opening clip on the player as the loading screen becomes the first story.
  useEffect(() => {
    if (preloadId && player.current) {
      const url = previewSource(preloadId);
      if (player.current.getAttribute('src') !== url) player.current.src = url;
    } else if (suspended || !selectedId) {
      if (player.current?.getAttribute('src') !== silentClip) void stop(true, suspended);
    } else if (!paused && failedId !== selectedId) void start(selectedId, 'automatic');
  }, [preloadId, selectedId, failedId, paused, suspended, start, stop]);

  useEffect(() => {
    if (!nextTrackId || suspended || preview?.status !== 'playing' ||
      preview.id === nextTrackId || prefetched.current?.id === nextTrackId) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    void fetch(previewSource(nextTrackId), { signal, priority: 'low' })
      .then(response => response.ok ? response.blob() : null)
      .then(blob => {
        if (blob?.size && !signal.aborted) prefetched.current = { id: nextTrackId, blob };
      })
      .catch(() => { /* Playback can fetch the preview normally if prefetch fails. */ });
    return () => controller.abort();
  }, [nextTrackId, preview, suspended]);

  function toggle(chosen: StoryTrack) {
    if (suspended) return;
    if (preview?.id === chosen.deezerId) {
      setPaused(true);
      void stop(preview.status === 'loading', preview.status === 'playing');
      return;
    }
    if (chosen.deezerId !== selectedId) setOverride({ storyId, track: chosen });
    setPaused(false);
    void start(chosen.deezerId, failedId === chosen.deezerId ? 'retry' : 'manual');
  }

  return <Playback.Provider value={{ track: selected, paused, manual, preview, failedId, toggle }}>
    {children}
    {(preparing || storyId || preloadId) && <audio hidden loop preload="auto" ref={bindPlayer}
      onPause={event => {
        if (event.currentTarget.paused && !event.currentTarget.error &&
          preview?.status === 'playing' && requestedId.current === preview.id) {
          requestedId.current = null;
          setPreview(null);
        }
      }}
      onError={event => {
        // play() or the deadline handles errors while a source is still loading.
        if (event.currentTarget.error && preview?.status === 'playing' && requestedId.current === preview.id) {
          requestedId.current = null;
          setFailedId(preview.id);
          setPreview(null);
        }
      }} />}
  </Playback.Provider>;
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
  if (!hasPreview(id)) return children ?? null;
  const status = playback?.preview?.id === id ? playback.preview.status : 'idle';
  const loading = status === 'loading';
  const playing = status === 'playing';
  const retry = pill && playback?.failedId === id;
  const action = playing ? 'Pause' : retry ? 'Retry' : 'Play';
  return <button type="button" className={pill ? 'cw-now-playing' : `cw-play-track${children ? ' cw-play-cover' : ''}`}
    aria-busy={loading || undefined} data-playing={playing || undefined}
    aria-label={loading ? `Loading preview of ${title}. Cancel playback` : `${action} preview of ${title}`}
    onClick={() => playback?.toggle({ deezerId: id, title })}>
    {children}
    <span className="cw-play-icon" aria-hidden="true">
      {loading ? <span className="cw-play-spinner" /> : playing ? <PauseRounded /> : retry ? <ReplayRounded /> : <PlayArrowRounded />}
    </span>
    {pill ? <bdi title={title}>{retry ? 'Retry · ' : ''}{title}</bdi> : !children && (loading ? 'Loading preview…' : playing ? 'Pause' : 'Play preview')}
  </button>;
}
