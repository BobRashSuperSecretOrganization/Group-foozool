import { readFile } from "node:fs/promises";
import path from "node:path";

export type WrappedPerson = { id: string; name: string; sharedCount?: number };
export type WrappedData = {
  scope?: "group";
  memberCount?: number;
  membership: { date: string; source: "joined" | "first_activity"; days: number } | null;
  firstShare: { date: string; title: string | null; artist: string | null; deezerId?: number } | null;
  person: WrappedPerson;
  sharedCount: number;
  uniqueTracks: number;
  artists: { name: string; count: number; uniqueTracks: number; rank: number; imageUrl?: string | null }[];
  genres: { name: string; count: number; percent: number }[];
  genreCoverage: number;
  classifiedShares: number;
  tracks: { title: string; artist: string; count: number; reactions: number; rank: number; coverUrl?: string | null; deezerId?: number }[];
  biggestHit: { title: string; artist: string; reactions: number; month: string; tied: boolean; coverUrl?: string | null; deezerId?: number } | null;
  hitMerged: boolean;
  chapters: { start: string; end: string; artist: string; count: number }[];
  reactionPeople: {
    received: (WrappedPerson & { count: number })[];
    given: (WrappedPerson & { count: number })[];
    givenCount: number;
    givenPosts: number;
    givenPeople: number;
    attributedReceived: number;
    complete: boolean;
  };
  twin: { person: WrappedPerson; mutual: boolean; sharedArtists: string[]; sharedArtistCount: number; sharedTracks: number } | null;
  standout: { value: number; label: string; detail: string } | null;
  persona: { title: string; evidence: string[] } | null;
  months: { month: string; count: number }[];
  reactions: number;
  cutoff: string | null;
};
export type WrappedResponse =
  | { status: "ok"; wrapped: WrappedData }
  | { status: "choose"; candidates: WrappedPerson[]; total: number }
  | { status: "empty"; person: WrappedPerson; cutoff: string | null; message: string }
  | { status: "not_found"; message: string };

export const normalize = (value: string) => value.normalize("NFKD").toLowerCase()
  .replace(/[يى]/g, "ی").replace(/ك/g, "ک")
  .replace(/[\p{M}\p{Cf}]/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export async function findWrapped(query: string, id?: string | null, search = false): Promise<WrappedResponse> {
  const data = JSON.parse(await readFile(path.join(process.cwd(), "data/runtime/wrapped-all-time.json"), "utf8")) as { people: WrappedData[]; cutoff: string | null };
  const value = normalize(query);
  if (!id && (!value || value.length > 100)) return { status: "not_found", message: "Enter part of your Telegram display name (up to 100 characters)." };
  const tokens = value.split(/\s+/);
  const matches = data.people.filter(item => id ? item.person.id === id : tokens.every(token => normalize(item.person.name).includes(token)))
    .sort((a, b) => {
      const rank = (item: WrappedData) => normalize(item.person.name) === value ? 0 : normalize(item.person.name).startsWith(value) ? 1 : 2;
      return rank(a) - rank(b) || Number(b.sharedCount > 0) - Number(a.sharedCount > 0) || a.person.name.localeCompare(b.person.name) || a.person.id.localeCompare(b.person.id);
    });
  if (!matches.length) return { status: "not_found", message: "No matching members. Try part of your Telegram display name, in English or Persian. Separate usernames aren’t in this archive." };
  if (!id && (search || matches.length > 1)) return { status: "choose", total: matches.length, candidates: matches.slice(0, 20).map(item => ({ ...item.person, sharedCount: item.sharedCount })) };
  const wrapped = matches[0];
  if (!wrapped.sharedCount && !wrapped.membership && !wrapped.reactionPeople?.givenCount) return { status: "empty", person: wrapped.person, cutoff: data.cutoff, message: "No activity found for you in the music archive. Try another name." };
  return { status: "ok", wrapped };
}

export async function findGroupWrapped(): Promise<WrappedResponse> {
  const data = JSON.parse(await readFile(path.join(process.cwd(), "data/runtime/wrapped-all-time.json"), "utf8")) as { group?: WrappedData };
  if (!data.group) throw new Error('Group Wrapped artifact is missing');
  return { status: "ok", wrapped: data.group };
}
