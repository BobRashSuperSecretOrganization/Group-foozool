import { useId } from "react";

export function Disc() {
  return <svg viewBox="0 0 44 44" aria-hidden="true">
    <circle cx="22" cy="22" r="21" fill="#21192e" stroke="currentColor" strokeWidth="2"/>
    {[18, 15, 12].map(r => <circle key={r} cx="22" cy="22" r={r} stroke="currentColor" opacity=".35" fill="none"/>)}
    <path d="M22 22 6 13Q10 6 15 5ZM22 22 38 31Q34 38 29 39Z" fill="currentColor" opacity=".65"/>
    <circle cx="22" cy="22" r="9" fill="currentColor"/>
    <circle cx="22" cy="22" r="3" fill="#21192e"/>
  </svg>;
}

export function Spark() {
  return <svg viewBox="-16 -16 32 32" aria-hidden="true">
    <path fill="currentColor" d="M0 -16Q2 -2 14 0Q2 2 0 16Q-2 2 -14 0Q-2 -2 0 -16"/>
  </svg>;
}

// A printed sun, stage lights and a skyline of equalizer bars behind the toy.
export function Concert({ color, second }: { color: string; second: string }) {
  const id = useId().replace(/:/g, "");
  const paint = (key: string) => `url(#${id}-${key})`;
  return <svg className="cg-concert" viewBox="0 0 360 330" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id={id + "-sky"} x2="0" y2="1">
        <stop stopColor="#171128"/><stop offset=".23" stopColor="#332044"/>
        <stop offset=".72" stopColor={second}/><stop offset="1" stopColor={color}/>
      </linearGradient>
      <linearGradient id={id + "-sun"} x2="0" y2="1">
        <stop stopColor="#fff8d7"/><stop offset=".5" stopColor="#ffdc8d"/><stop offset="1" stopColor={color}/>
      </linearGradient>
      <linearGradient id={id + "-beam"} x2="0" y2="1">
        <stop stopColor="#fffadc" stopOpacity=".5"/><stop offset="1" stopColor={color} stopOpacity="0"/>
      </linearGradient>
      <pattern id={id + "-dots"} width="4" height="4" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r=".92" fill="#1e1533" opacity=".35"/>
      </pattern>
      <pattern id={id + "-lines"} width="12" height="5" patternUnits="userSpaceOnUse">
        <rect width="12" height="1" fill="#361832" opacity=".26"/>
      </pattern>
    </defs>
    <rect width="360" height="330" fill={paint("sky")}/>
    <g fill="#ffefbb" opacity=".13">
      {Array.from({ length: 28 }, (_, i) =>
        <path key={i} d="M180 217 162 -60H198Z" transform={`rotate(${i * 360 / 28} 180 217)`}/>)}
    </g>
    <rect width="360" height="330" fill={paint("dots")}/>
    {[0, 1].map(side => <g key={side} transform={side ? "translate(360) scale(-1 1)" : undefined}>
      <path fill={paint("beam")} d="M0 64 252 265 108 292Z M0 110 190 288 72 298Z"/>
      <path fill="none" stroke="#fff9cd" opacity=".58" d="M0 85 154 243M0 152 139 253M20 270 360 182"/>
    </g>)}
    <g fill="none" stroke="#fff0b8">
      <circle cx="180" cy="191" r="130" opacity=".45"/>
      <circle cx="180" cy="191" r="124" strokeWidth="2" strokeDasharray="1 5"/>
      <circle cx="180" cy="191" r="115" fill={paint("sun")} strokeWidth="3"/>
      <circle cx="180" cy="191" r="114" fill={paint("dots")} opacity=".44"/>
    </g>
    {[0, 1].map(side => <g key={side} transform={side ? "translate(360) scale(-1 1)" : undefined}>
      {[128, 112, 78, 96, 63, 54, 72, 43, 62, 33, 54, 32, 24].map((h,i) => {
        const height = h + (side ? (i % 3 - 1) * 21 : 0);
        const y = 298 - height;
        return <g key={i}>
          <rect x={i*12} width="10" y={y} height={height} fill="#281835" opacity=".78"/>
          <rect x={i*12} width="10" y={y-6} height="3" fill={color}/>
          <rect x={i*12} width="10" y={y+4} height={height} fill={paint("lines")}/>
        </g>;
      })}
    </g>)}
    <g fill="#fffada">
      {[[26,107,1],[72,86,.52],[88,182,.7],[53,219,.35],[315,95,.7],[275,130,.4],[322,165,1.3],[269,233,.5],[28,158,.5],[114,97,.4],[296,200,.37]].map(([x,y,s]) =>
        <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0 -15Q1 -2 11 0Q1 2 0 15Q-1 2 -11 0Q-1 -2 0 -15"/>)}
      {Array.from({ length: 45 }, (_,i) => <circle key={'d'+i} cx={(i*127)%360} cy={68+(i*71)%195} r={i%3*.45+.55}/>)}
    </g>
  </svg>;
}
