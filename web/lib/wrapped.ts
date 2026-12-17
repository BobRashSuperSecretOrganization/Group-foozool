import { readFile } from "node:fs/promises";
import path from "node:path";
import { canSearchWrapped, wrappedSearchMinimumMessage } from "./wrapped-search.mjs";

export type WrappedPerson = { id: string; name: string; sharedCount?: number; username?: string };
type ReactionLeader = WrappedPerson & { count: number };

export type GenreSong = { genre?: string; title: string; artist: string; count: number; reactions: number; deezerId?: number };

export type WrappedData = {
  scope?: "group";
  memberCount?: number;
  reactionLeaders?: { reactors: ReactionLeader[]; receivers: ReactionLeader[] };
  membership: { date: string; source: "joined" | "first_activity"; days: number } | null;
  firstShare: { genre?: string; date: string; title: string | null; artist: string | null; deezerId?: number; coverUrl?: string; sender?: (WrappedPerson & { avatarUrl?: string }) | null } | null;
  person: WrappedPerson;
  sharedCount: number;
  uniqueTracks: number;
  artists: { genre?: string | null; name: string; count: number; uniqueTracks: number; rank: number; imageUrl?: string | null }[];
  genres: { name: string; count: number; percent: number; topSongs?: GenreSong[] }[];
  genreCoverage: number;
  classifiedShares: number;
  tracks: (GenreSong & { rank: number; coverUrl?: string | null })[];
  biggestHit: { genre?: string; title: string; artist: string; reactions: number; month: string; tied: boolean; coverUrl?: string | null; deezerId?: number } | null;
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
  if (!id && !canSearchWrapped(query)) return { status: "not_found", message: wrappedSearchMinimumMessage };
  const data = JSON.parse(await readFile(path.join(process.cwd(), "data/runtime/wrapped-all-time.json"), "utf8")) as {
    people: (WrappedData & { username?: string })[]; cutoff: string | null;
  };
  const value = normalize(query);
  if (!id && (!value || value.length > 100)) return { status: "not_found", message: "Enter your Telegram name or username (up to 100 characters)." };
  const tokens = value.split(/\s+/);
  const byHandle = query.trimStart().startsWith("@");
  const matches = data.people.map(item => ({ item, name: normalize(item.person.name), username: normalize(item.username ?? "") }))
    .filter(({ item, name, username }) => id ? item.person.id === id : tokens.every(token => name.includes(token) || username.includes(token)))
    .sort((a, b) => {
      const rank = ({ name, username }: typeof a) => {
        if (byHandle && username === value) return 0;
        if (name === value || username === value) return 1;
        return name.startsWith(value) || username.startsWith(value) ? 2 : 3;
      };
      return rank(a) - rank(b) || Number(b.item.sharedCount > 0) - Number(a.item.sharedCount > 0)
        || a.item.person.name.localeCompare(b.item.person.name) || a.item.person.id.localeCompare(b.item.person.id);
    }).map(({ item }) => item);
  if (!matches.length) return { status: "not_found", message: "No matching members. Try part of your Telegram name or username." };
  if (!id && (search || matches.length > 1)) return {
    status: "choose", total: matches.length,
    candidates: matches.slice(0, 20).map(({ person, sharedCount, username }) => ({ ...person, sharedCount, username })),
  };
  const { username: _username, ...wrapped } = matches[0];
  if (!wrapped.sharedCount && !wrapped.membership && !wrapped.reactionPeople?.givenCount) return { status: "empty", person: wrapped.person, cutoff: data.cutoff, message: "No activity found for you in the music archive. Try another name." };
  return { status: "ok", wrapped };
}

export async function findGroupWrapped(): Promise<WrappedResponse> {
  const data = JSON.parse(await readFile(path.join(process.cwd(), "data/runtime/wrapped-all-time.json"), "utf8")) as { group?: WrappedData };
  if (!data.group) throw new Error('Group Wrapped artifact is missing');
  return { status: "ok", wrapped: data.group };
}
