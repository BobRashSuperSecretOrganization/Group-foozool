import Image, { type StaticImageData } from "next/image";
import { useState } from "react";
import type { WrappedData } from "../../lib/wrapped";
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
function matchArtwork(artist: string, title?: string, imageUrl?: string | null) {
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

function Artwork({ artist, title, imageUrl, size }: { artist: string; title?: string; imageUrl?: string | null; size: number }) {
  const image = matchArtwork(artist, title, imageUrl);
  const src = typeof image === 'string' ? image : image?.src;
  const [failedSrc, setFailedSrc] = useState<string>();
  return <>
    <i /><b className="rank-monogram" dir="auto">{artistInitials(title || artist)}</b>
    {image && src !== failedSrc && <Image key={src} src={image} alt=""
      width={size} height={size} unoptimized
      onLoad={event => { event.currentTarget.dataset.loaded = ''; }}
      onError={() => setFailedSrc(src)} />}
  </>;
}

export function RankArt({ artist, title, imageUrl }: { artist: string; title?: string; imageUrl?: string | null }) {
  return <span aria-hidden="true" className={'rank-art ' + (title === undefined ? 'rank-portrait' : 'rank-cover') + ' ' + printColor(artist)}>
    <Artwork artist={artist} title={title} imageUrl={imageUrl} size={66} />
  </span>;
}

export function LeadArtwork({ data, kind }: { data: WrappedData; kind: 'artists' | 'songs' | 'hit' }) {
  const artist = kind === 'artists' ? data.artists[0] : undefined;
  const track = kind === 'hit' ? data.biggestHit : kind === 'songs' ? data.tracks[0] : undefined;
  if (artist) return <div className={`liner-lead-art liner-lead-portrait ${printColor(artist.name)}`}>
    <Artwork artist={artist.name} imageUrl={artist.imageUrl} size={240} />
  </div>;
  if (!track) return null;
  return <div className={`liner-lead-art liner-lead-cover ${printColor(track.artist)}`}>
    <Artwork artist={track.artist} title={track.title} imageUrl={track.coverUrl} size={240} />
  </div>;
}

export function Jacket({ year }: { year: number }) {
  return <figure className="liner-jacket">
    <div className="liner-vinyl" aria-hidden="true"><i /></div>
    <div className="liner-cover liner-custom-cover print-rose">
      <Image src="/compusic-logo-no-bg.png" width={80} height={80} alt="" />
      <b>{year}</b>
      <small>Wrapped</small>
    </div>
  </figure>;
}
