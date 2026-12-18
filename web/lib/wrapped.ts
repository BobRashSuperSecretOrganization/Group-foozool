import { createHash } from "node:crypto";
import edition from "./figure-edition.json" with { type: "json" };
import { readFile } from "node:fs/promises";
import path from "node:path";
import { canSearchWrapped } from "./wrapped-search.mjs";

export type WrappedPerson = { id: string; name: string; portrait?: number; sharedCount?: number; username?: string };
type ReactionLeader = WrappedPerson & { count: number };

export type GenreSong = { genre?: string; title: string; artist: string; count: number; reactions: number; deezerId?: number };

export type WrappedData = {
  scope?: "group";
  figure?: { slot: number; genes: number[]; night: number };
  crowd?: boolean;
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
  groupSoundtrack?: Pick<GenreSong, "title" | "artist" | "deezerId">[];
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

// Keep punctuation and emoji searchable, including names like ": )" typed as ":)".
const compactName = (value: string) => value.normalize("NFKC").toLowerCase()
  .replace(/[\s\p{Cf}\uFE0E\uFE0F]/gu, "");

// Keep the comparison consistent with the archive builder: compare names
// case-insensitively, without accents, in Unicode code-point order.
function compareNames(left: string, right: string) {
  const key = (name: string) => Array.from(name.trim().normalize("NFKD").toLowerCase().replace(/\p{M}/gu, ""));
  const a = key(left), b = key(right);
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const difference = a[i].codePointAt(0)! - b[i].codePointAt(0)!;
    if (difference) return difference;
  }
  return a.length - b.length;
}

function compareTracks(a: GenreSong, b: GenreSong) {
  return b.reactions - a.reactions || compareNames(a.title, b.title) || compareNames(a.artist, b.artist);
}

// Released archives include competition ranks and already-truncated lists.
// Normalize the available entries without rewriting the figure edition's archive.
function rankWrapped<T extends WrappedData>(data: T): T {
  data.artists?.sort((a, b) => b.count - a.count || compareNames(a.name, b.name))
    .forEach((artist, index) => { artist.rank = index + 1; });
  data.tracks?.sort(compareTracks).forEach((track, index) => { track.rank = index + 1; });
  data.genres?.forEach(genre => genre.topSongs?.sort(compareTracks));
  for (const leaders of [data.reactionPeople?.received, data.reactionPeople?.given,
    data.reactionLeaders?.reactors, data.reactionLeaders?.receivers]) {
    leaders?.sort((a, b) => b.count - a.count || compareNames(a.name, b.name));
  }
  return data;
}

// Listener numbers can be reassigned on a fresh archive build. Never attach
// a previous edition's portraits to new people, even when counts match.
async function loadArchive() {
  const raw = await readFile(path.join(process.cwd(), "data/runtime/wrapped-all-time.json"));
  const archive = JSON.parse(raw.toString("utf8")) as {
    people: (WrappedData & { username?: string })[]; group?: WrappedData; cutoff: string | null;
  };
  if (createHash("sha256").update(raw).digest("hex") !== edition.sha256) return prepareArchive(archive);
  const members: Record<string, WrappedData["figure"]> = edition.members;
  function portrait(person: WrappedPerson) {
    person.portrait = members[person.id]?.slot;
  }
  for (const item of archive.people) {
    item.figure = members[item.person.id];
    // Never reveal the recipient in their own story before unboxing.
    const other = (person: WrappedPerson) => {
      if (person.id !== item.person.id) portrait(person);
    };
    item.reactionPeople?.received.forEach(other);
    item.reactionPeople?.given.forEach(other);
    if (item.twin) other(item.twin.person);
  }
  const group = archive.group;
  if (group) {
    group.crowd = true;
    group.reactionLeaders?.reactors.forEach(portrait);
    group.reactionLeaders?.receivers.forEach(portrait);
    if (group.firstShare?.sender) portrait(group.firstShare.sender);
  }
  return prepareArchive(archive);
}

function prepareArchive(archive: {
  people: (WrappedData & { username?: string })[]; group?: WrappedData; cutoff: string | null;
}) {
  if (archive.group) rankWrapped(archive.group);
  const people = archive.people.map(item => ({
    item: rankWrapped(item),
    name: normalize(item.person.name),
    compact: compactName(item.person.name),
    username: normalize(item.username ?? ""),
  }));
  return { ...archive, people, byId: new Map(people.map(person => [person.item.person.id, person])) };
}

// Deployments ship a fixed archive. Share the in-flight load across concurrent
// requests, while development continues to pick up regenerated files.
let archivePromise: ReturnType<typeof loadArchive> | undefined;
function readArchive() {
  if (process.env.NODE_ENV !== "production") return loadArchive();
  return archivePromise ??= loadArchive().catch(error => {
    archivePromise = undefined;
    throw error;
  });
}

export async function findWrapped(query: string, id?: string | null, search = false): Promise<WrappedResponse> {
  if (!id && (!canSearchWrapped(query) || Array.from(query.trim()).length > 100)) {
    return { status: "not_found", message: "Enter your Telegram display name (up to 100 characters)." };
  }
  const value = normalize(query);
  const compact = compactName(query);
  const data = await readArchive();
  const tokens = value.split(/\s+/);
  const byHandle = query.trimStart().startsWith("@");
  const byId = id ? data.byId.get(id) : undefined;
  const matches = (id ? (byId ? [byId] : []) : data.people
    .filter(person => value
      ? tokens.every(token => person.name.includes(token) || person.username.includes(token))
      : person.compact.includes(compact))
    .sort((a, b) => {
      const rank = ({ name, username, compact: display }: typeof a) => {
        if (!value) return display === compact ? 0 : display.startsWith(compact) ? 1 : 2;
        if (byHandle && username === value) return 0;
        if (!byHandle && display === compact) return 0;
        if (name === value || username === value) return 1;
        return name.startsWith(value) || username.startsWith(value) ? 2 : 3;
      };
      return rank(a) - rank(b) || Number(b.item.sharedCount > 0) - Number(a.item.sharedCount > 0)
        || a.item.person.name.localeCompare(b.item.person.name) || a.item.person.id.localeCompare(b.item.person.id);
    })).map(({ item }) => item);
  if (!matches.length) return { status: "not_found", message: "No matching members. Try part of your Telegram display name." };
  if (!id && (search || matches.length > 1)) return {
    status: "choose", total: matches.length,
    candidates: matches.slice(0, 20).map(({ person, sharedCount, username }) => ({ ...person, sharedCount, username })),
  };
  const { username: _username, ...wrapped } = matches[0];
  if (!wrapped.sharedCount && !wrapped.membership && !wrapped.reactionPeople?.givenCount) return { status: "empty", person: wrapped.person, cutoff: data.cutoff, message: "No activity found for you in the music archive. Try another name." };
  if (!wrapped.sharedCount && data.group?.tracks?.length) {
    // Soundtrack-only fallback: keep the listener's share statistics and rankings personal.
    wrapped.groupSoundtrack = data.group.tracks.map(({ title, artist, deezerId }) => ({ title, artist, deezerId }));
  }
  return { status: "ok", wrapped };
}

export async function findGroupWrapped(): Promise<WrappedResponse> {
  const data = await readArchive();
  if (!data.group) throw new Error('Group Wrapped artifact is missing');
  return { status: "ok", wrapped: data.group };
}
