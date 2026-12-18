// Render the current edition's transparent 3D figures into a single stage layer.
// Run from web. Coordinates are percentages of the width of the card's inner print.
import sharp from "sharp";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { members } = JSON.parse(readFileSync("lib/figure-edition.json"));
const { people } = JSON.parse(readFileSync("data/runtime/wrapped-all-time.json"));
const counts = [8,11,14,17,20,24,27,30,34,38,42,46,52,57];
const ids = people.map(p => members[p.person.id].slot);
assert.equal(new Set(ids).size, counts.reduce((a,b) => a+b));
const front = ["Pop","Metal","Electronic","Hip Hop","Rock","R&B / Soul","Jazz","Soundtrack"].map(name => {
  const p = people.find(p => p.genres[0]?.name === name && p.sharedCount > 1);
  return members[p.person.id].slot;
});
const queue = [...front,...ids.filter(id => !front.includes(id))];
const unit = 20, W = 100*unit, H = 108*unit;
const layers = [], rows = [], risers=[];
let floor = 99.3;
for (let r=0; r<counts.length; r++) {
  const n=counts[r], span = r===0 ? 81 : 84 - 25*Math.pow(r/13, 1.65);
  const step=span/n;
  const row=[];
  for (let j=0;j<n;j++) {
    const id=queue.shift();
    const x=50+(j-(n-1)/2)*step;
    const y=floor + (r===0 ? 4.1*Math.sqrt(1-((x-50)/47)**2) : 3 - 5.3*r/13 + (0.4+6*r/13)*((x-50)/(span/2))**2)
      + (r===0 ? 0 : Math.sin(j*2.9+r)*step*.04);
    const h=step*(r===0?1.92:1.95)*(1+Math.sin(id*4.23)*.055);
    const { data:input, info }=await sharp('public/figures/full/'+id+'.webp')
      .trim({threshold:3}).resize({width:Math.round(step*unit*1.27),height:Math.round(h*unit),fit:'inside'})
      .png().toBuffer({resolveWithObject:true});
    row.push({input, left:Math.round(x*unit-info.width/2),top:Math.round(y*unit-info.height)});
  }
  // Tiered stage behind the soloists. Its base meets the back half of the record.
  if (r>0 && r<6) {
    const edge=50-span/2+1.8, level=floor+2.9;
    risers.push(`<rect x="${edge}" y="${level-.94}" width="${100-edge*2}" height="${98-level}" rx="1.4" fill="#201534"/>
      <rect x="${edge}" y="${level-.35}" width="${100-edge*2}" height=".52" fill="#fda6b2" rx=".25"/>
      <path stroke="#78f6eb" stroke-width=".54" stroke-dasharray=".75 1" d="M${edge+.7} ${level+1.3}h${98-edge*2}"/>`);
  }
  rows.push(row);
  floor-=step*(r===0?0.98:0.99);
}
assert.equal(queue.length,0);
layers.push({input:Buffer.from('<svg width="'+W+'" height="'+H+'" viewBox="0 0 100 108" xmlns="http://www.w3.org/2000/svg">'+risers.reverse().join("")+'</svg>'),left:0,top:0});
for(let r=rows.length-1;r>=0;r--){
  if(r===0) {
    const shadows=rows[r].map(({left,top},i)=>{
      const x=50+(i-3.5)*81/8, y=99.3+4.1*Math.sqrt(1-((x-50)/47)**2);
      return '<ellipse cx="'+x+'" cy="'+y+'" rx="4.6" ry=".8" fill="#100b25" opacity=".6"/>';
    }).join("");
    layers.push({input:Buffer.from('<svg width="'+W+'" height="'+H+'" viewBox="0 0 100 108" xmlns="http://www.w3.org/2000/svg">'+shadows+'</svg>'),left:0,top:0});
  }
  layers.push(...rows[r]);
}
await sharp({create:{width:W,height:H,channels:4,background:"#00000000"}})
  .composite(layers).webp({quality:92,alphaQuality:100,effort:5}).toFile("public/figures/ensemble.webp");
console.log("Rendered",ids.length,"figures. Upper row at",floor);

