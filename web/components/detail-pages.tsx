"use client";

import { useParams } from "next/navigation";
import { Typography } from "@mui/material";
import { ArrowBackRounded } from "@mui/icons-material";
import Link from "next/link";
import { ArtistDetail, PersonDetail, SongDetail } from "../lib/api";
import { Card, CardTitle, State, useApi } from "../app/dashboard";

function DetailStat({ value, label }: { value: string | number; label: string }) {
  return <div className="detail-stat"><strong>{typeof value === "number" ? value.toLocaleString() : value}</strong><span>{label}</span></div>;
}

function DetailHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  return <header className="detail-header"><Link className="back-link" href="/"><ArrowBackRounded fontSize="small" />Back to search</Link><span className="page-kicker">{eyebrow}</span><Typography component="h1">{title}</Typography>{subtitle && <p>{subtitle}</p>}</header>;
}

export function ArtistDetailPage() {
  const params = useParams<{ artist: string }>();
  const name = decodeURIComponent(params.artist);
  const state = useApi<ArtistDetail>(`/api/artists/${encodeURIComponent(name)}`);
  const data = state.data;
 return <main className="detail-page"><State {...state} />{data && <><DetailHeader eyebrow="Artist" title={data.artist.name} subtitle="A view of how this artist moves through the group archive." /><div className="detail-stats">{<DetailStat value={data.artist.tracks} label="tracks" />}<DetailStat value={data.artist.posts} label="posts" /><DetailStat value={data.artist.posters} label="listeners" /><DetailStat value={data.artist.reactions} label="reactions" /></div><section className="dashboard-grid"><Card><CardTitle kicker="Most shared">Top songs</CardTitle><div className="rank-list">{data.songs.slice(0, 10).map(song => <Link className="rank" href={`/songs/${song.id}`} key={song.id}><div><strong>{song.title}</strong><small>{song.genre || "Genre unknown"} · {song.release_year || "Year unknown"}</small></div><span className="rank-value">{song.n_posts}</span></Link>)}</div></Card><Card><CardTitle kicker="The audience">Genres and languages</CardTitle><div className="detail-list">{data.genres.slice(0, 8).map(row => <div key={row.genre}><span>{row.genre}</span><strong>{row.posts}</strong></div>)}{data.languages.slice(0, 5).map(row => <div key={row.language}><span>{row.language}</span><strong>{row.posts}</strong></div>)}</div></Card><Card><CardTitle kicker="The wider catalogue">Collaborators</CardTitle><div className="detail-list">{data.collaborators.map(row => <div key={row.artist}><span>{row.artist}</span><strong>{row.tracks} tracks</strong></div>)}</div></Card><Card><CardTitle kicker="Release years">Catalog metadata</CardTitle><div className="detail-list">{data.years.slice(-10).map(row => <div key={row.release_year}><span>{row.release_year}</span><strong>{row.posts}</strong></div>)}</div></Card><Card><CardTitle kicker="Archive rhythm">Posts over time</CardTitle><div className="detail-list">{data.monthly.slice(-12).map(row => <div key={row.month}><span>{row.month}</span><strong>{row.posts}</strong></div>)}</div></Card></section></>}</main>;
}

export function SongDetailPage() {
  const params = useParams<{ id: string }>();
  const state = useApi<SongDetail>(`/api/tracks/${params.id}`);
  const data = state.data;
  return <main className="detail-page"><State {...state} />{data && <><DetailHeader eyebrow="Song" title={data.track.title} subtitle={data.track.artists || "Unknown artist"} /><div className="detail-stats"><DetailStat value={data.activity.posts} label="posts" /><DetailStat value={data.activity.posters} label="listeners" /><DetailStat value={data.activity.reactions} label="reactions" /><DetailStat value={data.track.popularity ?? "—"} label="popularity" /></div><section className="dashboard-grid"><Card><CardTitle kicker="Track details">Catalog metadata</CardTitle><div className="detail-list"><div><span>Artists</span><strong>{data.artists.map(artist => artist.artist).join(", ") || "Unknown"}</strong></div><div><span>Genre</span><strong>{data.track.genre || "—"}</strong></div><div><span>Language</span><strong>{data.track.language_name || "—"}</strong></div><div><span>Release year</span><strong>{data.track.release_year || "—"}</strong></div><div><span>Duration</span><strong>{data.track.duration_s ? `${Math.round(data.track.duration_s)} sec` : "—"}</strong></div><div><span>BPM</span><strong>{data.track.bpm ?? "—"}</strong></div></div></Card><Card><CardTitle kicker="Group activity">People who posted it</CardTitle><div className="detail-list">{data.people.map(person => <Link href={`/people/${person.id}`} key={person.id}><span>{person.display_name}</span><strong>{person.posts}</strong></Link>)}</div></Card><Card><CardTitle kicker="Reaction breakdown">Responses</CardTitle><div className="detail-list">{data.reaction_breakdown.map(row => <div key={row.emoji}><span>{row.emoji}</span><strong>{row.count}</strong></div>)}</div></Card><Card><CardTitle kicker="Related">More from the catalogue</CardTitle><div className="detail-list">{data.related.map(song => <Link href={`/songs/${song.id}`} key={song.id}><span>{song.title}<small>{song.artists || "Unknown artist"}</small></span><strong>{song.n_posts}</strong></Link>)}</div></Card></section></>}</main>;
}

export function PersonDetailPage() {
  const params = useParams<{ id: string }>();
  const state = useApi<PersonDetail>(`/api/people/${params.id}`);
  const data = state.data;
  const rows = (values: Record<string, number>) => Object.entries(values).slice(0, 8).map(([name, value]) => <div key={name}><span>{name}</span><strong>{typeof value === "number" && value < 1 ? `${(value * 100).toFixed(0)}%` : value}</strong></div>);
  return <main className="detail-page"><State {...state} />{data && <><DetailHeader eyebrow="Person" title={data.display_name} subtitle="An aggregate profile of this participant’s public archive activity." /><div className="detail-stats"><DetailStat value={data.posts} label="posts" /><DetailStat value={data.reactions} label="reactions given" /><DetailStat value={data.top_artists_posted ? Object.keys(data.top_artists_posted).length : 0} label="top artists" /><DetailStat value={data.median_popularity ?? "—"} label="median popularity" /></div><section className="dashboard-grid"><Card><CardTitle kicker="Taste profile">Genres posted</CardTitle><div className="detail-list">{rows(data.genres_posted)}</div></Card><Card><CardTitle kicker="Taste profile">Languages and decades</CardTitle><div className="detail-list">{rows(data.languages_posted)}{rows(data.decades_posted)}</div></Card><Card><CardTitle kicker="Top artists">Posted</CardTitle><div className="detail-list">{rows(data.top_artists_posted)}</div></Card><Card><CardTitle kicker="Top artists">Liked</CardTitle><div className="detail-list">{rows(data.top_artists_liked)}</div></Card><Card><CardTitle kicker="Activity patterns">Hours</CardTitle><div className="detail-list">{rows(data.hours)}</div></Card><Card><CardTitle kicker="Activity patterns">Reaction emojis</CardTitle><div className="detail-list">{rows(data.emoji)}</div></Card></section></>}</main>;
}
