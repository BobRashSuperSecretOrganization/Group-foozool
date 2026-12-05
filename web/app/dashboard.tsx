"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ReferenceLine,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowBackRounded,
  ArrowOutwardRounded,
  FactCheckRounded,
  GroupsRounded,
  HomeRounded,
  HubRounded,
  InsightsRounded,
  LibraryMusicRounded,
  MoreHorizRounded,
  QueryStatsRounded,
  ScheduleRounded,
  SearchRounded,
  ScienceRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card as MuiCard,
  CardContent,
  Chip,
  Container,
  Stack,
  Typography,
} from "@mui/material";
import type { ReactNode } from "react";
import { DataTable } from "../components/data/table";
import { DataTooltip, ChartBox, Heatmap, chartColors } from "../components/data/visuals";
import { GraphExplorerPage } from "../components/graph-explorer-page";
import { ErrorState } from "../components/feedback/error-state";
import { EmptyState } from "../components/feedback/empty-state";
import { LoadingState } from "../components/feedback/loading-state";
import { CatalogSummary, Event, getApi, ListResponse, Overview, Person, PersonDetail, QualityData, SearchResponse, TheoryData, TimeData, Track } from "../lib/api";

type NavItemDefinition = readonly [string, string];

export const navGroups: { label: string; items: readonly NavItemDefinition[] }[] = [
  {
    label: "Look up",
    items: [["/", "Main"], ["/songs-artists", "Songs & artists"], ["/people", "People"]],
  },
  {
    label: "Statistics",
    items: [["/statistics", "Stats"], ["/time-events", "Time"], ["/insights", "Insights"]],
  },
  {
    label: "More",
    items: [["/graph", "Graph"], ["/theory", "Theory"], ["/data-quality", "Data quality"]],
  },
] ;

export const nav = navGroups.flatMap(group => group.items);

const navIcons: Record<string, typeof HomeRounded> = {
  "/": HomeRounded,
  "/statistics": QueryStatsRounded,
  "/songs-artists": LibraryMusicRounded,
  "/people": GroupsRounded,
  "/time-events": ScheduleRounded,
  "/graph": HubRounded,
  "/theory": ScienceRounded,
  "/data-quality": FactCheckRounded,
  "/insights": InsightsRounded,
};

const labels: Record<string, string> = {
  song_posts: "Song posts",
  unique_tracks: "Unique tracks",
  artists: "Artists",
  people: "People posting",
  reactions: "Reactions",
  months: "Months covered",
};

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function truncateTick(value: unknown, length = 16) {
  const label = String(value ?? "");
  return label.length > length ? `${label.slice(0, length - 1)}…` : label;
}

function LeftAxisTick({ x = 0, y = 0, payload, width, length }: { x?: number; y?: number; payload?: { value?: unknown }; width: number; length?: number }) {
  return <text x={x - width} y={y} dy="0.32em" textAnchor="start" fill="var(--ink-soft)" fontSize={10}>{truncateTick(payload?.value, length)}</text>;
}

function Brand() {
  return <Link href="/" className="brand-lockup"><img className="brand-logo" src="/compusic-logo-no-bg.png" alt="" /><span>Foozool</span></Link>;
}

function NavItem({ href, label, mobile = false }: { href: string; label: string; mobile?: boolean }) {
  const pathname = usePathname();
  const Icon = navIcons[href];
  return <Link href={href} className={`nav-item ${isActive(pathname, href) ? "active" : ""} ${mobile ? "mobile-nav-item" : ""}`}>
    <Icon fontSize="small" /><span>{label}</span>
  </Link>;
}

export function DashboardFrame({ children }: { children: ReactNode; title?: ReactNode; kicker?: string }) {
  return <>{children}</>;
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => { setMoreOpen(false); }, [pathname]);

  const mobilePrimary = nav.slice(0, 4);
  const secondary = nav.slice(4);
  if (pathname === "/" || pathname === "/wrapped") return <>{children}</>;
  return <Box className="app-shell">
    <aside className="desktop-sidebar">
      <Brand />
      <nav className="sidebar-nav" aria-label="Main navigation">{navGroups.map(group => <div className="nav-group" key={group.label}><span className="nav-group-label">{group.label}</span>{group.items.map(([href, label]) => <NavItem key={href} href={href} label={label} />)}</div>)}</nav>
    </aside>

    <Box component="main" className="app-main">
      <Container maxWidth="xl" className="app-content" disableGutters>
        <header className="mobile-header"><Brand /><span className="mobile-status"><span className="live-dot" />Live</span></header>
        <Box className="page-body">{children}</Box>
      </Container>
    </Box>

    <nav className="mobile-tabbar" aria-label="Main navigation">
      {mobilePrimary.map(([href, label]) => <NavItem key={href} href={href} label={label === "Songs & artists" ? "Songs" : label} mobile />)}
      <button className={`mobile-nav-item more-button ${moreOpen ? "active" : ""}`} onClick={() => setMoreOpen(value => !value)} aria-expanded={moreOpen}><MoreHorizRounded fontSize="small" /><span>More</span></button>
    </nav>
    {moreOpen && <Box className="mobile-more-menu" role="menu">{secondary.map(([href, label]) => <NavItem key={href} href={href} label={label} mobile />)}</Box>}
  </Box>;
}

