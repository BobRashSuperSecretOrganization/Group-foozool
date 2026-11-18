import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";

type Json = Record<string, any>;

const root = path.join(process.cwd(), "data", "runtime");

async function load(file: string): Promise<Json> {
  return JSON.parse(await readFile(path.join(root, file), "utf8")) as Json;
}

function numberParam(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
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
  if (resource === "tracks" || resource === "songs") {
    const data = await load("tracks.json");
    const q = url.searchParams.get("q")?.toLocaleLowerCase() ?? "";
    const genre = url.searchParams.getAll("genre");
    const language = url.searchParams.getAll("language");
    const match = url.searchParams.get("catalog_match") ?? "all";
    data.items = data.items.filter((item: Json) =>
      (!q || `${item.artists ?? ""} ${item.title ?? ""}`.toLocaleLowerCase().includes(q)) &&
      (!genre.length || genre.includes(item.genre)) &&
      (!language.length || language.includes(item.language) || language.includes(item.language_name)) &&
      (match === "all" || item.match_status === match));
    data.total = data.items.length;
    return Response.json(listResponse(data, request));
  }
  if (resource === "people" || resource === "profiles") {
    if (id) {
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
    if (slug && aliases[slug]) return Response.json(await load(`analytics/${aliases[slug]}.json`));
  }
  return Response.json({ detail: "Not found" }, { status: 404 });
}
