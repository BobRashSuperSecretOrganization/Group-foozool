import type { WrappedData, WrappedResponse } from "../../lib/wrapped";
import { artistSource, coverSource, matchArtwork } from "./recap-art";
import { createStories, creators } from "./stories";
import { artworkFor, storyPoster } from "./story-assets";

export function savingData() {
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

// Use the same URLs and request modes as the visible slides so they share
// the browser's image cache. Never retain a whole deck of decoded bitmaps.
export async function preloadStories(data: WrappedData, signal: AbortSignal, phase: "opening" | "remaining" | "all" = "all") {
  if (signal.aborted || savingData()) return;
  const images = new Map<string, boolean>();
  const portrait = (slot?: number) => {
    if (slot !== undefined) images.set(`/figures/faces/${slot}.webp`, false);
  };
  const art = (artist: string, title?: string, url?: string | null, fallback?: string) => {
    const source = matchArtwork(artist, title, url) ?? fallback;
    if (source) images.set(typeof source === "string" ? source : source.src, true);
  };
  const backgrounds = new Set<string>();
  const songs = [];
  for (const story of createStories(data)) {
    const lead = "leadsTo" in story;
    const id = lead ? story.leadsTo : story.id;
    backgrounds.add(storyPoster(artworkFor(id, lead)));
    if ("firstShare" in story) {
      const first = story.firstShare;
      const src = first.coverUrl ?? coverSource(first.deezerId);
      if (src) images.set(src, true);
      portrait(first.sender?.portrait);
    }
    if ("ranking" in story) {
      for (const entry of story.ranking.entries) {
        if (story.ranking.kind === "people") portrait(entry.portrait);
        else if (entry.artist) art(entry.artist, entry.name, entry.imageUrl, coverSource(entry.deezerId));
        else art(entry.name, undefined, entry.imageUrl, artistSource(entry.name));
      }
    }
    if ("genreMix" in story) {
      for (const genre of data.genres) {
        const [first, ...others] = genre.topSongs ?? [];
        if (first) art(first.artist, first.title, undefined, coverSource(first.deezerId));
        songs.push(...others);
      }
    }
    if (id === "twin") portrait(data.twin?.person.portrait);
  }
  for (const url of backgrounds) images.set(url, false);
  for (const { photo } of creators) images.set(photo, false);
  for (const song of songs) art(song.artist, song.title, undefined, coverSource(song.deezerId));
  if (data.crowd) for (const file of ["crowd", "midnight", "ensemble"]) images.set("/figures/" + file + ".webp", false);

  // Warm the opening and local art on the home page. Hold the long tail
  // (up to 48 genre covers) until the listener chooses the group story.
  const opening = new Set([...images.keys()].slice(0, 7));
  opening.add(storyPoster("welcome"));
  opening.add(storyPoster("lead-welcome"));
  const queue = [...images].filter(([url]) =>
    phase === "all" || opening.has(url) === (phase === "opening")
  ).values();
  async function worker() {
    for (const [url, catalog] of queue) {
      if (signal.aborted) return;
      const image = new Image();
      image.fetchPriority = "low";
      if (catalog) image.crossOrigin = "anonymous";
      const stop = () => image.removeAttribute("src");
      signal.addEventListener("abort", stop, { once: true });
      image.src = url;
      try { await image.decode(); } catch { /* Retry when the slide becomes visible. */ }
      finally { signal.removeEventListener("abort", stop); }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}

export async function loadGroup(signal: AbortSignal) {
  const response = await fetch("/api/wrapped?group=1", { signal });
  if (response.ok) {
    const result: WrappedResponse = await response.json();
    if (result.status === "ok") {
      void preloadStories(result.wrapped, signal, "opening");
      return result.wrapped;
    }
  }
  throw new Error("Couldn’t load the group’s Wrapped. Try again.");
}
