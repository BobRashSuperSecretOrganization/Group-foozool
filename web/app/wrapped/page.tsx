"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
const PeopleMotion = dynamic(() => import("../../components/wrapped-people-motion"), { ssr: false });

const RecapMotion = dynamic(() => import("../../components/wrapped-recap-motion"), { ssr: false });

function storyDesign(id: string) {
  if (id === 'welcome') return { layout: 'cover', variant: 'orbit' } as const;
  if (id === 'artists') return { layout: 'notes', variant: 'portrait' } as const;
  if (id === 'songs' || id === 'hit') return { layout: 'notes', variant: 'pressing' } as const;
  if (id === 'twin') return { layout: 'notes', variant: 'signal' } as const;
  if (id === 'recap') return { layout: 'notes', variant: 'archive' } as const;
  if (['shares', 'standout'].includes(id)) return { layout: 'single', variant: 'pulse' } as const;
  if (['month', 'chapters', 'genres', 'given'].includes(id)) return { layout: 'notes', variant: 'sweep' } as const;
  if (['received', 'persona'].includes(id)) return { layout: 'notes', variant: 'pulse' } as const;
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
  const story = stories[step];
  const lead = story?.leadsTo;
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const touch = useRef({ x: 0, y: 0 });
  const input = useRef<HTMLInputElement>(null);
  const app = useRef<HTMLElement>(null);
  const artwork = useRef<HTMLDivElement>(null);
  const selection = useRef<AbortController | null>(null);
  const searchVersion = useRef(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [homeDeparting, setHomeDeparting] = useState(false);
  const [artworkVersion, setArtworkVersion] = useState(0);
  const [transitionFrame, setTransitionFrame] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [fontState, setFontState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [motionState, setMotionState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [posterSettled, setPosterSettled] = useState(false);
  const [openingComplete, setOpeningComplete] = useState(false);
  const [openingExpired, setOpeningExpired] = useState(false);
  const [fallbackFont, setFallbackFont] = useState(false);
  const motionPrepared = useCallback(() => setMotionState('ready'), []);
  const motionFailed = useCallback(() => setMotionState('failed'), []);
  const focusSearchAfterEntrance = useCallback(() => {
    // Keep touch keyboards closed, and do not steal focus after another interaction.
    if (navigator.maxTouchPoints === 0 && matchMedia('(hover: hover) and (pointer: fine)').matches && document.activeElement === document.body) {
      input.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const family = getComputedStyle(document.documentElement).getPropertyValue('--font-allo');
    Promise.all([document.fonts.load(`400 24px ${family}`, 'Compusic'), document.fonts.load(`850 32px ${family}`, 'Wrapped')])
      .then(() => { if (active) setFontState('ready'); })
      .catch(() => { if (active) setFontState('failed'); });
    // Count from navigation, including hydration, so a failed asset cannot trap the user.
    const deadline = setTimeout(() => setOpeningExpired(true), Math.max(0, 12000 - performance.now()));
    return () => { active = false; clearTimeout(deadline); };
  }, []);
  useEffect(() => {
    if (openingComplete) return;
    const visualReady = reducedMotion ? posterSettled : motionState === 'ready' || (motionState === 'failed' && posterSettled);
    if (openingExpired || (fontState !== 'loading' && visualReady)) {
      setFallbackFont(fontState !== 'ready');
      setOpeningComplete(true);
    }
  }, [openingComplete, openingExpired, fontState, motionState, reducedMotion, posterSettled]);

  useEffect(() => {
    const viewport = window.visualViewport;
    let fullHeight = window.innerHeight;
    let width = window.innerWidth;
    const update = () => {
      if (width !== window.innerWidth) { width = window.innerWidth; fullHeight = window.innerHeight; }
      fullHeight = Math.max(fullHeight, window.innerHeight);
      const height = viewport?.height ?? window.innerHeight;
      app.current?.style.setProperty('--cw-viewport-height', `${height}px`);
      app.current?.toggleAttribute('data-keyboard', fullHeight - height > 140 && document.activeElement === input.current);
    };
    update(); viewport?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', update); document.addEventListener('focusout', update);
    return () => {
      viewport?.removeEventListener('resize', update); window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update); document.removeEventListener('focusout', update);
    };
  }, []);
  useEffect(() => {
    if (openingComplete && !reducedMotion) void import('../../components/wrapped-people-motion');
  }, [openingComplete, reducedMotion]);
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
    const timer = setInterval(() => {
      if (!document.hidden) setProgress(p => Math.min(p + 1, 100));
    }, lead ? 55 : 100);
    return () => clearInterval(timer);
  }, [data, entering, paused, step, reducedMotion, total, lead]);
  useEffect(() => { setNotice(''); }, [step]);
  useEffect(() => { if (progress >= 100) { setStep(s => Math.min(s + 1, total - 1)); setProgress(0); } }, [progress, total]);
  function move(direction: number) { setStep(s => Math.max(0, Math.min(total - 1, s + direction))); setProgress(0); }
  function close() { if (entering) { home(); return; } selection.current?.abort(); setEntering(false); setLoading(false); setData(null); setProgress(0); setNotice(''); if (screen === 'search') setTimeout(focusSearchAfterEntrance, 0); }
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
  async function enterFromHome(wrapped?: Wrapped, activeSelection?: AbortController) {
    if (!activeSelection) selection.current?.abort();
    const controller = activeSelection ?? new AbortController(); selection.current = controller;
    setError('');
    const reveal = () => {
      if (wrapped) { setData(wrapped); setStep(0); setProgress(0); setPaused(false); setNotice(''); }
      else setScreen('search');
    };
    const focusDestination = () => {
      if (wrapped) app.current?.querySelector<HTMLButtonElement>('[aria-label="Pause stories"]')?.focus({ preventScroll: true });
      else if (matchMedia('(prefers-reduced-motion: reduce)').matches) focusSearchAfterEntrance();
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reveal();
      setTimeout(focusDestination, 0);
      return;
    }
    const ghosts: HTMLElement[] = [];
    function snapshot(source: HTMLElement) {
      const rect = source.getBoundingClientRect();
      const ghost = source.cloneNode(true) as HTMLElement;
      // Freeze descendants too: the year has its own typography in the home layout.
      const originals = [source, ...source.querySelectorAll<HTMLElement>('*')];
      const copies = [ghost, ...ghost.querySelectorAll<HTMLElement>('*')];
      originals.forEach((element, index) => {
        const computed = getComputedStyle(element);
        for (const property of computed) copies[index].style.setProperty(property, computed.getPropertyValue(property));
        copies[index].removeAttribute('id');
        copies[index].style.animation = 'none';
        copies[index].style.transition = 'none';
      });
      ghost.setAttribute('aria-hidden', 'true'); ghost.setAttribute('inert', '');
      Object.assign(ghost.style, {
        position: 'fixed', zIndex: '50', pointerEvents: 'none', visibility: 'visible', margin: '0', left: '0', top: '0',
        width: `${rect.width}px`, height: `${rect.height}px`, transformOrigin: 'top left',
        transform: `translate(${rect.left}px, ${rect.top}px)`,
      });
      app.current!.append(ghost); ghosts.push(ghost);
      return { ghost, rect };
    }
    const brand = ['.cw-logo', '.cw-brand-title'].map(selector => snapshot(app.current!.querySelector<HTMLElement>(selector)!));
    const supporting = ['.cw-home-description', '.cw-home-actions'].map(selector => snapshot(app.current!.querySelector<HTMLElement>(selector)!));
    const rect = artwork.current!.getBoundingClientRect();
    const animations: Animation[] = [];
    const cancel = () => animations.forEach(animation => animation.cancel());
    controller.signal.addEventListener('abort', cancel, { once: true });
    try {
      // Keep the same Rive instance mounted while the destination is prepared behind it.
      flushSync(() => {
        setTransitionFrame({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
        setHomeDeparting(true); setEntering(true); reveal();
      });
      const timing = { duration: 1280, easing: 'cubic-bezier(.65, 0, .2, 1)', fill: 'forwards' as const };
      animations.push(artwork.current!.animate([
        { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, opacity: 1 },
        ...(!wrapped ? [{ offset: .48, opacity: 1 }] : []),
        { left: '0px', top: '0px', width: `${window.innerWidth}px`, height: `${window.innerHeight}px`, opacity: wrapped ? 1 : 0 },
      ], timing));
      brand.forEach(({ ghost, rect: source }, index) => {
        const target = app.current!.querySelector<HTMLElement>(`.cw-story-toolbar ${index === 0 ? '.cw-logo' : '.cw-brand-title'}`)!;
        const destination = target.getBoundingClientRect();
        const from = `translate(${source.left}px, ${source.top}px)`;
        const to = `translate(${destination.left}px, ${destination.top}px) scale(${destination.width / source.width}, ${destination.height / source.height})`;
        animations.push(ghost.animate([
          { transform: from, opacity: 1 },
          { offset: .28, transform: `translate(${source.left}px, ${Math.max(12, source.top - 20)}px) scale(.96)`, opacity: index === 0 ? 1 : .65 },
          ...(index === 1 ? [{ offset: .62, opacity: 0 }] : []),
          { transform: to, opacity: index === 0 ? 1 : 0 },
        ], timing));
        if (index === 1) {
          const { ghost: wordmark } = snapshot(target);
          animations.push(wordmark.animate([
            { transform: `translate(${destination.left}px, ${destination.top + 10}px)`, opacity: 0 },
            { offset: .65, opacity: 0 },
            { transform: `translate(${destination.left}px, ${destination.top}px)`, opacity: 1 },
          ], timing));
        }
      });
      supporting.forEach(({ ghost, rect: source }) => animations.push(ghost.animate([
        { transform: `translate(${source.left}px, ${source.top}px)`, opacity: 1 },
        { transform: `translate(${source.left}px, ${source.top - 12}px)`, opacity: 0 },
      ], { duration: 240, easing: 'ease-out', fill: 'forwards' })));
      await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
    } finally {
      controller.signal.removeEventListener('abort', cancel);
      ghosts.forEach(ghost => ghost.remove());
      if (!controller.signal.aborted) {
        flushSync(() => { setEntering(false); setTransitionFrame(null); setHomeDeparting(false); });
        focusDestination();
      }
    }
  }
  useEffect(() => {
    if (!entering || data) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') home(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [entering, data]);
  function home() {
    selection.current?.abort(); setEntering(false); setLoading(false); setData(null);
    setHomeDeparting(false);
    setTransitionFrame(null);
    setArtworkVersion(version => version + 1);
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
        if (screen === 'home') {
          await enterFromHome(result.wrapped, controller);
        } else {
          setData(result.wrapped); setStep(0); setProgress(0); setPaused(false); setNotice('');
        }
      } else if (!controller.signal.aborted) {
        throw new Error('Couldn’t load the group’s year. Try again.');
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
    const text = story?.share;
    if (!text) return;
    setPaused(true);
    try {
      if (navigator.share) await navigator.share({ title: `Compusic Wrapped ${data.year}`, text });
      else { await navigator.clipboard.writeText(text); setNotice(step === total - 1 ? 'Recap copied.' : 'Story copied.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setNotice('Sharing isn’t available here. Try again in your browser.'); }
  }
  const cutoff = data ? new Date(`${data.cutoff}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  const design = story ? storyDesign(lead ?? story.id) : null;
  const feature = design && (design.layout !== 'notes' || (story.id === 'received' && data?.scope === 'group'));
  return <main className={`cw-app${!data && screen === 'home' ? ' cw-home cw-home-collection' : data ? ' cw-deck' : ' cw-deck cw-picker-deck'}${entering ? ' cw-cinema' : ''}${openingComplete ? ' cw-opening-ready' : ' cw-opening-pending'}${fallbackFont ? ' cw-font-fallback' : ''}`} ref={app} aria-busy={!openingComplete} data-ready={openingComplete}>
    <link rel="preload" href="/rive/rive.wasm" as="fetch" type="application/wasm" crossOrigin="anonymous" media="(prefers-reduced-motion: no-preference)" />
    <link rel="preload" href="/rive/wrapped-covers.riv" as="fetch" crossOrigin="anonymous" media="(prefers-reduced-motion: no-preference)" />
    {((!data && screen === 'home') || entering) && <div ref={artwork} className="cw-home-art" aria-hidden="true" style={transitionFrame ? { position: 'fixed', ...transitionFrame, right: 'auto', transform: 'none', zIndex: 40, pointerEvents: 'none' } : undefined}>
      <Image src="/rive/wrapped-covers-still.png" alt="" width={950} height={950} priority className="cw-home-poster" onLoad={() => setPosterSettled(true)} onError={() => setPosterSettled(true)} />
      {!reducedMotion && <HomeMotion key={artworkVersion} departing={homeDeparting} start={openingComplete} onReady={motionPrepared} onError={motionFailed} />}
    </div>}
    <div className="cw-opening" aria-hidden={openingComplete}>
      <div className="cw-opening-top" aria-hidden="true" />
      <div className="cw-opening-bottom" aria-hidden="true" />
      <span className="cw-opening-status" role="status">Preparing your Wrapped</span>
    </div>
    <section inert={!openingComplete} className={`cw-story ${data ? `story-${stories[step].id}${entering ? ' cw-entering' : ''}` : screen === 'home' ? 'cw-entry' : `cw-search-page${entering ? ' cw-entering' : ''}`}`} onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={e => { if (!data || entering || (e.target as HTMLElement).closest('button, a')) return; const dx = touch.current.x - e.changedTouches[0].clientX; const dy = touch.current.y - e.changedTouches[0].clientY; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1); }} aria-label={data ? `${data.person.name}’s Wrapped` : 'Find your Compusic Wrapped'}>
      {data ? <>
        <div className="cw-story-progress" aria-label={`Story ${step + 1} of ${total}`}>{Array.from({ length: total }, (_, i) => <button key={i} aria-label={`Go to story ${i + 1}`} aria-current={step === i ? 'step' : undefined} onClick={() => { setStep(i); setProgress(0); }}><span style={{ width: `${i < step ? 100 : i === step ? progress : 0}%` }} /></button>)}</div>
        <header className="cw-story-toolbar"><a href="/" className="cw-brand" aria-label="Compusic home"><Logo /><span className="cw-brand-title">Compusic</span></a><span><bdi>{data.person.name}</bdi> · {data.year}</span><div><button className="cw-icon-button" autoFocus onClick={() => setPaused(p => !p)} aria-label={paused ? 'Resume stories' : 'Pause stories'}>{paused ? <PlayArrowRounded /> : <PauseRounded />}</button><button className="cw-icon-button" onClick={close} aria-label="Close stories"><CloseRounded /></button></div></header>
        <div className={`cw-story-content liner-layout ${lead ? 'liner-cue' : feature ? 'liner-feature' : 'liner-notes'} liner-${story.id}`} data-paused={paused || entering} aria-live="polite">
          <div className="liner-heading" key={'heading-' + story.id}>
            {story.kicker && <span className="liner-kicker">{story.kicker}</span>}
            <h1>{story.title}</h1>
          </div>
          <div className="liner-art" aria-hidden="true">
            <div className="liner-print" data-motif={design!.variant}>
              <RecapMotion scene={story.id} variant={design!.variant} cue={Boolean(lead)} paused={paused || entering} reducedMotion={reducedMotion} />
            </div>
            {story.id === 'welcome' && <Jacket year={data.year} />}
            {(story.id === 'artists' || story.id === 'songs' || story.id === 'hit') && <LeadArtwork data={data} kind={story.id} />}
          </div>
          <div className="liner-body" key={'body-' + story.id}>{story.body}</div>
        </div>
        <footer className="cw-story-bottom">
          <div className="liner-position"><b>{String(step + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</b><span>Through {cutoff}, {data.year}</span></div>
          <div className="liner-controls">
            {step > 0 && story.share && <button className="cw-icon-button" onClick={() => void share()} aria-label={step === total - 1 ? (data.scope === 'group' ? 'Share group recap' : 'Share my recap') : 'Share this story'}><IosShareRounded /></button>}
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
        </header>
        <div className="cw-home-copy">
          <h1 className="cw-brand-title"><span>2026</span><br />Wrapped</h1>
          <p className="cw-home-description">The tracks. The people.<br />The year we made together.</p>
          <div className="cw-home-actions">
            <button className="cw-primary-button" disabled={loading || entering || homeDeparting} onClick={() => void enterFromHome()}>Get your wrapped<ArrowForwardRounded /></button>
            <button className="cw-secondary-button" disabled={loading || entering || homeDeparting} onClick={() => void groupWrapped()}>{loading ? 'Unwrapping the group…' : "Compusic’s Wrapped"}</button>
            {error && <p className="cw-error" role="alert">{error}</p>}
          </div>
        </div>
      </div> : <>
        <header className="cw-story-toolbar"><a href="/" className="cw-brand" aria-label="Compusic home" onClick={e => { e.preventDefault(); home(); }}><Logo /><span className="cw-brand-title">Compusic</span></a></header>
        <div className="cw-picker-layout">
          <div className="cw-picker-copy">
            <h1><span>Get Your</span><br />Wrapped.</h1>
            <div className="cw-search-content">
              <form className="cw-search" onSubmit={e => { e.preventDefault(); if (active >= 0 && candidates[active]) void lookup(candidates[active]); }}>
                <div className="cw-input"><SearchRounded /><input ref={input} id="telegram-name" aria-label="Name on Telegram" type="text" role="combobox" aria-autocomplete="list" aria-expanded={candidates.length > 0} aria-controls="cw-members" aria-activedescendant={active >= 0 ? `cw-member-${active}` : undefined} aria-describedby="cw-search-status" autoComplete="off" autoCapitalize="none" spellCheck={false} value={name} onChange={e => changeName(e.target.value)} onKeyDown={e => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, Math.min(candidates.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1)))); }
                  if (e.key === 'Escape') { changeName(''); }
                }} placeholder="Your Name on Telegram" maxLength={100} />{name && <button type="button" className="cw-icon-button" aria-label="Clear search" onClick={() => { changeName(''); input.current?.focus(); }}><CloseRounded /></button>}</div>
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
            {reducedMotion
              ? <img className="cw-people-poster" src={process.env.NEXT_PUBLIC_WRAPPED_PEOPLE_POSTER || "/rive/wrapped-people-still.png"} alt="" />
              : <PeopleMotion arriving={entering} onEntranceComplete={focusSearchAfterEntrance} />}
          </div>
        </div>
      </>}
    </section>
  </main>;
}