export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: Boolean(path) });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) { setState({ data: null, error: null, loading: false }); return; }
    const controller = new AbortController();
    setState(value => ({ ...value, loading: true, error: null }));
    getApi<T>(path, controller.signal)
      .then(data => setState({ data, error: null, loading: false }))
      .catch(error => { if (error?.name !== "AbortError") setState({ data: null, error: error instanceof Error ? error.message : "Could not load this view", loading: false }); });
    return () => controller.abort();
  }, [path, attempt]);
  return { ...state, retry: () => setAttempt(value => value + 1) };
}

function useUrlState() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = useCallback((key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    next.delete("page");
    router.push(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
  }, [params, pathname, router]);
  return { get: (key: string, fallback = "") => params.get(key) ?? fallback, set };
}

function useDebouncedQuery(value: string, set: (key: string, value: string) => void, key: string) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const timeout = window.setTimeout(() => set(key, draft), 300);
    return () => window.clearTimeout(timeout);
  }, [draft, key, set, value]);
  return [draft, setDraft] as const;
}

export function State({ loading, error, retry }: { loading: boolean; error: string | null; retry?: () => void }) {
  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={`${error} Retry when the runtime is available.`} onRetry={retry} />;
  return null;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <MuiCard className={`surface-card ${className}`} variant="outlined"><CardContent>{children}</CardContent></MuiCard>;
}

export function CardTitle({ kicker, children, action }: { kicker: string; children: ReactNode; action?: ReactNode }) {
  return <Box className="card-title"><Typography component="h2">{children}</Typography>{action}</Box>;
}

function Metrics({ values }: { values: [string, string | number][] }) {
  return <Box className="metrics-grid">{values.map(([label, value], index) => <Box className={`metric-card metric-${index % 4}`} key={label}><Typography component="strong">{typeof value === "number" ? value.toLocaleString() : value}</Typography><Typography component="span">{label}</Typography></Box>)}</Box>;
}

function Filters({ children }: { children: ReactNode }) {
  return <Stack className="filter-row" direction={{ xs: "column", sm: "row" }}>{children}</Stack>;
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find(option => option.value === value) ?? options[0];
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return <div className={`filter-control filter-select ${open ? "is-open" : ""}`} ref={ref}>
    <span>{label}</span>
    <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)}>{selected?.label}<i aria-hidden="true" /></button>
    {open && <div className="custom-options" role="listbox" aria-label={label}>{options.map(option => <button type="button" role="option" aria-selected={option.value === value} className={option.value === value ? "selected" : ""} key={option.value} onClick={() => { onChange(option.value); setOpen(false); }}>{option.label}<span aria-hidden="true">✓</span></button>)}</div>}
  </div>;
}

function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="filter-control search-field"><span>{label}</span><input type="search" autoComplete="off" value={value} onChange={event => onChange(event.target.value)} /></label>;
}

function LookupResult({ type, title, detail, onClick }: { type: string; title: string; detail: string; onClick: () => void }) {
  return <button role="option" type="button" onClick={onClick}>
    <span className="lookup-result-type">{type}</span>
    <span className="lookup-result-copy"><strong>{title}</strong><small>{detail}</small></span>
  </button>;
}

export function LookupPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 280);
    return () => window.clearTimeout(timeout);
  }, [query]);
  const state = useApi<SearchResponse>(debouncedQuery.length >= 2 ? `/api/search?q=${encodeURIComponent(debouncedQuery)}` : null);
  const hasResults = Boolean(state.data && (state.data.artists.length || state.data.songs.length || state.data.people.length));
  const openResult = (type: "artist" | "song" | "person", value: string | number) => {
    router.push(type === "artist" ? `/artists/${encodeURIComponent(String(value))}` : type === "song" ? `/songs/${value}` : `/people/${value}`);
    setQuery("");
  };
  return <main className="lookup-page">
    <div className="lookup-content">
      <div className="lookup-brand"><img src="/compusic-logo-no-bg.png" alt="Foozool" /></div>
      <div className="lookup-intro"><h1>Search the archive</h1><p>Find a person, song, or artist.</p></div>
      <div className="lookup-search-wrap">
        <form className="lookup-search-action" aria-label="Search the archive" onSubmit={event => { event.preventDefault(); if (debouncedQuery) router.push(`/search?q=${encodeURIComponent(debouncedQuery)}`); }}>
          <SearchRounded className="lookup-search-icon" fontSize="small" />
          <input aria-label="Search anything" aria-autocomplete="list" aria-controls="lookup-results" aria-expanded={debouncedQuery.length >= 2} autoComplete="off" type="search" placeholder="Search anything" value={query} onChange={event => setQuery(event.target.value)} />
          {query && <button className="lookup-clear" type="button" aria-label="Clear search" onClick={() => setQuery("")}>×</button>}
        </form>
        {debouncedQuery.length >= 2 && <div className="lookup-results" id="lookup-results" role="listbox">
          {state.loading && <div className="lookup-result-status">Searching…</div>}
          {!state.loading && !hasResults && <div className="lookup-result-status">No matches found.</div>}
          {hasResults && <div className="lookup-result-list">
            {state.data?.people.slice(0, 5).map(item => <LookupResult key={`person-${item.id}`} type="Person" title={item.display_name} detail={`${item.n_posts} posts`} onClick={() => openResult("person", item.id)} />)}
            {state.data?.artists.slice(0, 3).map(item => <LookupResult key={`artist-${item.artist}`} type="Artist" title={item.artist} detail={`${item.tracks} tracks · ${item.posts} posts`} onClick={() => openResult("artist", item.artist)} />)}
            {state.data?.songs.slice(0, 3).map(item => <LookupResult key={`song-${item.id}`} type="Song" title={item.title} detail={`${item.artists || "Unknown artist"} · ${item.n_posts} posts`} onClick={() => openResult("song", item.id)} />)}
          </div>}
          {hasResults && <button className="lookup-view-all" type="button" onClick={() => router.push(`/search?q=${encodeURIComponent(debouncedQuery)}`)}>View all results</button>}
        </div>}
      </div>
    </div>
  </main>;
}

