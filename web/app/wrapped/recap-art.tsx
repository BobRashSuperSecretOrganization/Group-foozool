import Image, { type StaticImageData } from "next/image";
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
function matchArtwork(artist: string, title?: string) {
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

export function RankArt({ artist, title }: { artist: string; title?: string }) {
  const img = matchArtwork(artist, title);
  return <span aria-hidden="true" className={'rank-art ' + (title ? 'rank-cover' : 'rank-portrait') + ' ' + printColor(artist)}>
    {img ? <Image src={img} width={48} height={48} unoptimized alt="" /> : <><i /><b className="rank-monogram">{artistInitials(artist)}</b></>}
  </span>;
}

export function LeadArtwork({ data, kind }: { data: WrappedData; kind: 'artists' | 'songs' }) {
  const artist = data.artists[0];
  const track = data.tracks[0];
  const image = kind === 'artists'
    ? artist && matchArtwork(artist.name)
    : track && matchArtwork(track.artist, track.title);
  if (!image) return null;
  return <div className={`liner-lead-art liner-lead-${kind === 'artists' ? 'portrait' : 'cover'}`}>
    <Image src={image} alt="" unoptimized />
  </div>;
}

type JacketProps = { year: number; track?: { artist: string; title: string } };

export function Jacket({ year, track }: JacketProps) {
  const featured = track && matchArtwork(track.artist, track.title);
  return <figure className="liner-jacket">
    <div className="liner-vinyl" aria-hidden="true"><i /></div>
    <div className={'liner-cover' + (featured ? '' : ` liner-custom-cover ${printColor(track?.artist ?? 'Compusic')}`)}>
      {featured ? <Image src={featured} alt="" unoptimized priority /> :
        <><Image src="/compusic-logo-no-bg.png" width={80} height={80} alt="" /><b dir="auto">{track ? artistInitials(track.artist) : year}</b><small>{track ? `Compusic · ${year}` : 'Wrapped'}</small></>}
    </div>
    {track && <figcaption><strong dir="auto">{track.title}</strong><span dir="auto">{track.artist}</span></figcaption>}
  </figure>;
}
