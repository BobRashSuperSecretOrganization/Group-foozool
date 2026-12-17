import Image, { type StaticImageData } from "next/image";
import { useState } from "react";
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

function Artwork({ artist, title, imageUrl, catalogUrl, size, blurLoading }: {
  artist: string; title?: string; imageUrl?: string | null; catalogUrl?: string; size: number; blurLoading: boolean;
}) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const image = [matchArtwork(artist, title, imageUrl), catalogUrl].find(candidate => {
    const source = typeof candidate === 'string' ? candidate : candidate?.src;
    return source && !failedSources.includes(source);
  });
  const src = typeof image === 'string' ? image : image?.src;
  return <>
    {blurLoading && src ? <span className="rank-art-blur" data-loading={Boolean(src)} />
      : <><i /><b className="rank-monogram" dir="auto">{artistInitials(title || artist)}</b></>}
    {image && src && <Image key={src} src={image} alt=""
      width={size} height={size} unoptimized loading="eager"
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
