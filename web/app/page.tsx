"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
type Dashboard = { metrics: Record<string, number>; monthly_posts: { month: string; posts: number }[]; top_tracks: { display_artist: string; title: string; n_posts: number; genre: string | null }[]; top_artists: { artist: string; posts: number }[] };

const labels: Record<string, string> = { song_posts: "Song posts", unique_tracks: "Unique tracks", artists: "Artists", people: "People posting", reactions: "Reactions", months: "Months covered" };

export default function Home() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { fetch(`${API}/api/overview`).then((r) => r.ok ? r.json() : Promise.reject()).then(setData).catch(() => setError(true)); }, []);

  return <main className="shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">F</span><span>Foozool</span></div><span className="eyebrow">GROUP MUSIC INTELLIGENCE</span></header>
    <section className="hero"><div><p className="eyebrow accent">THE GROUP SOUND</p><h1>Music is a map of<br /><em>who we are.</em></h1><p className="lede">Explore the songs, people, and patterns shaping your group’s shared taste.</p></div><div className="hero-orb" aria-hidden="true" /></section>
    {error && <div className="notice">Could not connect to the API. Start FastAPI on port 8000 and refresh.</div>}
    {!data && !error && <div className="loading">Loading the group archive…</div>}
    {data && <>
      <section className="metrics">{Object.entries(data.metrics).map(([key, value]) => <div className="metric" key={key}><strong>{value.toLocaleString()}</strong><span>{labels[key] ?? key}</span></div>)}</section>
      <section className="grid">
        <article className="card chart-card"><div className="card-head"><div><p className="eyebrow">ACTIVITY</p><h2>Songs posted over time</h2></div></div><div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.monthly_posts}><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "#7e817d", fontSize: 11 }} /><YAxis hide /><Tooltip cursor={{ fill: "#f1ede5" }} /><Bar dataKey="posts" fill="#e4744b" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></article>
        <article className="card"><p className="eyebrow">MOST SHARED</p><h2>Tracks on repeat</h2><div className="rank-list">{data.top_tracks.slice(0, 6).map((track, i) => <div className="rank" key={`${track.title}-${i}`}><span className="rank-no">{String(i + 1).padStart(2, "0")}</span><div><strong>{track.title}</strong><small>{track.display_artist || "Unknown artist"}</small></div><span className="rank-value">{track.n_posts}</span></div>)}</div></article>
      </section>
    </>}
  </main>;
}
