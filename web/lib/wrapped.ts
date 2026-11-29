import { readFile } from "node:fs/promises";
import path from "node:path";

export type WrappedPerson = { id: string; name: string };
export type WrappedData = {
  year: number;
  person: WrappedPerson;
  sharedCount: number;
  uniqueTracks: number;
  artists: { name: string; count: number }[];
  genres: { name: string; count: number }[];
  tracks: { title: string; artist: string; count: number; reactions: number }[];
  months: { month: string; count: number }[];
  reactions: number;
  cutoff: string;
};
export type WrappedResponse =
  | { status: "ok"; wrapped: WrappedData }
  | { status: "choose"; candidates: WrappedPerson[] }
  | { status: "empty"; person: WrappedPerson; cutoff: string; message: string }
  | { status: "not_found"; message: string };

const normalize = (value: string) => value.normalize("NFKC").trim().replace(/^@/, "").toLocaleLowerCase();

export async function findWrapped(query: string, id?: string | null): Promise<WrappedResponse> {
  const data = JSON.parse(await readFile(path.join(process.cwd(), "data/runtime/wrapped-2026.json"), "utf8")) as { people: WrappedData[]; cutoff: string };
  const value = normalize(query);
  if (!id && (!value || value.length > 100)) return { status: "not_found", message: "Enter your Telegram display name or username." };
  const exact = data.people.filter(item => id ? item.person.id === id : normalize(item.person.name) === value);
  const matches = exact.length ? exact : id ? [] : data.people.filter(item => normalize(item.person.name).includes(value));
  if (!matches.length) return { status: "not_found", message: "No matching member found. Try your Telegram display name; usernames are only searchable when included in the display name." };
  if (matches.length > 1) return { status: "choose", candidates: matches.slice(0, 30).map(item => item.person) };
  const wrapped = matches[0];
  if (!wrapped.sharedCount) return { status: "empty", person: wrapped.person, cutoff: data.cutoff, message: `No music shares found for you in 2026 through ${data.cutoff}. Try another name.` };
  return { status: "ok", wrapped };
}