export function SearchResultsPage() {
  const params = useSearchParams();
  const router = useRouter();
  const query = params.get("q")?.trim() ?? "";
  const state = useApi<SearchResponse>(query.length >= 2 ? `/api/search?q=${encodeURIComponent(query)}&limit=100` : null);
  return <main className="search-results-page"><Link className="back-link" href="/"><ArrowBackRounded fontSize="small" />Back to main</Link><div className="search-results-heading"><span className="page-kicker">Archive search</span><h1>Results for “{query}”</h1></div><State {...state} />{state.data && <section className="search-results-grid">
    <Card><CardTitle kicker={`${state.data.people.length} matches`}>People</CardTitle><div className="detail-list">{state.data.people.map(item => <Link href={`/people/${item.id}`} key={item.id}><span>{item.display_name}<small>{item.n_reactions_given} reactions given</small></span><strong>{item.n_posts}</strong></Link>)}</div>{!state.data.people.length && <EmptyState title="No people found." />}</Card>
    <Card><CardTitle kicker={`${state.data.artists.length} matches`}>Artists</CardTitle><div className="detail-list">{state.data.artists.map(item => <Link href={`/artists/${encodeURIComponent(item.artist)}`} key={item.artist}><span>{item.artist}<small>{item.tracks} tracks · {item.posters} listeners</small></span><strong>{item.posts}</strong></Link>)}</div>{!state.data.artists.length && <EmptyState title="No artists found." />}</Card>
    <Card className="span-2"><CardTitle kicker={`${state.data.songs.length} matches`}>Songs</CardTitle><div className="detail-list">{state.data.songs.map(item => <Link href={`/songs/${item.id}`} key={item.id}><span>{item.title}<small>{item.artists || "Unknown artist"} · {item.genre || "Genre unknown"}</small></span><strong>{item.n_posts}</strong></Link>)}</div>{!state.data.songs.length && <EmptyState title="No songs found." />}</Card>
  </section>}</main>;
}

function Pager({ page, hasMore, onChange }: { page: number; hasMore: boolean; onChange: (page: number) => void }) {
  return <Stack className="pager" direction="row"><Button variant="outlined" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button><Typography className="pager-count">Page {page + 1}</Typography><Button variant="outlined" disabled={!hasMore} onClick={() => onChange(page + 1)}>Next</Button></Stack>;
}

