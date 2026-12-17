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

export const scenes = ["Afterglow", "Orbit", "Groove", "Velvet"] as const;
export type Scene = typeof scenes[number];

function Glints({ points }: { points: number[][] }) {
  return <g fill="#fff5c8">{points.map(([x, y, size]) =>
    <path key={x} transform={`translate(${x} ${y}) scale(${size / 16})`}
      d="M0 -16Q1 -2 12 0Q1 2 0 16Q-1 2 -12 0Q-1 -2 0 -16"/>)}</g>;
}

function Afterglow({ id }: { id: string }) {
  return <>
    <defs>
      <linearGradient id={id + "sky"} x2="0" y2="1">
        <stop stopColor="#22152f"/><stop offset=".18" stopColor="#552143"/>
        <stop offset=".43" stopColor="#fa685d"/><stop offset=".72" stopColor="#ffbf64"/>
      </linearGradient>
      <linearGradient id={id + "sun"} x2="0" y2="1">
        <stop stopColor="#fffae2"/><stop offset="1" stopColor="#ffdc71"/>
      </linearGradient>
    </defs>
    <rect width="360" height="330" fill={`url(#${id}sky)`}/>
    <g fill="none" stroke="#ffe3a2" strokeWidth=".7">
      {[110,115,119,122].map(r => <circle key={r} cx="180" cy="197" r={r}/>)}
    </g>
    <circle cx="180" cy="197" r="104" fill={`url(#${id}sun)`}/>
    <g fill="#ffd797">
      <path d="M0 128 Q13 112 31 123 Q45 97 70 122 L117 127Z M360 167Q341 149 319 162Q304 137 286 159L233 165Z"/>
      <path d="M4 137H83L55 140ZM343 174H262L300 177Z M250 107H360V92Q337 80 325 98Q308 90 300 102Z" opacity=".65"/>
    </g>
    <path fill="#cb4b58" d="M0 169L41 187L55 184L132 224H226L276 193L290 195L342 158L360 161V255H0Z"/>
    <path fill="#6c2a52" d="M0 180L32 190L57 207L77 208L116 227H205L260 215L323 178L360 166V253H0Z"/>
    <path fill="#291d43" d="M0 194L54 212L69 224H260L296 211L310 212L360 179V330H0Z"/>
    <path fill="#f88567" d="M0 224H360V299H0Z"/>
    {Array.from({ length: 14 }, (_, i) => <g key={i} transform={`translate(0 ${225+i*5})`}>
      <path d={`M0 0H360v${1+i*.36}H0Z`} fill="#54234d"/>
      <rect x={100 + 28*Math.sin(i*18)} y="0" width={142 + 43*Math.cos(i*23)} height="2" rx="1" fill="#ffec94"/>
    </g>)}
    <path fill="#251836" d="M0 226L46 251L107 264H294L360 217V330H0Z"/>
    <Glints points={[[33,88,10],[54,79,4],[308,134,9],[332,123,4],[73,170,7],[288,66,5],[101,70,3]]}/>
  </>;
}

function Orbit({ id }: { id: string }) {
  // Put the far half of the rings behind the planet.
  const rings = [180, 187, 209, 221].map((r, i) => <path key={r}
    d={`M${180-r} 190a${r} ${r*.21} 0 0 0 ${2*r} 0`} fill="none"
    stroke={["#ff9bce","#ffc7bc","#c597fc","#fff5d8"][i]} strokeWidth={[2,6,14,1][i]}/>);
  return <>
    <defs>
      <radialGradient id={id+"space"} cy=".62" r=".65">
        <stop stopColor="#ffafd4"/><stop offset=".48" stopColor="#8055d0"/>
        <stop offset=".72" stopColor="#352879"/><stop offset="1" stopColor="#131536"/>
      </radialGradient>
      <linearGradient id={id+"moon"} x2=".45" y2="1">
        <stop stopColor="#fff8d9"/><stop offset=".45" stopColor="#8ae5ef"/><stop offset="1" stopColor="#5539ad"/>
      </linearGradient>
    </defs>
    <rect width="360" height="330" fill={`url(#${id}space)`}/>
    {Array.from({ length: 108 }, (_,i) => <circle key={i} cx={(i*137)%360} cy={63+(i*79)%235} r={i%4*.32+.24} fill="#e2ecff"/>)}
    <g transform="rotate(-20 180 190)">
      <circle cx="180" cy="190" r="110" stroke="#97f2fc" strokeWidth=".65" fill="none"/>
      <g transform="translate(0 380) scale(1 -1)">{rings}</g>
      <circle cx="180" cy="190" r="102" fill={`url(#${id}moon)`} stroke="#fffeda" strokeWidth="2"/>
      <path fill="#fff8ee" opacity=".29" d="M93 135Q159 165 274 154Q182 183 87 148Z M81 162Q133 179 224 173Q156 191 80 170Z"/>
      {rings}
      <circle cx="53" cy="72" r="16" fill={`url(#${id}moon)`}/>
    </g>
    <circle cx="294" cy="85" r="14" fill="#ffbe92"/>
    <path d="M256 101L329 70Q321 78 299 87T256 101" fill="#fff4c4"/>
    <path fill="#191536" d="M0 265L70 279H278L360 233V330H0Z"/>
    <Glints points={[[32,133,11],[69,89,6],[284,229,9],[322,208,5],[56,185,5],[253,72,5],[333,112,12],[22,213,3]]}/>
  </>;
}

