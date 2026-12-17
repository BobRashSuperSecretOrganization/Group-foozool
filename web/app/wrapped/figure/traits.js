import { prints } from "../genre-print";
export const genres = Object.keys(prints);
export const cuts = [
  "Sweep",
  "Cloud",
  "Quiff",
  "Buns",
  "Crest",
  "Bob",
  "Curls",
  "Tuft",
  "Cap",
  "Spikes",
];
export const hairInks = [
  "#eee1c6",
  "#b34e28",
  "#df6483",
  "#326559",
  "#633d77",
  "#302439",
  "#66402f",
  "#e3a238",
  "#3c5180",
  "#9998b0",
];
export const clay = [
  "#ffd3ab",
  "#eeac80",
  "#bc7454",
  "#894e40",
  "#f3be8a",
  "#f7b19c",
];
export const builds = [
  "Button",
  "Beanpole",
  "Squat",
  "Pear",
  "Noodle",
  "Bobble",
];
export const moods = ["Smile", "Chill", "Joy", "Wonder", "Wink", "Focus"];
const sum = (x) => x.reduce((s, n) => s + n, 0);
export function create(p) {
  const g = p.genes;
  return {
    ...p,
    weights: genres.map((k) => p.genres[k] || 0),
    cut: g[0] % cuts.length,
    color: g[1] % hairInks.length,
    mood: g[2] % moods.length,
    specs: g[3] % 7 < 4 ? 0 : (g[3] % 3) + 1,
    nose: g[9] % 4,
    tone: g[15] % clay.length,
    jaw: g[10] % builds.length,
    space: (g[4] % 21) - 10,
    strength: 100,
    tilt: (g[5] % 21) - 10,
    size: (g[6] % 31) - 15,
    pin: g[7] % 4,
    fit: (g[8] % 31) - 15,
  };
}
export function traits(p) {
  const total = sum(p.weights),
    mix = p.weights.map((x) => x / Math.max(1, total));
  const order = genres
    .map((_, i) => i)
    .filter((i) => p.weights[i] > 0)
    .sort((a, b) => mix[b] - mix[a] || p.genes[a] - p.genes[b] || a - b);
  const used = [...order];
  for (const n of p.genes)
    if (!used.includes(n % genres.length)) used.push(n % genres.length);
  for (let i = 0; used.length < 3; i++) if (!used.includes(i)) used.push(i);
  const [main, sleeve, accent] = used.map((i) => prints[genres[i]]);
  const scale = p.strength / 100,
    variety = 1 - sum(mix.map((x) => x * x));
  const wave = (...ids) => sum(ids.map((i) => mix[i]));
  return {
    total,
    mix,
    order,
    main,
    sleeve,
    accent,
    height: 0.96 + p.size * 0.006 + scale * 0.1 * Math.min(1, p.days / 1129),
    puff: 1 + p.fit * 0.008 + scale * (wave(0, 4, 7) * 0.29 + variety * 0.12),
    lift: 1 + scale * (wave(1, 3, 6) * 0.49 - wave(10, 9) * 0.12),
    width: 1 + scale * (wave(2, 5, 8, 11) * 0.19 + variety * 0.09),
    tilt: ((p.tilt + scale * p.night * 0.08) * Math.PI) / 180,
    bars: Math.ceil(Math.min(36, p.months) / 6),
  };
}
