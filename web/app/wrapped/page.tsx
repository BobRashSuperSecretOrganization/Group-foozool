"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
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
import "./wrapped.css";

const count = (n: number) => n.toLocaleString();
const monthName = (value: string) => new Date(`${value}-01T12:00:00Z`).toLocaleDateString("en", { month: "long", timeZone: "UTC" });
const total = 6;
function Logo({ large = false }: { large?: boolean }) {
  return <Image className={`cw-logo${large ? " cw-logo-large" : ""}`} src="/compusic-logo-no-bg.png" alt="Compusic" width={large ? 160 : 56} height={large ? 160 : 56} priority />;
}
function Ribbons() { return <div className="cw-ribbons" aria-hidden="true"><div /><div /></div>; }

export default function WrappedPage() {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [candidates, setCandidates] = useState<Person[]>([]);
  const [matchCount, setMatchCount] = useState(0);
  const [active, setActive] = useState(-1);
  const [data, setData] = useState<Wrapped | null>(null);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const touch = useRef({ x: 0, y: 0 });
  const input = useRef<HTMLInputElement>(null);
  const selection = useRef<AbortController | null>(null);
  const searchVersion = useRef(0);
  const [reducedMotion, setReducedMotion] = useState(false);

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
    if (!name.trim() || data) return;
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
  }, [name, data]);
  useEffect(() => {
    if (!data || paused || step === total - 1 || reducedMotion) return;
    const timer = setInterval(() => setProgress(p => Math.min(p + 1, 100)), 100);
    return () => clearInterval(timer);
  }, [data, paused, step, reducedMotion]);
  useEffect(() => { setNotice(''); }, [step]);
  useEffect(() => { if (progress >= 100) { setStep(s => Math.min(s + 1, total - 1)); setProgress(0); } }, [progress]);
  function move(direction: number) { setStep(s => Math.max(0, Math.min(total - 1, s + direction))); setProgress(0); }
  function close() { setData(null); setProgress(0); setNotice(''); setTimeout(() => input.current?.focus(), 0); }
  useEffect(() => {
    if (!data) return;
    function key(e: KeyboardEvent) {
      if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
      if (e.code === "Space" && !(e.target as HTMLElement).closest('button, a, input')) { e.preventDefault(); setPaused(p => !p); }
      if (e.key === 'Escape') close();
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [data]);
  async function lookup(person: Person) {
    selection.current?.abort();
    const controller = new AbortController(); selection.current = controller;
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/wrapped?id=${encodeURIComponent(person.id)}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Couldn’t load your year. Select your name to try again.');
      const result: WrappedResponse = await response.json();
      if (controller.signal.aborted) return;
      if (result.status === 'ok') { setData(result.wrapped); setStep(0); setProgress(0); setPaused(false); setNotice(''); }
      else if ('message' in result) setError(result.message);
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
    const recap = `${data.person.name}’s Compusic Wrapped 2026: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks${data.artists[0] ? `, and ${data.artists[0].name} on repeat` : ''}.`;
    const text = [
      recap,
      `${data.person.name} shared ${count(data.sharedCount)} songs and ${count(data.uniqueTracks)} different tracks in Compusic in 2026.`,
      `${data.person.name}’s most shared artists in Compusic in 2026: ${data.artists.map(a => a.name).join(', ')}.`,
      `${data.person.name}’s top group picks in 2026: ${data.tracks.map(t => `${t.title} by ${t.artist}`).join(', ')}.`,
      `${data.person.name} received ${count(data.reactions)} reactions on their 2026 music shares in Compusic.`,
      recap,
    ][step];
    setPaused(true);
    try {
      if (navigator.share) await navigator.share({ title: 'Compusic Wrapped 2026', text });
      else { await navigator.clipboard.writeText(text); setNotice(step === total - 1 ? 'Recap copied.' : 'Story copied.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setNotice('Sharing isn’t available here. Try again in your browser.'); }
  }
  const cutoff = data ? new Date(`${data.cutoff}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  return <main className="cw-app">
    <section className={`cw-story ${data ? `story-${step}` : 'cw-entry'}`} onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={e => { if (!data || (e.target as HTMLElement).closest('button, a')) return; const dx = touch.current.x - e.changedTouches[0].clientX; const dy = touch.current.y - e.changedTouches[0].clientY; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1); }} aria-label={data ? `${data.person.name}’s Wrapped` : 'Find your Compusic Wrapped'}>
      <Ribbons />
      {data ? <>
        <div className="cw-story-progress" aria-label={`Story ${step + 1} of ${total}`}>{Array.from({ length: total }, (_, i) => <button key={i} aria-label={`Go to story ${i + 1}`} aria-current={step === i ? 'step' : undefined} onClick={() => { setStep(i); setProgress(0); }}><span style={{ width: `${i < step ? 100 : i === step ? progress : 0}%` }} /></button>)}</div>
        <header className="cw-story-toolbar"><a href="/" aria-label="Compusic home"><Logo /></a><span><bdi>{data.person.name}</bdi>’s 2026</span><div><button className="cw-icon-button" autoFocus onClick={() => setPaused(p => !p)} aria-label={paused ? 'Resume stories' : 'Pause stories'}>{paused ? <PlayArrowRounded /> : <PauseRounded />}</button><button className="cw-icon-button" onClick={close} aria-label="Close stories"><CloseRounded /></button></div></header>
        <div className="cw-story-content" key={step} aria-live="polite">
          {step === 0 && <><Logo large /><span className="cw-small">Hey, <bdi>{data.person.name}</bdi>.</span><h1>You brought<br />the music.<br />We kept the<br />memories.</h1><p>Let’s rewind your 2026.</p></>}
          {step === 1 && <><span className="cw-small">You kept the group playing.</span><h1 className="cw-big-number">{count(data.sharedCount)}</h1><h2>songs shared.</h2><p>{count(data.uniqueTracks)} different tracks.</p><div className="cw-wave" aria-hidden="true">{Array.from({ length: 23 }, (_, i) => <i key={i} style={{ height: `${20 + (i * 37 % 80)}%` }} />)}</div></>}
          {step === 2 && <><span className="cw-small">Some artists just get you.</span><h1>Your heavy<br />rotation.</h1>{data.artists.length ? <ol className="cw-ranking">{data.artists.slice(0, 5).map(a => <li key={a.name}><span dir="auto">{a.name}</span><small>{count(a.count)} {a.count === 1 ? 'share' : 'shares'}</small></li>)}</ol> : <p>Artist details weren’t available for your shares.</p>}</>}
          {step === 3 && <><span className="cw-small">Ranked by shares, then reactions.</span><h1>Your top<br />group picks.</h1>{data.tracks.length ? <ol className="cw-ranking cw-tracks">{data.tracks.slice(0, 5).map((t, i) => <li key={i}><span dir="auto" title={t.title}>{t.title}<small dir="auto">{t.artist || 'Unknown artist'}</small></span><small>{count(t.count)}×</small></li>)}</ol> : <p>Track details weren’t available for your shares.</p>}</>}
          {step === 4 && <><span className="cw-small">Your year had a rhythm.</span><h1>{data.months.some(m => m.count) ? monthName([...data.months].sort((a, b) => b.count - a.count)[0].month) : '2026'}<br />was your moment.</h1><div className="cw-months" role="img" aria-label={data.months.map(m => `${monthName(m.month)}: ${m.count} shares`).join(', ')}>{data.months.map(m => <div key={m.month}><i style={{ height: `${Math.max(2, m.count / Math.max(...data.months.map(x => x.count), 1) * 100)}%` }} /><span>{monthName(m.month).slice(0, 1)}</span></div>)}</div><p><strong>{count(data.reactions)} reactions</strong> on your shares.</p></>}
          {step === 5 && <><span className="cw-small">Compusic Wrapped 2026</span><h1>Your year,<br />in music.</h1><div className="cw-recap"><div className="cw-recap-name"><Logo /><strong dir="auto">{data.person.name}</strong></div><div className="cw-recap-stats"><span><b>{count(data.sharedCount)}</b>music shares</span><span><b>{count(data.uniqueTracks)}</b>different tracks</span></div>{data.artists[0] && <p>Top artist <strong dir="auto">{data.artists[0].name}</strong></p>}</div></>}
        </div>
        <footer className="cw-story-bottom"><button className="cw-icon-button" onClick={() => move(-1)} disabled={step === 0} aria-label="Previous story"><ArrowBackRounded /></button><span>2026 so far · through {cutoff}</span><button className="cw-icon-button" onClick={() => move(1)} disabled={step === total - 1} aria-label="Next story"><ArrowForwardRounded /></button></footer>
      </> : <>
        <header className="cw-story-toolbar"><a href="/" className="cw-brand"><Logo /><span>compusic</span></a><span>Wrapped 2026</span></header>
        <div className="cw-entry-content">
          <Logo large />
          <h1>Your 2026,<br />wrapped.</h1>
          <form className="cw-search" onSubmit={e => { e.preventDefault(); if (active >= 0 && candidates[active]) void lookup(candidates[active]); }}>
            <label htmlFor="telegram-name">Find yourself</label>
            <div className="cw-input"><SearchRounded /><input ref={input} id="telegram-name" type="text" role="combobox" aria-autocomplete="list" aria-expanded={candidates.length > 0} aria-controls="cw-members" aria-activedescendant={active >= 0 ? `cw-member-${active}` : undefined} aria-describedby="cw-search-help cw-search-status" autoComplete="off" autoCapitalize="none" spellCheck={false} value={name} onChange={e => changeName(e.target.value)} onKeyDown={e => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, Math.min(candidates.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1)))); }
              if (e.key === 'Escape') { changeName(''); }
            }} placeholder="Telegram display name" maxLength={100} />{name && <button type="button" className="cw-icon-button" aria-label="Clear search" onClick={() => { changeName(''); input.current?.focus(); }}><CloseRounded /></button>}</div>
            <span id="cw-search-help" className="cw-help">Use your name as it appears in the group.</span>
            <div className="cw-search-results">
              <p id="cw-search-status" className="cw-search-status" role="status">{loading ? 'Unwrapping your year…' : searching ? 'Finding your name…' : searchError || (candidates.length ? (matchCount > candidates.length ? `First ${candidates.length} of ${matchCount} matches. Type more to narrow.` : 'Select your name.') : '')}</p>
              <ul id="cw-members" role="listbox" aria-label="Matching members" aria-busy={searching || loading}>{candidates.map((person, i) => <li key={person.id} id={`cw-member-${i}`} role="option" aria-selected={active === i} onMouseDown={e => e.preventDefault()}><button type="button" className={active === i ? 'is-active' : ''} disabled={loading} onClick={() => void lookup(person)}><span className="cw-avatar" aria-hidden="true"><GraphicEqRounded /></span><span className="cw-member-copy"><strong dir="auto">{person.name}</strong><small>{person.sharedCount ? `${count(person.sharedCount)} music ${person.sharedCount === 1 ? 'share' : 'shares'} in 2026` : 'No music shares in 2026'}</small></span><ArrowForwardRounded /></button></li>)}</ul>
              {error && <p className="cw-error" role="alert">{error}</p>}
            </div>
          </form>
        </div>
      </>}
    </section>
    <div className="cw-story-actions">
      {data && step > 0 && <button className="cw-share-button" onClick={() => void share()}><span><IosShareRounded /></span>{step === total - 1 ? 'Share my recap' : 'Share this story'}</button>}
      {data && step === total - 1 && <button className="cw-text-button" onClick={() => { setStep(0); setProgress(0); setNotice(''); }}><ReplayRounded />Play it again</button>}
      {notice && <p className="cw-notice" role="status">{notice}</p>}
    </div>
  </main>;
}
