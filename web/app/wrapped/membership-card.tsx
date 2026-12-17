import { RollingStat } from "./rolling-stat";

export type MembershipContent = {
  opening: string;
  days: number;
  ending: string;
  tagline: string;
};

export function MembershipCard({ content }: { content: MembershipContent }) {
  const { opening, days, ending, tagline } = content;
  return <>
    <div className="liner-heading">
      <svg className="calendar-orbit" viewBox="0 0 400 180" aria-hidden="true">
        <defs>
          <pattern id="calendar-dots" width="5" height="5" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.25" fill="#190f20" />
          </pattern>
          <path id="calendar-flare" d="M0 -25Q2 -2 17 0Q2 2 0 25Q-2 2 -17 0Q-2 -2 0 -25" />
        </defs>
        <g transform="translate(248 154) rotate(-32)">
          <circle r="137" fill="#14111b" stroke="#fff1d2" strokeWidth="2" />
          <path d="M0 0 -133 -18A134 134 0 0 1 -87 -102ZM0 0 54 -123A134 134 0 0 1 98 -91Z" fill="#413248" />
          {Array.from({ length: 10 }, (_, i) =>
            <circle key={i} r={81 + i * 5} fill="none" stroke="#efcedd" strokeWidth={i % 3 ? .7 : 1.8} opacity=".53" />)}
          <circle r="73" fill="#ffce39" />
          <circle r="73" fill="url(#calendar-dots)" />
          <circle r="14" fill="#15121d" />
        </g>
        <g fill="#ffda53">
          <path d="M30 116 5 64 62 105 53 36 96 87 122 42 110 112Z" />
          <path d="M30 116 5 64 62 105 53 36 96 87 122 42 110 112Z" fill="url(#calendar-dots)" />
          <use href="#calendar-flare" transform="translate(364 48) scale(1.35)" />
        </g>
        <g fill="#fff1d2">
          <use href="#calendar-flare" transform="translate(323 24) scale(.7)" />
          <use href="#calendar-flare" transform="translate(138 32) scale(.88)" />
        </g>
      </svg>
      <h1 className="cw-calendar" aria-label={`${opening} ${days.toLocaleString()} ${ending}`}>
        <span className="calendar-spine">
          <span className="calendar-rings" aria-hidden="true"><i /><i /><i /><i /></span>
          <span className="calendar-title">{opening}</span>
        </span>
        <span className="cw-number"><RollingStat value={days} /></span>
        <span className="calendar-ending">{ending}</span>
      </h1>
    </div>
    <div className="liner-body"><p>{tagline}</p></div>
  </>;
}
