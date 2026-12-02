"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import dynamic from "next/dynamic";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRounded from "@mui/icons-material/ArrowForwardRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import PauseRounded from "@mui/icons-material/PauseRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";
import ReplayRounded from "@mui/icons-material/ReplayRounded";
import SearchRounded from "@mui/icons-material/SearchRounded";
import IosShareRounded from "@mui/icons-material/IosShareRounded";
import GraphicEqRounded from "@mui/icons-material/GraphicEqRounded";
import type { WrappedData as Wrapped, WrappedPerson as Person, WrappedResponse } from "../../lib/wrapped";
import { createStories } from "./stories";
import { Jacket, LeadArtwork } from "./recap-art";
import "./wrapped.css";
import "./recap.css";
import "./picker.css";

const count = (n: number) => n.toLocaleString();
function Logo({ large = false }: { large?: boolean }) {
  return <Image className={`cw-logo${large ? " cw-logo-large" : ""}`} src="/compusic-logo-no-bg.png" alt="Compusic" width={large ? 160 : 56} height={large ? 160 : 56} priority />;
}
const HomeMotion = dynamic(() => import("../../components/wrapped-covers-motion"), { ssr: false });

const RecapMotion = dynamic(() => import("../../components/wrapped-recap-motion"), { ssr: false });

function storyDesign(id: string) {
  if (id === 'welcome') return { layout: 'cover', variant: 'orbit' } as const;
  if (['shares', 'standout'].includes(id)) return { layout: 'single', variant: 'pulse' } as const;
  if (['month', 'chapters', 'genres', 'given'].includes(id)) return { layout: 'notes', variant: 'sweep' } as const;
  if (['received', 'hit', 'persona'].includes(id)) return { layout: 'notes', variant: 'pulse' } as const;
  return { layout: 'notes', variant: 'orbit' } as const;
}