function Groove({ color, second }: { color: string; second: string }) {
  const stripes = ["#ff6748", color, "#ffda79", "#fff1bd", "#5bd0b5", second, "#462667"];
  return <>
    <rect width="360" height="330" fill="#30142f"/>
    <g fill="none">
      {stripes.map((ink,i) => <path key={i} stroke={ink} strokeWidth="13"
        d={`M-12 ${89+i*12}C92 ${89+i*12} 92 ${237+i*12} 211 ${237+i*12}H360`}/>)}
      <circle cx="180" cy="188" r="106" fill="#ffe5ae" stroke="#311534" strokeWidth="6"/>
      {[94,98,101].map(r => <circle key={r} cx="180" cy="188" r={r} stroke="#dd723b"/>)}
      {stripes.map((ink,i) => <path key={i} stroke={ink} strokeWidth="13"
        d={`M376 ${65+i*12}C286 ${65+i*12} 280 ${223+i*12} 199 ${223+i*12}L114 ${223+i*12}Q14 ${223+i*12} -10 ${287+i*12}`}/>)}
    </g>
    {[[47,204,21],[313,245,32],[322,88,15],[87,111,12],[10,172,10]].map(([x,y,r]) =>
      <g key={x} transform={`translate(${x} ${y}) scale(${r / 20}) rotate(${x})`}>
        {Array.from({length: 8},(_,i) => <ellipse key={i} cy="-11" rx="5" ry="10" transform={`rotate(${i*45})`} fill="#fff3cd"/>)}
        <circle r="7" fill="#fc6248"/>
      </g>)}
    <Glints points={[[43,74,10],[278,100,12],[306,199,7],[80,228,6],[239,76,4],[16,226,5]]}/>
  </>;
}

function Velvet({ id }: { id: string }) {
  return <>
    <defs>
      <linearGradient id={id+"curtain"} x2="0" y2="1">
        <stop stopColor="#111e24"/><stop offset=".45" stopColor="#186055"/><stop offset="1" stopColor="#062626"/>
      </linearGradient>
      <radialGradient id={id+"stage"}>
        <stop stopColor="#fff2a1"/><stop offset=".48" stopColor="#90dbb7"/><stop offset="1" stopColor="#207468"/>
      </radialGradient>
    </defs>
    <rect width="360" height="330" fill={`url(#${id}curtain)`}/>
    <path fill={`url(#${id}stage)`} d="M77 302V186a103 103 0 1 1 206 0v116Z"/>
    {Array.from({length: 21},(_,i) =>
      <path key={i} transform={`rotate(${(i-10)*6} 180 294)`} fill="#ffefae" opacity=".14" d="M180 294L173 26H187Z"/>)}
    <g fill="none" stroke="#fddc88">
      {[101,106,108,119,123].map(r => <path key={r} d={`M${180-r} 302V186a${r} ${r} 0 1 1 ${r*2} 0v116`}/>)}
      <path d="M67 298V186a113 113 0 1 1 226 0v112" strokeLinecap="round" strokeWidth="3" strokeDasharray=".1 8"/>
      {[0,1].map(s => <g key={s} transform={s ? "translate(360) scale(-1 1)" : undefined}>
        <path d="M8 16V282M12 16V282M17 133L34 97L51 133V297H17ZM17 133L34 177L51 133M34 99V280"/>
        <path d="M34 112L42 133L34 152L26 133Z" fill="#ffdc81"/>
        {Array.from({length:8},(_,i) => <path key={i} transform={`translate(0 ${i*9})`} d="M17 174L34 199L51 174"/>)}
      </g>)}
    </g>
    <path fill="#0b302e" d="M0 244L96 279H264L360 244V330H0Z"/>
    <Glints points={[[34,76,8],[326,76,8],[90,163,9],[265,140,11],[250,116,4],[105,200,3],[270,209,5]]}/>
  </>;
}

export function Concert({ scene, color, second }: { scene: Scene; color: string; second: string }) {
  const id = useId().replace(/:/g, "");
  return <svg className="cg-concert" viewBox="0 0 360 330" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <pattern id={id+"dots"} width="3.6" height="3.6" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r=".78" fill="#160b28" opacity=".17"/>
      </pattern>
    </defs>
    {scene === "Afterglow" && <Afterglow id={id}/>}
    {scene === "Orbit" && <Orbit id={id}/>}
    {scene === "Groove" && <Groove color={color} second={second}/>}
    {scene === "Velvet" && <Velvet id={id}/>}
    <rect width="360" height="330" fill={`url(#${id}dots)`}/>
  </svg>;
}
