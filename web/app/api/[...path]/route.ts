import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";

type Json = Record<string, any>;

const root = path.join(process.cwd(), "data", "runtime");

const snapshots = new Map<string, Promise<Json>>();

function load(file: string): Promise<Json> {
  const read = () => readFile(path.join(root, file), "utf8").then(raw => JSON.parse(raw) as Json);
  if (process.env.NODE_ENV !== "production") return read();
  let pending = snapshots.get(file);
  if (!pending) {
    pending = read().catch(error => {
      snapshots.delete(file);
      throw error;
    });
    snapshots.set(file, pending);
  }
  return pending;
}

function numberParam(value: string | null, fallback: number) {
  if (value === null || !value.trim()) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function listResponse(data: Json, request: Request) {
  const url = new URL(request.url);
  const limit = Math.min(Math.max(numberParam(url.searchParams.get("limit"), 50), 1), 500);
  const offset = Math.max(numberParam(url.searchParams.get("offset"), 0), 0);
  const items = Array.isArray(data.items) ? data.items : [];
  return { ...data, items: items.slice(offset, offset + limit), limit, offset, has_more: offset + limit < items.length };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const segments = (await params).path;
  const [resource, id] = segments;
  const url = new URL(request.url);

  if (resource === "health") return Response.json({ status: "ok" });
  if (resource === "metadata") return Response.json(await load("metadata.json"));
  if (resource === "overview") return Response.json(await load("overview.json"));
  if (resource === "catalog-summary") return Response.json(await load("catalog-summary.json"));
  if (resource === "search") {
    const query = (url.searchParams.get("q") ?? "").toLocaleLowerCase();
    const limit = Math.min(Math.max(numberParam(url.searchParams.get("limit"), 6), 1), 100);
    const tracks = (await load("tracks.json")).items as Json[];
    const people = (await load("people.json")).items as Json[];
    const artistMap = new Map<string, Json>();
    tracks.forEach(track => String(track.artists ?? track.artist ?? "").split(",").map(name => name.trim()).filter(Boolean).forEach(artist => {
      if (!artist.toLocaleLowerCase().includes(query)) return;
      const current = artistMap.get(artist) ?? { artist, tracks: 0, posts: 0, posters: 0, reactions: 0 };
      current.tracks += 1;
      current.posts += Number(track.n_posts ?? 0);
      current.posters += Number(track.n_posters ?? 0);
      current.reactions += Number(track.reactions ?? 0);
      artistMap.set(artist, current);
    }));
    return Response.json({
      artists: [...artistMap.values()].sort((a, b) => Number(b.posts) - Number(a.posts)).slice(0, limit),
      songs: tracks.filter(track => `${track.artists ?? ""} ${track.title ?? ""}`.toLocaleLowerCase().includes(query)).slice(0, limit),
      people: people.filter(person => String(person.display_name ?? "").toLocaleLowerCase().includes(query)).slice(0, limit),
    });
  }
  if (resource === "tracks" || resource === "songs") {
    const data = await load("tracks.json");
    if (id) {
      const track = data.items.find((item: Json) => String(item.id) === id);
      return track ? Response.json({ track, activity: { posts: track.n_posts, posters: track.n_posters, reactions: track.reactions, first_posted: null, last_posted: null, monthly: [] }, artists: [{ artist: track.artists ?? track.artist, role: "main" }], people: [], reaction_breakdown: [], related: [] }) : Response.json({ detail: "Track not found" }, { status: 404 });
    }
    const q = url.searchParams.get("q")?.toLocaleLowerCase() ?? "";
    const genre = url.searchParams.getAll("genre");
    const language = url.searchParams.getAll("language");
    const match = url.searchParams.get("catalog_match") ?? "all";
    const items = data.items.filter((item: Json) =>
      (!q || `${item.artists ?? ""} ${item.title ?? ""}`.toLocaleLowerCase().includes(q)) &&
      (!genre.length || genre.includes(item.genre)) &&
      (!language.length || language.includes(item.language) || language.includes(item.language_name)) &&
      (match === "all" || item.match_status === match));
    return Response.json(listResponse({ ...data, items, total: items.length }, request));
  }
  if (resource === "artists" && id) {
    const name = decodeURIComponent(id);
    const tracks = (await load("tracks.json")).items as Json[];
    const songs = tracks.filter(track => String(track.artists ?? track.artist ?? "").split(",").some(artist => artist.trim().toLocaleLowerCase() === name.toLocaleLowerCase()));
    if (!songs.length) return Response.json({ detail: "Artist not found" }, { status: 404 });
    return Response.json({ artist: { name, tracks: songs.length, posts: songs.reduce((sum, song) => sum + Number(song.n_posts ?? 0), 0), posters: songs.reduce((sum, song) => sum + Number(song.n_posters ?? 0), 0), reactions: songs.reduce((sum, song) => sum + Number(song.reactions ?? 0), 0), first_posted: null, last_posted: null }, songs, genres: [], languages: [], years: [], monthly: [], collaborators: [] });
  }
  if (resource === "people" || resource === "profiles") {
    if (id) {
      if (!/^listener-\d{1,9}$/.test(id)) return Response.json({ detail: "Person not found" }, { status: 404 });
      try {
        return Response.json(await load(`people/${id}.json`));
      } catch {
        return Response.json({ detail: "Person not found" }, { status: 404 });
      }
    }
    return Response.json(listResponse(await load("people.json"), request));
  }
  if (resource === "time") return Response.json(await load("time.json"));
  if (resource === "events") return Response.json(listResponse(await load("events.json"), request));
  if (resource === "graph") {
    const network = url.searchParams.get("network") === "taste" ? "taste" : "reaction";
    const top = [25, 50, 100].includes(Number(url.searchParams.get("top"))) ? Number(url.searchParams.get("top")) : 50;
    return Response.json(await load(`graph-${network}-${top}.json`));
  }
  if (resource === "theory") return Response.json(await load(url.searchParams.get("all_posts") === "true" ? "theory-all.json" : "theory.json"));
  if (resource === "data-quality" || resource === "quality") return Response.json(await load("quality.json"));
  if (resource === "insights" || resource === "analytics") {
    const slug = id ?? segments[2];
    const aliases: Record<string, string> = { consensus: "consensus", "taste-evolution": "taste-evolution", lifecycle: "lifecycle", influence: "influence", collaborations: "collaborations", diversity: "diversity" };
    if (slug && Object.hasOwn(aliases, slug)) return Response.json(await load(`analytics/${aliases[slug]}.json`));
  }
  return Response.json({ detail: "Not found" }, { status: 404 });
}