// A midnight amphitheatre, rendered separately so the people can overlap the record.
const art=[];
const draw = s => art.push(s);
let seed = 420;
function rand() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
draw(`<svg width="1800" height="1900" viewBox="0 0 900 950" xmlns="http://www.w3.org/2000/svg">
<defs>
 <linearGradient id="sky" x2="0" y2="1">
  <stop stop-color="#100f31"/><stop offset=".18" stop-color="#251952"/><stop offset=".42" stop-color="#723a90"/>
  <stop offset=".58" stop-color="#ff7a7a"/><stop offset=".79" stop-color="#401344"/><stop offset="1" stop-color="#0f0c2c"/>
 </linearGradient>
 <radialGradient id="glow">
  <stop stop-color="#fffac8"/><stop offset=".25" stop-color="#ffb378"/><stop offset=".64" stop-color="#f946a9" stop-opacity=".5"/><stop offset="1" stop-color="#793ffe" stop-opacity="0"/>
 </radialGradient>
 <linearGradient id="beam" x2="0" y2="1">
  <stop stop-color="#fffbd8"/><stop offset=".35" stop-color="#5deef2" stop-opacity=".65"/><stop offset="1" stop-color="#7272ff" stop-opacity="0"/>
 </linearGradient>
 <pattern id="print" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.6" fill="#100622" opacity=".25"/></pattern>
 <radialGradient id="mirror" cx=".27" cy=".23" r=".82">
  <stop stop-color="#ffffee"/><stop offset=".32" stop-color="#82ffe4"/><stop offset=".65" stop-color="#8278ff"/><stop offset=".86" stop-color="#771e81"/><stop offset="1" stop-color="#ff88bc"/>
 </radialGradient>
 <path id="glint" d="M0 -20Q2 -2 14 0Q2 2 0 20Q-2 2 -14 0Q-2 -2 0 -20"/>
</defs>
<rect width="900" height="950" fill="url(#sky)"/>
<ellipse cx="450" cy="456" rx="480" ry="357" fill="url(#glow)"/>
<rect width="900" height="950" fill="url(#print)"/>`);
for(const side of [1,-1]){
 draw(`<g transform="translate(${side===1?0:900} 0) scale(${side} 1)">`);
 for(const [x,y] of [[-25,202],[101,269],[208,258]]){
   draw(`<path d="M${x} ${y} L${x+145} 700 L${x+470} 700Z" fill="url(#beam)" opacity=".78"/>
   <path d="M${x} ${y} L${x+240} 650 L${x+284} 650Z" fill="#fff4ae" opacity=".35"/>`);
 }
 draw(`<path d="M-12 201Q171 314 331 222" fill="none" stroke="#17132f" stroke-width="10"/>`);
 for(let i=0;i<18;i++){
  const t=i/17,x=-12+366*t-23*t*t,y=201+226*t-205*t*t;
  draw(`<circle cx="${x}" cy="${y}" r="8.8" fill="#ff78b7" opacity=".28"/><circle cx="${x}" cy="${y}" r="4.6" fill="${i%3?'#fff4bb':'#ffb2d7'}"/>`);
 }
 for(let i=0;i<5;i++)draw(`<path d="M-10 ${550+i*33} Q8 ${320+i*12} 447 ${305+i*8}" stroke="${i%2?'#ffe891':'#fa94dd'}" fill="none" stroke-width="${i===0?6:2}" opacity=".78"/>`);
 draw("</g>");
}
const inks=["#fff4af","#ffacda","#73ffe3","#ff996a","#bda6ff"];
for(let i=0;i<175;i++){
 const x=rand()*900,y=rand()*570;
 if(y<178 && (x<405 || x>690))continue;
 draw(`<rect x="${x}" y="${y}" width="${3+rand()*5}" height="${6+rand()*10}" rx="1" transform="rotate(${rand()*180} ${x} ${y})" fill="${inks[i%5]}"/>`);
}
draw(`<path d="M469 0V197" stroke="#dfc5fd" stroke-width="3" stroke-dasharray="9 3"/>
<circle cx="469" cy="271" r="88" fill="url(#mirror)" stroke="#fcddff" stroke-width="4"/>`);
for(let j=-6;j<6;j++){
 for(let i=-6;i<6;i++){
  const pt=(a,b)=>[469+86*Math.cos(b*Math.PI/12)*Math.sin(a*Math.PI/12),271+86*Math.sin(b*Math.PI/12)].join(',');
  draw(`<polygon points="${pt(i,j)} ${pt(i+1,j)} ${pt(i+1,j+1)} ${pt(i,j+1)}" fill="${rand()>.5?'#fffdec':'#220650'}" fill-opacity="${rand()*.77}" stroke="#291444" stroke-width="1.3"/>`);
 }
}
for(const [x,y,r] of [[413,218,2],[523,322,1.3],[264,278,.9],[97,347,1.2],[774,315,1.5],[822,414,1],[582,137,.8],[353,192,.7],[622,279,.9],[458,79,.6],[189,216,.7],[65,532,.9]]){
 draw(`<path transform="translate(${x},${y}) scale(${r})" d="M0 -20Q2 -2 14 0Q2 2 0 20Q-2 2 -14 0Q-2 -2 0 -20" fill="#fffddd"/>`);
}
draw('</svg>');
await sharp(Buffer.from(art.join(""))).webp({quality:92}).toFile('public/figures/midnight.webp');