export function OverviewPage() {
  const state = useApi<Overview>("/api/overview");
  const topArtists = state.data?.top_artists?.slice(0, 8).map(item => ({ name: item.artist, posts: item.posts })) ?? [];
  return <DashboardFrame kicker="The group sound" title={<>Music is a map of <em>who we are.</em></>}>
    <State {...state} />
    {state.data && <>
       <Metrics values={Object.entries(state.data.metrics).map(([key, value]) => [labels[key] ?? key, value])} />
      <section className="dashboard-grid overview-grid">
        <Card className="span-2"><CardTitle kicker="Activity">Songs posted over time</CardTitle><ChartBox height={270}><BarChart data={state.data.monthly_posts} margin={{ top: 10, right: 8, bottom: 4, left: -22 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} interval={0} angle={-35} textAnchor="end" height={52} tickFormatter={value => String(value).slice(0, 7)} /><YAxis hide /><DataTooltip /><Bar dataKey="posts" fill="var(--accent)" radius={[6, 6, 2, 2]} maxBarSize={26} /></BarChart></ChartBox><p className="chart-summary">{state.data.monthly_posts.length ? `${state.data.monthly_posts.reduce((a, b) => a.posts > b.posts ? a : b).month} had the most posts.` : "No monthly activity is available."}</p></Card>
        <Card><CardTitle kicker="Most shared">Tracks on repeat</CardTitle><div className="rank-list">{state.data.top_tracks.slice(0, 7).map((track, index) => <div className="rank" key={`${track.title}-${index}`}><span className="rank-no">{String(index + 1).padStart(2, "0")}</span><div><strong>{track.title}</strong><small>{track.artists || "Unknown artist"}</small></div><span className="rank-value">{track.n_posts}</span></div>)}</div></Card>
      </section>
      <section className="dashboard-grid">
        <Card><CardTitle kicker="Where it comes from">Most posted artists</CardTitle>{topArtists.length ? <ChartBox height={Math.max(290, topArtists.length * 30)}><BarChart layout="vertical" data={topArtists} margin={{ top: 0, right: 12, bottom: 0, left: 14 }}><XAxis type="number" hide /><YAxis type="category" dataKey="name" interval={0} width={112} tick={<LeftAxisTick width={112} length={15} />} tickLine={false} axisLine={false} /><DataTooltip /><Bar dataKey="posts" fill="var(--green)" radius={[0, 6, 6, 0]} barSize={18} /></BarChart></ChartBox> : <EmptyState title="No artist activity yet." />}</Card>
        <Card><CardTitle kicker="Most loved">Tracks with the strongest response</CardTitle><div className="rank-list">{(state.data.top_loved_tracks ?? []).slice(0, 6).map((track, index) => <div className="rank" key={`${track.title}-${index}`}><span className="rank-no">{String(index + 1).padStart(2, "0")}</span><div><strong>{track.title}</strong><small>{track.artists || "Unknown artist"}</small></div><span className="rank-value">{track.reactions}</span></div>)}</div></Card>
        <Card><CardTitle kicker="Reaction palette">What people send back</CardTitle>{state.data.reaction_emojis?.length ? <ChartBox height={250}><BarChart data={state.data.reaction_emojis.slice(0, 8)} margin={{ top: 10, right: 8, bottom: 4, left: -22 }}><XAxis dataKey="emoji" tickLine={false} axisLine={false} tick={{ fontSize: 17 }} /><YAxis hide /><DataTooltip /><Bar dataKey="count" fill="var(--rose)" radius={[6, 6, 2, 2]} maxBarSize={30} /></BarChart></ChartBox> : <EmptyState title="No reaction data yet." />}</Card>
        <Card><CardTitle kicker="Reading the archive">A quick read</CardTitle><Box className="readout-list"><div><span className="readout-dot violet" /><div><strong>{state.data.metrics.unique_tracks.toLocaleString()} unique tracks</strong><small>distinct songs across the archive</small></div></div><div><span className="readout-dot green" /><div><strong>{state.data.metrics.people.toLocaleString()} people posting</strong><small>contributors shaping the group sound</small></div></div><div><span className="readout-dot orange" /><div><strong>{state.data.metrics.reactions.toLocaleString()} reactions</strong><small>attributed responses to songs</small></div></div></Box><Link className="inline-link" href="/insights">Explore deeper signals <ArrowOutwardRounded fontSize="inherit" /></Link></Card>
      </section>
    </>}
  </DashboardFrame>;
}

export function SongsPage() {
  const url = useUrlState();
  const q = url.get("q");
  const [draftQ, setDraftQ] = useDebouncedQuery(q, url.set, "q");
  const genre = url.get("genre");
  const language = url.get("language");
  const match = url.get("match", "all");
  const sort = url.get("sort", "n_posts");
  const direction = url.get("dir", "desc");
  const page = Number(url.get("page", "0")) || 0;
  const path = `/api/tracks?limit=50&offset=${page * 50}${q ? `&q=${encodeURIComponent(q)}` : ""}${genre ? `&genre=${encodeURIComponent(genre)}` : ""}${language ? `&language=${encodeURIComponent(language)}` : ""}${match !== "all" ? `&catalog_match=${match}` : ""}`;
  const state = useApi<ListResponse<Track>>(path);
  const summaryState = useApi<CatalogSummary>("/api/catalog-summary");
  const items = useMemo(() => [...(state.data?.items ?? [])].sort((a, b) => {
    const av = a[sort as keyof Track]; const bv = b[sort as keyof Track];
    const result = typeof av === "number" && typeof bv === "number" ? av - bv : String(av ?? "").localeCompare(String(bv ?? ""), undefined, { numeric: true });
    return direction === "asc" ? result : -result;
  }), [state.data, sort, direction]);
  const toggleSort = (key: string) => { url.set("sort", key); url.set("dir", sort === key && direction === "asc" ? "desc" : "asc"); };
  return <DashboardFrame kicker="The catalogue" title={<>Songs, <em>shared.</em></>}>
     <Filters><SearchField label="Search songs or artists" value={draftQ} onChange={setDraftQ} /><Select label="Catalog match" value={match} onChange={value => url.set("match", value)} options={[{ value: "all", label: "All statuses" }, { value: "matched", label: "Matched" }, { value: "low", label: "Low confidence" }, { value: "none", label: "No match" }, { value: "pending", label: "Pending" }]} /><Select label="Genre" value={genre} onChange={value => url.set("genre", value)} options={[{ value: "", label: "All genres" }, { value: "Pop", label: "Pop" }, { value: "Rock", label: "Rock" }, { value: "Hip-Hop", label: "Hip-Hop" }, { value: "Electronic", label: "Electronic" }]} /><Select label="Language" value={language} onChange={value => url.set("language", value)} options={[{ value: "", label: "All languages" }, { value: "English", label: "English" }, { value: "Persian", label: "Persian" }, { value: "Turkish", label: "Turkish" }]} /></Filters>
    <State {...state} />
    {summaryState.data && <section className="dashboard-grid catalogue-visuals">
      <Card><CardTitle kicker="By genre">Posts by genre</CardTitle><ChartBox height={Math.max(270, summaryState.data.data.genre_posts.length * 28)}><BarChart layout="vertical" data={summaryState.data.data.genre_posts} margin={{ top: 0, right: 12, bottom: 0, left: 22 }}><XAxis type="number" hide /><YAxis type="category" dataKey="genre" interval={0} width={112} tick={<LeftAxisTick width={112} length={14} />} tickLine={false} axisLine={false} /><DataTooltip /><Bar dataKey="posts" fill="var(--accent)" radius={[0, 6, 6, 0]} barSize={15} /></BarChart></ChartBox></Card>
      <Card><CardTitle kicker="By language">Top languages</CardTitle><ChartBox height={Math.max(270, summaryState.data.data.language_posts.length * 28)}><BarChart layout="vertical" data={summaryState.data.data.language_posts} margin={{ top: 0, right: 12, bottom: 0, left: 22 }}><XAxis type="number" hide /><YAxis type="category" dataKey="language_name" interval={0} width={96} tick={<LeftAxisTick width={96} length={12} />} tickLine={false} axisLine={false} /><DataTooltip /><Bar dataKey="posts" fill="var(--green)" radius={[0, 6, 6, 0]} barSize={15} /></BarChart></ChartBox></Card>
      <Card><CardTitle kicker="Catalog age">Release years</CardTitle><ChartBox height={250}><BarChart data={summaryState.data.data.release_year} margin={{ top: 10, right: 8, bottom: 4, left: -22 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="release_year" tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} interval={Math.max(0, Math.ceil(summaryState.data.data.release_year.length / 8) - 1)} angle={-45} textAnchor="end" height={58} tickFormatter={value => String(value)} /><YAxis hide /><DataTooltip /><Bar dataKey="posts" fill="var(--orange)" radius={[5, 5, 1, 1]} maxBarSize={24} /></BarChart></ChartBox></Card>
      <Card><CardTitle kicker="Fine grain">Top sub-genres</CardTitle><ChartBox height={Math.max(250, summaryState.data.data.subgenres.length * 28)}><BarChart layout="vertical" data={summaryState.data.data.subgenres} margin={{ top: 0, right: 12, bottom: 0, left: 22 }}><XAxis type="number" hide /><YAxis type="category" dataKey="subgenre" interval={0} width={118} tick={<LeftAxisTick width={118} length={15} />} tickLine={false} axisLine={false} /><DataTooltip /><Bar dataKey="posts" fill="var(--rose)" radius={[0, 6, 6, 0]} barSize={14} /></BarChart></ChartBox></Card>
    </section>}
    {state.data && <Card><CardTitle kicker={`${state.data.total.toLocaleString()} results`} action={<Chip size="small" label={`Page ${page + 1}`} />} >The group catalogue</CardTitle>{items.length ? <DataTable headers={["Track", "Artist", "Genre", "Language", "Posts", "Posters"]}>{items.map((track, index) => <tr key={`${track.id}-${index}`}><td><strong>{track.title}</strong><small>{track.release_year || "Year unknown"}</small></td><td>{track.artist || track.artists || "Unknown artist"}</td><td>{track.genre || "—"}</td><td>{track.language_name || "—"}</td><td className="mono"><button className="table-sort-button" onClick={() => toggleSort("n_posts")}>{track.n_posts}</button></td><td className="mono">{track.n_posters}</td></tr>)}</DataTable> : <EmptyState title="No matching songs." />}{state.data.total > 50 && <Pager page={page} hasMore={Boolean(state.data.has_more ?? (page + 1) * 50 < state.data.total)} onChange={value => url.set("page", String(value))} />}</Card>}
  </DashboardFrame>;
}

export function PeoplePage() {
  const url = useUrlState();
  const q = url.get("q").toLowerCase();
  const [draftQ, setDraftQ] = useDebouncedQuery(q, url.set, "q");
  const selected = url.get("person");
  const state = useApi<ListResponse<Person>>("/api/people?limit=500");
  const detailState = useApi<PersonDetail>(selected ? `/api/people/${selected}` : null);
  const people = (state.data?.items ?? []).filter((person, index) => {
    const fallback = `Listener ${String(index + 1).padStart(3, "0")}`;
    return !q || (person.display_name || fallback).toLowerCase().includes(q);
  });
  const points = people.filter(person => person.taste_x !== null && person.taste_x !== undefined && person.taste_y !== null && person.taste_y !== undefined).map((person, index) => ({ x: person.taste_x, y: person.taste_y, name: person.display_name || `Listener ${String(index + 1).padStart(3, "0")}`, id: person.id, posts: person.n_posts, genre: person.taste_genre || "Other" }));
  const profile = people.find(person => person.id === selected);
  const profileName = profile?.display_name || (profile ? profile.id.replace("listener-", "Listener ") : "Choose a participant");
  const genreMix = detailState.data ? Object.keys({ ...detailState.data.genres_posted, ...detailState.data.genres_liked }).map(name => ({ name, posted: (detailState.data?.genres_posted[name] ?? 0) * 100, liked: (detailState.data?.genres_liked[name] ?? 0) * 100 })).sort((a, b) => Math.max(b.posted, b.liked) - Math.max(a.posted, a.liked)).slice(0, 8) : [];
  const selectPoint = (entry: { payload?: { id?: string } }) => { if (entry.payload?.id) url.set("person", entry.payload.id); };
  return <DashboardFrame kicker="The voices" title={<>Who keeps the <em>conversation</em> moving?</>}>
    <p className="notice-line">Participant names and aggregate activity are shown when provided by the dataset. Reactions may be incomplete, and the taste map uses only classified songs.</p>
      <Filters><SearchField label="Search participant name" value={draftQ} onChange={setDraftQ} /></Filters>
    <State {...state} />
    {state.data && <>
      <section className="dashboard-grid people-grid">
        <Card className="span-2"><CardTitle kicker="Taste map" action={<Chip size="small" label={`${points.length} profiled`} />}>People placed by taste similarity</CardTitle>{points.length ? <ChartBox height={390}><ScatterChart margin={{ top: 18, right: 16, bottom: 12, left: 12 }}><CartesianGrid stroke="var(--line)" /><XAxis type="number" dataKey="x" domain={["auto", "auto"]} hide /><YAxis type="number" dataKey="y" domain={["auto", "auto"]} hide /><DataTooltip /><Scatter data={points} fill="var(--accent)" onClick={selectPoint}>{points.map(point => <Cell key={point.id} fill={chartColors[Math.abs(point.genre.length) % chartColors.length]} />)}</Scatter></ScatterChart></ChartBox> : <EmptyState title="No taste profiles are available." />}<p className="chart-summary">Closer points represent more similar aggregate taste. Select a point or use the table below.</p></Card>
        <Card><CardTitle kicker={profile ? "Selected profile" : "Profile detail"}>{profileName}</CardTitle>{profile ? <><Box className="profile-hero"><strong>{profile.n_posts.toLocaleString()}</strong><span>songs posted</span></Box><div className="profile-facts"><span>{profile.n_reactions_given.toLocaleString()} reactions given</span><span>{profile.reactions_received.toLocaleString()} reactions received</span><span>{profile.reactions_per_post ?? "—"} reactions per post</span></div>{detailState.loading && <LoadingState />}{detailState.data && <Box className="profile-detail"><span className="section-kicker">Top genre mix</span>{genreMix.slice(0, 4).map(row => <div className="mix-row" key={row.name}><span>{row.name}</span><div><i style={{ width: `${Math.min(row.posted * 2.3, 100)}%` }} /><b>{row.posted.toFixed(0)}%</b></div></div>)}</Box>}</> : <EmptyState title="No participant selected." >Choose a point or a name below to inspect a profile.</EmptyState>}</Card>
      </section>
      <Card><CardTitle kicker={`${people.length} contributors`}>People in the archive</CardTitle>{people.length ? <DataTable headers={["Participant", "Posts", "Reactions given", "Received", "Per post"]}>{people.map((person, index) => <tr key={person.id}><td><Button variant="text" size="small" onClick={() => url.set("person", person.id)} sx={{ justifyContent: "flex-start", minWidth: 0, px: 0, fontWeight: 700 }}>{person.display_name || `Listener ${String(index + 1).padStart(3, "0")}`}</Button></td><td className="mono">{person.n_posts}</td><td className="mono">{person.n_reactions_given}</td><td className="mono">{person.reactions_received}</td><td className="mono">{person.reactions_per_post ?? "—"}</td></tr>)}</DataTable> : <EmptyState title="No participants match." />}</Card>
    </>}
  </DashboardFrame>;
}

export function EventsPage() {
  const url = useUrlState();
  const compare = url.get("compare", "genre");
  const state = useApi<TimeData>(`/api/time?compare=${compare}`);
  const busiest = state.data?.weekday_posts.reduce((a, b) => a.posts > b.posts ? a : b);
  const shareByMonth = useMemo(() => {
    const categories = [...new Set(state.data?.genre_share.map(row => row.category) ?? [])].slice(0, 6);
    const months = [...new Set(state.data?.genre_share.map(row => row.month) ?? [])];
    return { categories, rows: months.map(month => ({ month, ...Object.fromEntries(categories.map(category => [category, state.data?.genre_share.find(row => row.month === month && row.category === category)?.share ?? 0])) })) };
  }, [state.data]);
  return <DashboardFrame kicker="The rhythm" title={<>Time gives the group a <em>shape.</em></>}>
    <Filters><Select label="Compare by" value={compare} onChange={value => url.set("compare", value)} options={[{ value: "genre", label: "Genre share" }, { value: "language", label: "Language share" }, { value: "subgenre", label: "Subgenre share" }]} /></Filters>
    <State {...state} />
    {state.data && <>
      <p className="notice-line">{busiest ? `Most posts occur on ${busiest.weekday} (${busiest.posts.toLocaleString()}).` : "No posting pattern is available."} Times use the dataset timezone.</p>
      <section className="dashboard-grid">
        <Card className="span-2"><CardTitle kicker="Posting heatmap">When songs get posted</CardTitle><Heatmap rows={state.data.heatmap} /></Card>
        <Card><CardTitle kicker="Weekly rhythm">Posts by weekday</CardTitle><ChartBox height={280}><BarChart data={state.data.weekday_posts} margin={{ top: 10, right: 8, bottom: 4, left: -22 }}><XAxis dataKey="weekday" interval={0} tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} tickFormatter={value => String(value).slice(0, 3)} /><YAxis hide /><DataTooltip /><Bar dataKey="posts" fill="var(--orange)" radius={[6, 6, 2, 2]} maxBarSize={34} /></BarChart></ChartBox></Card>
        <Card><CardTitle kicker="Across the calendar">{compare[0].toUpperCase() + compare.slice(1)} mix by month</CardTitle><ChartBox height={280}><AreaChart data={shareByMonth.rows} margin={{ top: 10, right: 8, bottom: 4, left: -22 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} interval={0} angle={-35} textAnchor="end" height={52} tickFormatter={value => String(value).slice(0, 7)} /><YAxis hide tickFormatter={value => `${Math.round(value * 100)}%`} /><DataTooltip />{shareByMonth.categories.map((category, index) => <Area key={category} type="monotone" dataKey={category} stackId="1" stroke={chartColors[index % chartColors.length]} fill={chartColors[index % chartColors.length]} fillOpacity=".82" />)}</AreaChart></ChartBox></Card>
      </section>
      <section className="dashboard-grid">
        <Card><CardTitle kicker="Jalali calendar">Posts by Jalali month</CardTitle><ChartBox height={250}><BarChart data={state.data.jalali_month_posts} margin={{ top: 10, right: 8, bottom: 4, left: -22 }}><XAxis dataKey="jmonth_name" interval={0} angle={-35} textAnchor="end" height={52} tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} /><YAxis hide /><DataTooltip /><Bar dataKey="posts" fill="var(--green)" radius={[5, 5, 1, 1]} /></BarChart></ChartBox></Card>
        <Card><CardTitle kicker="Calendar events">Event windows</CardTitle>{state.data.events.length ? <DataTable headers={["Event", "Kind", "Start", "End"]}>{state.data.events.map((event: Event) => <tr key={`${event.name}-${event.start}`}><td><strong>{event.name}</strong></td><td>{event.kind}</td><td>{event.start}</td><td>{event.end}</td></tr>)}</DataTable> : <EmptyState title="No calendar events loaded." />}</Card>
      </section>
      {state.data.comparison?.length ? <Card><CardTitle kicker="Event comparison">Share inside event windows minus outside</CardTitle><DataTable headers={Object.keys(state.data.comparison[0])}>{state.data.comparison.map((row, index) => <tr key={index}>{Object.values(row).map((value, valueIndex) => <td className={valueIndex > 0 ? "mono" : ""} key={valueIndex}>{typeof value === "number" ? value.toFixed(3) : String(value ?? "—")}</td>)}</tr>)}</DataTable></Card> : null}
    </>}
  </DashboardFrame>;
}

export function GraphPage() { return <GraphExplorerPage />; }

export function TheoryPage() {
  const url = useUrlState();
  const allPosts = url.get("mode") === "all";
  const state = useApi<TheoryData>(`/api/theory${allPosts ? "?all_posts=true" : ""}`);
  return <DashboardFrame kicker="The reading" title={<>Do people react to songs that match their <em>taste?</em></>}>
    <Filters><Select label="Inclusion rule" value={allPosts ? "all" : "complete"} onChange={value => url.set("mode", value === "all" ? "all" : "complete")} options={[{ value: "complete", label: "Complete attribution" }, { value: "all", label: "All posts" }]} /></Filters>
    <State {...state} />
    {state.data && <><p className="notice-line">{state.data.note} Association is not causation; confidence intervals show uncertainty.</p><Metrics values={[["Posts used", state.data.n_posts], ["People", state.data.n_users], ["Person × post pairs", state.data.rows], ["Taste coefficient", state.data.observed_coef?.toFixed(2) ?? "—"]]} /><section className="dashboard-grid"><Card className="span-2"><CardTitle kicker="Model result">Predictors of a reaction</CardTitle><p className="muted">Odds ratios above 1 indicate a higher likelihood of reacting. Whiskers show the 95% confidence interval.</p><ChartBox height={Math.max(250, state.data.model.length * 52)}><ComposedChart layout="vertical" data={state.data.model} margin={{ top: 10, right: 24, bottom: 8, left: 30 }}><CartesianGrid horizontal={false} stroke="var(--line)" /><XAxis type="number" scale="log" domain={["auto", "auto"]} tick={{ fill: "var(--muted)", fontSize: 10 }} /><YAxis type="category" dataKey="predictor" interval={0} width={112} tick={<LeftAxisTick width={112} length={15} />} tickLine={false} axisLine={false} /><ReferenceLine x={1} stroke="var(--muted)" strokeDasharray="4 4" /><DataTooltip /><Bar dataKey="odds_ratio" fill="var(--accent)" radius={[0, 6, 6, 0]} barSize={18} /></ComposedChart></ChartBox><DataTable headers={["Predictor", "Odds ratio", "95% low", "95% high"]}>{state.data.model.map(row => <tr key={row.predictor}><td><strong>{row.predictor}</strong></td><td className="mono">{row.odds_ratio?.toFixed(2)}</td><td className="mono">{row.ci_low?.toFixed(2)}</td><td className="mono">{row.ci_high?.toFixed(2)}</td></tr>)}</DataTable></Card><Card><CardTitle kicker="Taste gradient">Reaction rate by match</CardTitle><ChartBox height={250}><BarChart data={state.data.by_quintile} margin={{ top: 12, right: 8, bottom: 4, left: -18 }}><XAxis dataKey="taste_quintile" tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} tickFormatter={value => String(value).split(" ")[0]} /><YAxis hide /><DataTooltip /><Bar dataKey="reaction_rate" fill="var(--green)" radius={[6, 6, 2, 2]} /></BarChart></ChartBox><p className="chart-summary">The strongest taste match has the highest observed reaction rate in the archive.</p></Card></section></>}
  </DashboardFrame>;
}

