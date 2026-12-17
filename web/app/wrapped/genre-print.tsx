import { useId } from "react";

// Paper, spot ink, and a repeating print for each genre.
export const prints: Record<string, [string, string, keyof typeof patterns]> = {
  "Hip Hop": ["#ffda53", "#ea8824", "dots"],
  Rock: ["#ff6449", "#a4202c", "slashes"],
  Pop: ["#ff99cf", "#de4296", "sparkles"],
  Metal: ["#bac2df", "#39384d", "teeth"],
  "Persian Pop": ["#52e0be", "#11776e", "tile"],
  "Indie / Alternative": ["#bd95ff", "#7143c0", "flowers"],
  Electronic: ["#5295ff", "#182885", "pixels"],
  "R&B / Soul": ["#ff994a", "#b44134", "waves"],
  Soundtrack: ["#f1e4c4", "#293039", "film"],
  "Folk / Singer-Songwriter": ["#b2dc68", "#51854d", "leaves"],
  Classical: ["#ead6ff", "#372847", "keys"],
  Jazz: ["#ffa763", "#a34b29", "swing"],
  Latin: ["#ff627a", "#a5295c", "sun"],
  World: ["#7eeff5", "#1461af", "grid"],
  Blues: ["#8397ff", "#2b308d", "strings"],
  "Persian Traditional": ["#ffad96", "#984875", "petals"],
};

export const sparkle = "M0 -16Q1 -1 13 0Q1 1 0 16Q-1 1 -13 0Q-1 -1 0 -16";
export const patterns = {
  dots: [9, 9, <circle key="dot" cx="4.5" cy="4.5" r="2.35" />],
  slashes: [36, 36, <path key="slash" d="M0 26 26 0H36L0 36ZM0 8 8 0H11L0 11ZM0 17 17 0H20L0 20ZM8 36 36 8V11L11 36ZM17 36 36 17V20L20 36Z" />],
  sparkles: [48, 48, <g key="stars"><path d={sparkle} transform="translate(18 18)" /><circle cx="40" cy="40" r="4" /></g>],
  teeth: [26, 42, <path key="teeth" d="M0 0 13 33 26 0V10L13 42 0 10Z M7 0H19L13 17Z" />],
  tile: [42, 42, <path key="tile" fillRule="evenodd" d="M21 0 27 7H35V15L42 21 35 27V35H27L21 42 15 35H7V27L0 21 7 15V7H15Z M21 9 33 21 21 33 9 21Z M21 16 26 21 21 26 16 21Z" />],
  flowers: [44, 44, <g key="daisy" transform="translate(22 22)">{Array.from({ length: 8 }, (_, i) => <ellipse key={i} cy="-12" rx="4.5" ry="9" transform={`rotate(${i * 45})`} />)}</g>],
  pixels: [28, 28, <path key="checks" d="M0 0H14V14H0ZM14 14H28V28H14Z" />],
  waves: [56, 16, <path key="soul" d="M0 4Q14 -4 28 4T56 4V12Q42 20 28 12T0 12Z" />],
  film: [20, 42, <path key="film" d="M0 0H20V42H0Z M2 6V36H18V6Z M5 1V4H15V1Z M5 38V41H15V38Z" />],
  leaves: [24, 26, <path key="leaf" d="M12 12Q12 0 0 0Q0 12 12 12M12 25Q12 13 24 13Q24 25 12 25" />],
  keys: [16, 36, <path key="piano" d="M1 0H15V18H9V36H7V18H1Z" />],
  swing: [32, 32, <path key="jazz" d="M0 0Q32 0 32 32Q0 32 0 0" />],
  sun: [20, 28, <path key="sun" d="M0 0 20 14 0 28Z" />],
  grid: [30, 30, <path key="world" d="M0 0H30V30H0Z M15 2 2 15 15 28 28 15Z" />],
  strings: [10, 10, <path key="blues" d="M0 0H10V4H0Z" />],
  petals: [24, 24, <path key="petals" d="M0 0Q24 0 24 24Q0 24 0 0" />],
} as const;

export function genrePrint(genre?: string | null) {
  const [paper, color, print] = prints[genre ?? ""] ?? ["#aae8d0", "#377884", "dots"];
  return { paper, color, print };
}

export function GenrePrint({ genre }: { genre?: string | null }) {
  const id = useId();
  const { paper, color, print } = genrePrint(genre);
  const [width, height, shape] = patterns[print];
  return <svg className="cw-genre-print" viewBox="0 0 270 270" aria-hidden="true">
    <defs>
      <pattern id={id} width={width} height={height} patternUnits="userSpaceOnUse">
        <g fill={color}>{shape}</g>
      </pattern>
    </defs>
    <rect width="270" height="270" fill={paper} />
    <rect width="270" height="270" fill={`url(#${id})`} />
  </svg>;
}
