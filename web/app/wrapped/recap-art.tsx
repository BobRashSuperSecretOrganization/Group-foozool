import Image, { type StaticImageData } from "next/image";
import { createContext, useContext, useState } from "react";
import radiohead from "../../../design/rive/wrapped-covers/assets/radiohead.jpg";
import mehrad from "../../../design/rive/wrapped-covers/assets/mehrad.jpg";
import highway from "../../../design/rive/wrapped-covers/assets/highway.jpg";
import lana from "../../../design/rive/wrapped-covers/assets/lana.jpg";
import neighbourhood from "../../../design/rive/wrapped-covers/assets/neighbourhood.jpg";
import mehradPortrait from "../../../design/rive/wrapped-covers/assets/mehrad-portrait.jpg";
import ebi from "../../../design/rive/wrapped-covers/assets/ebi.jpg";
import hayedeh from "../../../design/rive/wrapped-covers/assets/hayedeh.jpg";
import fadaei from "../../../design/rive/wrapped-covers/assets/fadaei.jpg";
import muse from "../../../design/rive/wrapped-covers/assets/muse.jpg";

const artistPhotos: Record<string, StaticImageData> = {
  "mehrad hidden": mehradPortrait, ebi, hayedeh, fadaei, muse
};
const covers: Record<string, StaticImageData> = {
  "radiohead/exit music (for a film)": radiohead,
  "mehrad hidden/kheyli vaghte": mehrad,
  "behzad leito/highway": highway,
  "lana del rey/salvatore": lana,
  "the neighbourhood/sweater weather": neighbourhood
};
export const coverSource = (id?: number) => id ? `/api/wrapped/cover?id=${id}` : undefined;
export const artistSource = (name: string) => `/api/wrapped/artist-image?name=${encodeURIComponent(name)}`;

export function matchArtwork(artist: string, title?: string, imageUrl?: string | null) {
  const url = imageUrl?.trim();
  if (url && (/^https?:\/\/[^/]/i.test(url) || /^\/[^/\\]/.test(url))) return url;
  const name = artist.trim().toLowerCase();
  const library = title === undefined ? artistPhotos : covers;
  const key = title === undefined ? name : `${name}/${title.trim().toLowerCase()}`;
  return Object.hasOwn(library, key) ? library[key] : undefined;
}
const printColors = ['rose', 'aqua', 'lilac', 'apricot'] as const;

function printColor(name: string) {
  let hash = 0;
  for (const letter of name.normalize().toLowerCase()) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return `print-${printColors[hash % printColors.length]}`;
}

function artistInitials(name: string) {
  return name.trim().split(/\s+/u).slice(0, 2).map(word => Array.from(word)[0]).join('');
}

export const SharedArtwork = createContext<ReadonlyMap<string, string | null> | null>(null);

export function imagePixels(img: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not read artwork");
  context.drawImage(img, 0, 0);
  return canvas.toDataURL();
}

// Snapshot only the current slide when preparing its share image. This handles sites that
// disallow HTTP caching or drop offline after the slide becomes visible.
export function captureArtwork(slide: HTMLElement | null) {
  const ready = new Map<string, string | null>();
  // Reuse the visible card’s fallback decisions as well as its loaded pixels.
  // Failed catalog requests should not start again in the export stage.
  slide?.querySelectorAll<HTMLElement>("[data-failed-artwork]").forEach(element => {
    const failed = JSON.parse(element.dataset.failedArtwork ?? "[]") as string[];
    for (const source of failed) ready.set(new URL(source, document.baseURI).href, null);
  });
  slide?.querySelectorAll<HTMLImageElement>(".rank-art img").forEach(img => {
    if (!img.complete || !img.naturalWidth || typeof ready.get(img.src) === "string") return;
    try { ready.set(img.src, imagePixels(img)); }
    catch { /* Let the export stage retry the original source. */ }
  });
  return ready;
}

function Artwork({ artist, title, imageUrl, catalogUrl, size, blurLoading }: {
  artist: string; title?: string; imageUrl?: string | null; catalogUrl?: string; size: number; blurLoading: boolean;
}) {
  const shared = useContext(SharedArtwork);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const image = [matchArtwork(artist, title, imageUrl), catalogUrl].find(candidate => {
    const source = typeof candidate === 'string' ? candidate : candidate?.src;
    return source && !failedSources.includes(source) && (!shared || shared.get(new URL(source, document.baseURI).href) !== null);
  });
  const src = typeof image === 'string' ? image : image?.src;
  const snapshot = shared && src ? shared.get(new URL(src, document.baseURI).href) : undefined;
  return <>
    {blurLoading && src ? <span className="rank-art-blur" data-loading={Boolean(src)} data-failed-artwork={failedSources.length ? JSON.stringify(failedSources) : undefined} />
      : <><i data-failed-artwork={failedSources.length ? JSON.stringify(failedSources) : undefined} /><b className="rank-monogram" dir="auto">{artistInitials(title || artist)}</b></>}
    {image && src && <Image key={src} src={snapshot ?? image} alt=""
      width={size} height={size} crossOrigin="anonymous" unoptimized loading="eager"
      onLoad={event => { event.currentTarget.dataset.loaded = ''; }}
      onError={() => setFailedSources(sources => [...sources, src])} />}
  </>;
}

export function RankArt({ artist, title, imageUrl, catalogUrl, blurLoading = false }: {
  artist: string; title?: string; imageUrl?: string | null; catalogUrl?: string; blurLoading?: boolean;
}) {
  return <span aria-hidden="true" className={'rank-art ' + (title === undefined ? 'rank-portrait' : 'rank-cover') + ' ' + printColor(artist)}>
    <Artwork artist={artist} title={title} imageUrl={imageUrl} catalogUrl={catalogUrl} size={66} blurLoading={blurLoading} />
  </span>;
}