export function QualityPage() {
  const state = useApi<QualityData>("/api/data-quality");
  const coverage = state.data ? Object.entries(state.data.coverage_pct).map(([name, value]) => ({ name: name.replaceAll("_", " "), value })) : [];
  return <DashboardFrame kicker="The archive health" title={<>Good data makes <em>good questions.</em></>}>
    <State {...state} />
    {state.data && <><p className="notice-line">Coverage describes how much of the archive has a field, not whether the field is correct. Raw review records stay private.</p><Metrics values={[...Object.entries(state.data.coverage_pct).slice(0, 5).map(([key, value]) => [key.replaceAll("_", " "), `${value}%`] as [string, string]), ["Reactions attributed", `${state.data.counts?.reactions_attributed_pct ?? "—"}%`]]} /><section className="dashboard-grid"><Card className="span-2"><CardTitle kicker="Field coverage">How much of the catalogue is enriched</CardTitle><ChartBox height={300}><BarChart layout="vertical" data={coverage} margin={{ top: 8, right: 24, bottom: 8, left: 38 }}><XAxis type="number" domain={[0, 100]} tickFormatter={value => `${value}%`} tick={{ fill: "var(--muted)", fontSize: 10 }} /><YAxis type="category" dataKey="name" interval={0} width={120} tick={<LeftAxisTick width={120} length={17} />} tickLine={false} axisLine={false} /><DataTooltip /><Bar dataKey="value" fill="var(--accent)" radius={[0, 6, 6, 0]} barSize={20} /></BarChart></ChartBox></Card><Card><CardTitle kicker="Public notes">What to keep in mind</CardTitle><Box className="readout-list compact"><div><span className="readout-dot orange" /><div><strong>Reactions are partial</strong><small>Export files name at most three recent reactors per emoji.</small></div></div><div><span className="readout-dot violet" /><div><strong>Fields are derived</strong><small>Genre, language, and popularity come from catalog enrichment.</small></div></div><div><span className="readout-dot green" /><div><strong>Review queue withheld</strong><small>Raw titles, IDs, and provider records are not public.</small></div></div></Box></Card></section><Card><CardTitle kicker="Public quality summary">Coverage and attribution</CardTitle><DataTable headers={["Metric", "Coverage"]}>{coverage.map(row => <tr key={row.name}><td><strong>{row.name}</strong></td><td className="mono">{row.value}%</td></tr>)}<tr><td><strong>Reactions attributed</strong></td><td className="mono">{state.data.counts?.reactions_attributed_pct ?? "—"}%</td></tr></DataTable><EmptyState title="Review queue withheld.">Detailed review records remain private to avoid exposing source content.</EmptyState></Card></>}
  </DashboardFrame>;
}