export default function WrappedPage() {
  const [screen, setScreen] = useState<'home' | 'search'>('home');
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [candidates, setCandidates] = useState<Person[]>([]);
  const [matchCount, setMatchCount] = useState(0);
  const [active, setActive] = useState(-1);
  const [data, setData] = useState<Wrapped | null>(null);
  const [entering, setEntering] = useState(false);
  const stories = useMemo(() => data ? createStories(data) : [], [data]);
  const total = stories.length;
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const touch = useRef({ x: 0, y: 0 });
  const input = useRef<HTMLInputElement>(null);
  const app = useRef<HTMLElement>(null);
  const selection = useRef<AbortController | null>(null);
  const searchVersion = useRef(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [homeMotionPaused, setHomeMotionPaused] = useState(false);
  const [homeDeparting, setHomeDeparting] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => app.current?.style.setProperty('--cw-viewport-height', `${viewport?.height ?? window.innerHeight}px`);
    update(); viewport?.addEventListener('resize', update);
    return () => viewport?.removeEventListener('resize', update);
  }, []);
  useEffect(() => {
    if (active >= 0) document.getElementById(`cw-member-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    update(); media.addEventListener('change', update);
    return () => { media.removeEventListener('change', update); selection.current?.abort(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const version = searchVersion.current;
    if (!name.trim() || data || screen !== 'search') return;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(`/api/wrapped?search=1&q=${encodeURIComponent(name.trim())}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Search is unavailable. Try typing your name again.');
        const result: WrappedResponse = await response.json();
        if (controller.signal.aborted || version !== searchVersion.current) return;
        if (result.status === 'choose') { setCandidates(result.candidates); setMatchCount(result.total); }
        else if (result.status === 'not_found') setSearchError(result.message);
      } catch (e) {
        if (!controller.signal.aborted && version === searchVersion.current) setSearchError(e instanceof Error ? e.message : 'Search is unavailable. Try again.');
      } finally { if (!controller.signal.aborted && version === searchVersion.current) setSearching(false); }
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [name, data, screen]);
  useEffect(() => {
    if (!data || entering || paused || step === total - 1 || reducedMotion) return;
    const timer = setInterval(() => setProgress(p => Math.min(p + 1, 100)), 100);
    return () => clearInterval(timer);
  }, [data, entering, paused, step, reducedMotion, total]);
  useEffect(() => { setNotice(''); }, [step]);
  useEffect(() => { if (progress >= 100) { setStep(s => Math.min(s + 1, total - 1)); setProgress(0); } }, [progress, total]);
  function move(direction: number) { setStep(s => Math.max(0, Math.min(total - 1, s + direction))); setProgress(0); }
  function close() { selection.current?.abort(); setEntering(false); setLoading(false); setData(null); setProgress(0); setNotice(''); if (screen === 'search') setTimeout(() => input.current?.focus(), 0); }
  useEffect(() => {
    if (!data) return;
    function key(e: KeyboardEvent) {
      if (entering) { if (e.key === 'Escape') close(); return; }
      if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
      if (e.code === "Space" && !(e.target as HTMLElement).closest('button, a, input')) { e.preventDefault(); setPaused(p => !p); }
      if (e.key === 'Escape') close();
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [data, total, entering]);
  async function lookup(person: Person) {
    selection.current?.abort();
    const controller = new AbortController(); selection.current = controller;
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/wrapped?id=${encodeURIComponent(person.id)}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Couldn’t load your year. Select your name to try again.');
      const result: WrappedResponse = await response.json();
      if (controller.signal.aborted) return;
      if (result.status === 'ok') {
        input.current?.blur();
        const reveal = () => {
          if (controller.signal.aborted) return;
          setData(result.wrapped); setStep(0); setProgress(0); setPaused(false); setNotice('');
        };
        reveal();
      }
      else if ('message' in result) setError(result.message);
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  async function enterSearch() {
    selection.current?.abort();
    const controller = new AbortController(); selection.current = controller;
    const reveal = () => setScreen('search');
    if (!reducedMotion && !homeMotionPaused) {
      setHomeDeparting(true);
      await new Promise(resolve => setTimeout(resolve, 750));
      if (controller.signal.aborted) return;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { reveal(); setTimeout(() => input.current?.focus({ preventScroll: true }), 0); }
    else {
      const selectors = ['.cw-logo', '.cw-brand-title'];
      // Keep the entry branding visible while the destination layout is measured.
      const flights = selectors.map(selector => {
        const source = app.current!.querySelector<HTMLElement>(selector)!;
        const rect = source.getBoundingClientRect();
        const style = getComputedStyle(source);
        const ghost = source.cloneNode(true) as HTMLElement;
        ghost.setAttribute('aria-hidden', 'true');
        Object.assign(ghost.style, {
          position: 'fixed', zIndex: '50', pointerEvents: 'none', margin: '0',
          left: '0', top: '0', width: `${rect.width}px`, height: `${rect.height}px`,
          transformOrigin: 'top left', transform: `translate(${rect.left}px, ${rect.top}px)`,
          font: style.font, letterSpacing: style.letterSpacing,
          lineHeight: style.lineHeight, textAlign: style.textAlign,
        });
        app.current!.append(ghost);
        return { ghost, rect };
      });
      const animations: Animation[] = [];
      const cancel = () => animations.forEach(animation => animation.cancel());
      controller.signal.addEventListener('abort', cancel, { once: true });
      try {
        flushSync(() => { setEntering(true); reveal(); });
        const timing = { duration: 900, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' as const };
        flights.forEach(({ ghost, rect }, index) => {
          const target = app.current!.querySelector<HTMLElement>(`.cw-story-toolbar ${selectors[index]}`)!;
          const destination = target.getBoundingClientRect();
          const from = `translate(${rect.left}px, ${rect.top}px)`;
          const to = `translate(${destination.left}px, ${destination.top}px) scale(${destination.width / rect.width}, ${destination.height / rect.height})`;
          animations.push(ghost.animate([
            { transform: from, opacity: 1 },
            ...(index === 1 ? [{ offset: .45, opacity: 0 }] : []),
            { transform: to, opacity: index === 0 ? 1 : 0 },
          ], timing));
          if (index === 1) {
            const wordmark = target.cloneNode(true) as HTMLElement;
            Object.assign(wordmark.style, {
              position: 'fixed', zIndex: '50', pointerEvents: 'none',
              left: '0', top: '0', margin: '0', color: '#fff', fontSize: '16px',
              fontWeight: '800', letterSpacing: '-.7px', transformOrigin: 'top left',
            });
            wordmark.setAttribute('aria-hidden', 'true');
            app.current!.append(wordmark);
            flights.push({ ghost: wordmark, rect: destination });
            animations.push(wordmark.animate([
              { transform: `${from} scale(${rect.width / destination.width})`, opacity: 0 },
              { offset: .45, opacity: 0 },
              { transform: `translate(${destination.left}px, ${destination.top}px)`, opacity: 1 },
            ], timing));
          }
        });
        await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
      } finally {
        controller.signal.removeEventListener('abort', cancel);
        if (!controller.signal.aborted) {
          flushSync(() => setEntering(false));
          input.current?.focus({ preventScroll: true });
        }
        flights.forEach(({ ghost }) => ghost.remove());
      }
    }
  }
  function home() {
    selection.current?.abort(); setEntering(false); setLoading(false); setData(null);
    setHomeDeparting(false);
    setScreen('home'); setError(''); setProgress(0); setNotice('');
  }
  async function groupWrapped() {
    selection.current?.abort();
    const controller = new AbortController(); selection.current = controller;
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/wrapped?group=1', { signal: controller.signal });
      if (!response.ok) throw new Error('Couldn’t load the group’s year. Try again.');
      const result: WrappedResponse = await response.json();
      if (!controller.signal.aborted && result.status === 'ok') {
        setData(result.wrapped); setStep(0); setProgress(0); setPaused(false); setNotice('');
      }
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  function changeName(value: string) {
    searchVersion.current++; selection.current?.abort();
    setName(value); setCandidates([]); setMatchCount(0); setActive(-1);
    setError(''); setSearchError(''); setLoading(false); setSearching(Boolean(value.trim()));
  }
  async function share() {
    if (!data) return;
    const text = stories[step].share;
    setPaused(true);
    try {
      if (navigator.share) await navigator.share({ title: `Compusic Wrapped ${data.year}`, text });
      else { await navigator.clipboard.writeText(text); setNotice(step === total - 1 ? 'Recap copied.' : 'Story copied.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setNotice('Sharing isn’t available here. Try again in your browser.'); }
  }
  const cutoff = data ? new Date(`${data.cutoff}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  const story = stories[step];
  const design = story ? storyDesign(story.id) : null;
  const feature = design && (design.layout !== 'notes' || (story.id === 'received' && data?.scope === 'group'));
  return <main className={`cw-app${!data && screen === 'home' ? ' cw-home cw-home-collection' : data ? ' cw-deck' : ' cw-deck cw-picker-deck'}`} ref={app}>
    <section className={`cw-story ${data ? `story-${stories[step].id}${entering ? ' cw-entering' : ''}` : screen === 'home' ? 'cw-entry' : `cw-search-page${entering ? ' cw-entering' : ''}`}`} onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={e => { if (!data || entering || (e.target as HTMLElement).closest('button, a')) return; const dx = touch.current.x - e.changedTouches[0].clientX; const dy = touch.current.y - e.changedTouches[0].clientY; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1); }} aria-label={data ? `${data.person.name}’s Wrapped` : 'Find your Compusic Wrapped'}>
      {!data && screen === 'home' && <div className="cw-home-art" aria-hidden="true">
        <Image src="/rive/wrapped-covers-still.png" alt="" width={950} height={950} priority className="cw-home-poster" />
        {!reducedMotion && <HomeMotion paused={homeMotionPaused} departing={homeDeparting} />}
      </div>}
      {data ? <>
        <div className="cw-story-progress" aria-label={`Story ${step + 1} of ${total}`}>{Array.from({ length: total }, (_, i) => <button key={i} aria-label={`Go to story ${i + 1}`} aria-current={step === i ? 'step' : undefined} onClick={() => { setStep(i); setProgress(0); }}><span style={{ width: `${i < step ? 100 : i === step ? progress : 0}%` }} /></button>)}</div>
        <header className="cw-story-toolbar"><a href="/" className="cw-brand" aria-label="Compusic home"><Logo /><span className="cw-brand-title">Compusic</span></a><span><bdi>{data.person.name}</bdi> · {data.year}</span><div><button className="cw-icon-button" autoFocus onClick={() => setPaused(p => !p)} aria-label={paused ? 'Resume stories' : 'Pause stories'}>{paused ? <PlayArrowRounded /> : <PauseRounded />}</button><button className="cw-icon-button" onClick={close} aria-label="Close stories"><CloseRounded /></button></div></header>
        <div className={`cw-story-content liner-layout ${feature ? 'liner-feature' : 'liner-notes'} liner-${story.id}`} aria-live="polite">
          <div className="liner-heading" key={'heading-' + story.id}>
            <span className="liner-kicker">{story.kicker}</span>
            <h1>{story.title}</h1>
          </div>
          <div className="liner-art" aria-hidden="true">
            <div className="liner-print">
              <RecapMotion scene={story.id} variant={design!.variant} paused={paused} reducedMotion={reducedMotion} />
            </div>
            {story.id === 'welcome' && <Jacket year={data.year} track={data.tracks[0]} />}
            {(story.id === 'artists' || story.id === 'songs') && <LeadArtwork data={data} kind={story.id} />}
          </div>
          <div className="liner-body" key={'body-' + story.id}>{story.body}</div>
        </div>
        <footer className="cw-story-bottom">
          <div className="liner-position"><b>{String(step + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</b><span>Through {cutoff}, {data.year}</span></div>
          <div className="liner-controls">
            {step > 0 && <button className="cw-icon-button" onClick={() => void share()} aria-label={step === total - 1 ? (data.scope === 'group' ? 'Share group recap' : 'Share my recap') : 'Share this story'}><IosShareRounded /></button>}
            <button className="cw-icon-button" onClick={() => move(-1)} disabled={step === 0} aria-label="Previous story"><ArrowBackRounded /></button>
            {step === total - 1
              ? <button className="cw-icon-button liner-next" onClick={() => { setStep(0); setProgress(0); setNotice(''); }} aria-label="Play it again"><ReplayRounded /></button>
              : <button className="cw-icon-button liner-next" onClick={() => move(1)} aria-label="Next story"><ArrowForwardRounded /></button>}
          </div>
        </footer>
        {notice && <p className="liner-notice" role="status">{notice}</p>}
      </> : screen === 'home' ? <div className="cw-entry-content">
        <header className="cw-home-header">
          <div className="cw-home-brand"><Logo large /><span>Compusic</span></div>
          <span className="cw-home-edition">A year in good company</span>
          {!reducedMotion && <button className="cw-home-motion-toggle" onClick={() => setHomeMotionPaused(p => !p)} aria-label={homeMotionPaused ? 'Play background animation' : 'Pause background animation'} aria-pressed={homeMotionPaused}>{homeMotionPaused ? <PlayArrowRounded /> : <PauseRounded />}</button>}
        </header>
        <div className="cw-home-copy">
          <h1 className="cw-brand-title"><span>2026</span><br />Wrapped</h1>
          <p className="cw-home-description">The tracks. The people.<br />The year we made together.</p>
          <div className="cw-home-actions">
            <button className="cw-primary-button" disabled={loading || entering || homeDeparting} onClick={() => void enterSearch()}>Get your wrapped<ArrowForwardRounded /></button>
            <button className="cw-secondary-button" disabled={loading || entering || homeDeparting} onClick={() => void groupWrapped()}>{loading ? 'Unwrapping the group…' : "Compusic’s Wrapped"}</button>
            {error && <p className="cw-error" role="alert">{error}</p>}
          </div>
        </div>
        <footer className="cw-home-footer"><span>Your group. Your soundtrack.</span><span className="cw-home-footer-note"><GraphicEqRounded />Made of everything you shared</span></footer>
      </div> : <>
        <header className="cw-story-toolbar"><a href="/" className="cw-brand" aria-label="Compusic home" onClick={e => { e.preventDefault(); home(); }}><Logo /><span className="cw-brand-title">Compusic</span></a><span>2026 Wrapped</span><div>
          {!reducedMotion && <button className="cw-icon-button" aria-label={homeMotionPaused ? 'Play sleeve animation' : 'Pause sleeve animation'} onClick={() => setHomeMotionPaused(value => !value)}>{homeMotionPaused ? <PlayArrowRounded /> : <PauseRounded />}</button>}
          <button className="cw-icon-button" aria-label="Back to home" onClick={home}><CloseRounded /></button>
        </div></header>
        <div className="cw-picker-layout">
          <div className="cw-picker-copy">
            <h1>Your year,<br />in music.</h1>
            <p>Choose your Telegram name to see your Wrapped.</p>
            <div className="cw-search-content">
              <form className="cw-search" onSubmit={e => { e.preventDefault(); if (active >= 0 && candidates[active]) void lookup(candidates[active]); }}>
                <div className="cw-input"><SearchRounded /><input ref={input} id="telegram-name" aria-label="Name on Telegram" type="text" role="combobox" aria-autocomplete="list" aria-expanded={candidates.length > 0} aria-controls="cw-members" aria-activedescendant={active >= 0 ? `cw-member-${active}` : undefined} aria-describedby="cw-search-status" autoComplete="off" autoCapitalize="none" spellCheck={false} value={name} onChange={e => changeName(e.target.value)} onKeyDown={e => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, Math.min(candidates.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1)))); }
                  if (e.key === 'Escape') { changeName(''); }
                }} placeholder="Name on Telegram" maxLength={100} />{name && <button type="button" className="cw-icon-button" aria-label="Clear search" onClick={() => { changeName(''); input.current?.focus(); }}><CloseRounded /></button>}</div>
                <div className="cw-search-results">
                  {!name.trim() && <button className="cw-picker-group" type="button" disabled={loading} onClick={() => void groupWrapped()}>{loading ? 'Opening the group recap…' : 'Play the group recap'}<ArrowForwardRounded /></button>}
                  <p id="cw-search-status" className="cw-search-status" role="status">{loading ? 'Unwrapping your year…' : searching ? 'Finding your name…' : searchError || (candidates.length ? (matchCount > candidates.length ? `First ${candidates.length} of ${matchCount} matches. Type more to narrow.` : '') : '')}</p>
                  <ul id="cw-members" role="listbox" aria-label="Matching members" aria-busy={searching || loading}>{candidates.map((person, i) => <li key={person.id} id={`cw-member-${i}`} role="option" aria-selected={active === i} onMouseDown={e => e.preventDefault()}><button type="button" className={active === i ? 'is-active' : ''} disabled={loading} onClick={() => void lookup(person)}><span className="cw-avatar" aria-hidden="true"><GraphicEqRounded /></span><span className="cw-member-copy"><strong dir="auto">{person.name}</strong><small>{person.sharedCount ? `${count(person.sharedCount)} music ${person.sharedCount === 1 ? 'share' : 'shares'} in 2026` : 'No music shares in 2026'}</small></span><ArrowForwardRounded /></button></li>)}</ul>
                  {error && <p className="cw-error" role="alert">{error}</p>}
                </div>
              </form>
            </div>
          </div>
          <div className="cw-picker-art" aria-hidden="true">
            <div className="liner-print"><RecapMotion variant="orbit" paused={homeMotionPaused} reducedMotion={reducedMotion} /></div>
            <Jacket year={2026} track={{ artist: 'Lana Del Rey', title: 'Salvatore' }} />
          </div>
        </div>
      </>}
    </section>
  </main>;
}
