"use client";

import { useEffect, useRef, useState } from "react";
import "./wrapped.css";

import type { WrappedData as Wrapped, WrappedPerson as Person } from "../../lib/wrapped";
const count = (n: number) => n.toLocaleString();
const monthName = (value: string) => new Date(`${value}-01T12:00:00Z`).toLocaleDateString("en", { month: "long", timeZone: "UTC" });

function Mark() { return <span className="cw-mark" aria-hidden="true"><i /><i /><i /><i /></span>; }
function Artwork() { return <div className="cw-art" aria-hidden="true"><div className="cw-orbit orbit-one"/><div className="cw-orbit orbit-two"/><div className="cw-record"><div className="cw-label"><Mark /><span>on repeat</span></div></div><span className="cw-sticker">Made by you.<br/>Shared with us.</span><span className="cw-spark">✳</span><span className="cw-art-year">’26</span></div>; }

export default function WrappedPage() {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [candidates, setCandidates] = useState<Person[]>([]);
  const [data, setData] = useState<Wrapped | null>(null);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const touch = useRef(0);
  const total = 6;
  useEffect(() => {
    if (!data || paused || step === total - 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setProgress(p => Math.min(p + 1, 100)), 90);
    return () => clearInterval(timer);
  }, [data, paused, step]);
  useEffect(() => { if (progress >= 100) { setStep(s => Math.min(s + 1, total - 1)); setProgress(0); } }, [progress]);
  function move(direction: number) { setStep(s => Math.max(0, Math.min(total - 1, s + direction))); setProgress(0); }
  useEffect(() => {
    if (!data) return;
    function key(e: KeyboardEvent) { if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); if (e.code === "Space" && (e.target as HTMLElement).tagName === 'BUTTON') return; if (e.code === "Space") { e.preventDefault(); setPaused(p => !p); } if (e.key === 'Escape') setData(null); }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [data]);
  async function lookup(id?: string) {
    setLoading(true); setError(""); setCandidates([]);
    try {
      const response = await fetch(`/api/wrapped?${id ? `id=${encodeURIComponent(id)}` : `q=${encodeURIComponent(name.trim())}`}`);
      if (!response.ok) throw new Error('Couldn’t load your year. Please try again.');
      const result = await response.json();
      if (result.status === 'ok') { setData(result.wrapped); setStep(0); setProgress(0); setPaused(false); }
      else if (result.status === 'choose') setCandidates(result.candidates);
      else setError(result.message || 'No 2026 shares found. Try your Telegram display name.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); } finally { setLoading(false); }
  }
  async function share() {
    if (!data) return;
    const text = `${data.person.name}’s Compusic Wrapped 2026: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks${data.artists[0] ? `, and ${data.artists[0].name} on repeat` : ''}.`;
    try { if (navigator.share) await navigator.share({ title: 'Compusic Wrapped 2026', text }); else { await navigator.clipboard.writeText(text); setNotice('Your recap is copied. Share it with the group.'); } } catch (e) { if ((e as Error).name !== 'AbortError') setNotice('Sharing isn’t available here. Try again in your browser.'); }
  }
  return <main className={`cw-app${data ? " cw-playing" : ""}`}>
    <div className="cw-frame">
      <header className="cw-header"><a href="/" className="cw-brand" aria-label="Compusic home"><Mark />compusic<span>wrapped</span></a><span className="cw-edition">2026 edition <span className="cw-dot" /></span></header>
      {!data ? <>
        <div className="cw-landing">
          <section className="cw-intro"><div className="cw-pill"><span className="cw-dot"/> Your group. Your soundtrack.</div><h1>A year of<br/>“you need to<br/><span>hear this.”</span></h1><p>The songs you sent. The artists you loved.<br/>Your little corner of Compusic, wrapped.</p><Artwork /></section>
          <section className="cw-entry"><div className="cw-entry-top"><span className="cw-mini-year">20<br/>26</span><span className="cw-flower" aria-hidden="true">✳</span></div><div className="cw-entry-body"><span className="cw-small">Your 2026, so far</span><h2>Good music.<br/>Great company.<br/>All you.</h2><p>Let’s find the person behind the playlist.</p><form onSubmit={e => { e.preventDefault(); if (name.trim()) void lookup(); }}><label htmlFor="telegram-name">Your Telegram name or username</label><div className="cw-input"><span aria-hidden="true">@</span><input id="telegram-name" autoComplete="off" autoCapitalize="none" spellCheck={false} value={name} onChange={e => { setName(e.target.value); setError(''); setCandidates([]); }} placeholder="Find yourself in the group" required maxLength={100} /></div><span className="cw-help">Display names work best. Usernames may not be available.</span><button className="cw-primary" disabled={loading || !name.trim()}>{loading ? 'Finding your soundtrack…' : 'Unwrap my year'}<span aria-hidden="true">↗</span></button></form>{error && <p className="cw-error" role="alert">{error}</p>}{candidates.length > 0 && <div className="cw-matches" aria-label="Choose your profile"><p>A few familiar names. Which one is you?</p>{candidates.map(p => <button key={p.id} onClick={() => void lookup(p.id)} disabled={loading}>{p.name}<span>↗</span></button>)}</div>}<div className="cw-private"><span aria-hidden="true">♧</span> Just your public group activity. Always your story.</div></div><div className="cw-card-bottom"><span>Built from the music you shared</span><Mark /></div></section>
        </div><footer className="cw-footer"><span>A little nostalgic. A lot of you.</span><a href="/search">Explore the group <span aria-hidden="true">↗</span></a></footer>
      </> : <section className={`cw-story story-${step}`} onTouchStart={e => { touch.current = e.touches[0].clientX; }} onTouchEnd={e => { const distance = touch.current - e.changedTouches[0].clientX; if (Math.abs(distance) > 45) move(distance > 0 ? 1 : -1); }}>
        <div className="cw-story-progress" aria-label={`Story ${step + 1} of ${total}`}>{Array.from({length: total}, (_, i) => <button key={i} aria-label={`Go to story ${i + 1}`} aria-current={step === i ? 'step' : undefined} onClick={() => { setStep(i); setProgress(0); }}><span style={{width: `${i < step ? 100 : i === step ? progress : 0}%`}} /></button>)}</div>
        <div className="cw-story-toolbar"><span>{data.person.name}’s 2026</span><div><button onClick={() => setPaused(p => !p)} aria-label={paused ? 'Resume stories' : 'Pause stories'}>{paused ? '▶' : 'Ⅱ'}</button><button onClick={() => setData(null)} aria-label="Close stories">×</button></div></div>
        <div className="cw-story-content" key={step} aria-live="polite">
          {step === 0 && <><span className="cw-small">Hey, {data.person.name}.</span><h2>You brought<br/>the music.<br/>We kept<br/>the memories.</h2><Artwork /><p>Let’s rewind your 2026.</p></>}
          {step === 1 && <><span className="cw-small">You kept the group playing.</span><h2 className="cw-big-number">{count(data.sharedCount)}</h2><h3>little “listen to this” moments.</h3><p>{count(data.uniqueTracks)} different tracks shared.<br/>Every one, a piece of your taste.</p><div className="cw-wave" aria-hidden="true">{Array.from({length: 23},(_,i)=><i key={i} style={{height: `${25 + (i * 37 % 100)}px`}} />)}</div></>}
          {step === 2 && <><span className="cw-small">Some artists just get you.</span><h2>Your heavy<br/>rotation.</h2>{data.artists.length ? <ol className="cw-ranking">{data.artists.slice(0,5).map(a=><li key={a.name}><span>{a.name}</span><small>{count(a.count)} shares</small></li>)}</ol> : <p>Artist details weren’t available for your shares.</p>}<span className="cw-flower" aria-hidden="true">✳</span></>}
          {step === 3 && <><span className="cw-small">Ranked by shares, then reactions.</span><h2>Your top<br/>group picks.</h2><ol className="cw-ranking">{data.tracks.slice(0,5).map((t,i)=><li key={i}><span>{t.title}<small>{t.artist || 'Unknown artist'}</small></span><small>{count(t.count)}×</small></li>)}</ol></>}
          {step === 4 && <><span className="cw-small">Your year had a rhythm.</span><h2>{data.months.some(m=>m.count) ? monthName([...data.months].sort((a,b)=>b.count-a.count)[0].month) : '2026'}<br/>was your moment.</h2><div className="cw-months">{data.months.map(m=><div key={m.month}><i style={{height:`${Math.max(3,m.count / Math.max(...data.months.map(x=>x.count),1)*145)}px`}} title={`${monthName(m.month)}: ${m.count} shares`} /><span>{monthName(m.month).slice(0,1)}</span></div>)}</div><p>{count(data.reactions)} reactions received on your 2026 shares.<br/>Music sounds better together.</p></>}
          {step === 5 && <><span className="cw-small">Compusic Wrapped 2026</span><h2>A good year<br/>to have<br/>your taste.</h2><div className="cw-recap"><strong>{data.person.name}</strong><div><span><b>{count(data.sharedCount)}</b>music shares</span><span><b>{count(data.uniqueTracks)}</b>different tracks</span></div>{data.artists[0] && <p>Top artist <strong>{data.artists[0].name}</strong></p>}</div><button className="cw-primary" onClick={() => void share()}>Share my recap <span>↗</span></button><button className="cw-text-button" onClick={() => {setStep(0);setProgress(0);setNotice('');}}>Play it again</button>{notice && <p role="status">{notice}</p>}</>}
        </div>
        <div className="cw-story-bottom"><button onClick={() => move(-1)} disabled={step === 0} aria-label="Previous story">←</button><span>2026 so far · through {new Date(data.cutoff).toLocaleDateString('en', {month:'short',day:'numeric',timeZone:'UTC'})}</span><button onClick={() => move(1)} disabled={step === total - 1} aria-label="Next story">→</button></div>
      </section>}
    </div>
  </main>;
}
