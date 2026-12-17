import { cuts, genres, traits } from "./traits.js";

// Style choices belong to the music, never to the member's real appearance.
export const styles = {
  "Hip Hop": {
    hair: ["Snapback", "Beanie"],
    dyes: [5, 6, 7],
    kit: "Boombox",
    fit: 14,
    leg: 0.84,
    pin: 1,
  },
  Rock: {
    hair: ["Spikes", "Crest", "Quiff"],
    dyes: [5, 1, 6],
    kit: "Electric guitar",
    fit: -6,
    leg: 1.13,
    pin: 3,
  },
  Pop: {
    hair: ["Buns", "High pony"],
    dyes: [2, 7, 0],
    kit: "Star mic",
    fit: 0,
    leg: 1,
    pin: 2,
  },
  Metal: {
    hair: ["Long layers"],
    dyes: [5, 9],
    kit: "Flying V",
    fit: 4,
    leg: 1.12,
    pin: 3,
  },
  "Persian Pop": {
    hair: ["Quiff", "Sweep"],
    dyes: [6, 5, 7],
    kit: "Crystal mic",
    fit: -3,
    leg: 1.09,
    pin: 1,
  },
  "Indie / Alternative": {
    hair: ["Bob", "Shag"],
    dyes: [6, 1, 4],
    kit: "Cassette player",
    fit: 9,
    leg: 0.96,
    pin: 0,
  },
  Electronic: {
    hair: ["Equalizer"],
    dyes: [8, 5, 9],
    kit: "Keytar",
    fit: 6,
    leg: 1.05,
    pin: 0,
  },
  "R&B / Soul": {
    hair: ["Finger waves"],
    dyes: [5, 6, 1],
    kit: "Vintage mic",
    fit: 5,
    leg: 1.06,
    pin: 3,
  },
  Soundtrack: {
    hair: ["Sweep"],
    dyes: [5, 6, 9],
    kit: "Clapperboard",
    fit: -2,
    leg: 1.14,
    pin: 0,
  },
  "Folk / Singer-Songwriter": {
    hair: ["Braids", "Shag"],
    dyes: [6, 7, 1],
    kit: "Acoustic guitar",
    fit: 7,
    leg: 1,
    pin: 0,
  },
  Classical: {
    hair: ["Chignon"],
    dyes: [6, 0, 9],
    kit: "Violin & bow",
    fit: -10,
    leg: 1.17,
    pin: 0,
  },
  Jazz: {
    hair: ["Pork pie", "Quiff"],
    dyes: [5, 6, 9],
    kit: "Saxophone",
    fit: -5,
    leg: 1.13,
    pin: 0,
  },
  Latin: {
    hair: ["High pony", "Curls"],
    dyes: [6, 1, 5],
    kit: "Maracas",
    fit: 1,
    leg: 1.07,
    pin: 1,
  },
  World: {
    hair: ["Cloud", "Braids"],
    dyes: [6, 5, 1],
    kit: "Hand drum",
    fit: 8,
    leg: 0.93,
    pin: 3,
  },
  Blues: {
    hair: ["Pork pie"],
    dyes: [9, 5, 6],
    kit: "Hollow-body guitar",
    fit: 0,
    leg: 1.06,
    pin: 0,
  },
  "Persian Traditional": {
    hair: ["Chignon", "Curls"],
    dyes: [5, 6],
    kit: "Barbat",
    fit: 6,
    leg: 1.03,
    pin: 0,
  },
};
export const hairstyles = [
  ...cuts,
  ...new Set(
    Object.values(styles)
      .flatMap((x) => x.hair)
      .filter((x) => !cuts.includes(x)),
  ),
];
export function musicLook(p, t = traits(p)) {
  const [lead, second] = t.order.map((i) => genres[i]);
  const style = styles[lead];
  if (!style) return { ...p, ...p.custom, leg: 1, kit: null };
  const g = p.genes;
  const pick = (values, n) => values[n % values.length];
  const weight = (k) => t.mix[genres.indexOf(k)];
  // Blend proportions continuously so changing lower-ranked genres matters too.
  const blend = (k) =>
    genres.reduce((sum, name, i) => sum + t.mix[i] * styles[name][k], 0);
  const scale = p.strength / 100;
  const fit = Math.round(
    Math.max(-15, Math.min(15, blend("fit") + 0.18 * p.fit)),
  );
  const loose =
    weight("Hip Hop") + weight("Indie / Alternative") + weight("Electronic");
  return {
    ...p,
    cut: hairstyles.indexOf(pick(style.hair, g[0])),
    color: pick(style.dyes, g[1]),
    pin: style.pin,
    specs:
      lead === "Indie / Alternative" || lead === "Classical"
        ? 1
        : lead === "Electronic"
          ? 2
          : ["Hip Hop", "Rock", "Blues", "Jazz"].includes(lead) &&
              g[3] % 3 === 1
            ? 3
            : 0,
    leg: 1 + (blend("leg") - 1) * scale,
    baggy: loose > 0.32,
    fit,
    lead,
    second,
    kit: style.kit,
    ...p.custom,
  };
}
