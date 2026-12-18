import { ProjectLink } from "./project-link";
import { Portrait } from "./figure/portrait";
import { RollingStat } from "./rolling-stat";
import { PersonalMonthChart } from "./personal-month-chart";
import type { MembershipContent } from "./membership-card";
import type { FirstShareContent } from "./first-share-card";
import type { RankingContent } from "./ranking-card";
import { hasPreview, type StoryTrack } from "./story-audio";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import type { WrappedData } from "../../lib/wrapped";
import { GenrePrint, genrePrint } from "./genre-print";
import "./story-results.css";

const count = (n: number) => n.toLocaleString();
const displayDate = (value: string, day = false) => new Date(`${day ? value : `${value}-01`}T12:00:00Z`)
  .toLocaleDateString("en", { year: "numeric", month: "long", day: day ? "numeric" : undefined, timeZone: "UTC" });
const archiveEnd = (data: WrappedData) => data.cutoff ? ` Through ${displayDate(data.cutoff, true)}.` : "";
type StoryContent = { title: string | ReactElement | null; body: ReactNode };
type ResultStory = { id: string; share: string } & (StoryContent | { membership: MembershipContent } | { firstShare: FirstShareContent } | { ranking: RankingContent } | { genreMix: true });
type LeadStory = { id: string; leadsTo: string; beats: string[] };
type Chapter = ResultStory & { beats?: string[] };

const personalCredits = { title: 'Choral Chambers', artist: 'Christopher Larkin', deezerId: 3549763351 };
const groupCredits = { title: 'Outlaws From The West', artist: 'Woody Jackson', deezerId: 710015192 };
const groupTrackOverrides = new Map<number, StoryTrack & { artist: string }>([
  [1483825282, { title: 'Exit Music (For A Film)', artist: 'Radiohead', deezerId: 138539977 }],
  // Use the deluxe remaster's preview because the original catalog entry is excluded.
  [138539977, { title: 'Nothing Else Matters', artist: 'Metallica', deezerId: 1489944462 }],
  [1109739, { title: 'Flying', artist: 'Anathema', deezerId: 95960326 }],
  [1694786047, { title: 'Sweater Weather', artist: 'The Neighbourhood', deezerId: 66506871 }],
  [66506871, { title: 'Saaghi', artist: 'The Don', deezerId: 1694786047 }],
]);
const screensPerTrack = 5;
const songKey = (song: { title: string; artist: string | null }) =>
  `${song.artist?.trim().toLowerCase() ?? ''} / ${song.title.trim().toLowerCase()}`;

export function createSoundtrack(data: WrappedData, stories: (LeadStory | ResultStory)[]): StoryTrack[][] {
  const creditsTrack = data.scope === 'group' ? groupCredits : personalCredits;
  const tracks: (StoryTrack & { artist: string })[] = [];
  const ids = new Set([creditsTrack.deezerId]);
  const names = new Set([songKey(creditsTrack)]);
  const addTrack = (song: { title: string; artist: string; deezerId?: number }) => {
    const name = songKey(song);
    if (!hasPreview(song.deezerId) || ids.has(song.deezerId) || names.has(name)) return;
    ids.add(song.deezerId);
    names.add(name);
    tracks.push({ title: song.title, artist: song.artist, deezerId: song.deezerId });
  };
  const rankedSongs = data.scope !== 'group' && data.sharedCount === 0
    ? data.groupSoundtrack ?? []
    : data.tracks;
  for (const song of rankedSongs) {
    const groupOverride = data.scope === 'group' && song.deezerId ? groupTrackOverrides.get(song.deezerId) : undefined;
    addTrack(groupOverride ?? song);
  }
  // Fill missing slots from the most-reacted genre songs, leaving the displayed
  // ranking intact. Keep the rest as alternatives for unexpected playback errors.
  const rankedSlots = rankedSongs.filter(song => song.deezerId).length;
  const alternatives = [...data.genres.flatMap(genre => genre.topSongs ?? []),
    ...(data.biggestHit ? [data.biggestHit] : [])];
  for (const song of alternatives.sort((a, b) => b.reactions - a.reactions)) addTrack(song);
  const plannedCount = Math.min(rankedSlots || tracks.length, tracks.length);

  const first = data.firstShare;
  const openingTrack = data.scope !== 'group' && first?.title && hasPreview(first.deezerId) &&
    first.deezerId !== creditsTrack.deezerId &&
    songKey({ title: first.title, artist: first.artist }) !== songKey(creditsTrack)
    ? { title: first.title, artist: first.artist ?? '', deezerId: first.deezerId }
    : null;

  // Keep the question and its result together when distributing songs across chapters.
  const chapters: number[][] = [];
  const soundtrack: (StoryTrack | null)[] = stories.map(() => null);
  stories.forEach((story, index) => {
    const previous = stories[index - 1];
    if (story.id === 'credits') {
      soundtrack[index] = creditsTrack;
    } else if (previous && 'leadsTo' in previous && previous.leadsTo === story.id) {
      chapters[chapters.length - 1].push(index);
    } else {
      chapters.push([index]);
    }
  });
  const screenCount = chapters.reduce((total, chapter) => total + chapter.length, 0);
  const firstShareChapter = openingTrack
    ? chapters.findIndex(chapter => chapter.some(screen => stories[screen].id === 'first-share'))
    : -1;
  const blocks = Math.min(5, Math.max(plannedCount, openingTrack ? 1 : 0),
    chapters.length - Math.max(0, firstShareChapter), Math.max(1, Math.ceil(screenCount / screensPerTrack)));
  if (!blocks) return soundtrack.map(track => track ? [track] : []);
  // Substitute the first shared song for the opening block, then build toward the top remaining song.
  // If that song is already ranked, omit it from the later blocks.
  const orderedTracks = openingTrack
    ? [openingTrack, ...tracks.filter(track => track.deezerId !== openingTrack.deezerId &&
      songKey(track) !== songKey(openingTrack))
      .slice(0, blocks - 1).reverse()]
    : tracks.slice(0, blocks).reverse();
  let block = 0;
  let assigned = 0;
  chapters.forEach((chapter, index) => {
    const target = (block + 1) * screenCount / blocks;
    // Pick the chapter boundary nearest the ideal screen count, leaving one chapter per remaining block.
    if (index > 0 && (block > 0 || index > firstShareChapter) && block < blocks - 1 &&
      (chapters.length - index === blocks - block - 1 ||
        Math.abs(assigned - target) <= Math.abs(assigned + chapter.length - target))) block++;
    for (const screen of chapter) soundtrack[screen] = orderedTracks[block];
    assigned += chapter.length;
  });
  // Reserve two backups per song. Prefer songs outside the planned sequence,
  // then use another chapter's music if the recap has a small catalog.
  const planned = new Set(orderedTracks.map(track => track.deezerId));
  const pool = [...tracks.filter(track => !planned.has(track.deezerId) &&
    (!openingTrack || songKey(track) !== songKey(openingTrack))), ...orderedTracks];
  const options = new Map<number, StoryTrack[]>();
  for (const track of [...orderedTracks, creditsTrack]) {
    options.set(track.deezerId, [track, ...pool.filter(song => song.deezerId !== track.deezerId).slice(0, 2)]);
  }
  return soundtrack.map(track => track ? options.get(track.deezerId)! : []);
}

function firstShareStory(data: WrappedData): Chapter | null {
  const first = data.firstShare;
  if (!first) return null;
  const group = data.scope === 'group';
  const date = displayDate(first.date, true);
  const title = first.title || 'Track title unavailable';
  return {
    id: 'first-share',
    beats: group ? ['Who sent the first song', 'to Compusic?'] : ['Do you remember', 'the first song you sent?'],
    firstShare: { ...first, title, date, heading: group ? 'Our first song.' : undefined },
    share: `${group ? 'Compusic’s' : data.person.name + '’s'} first archived share · ${date}. ${title}${first.artist ? ` by ${first.artist}` : ''}.${first.sender ? ` Shared by ${first.sender.name}.` : ''}`,
  };
}

function musicRankings(data: WrappedData): Chapter[] {
  const { artists, tracks } = data;
  const group = data.scope === 'group';
  const prefix = `${data.person.name} · All Time.${archiveEnd(data)}\n`;
  const stories: Chapter[] = [];
  if (artists.length) stories.push({
    id: 'artists',
    beats: ["Of all the names in those shares,", "these kept coming back."],
    ranking: { kind: 'artists', entries: artists, heading: group ? 'Our top artists.' : undefined },
    share: `${prefix}Most shared artists: ${artists.map(a => `${a.name} (${a.count} shares)`).join(', ')}.`,
  });
  if (tracks.length) stories.push({
    id: 'songs',
    beats: ["Some tracks hit differently.", "Here’s what got the chat reacting."],
    ranking: {
      kind: 'songs',
      heading: group ? 'Our top songs.' : undefined,
      entries: tracks.map(({ title, artist, genre, coverUrl, deezerId, reactions, rank }) =>
        ({ name: title, artist, genre, imageUrl: coverUrl, deezerId, count: reactions, rank })),
    },
    share: `${prefix}Most reacted-to songs: ${tracks.map(t => `${t.title} by ${t.artist} (${t.reactions} reactions)`).join(', ')}.`,
  });
  if (data.genres.length && data.classifiedShares >= 10 && data.genreCoverage >= .6) {
    const genres = data.genres.slice(0, 3);
    stories.push({
      id: 'genres',
      beats: ["What kind of music", group ? "did we share most?" : "did you bring to the chat?"],
      genreMix: true,
      share: `${prefix}Genre recipe: ${genres.map(g => `${g.name} ${g.percent}%`).join(', ')} of genre-classified shares.`,
    });
  }
  return stories;
}

function monthStory(data: WrappedData): Chapter | null {
  if (!data.sharedCount || !data.months.length || (data.scope !== 'group' && data.months.length <= 12 && data.chapters.length)) return null;
  const busiest = [...data.months].sort((a, b) => b.count - a.count)[0];
  const peaks = data.months.filter(m => m.count === busiest.count);
  const peakLabel = peaks.length === 1 ? 'Busiest month' : `Busiest month (one of ${peaks.length} tied)`;
  return {
    id: 'month',
    beats: [data.scope === 'group' ? 'Here’s when we shared the most music.' : 'Here’s when you sent the most music.'],
    title: data.months.length > 12 ? 'Shares by month.' : peaks.length > 1 ? 'Busiest months.' : 'Busiest month.',
    body: <PersonalMonthChart months={data.months} busiest={busiest} />,
    share: `${data.person.name} · All Time.${archiveEnd(data)}\n${peakLabel} · ${displayDate(busiest.month)} · ${count(busiest.count)} music shares`,
  };
}

function RecapCard({ data }: { data: WrappedData }) {
  const { person, persona, artists, tracks, scope, memberCount } = data;
  const genre = data.genres[0]?.name;
  return <article className="cw-recap" style={{ "--ticket-ink": genrePrint(genre).paper } as CSSProperties}>
    <header>
      <GenrePrint genre={genre} />
      <span className="cw-recap-label">{scope === 'group' ? 'Group Wrapped' : 'Compusic Wrapped'} · All Time</span>
      <h1 className="cw-recap-name" dir="auto">{person.name}</h1>
      {scope !== 'group' && persona && <span className="cw-recap-persona">{persona.title}</span>}
    </header>
    <div className="cw-recap-stats">
      <span><b className="cw-number"><RollingStat value={data.sharedCount} /></b>music shares</span>
      <span><b className="cw-number"><RollingStat value={data.reactions} /></b>reactions</span>
    </div>
    {(artists[0] || tracks[0]) && <dl className="cw-recap-picks">
      {artists[0] && <div><dt>Top artist</dt><dd dir="auto">{artists[0].name}</dd></div>}
      {tracks[0] && <div><dt>Most reacted-to song</dt><dd dir="auto">{tracks[0].title}</dd></div>}
    </dl>}
    {scope === 'group' && memberCount !== undefined &&
      <div className="cw-recap-label">{count(memberCount)} contributors · {count(data.uniqueTracks)} different tracks</div>}
  </article>;
}

export const creators = [
  {
    name: "Barbod Coliaie",
    photo: "/wrapped/credits/barbod.webp",
    links: [
      ["GitHub", "https://github.com/barbodak"],
      ["Telegram", "https://t.me/theboblog"],
    ],
  },
  {
    name: "Kiyarash N. Farahani",
    photo: "/wrapped/credits/kiyarash.webp",
    links: [
      ["GitHub", "https://github.com/KiyarashFarahani"],
      ["Telegram", "https://t.me/theHanezeveCaradhina"],
    ],
  },
];

function SocialIcon({ label }: { label: string }) {
  if (label === "GitHub") return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.1c-3.1.68-3.76-1.32-3.76-1.32-.5-1.3-1.24-1.64-1.24-1.64-1.01-.7.08-.69.08-.69 1.12.08 1.7 1.15 1.7 1.15.99 1.7 2.6 1.21 3.23.93.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.11-1.45 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3.01 0 4.29-2.61 5.23-5.1 5.51.4.35.75 1.02.75 2.06v3.05c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg>;
  if (label === "Telegram") return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m23.5 2.3-3.6 18.1c-.27 1.28-1 1.6-2.03 1l-5.6-4.13-2.7 2.6c-.3.3-.55.55-1.13.55l.4-5.7L19.2 5.3c.4-.36-.08-.56-.62-.2L6.65 12.5 1.1 10.76C-.1 10.39-.12 9.56 1.37 9L22.1 1.02c.96-.36 1.8.23 1.4 1.28Z"/></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.9 2h3.3l-7.2 8.25L23.5 22h-6.7l-5.25-6.86L5.55 22H2.2l7.7-8.8L1.7 2h6.9l4.75 6.28Zm-1.18 17.9h1.83L7.56 4H5.6Z"/></svg>;
}

function Credits({ onHome, exporting }: { onHome?: () => void; exporting?: boolean }) {
  return <div className="cw-credits-wrap">
    <ul className="cw-credits">
      {creators.map(({ name, photo, links }) => <li key={name}>
        <img src={photo} alt="" width={320} height={320} />
        <h2>{name}</h2>
        <div className="cw-credit-links">
          {links.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noopener noreferrer"
            aria-label={label === "Telegram" ? `${name}’s Telegram channel` : `${name} on ${label}`}><SocialIcon label={label} /></a>)}
        </div>
      </li>)}
    </ul>
    {!exporting && <div className="cw-credits-actions">
      <ProjectLink credits />
      {onHome && <button className="cw-credits-home" onClick={onHome}>Return home</button>}
    </div>}
  </div>;
}

export function createStories(data: WrappedData): (LeadStory | ResultStory)[] {
  const chapters = data.scope === 'group' ? createGroupStories(data) : createPersonalStories(data);
  chapters.push({
    id: 'credits',
    title: 'Brought to you by',
    body: <Credits onHome={() => window.location.assign("/")} />,
    share: 'Compusic Wrapped was brought to you by Kiyarash N. Farahani and Barbod Coliaie.',
  });
  return chapters.flatMap(({ id, beats, ...result }): (LeadStory | ResultStory)[] =>
    beats ? [{ id: `lead-${id}`, leadsTo: id, beats }, { id, ...result }] : [{ id, ...result }]);
}

function createPersonalStories(data: WrappedData): Chapter[] {
  const { person, artists, tracks, reactionPeople: reactions, biggestHit: hit, twin, standout, persona } = data;
  const name = person.name;
  const recap = `${name}’s Compusic Wrapped · All Time: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.reactions)} reactions received.${artists[0] ? ` Top artist: ${artists[0].name}.` : ''}${tracks[0] ? ` Most reacted-to song: ${tracks[0].title}.` : ''}${persona ? ` ${persona.title}.` : ''}${standout ? ` ${standout.value} ${standout.label}.` : ''}${archiveEnd(data)}`;
  const stories: Chapter[] = [{ id: 'welcome', title: `Welcome,\n${name}`, body: null, share: recap }];
  function add(id: string, beats: string[], title: StoryContent["title"], body: ReactNode, share: string) {
    stories.push({ id, beats, title, body, share: `${name} · All Time.${archiveEnd(data)}\n${share}` });
  }
  if (data.membership && data.cutoff) {
    const { date, days, source } = data.membership;
    const joined = source === 'joined';
    const start = displayDate(date, true);
    const unit = days === 1 ? 'day' : 'days';
    const label = joined ? 'since you joined' : 'since your first recorded activity';
    const opening = joined ? 'You joined Compusic' : 'Your first recorded activity was';
    const cutoff = displayDate(data.cutoff, true);
    const [durationUnit, daysPerUnit] = days >= 365 ? ['year', 365] : days >= 30 ? ['month', 30] : ['week', 7];
    const duration = new Intl.NumberFormat('en', {
      style: 'unit', unit: durationUnit, unitDisplay: 'long', maximumFractionDigits: 1,
    }).format(days / daysPerUnit);
    stories.push({
      id: 'membership',
      beats: ['Let’s go back', 'to your first days in the chat.'],
      membership: {
        opening, days, ending: `${unit} ago`,
        tagline: days >= 7 ? `About ${duration} as of ${cutoff}.` : `From ${start} to ${cutoff}.`,
      },
      share: `${name} · All Time.${archiveEnd(data)}\n${joined ? 'Joined' : 'First recorded activity'}: ${start}. ${count(days)} ${unit} ${label}.`,
    });
  }
  const firstShare = firstShareStory(data);
  if (firstShare) stories.push(firstShare);
  if (data.sharedCount) add('shares', ["How many songs", "did you send us?"], <span className="cw-number"><RollingStat value={data.sharedCount} /></span>, <><h2>music shares.</h2><p><RollingStat value={data.uniqueTracks} /> different tracks.</p></>, `${count(data.sharedCount)} music shares. ${count(data.uniqueTracks)} different tracks.`);
  stories.push(...musicRankings(data));
  if (data.chapters.length) add('chapters', ["Over time,", "the names in your shares started to change."], 'Your music,\nin chapters.', <ol className="cw-chapters">{data.chapters.map(c => <li key={c.start}><span>{displayDate(c.start)}{c.start !== c.end ? ` – ${displayDate(c.end)}` : ''}</span><strong dir="auto">{c.artist}</strong><small><RollingStat value={c.count} /> shares</small></li>)}</ol>, data.chapters.map(c => `${displayDate(c.start)}–${displayDate(c.end)}: ${c.artist}`).join('; '));
  const month = monthStory(data);
  if (month) stories.push(month);
  if (hit && !data.hitMerged) stories.push({
    id: 'hit',
    beats: ["A lot of songs got reactions.", "One share stood out."],
    ranking: {
      kind: 'songs',
      compact: true,
      heading: hit.tied ? 'A tied top hit.' : 'Your biggest hit.',
      entries: [{ name: hit.title, artist: hit.artist, genre: hit.genre, deezerId: hit.deezerId, count: hit.reactions, rank: 1 }],
    },
    share: `${hit.title} by ${hit.artist}: ${hit.reactions} reactions on one share${hit.tied ? ' (tied biggest hit)' : ''}.`,
  });
  if (data.reactions) {
    const heading = `You got ${count(data.reactions)} reactions.`;
    const beats = ["You brought the music.", "The chat had a response."];
    const share = `${data.reactions} total reactions received.${reactions.received.length ? ` Most recorded reactions from: ${reactions.received.map(p => `${p.name} (${p.count})`).join(', ')}.` : ''}`;
    if (reactions.received.length) stories.push({
      id: 'received', beats,
      ranking: {
        kind: 'people', heading,
        entries: reactions.received.map((p, i) => ({ name: p.name, portrait: p.portrait, count: p.count, rank: i + 1 })),
      },
      share: `${name} · All Time.${archiveEnd(data)}\n${share}`,
    });
    else add('received', beats, heading, null, share);
  }
  if (reactions.givenCount) {
    const heading = `You gave ${count(reactions.givenCount)} reactions.`;
    const beats = ["And when someone else hit send,", "you were there to react, too."];
    const share = `${reactions.givenCount} recorded reactions given.${reactions.given.length ? ` Most recorded reactions to: ${reactions.given.map(p => `${p.name} (${p.count})`).join(', ')}.` : ''}`;
    if (reactions.given.length) stories.push({
      id: 'given', beats,
      ranking: {
        kind: 'people', heading,
        entries: reactions.given.map((p, i) => ({ name: p.name, portrait: p.portrait, count: p.count, rank: i + 1 })),
      },
      share: `${name} · All Time.${archiveEnd(data)}\n${share}`,
    });
    else add('given', beats, heading, null, share);
  }
  if (twin) add('twin', ["Somewhere in the chat,", "someone was on your wavelength."], twin.mutual ? 'Your musical\ntwin.' : 'Closest musical\nmatch.', <>{twin.person.portrait !== undefined && <Portrait slot={twin.person.portrait} />}<h2 className="cw-match-name" dir="auto">{twin.person.name}</h2><p><RollingStat value={twin.sharedArtistCount} /> artists in common{twin.sharedTracks ? <> · <RollingStat value={twin.sharedTracks} /> shared tracks</> : null}.</p><ul className="cw-tags">{twin.sharedArtists.map(a => <li key={a} dir="auto">{a}</li>)}</ul></>, `${twin.mutual ? 'Musical twin' : 'Closest musical match'}: ${twin.person.name}. Shared artists include ${twin.sharedArtists.join(', ')}.`);
  if (standout) {
    // The recurring-favorite stat names the artist in its detail.
    const detail = standout.label === 'months with the same favorite' ? standout.detail : null;
    add('standout', ["There’s one more thing", "that made your shares stand out."], 'Your standout\nstat.', <><div className="cw-stat"><span className="cw-number"><RollingStat value={standout.value} /></span><span className="cw-stat-label">{standout.label}</span></div>{detail && <p>{detail}</p>}</>, `${standout.value} ${standout.label}.${detail ? ` ${detail}` : ""}`);
  }
  if (persona) add('persona', ["You brought something of your own", "to the group’s mix."], persona.title,
    <ul className="cw-evidence">{persona.evidence.map(fact => {
      const match = /^(\d+) (.+)$/.exec(fact);
      return <li key={fact} dir="auto">{match
        ? <><span className="cw-number"><RollingStat value={Number(match[1])} /></span> {match[2]}</>
        : fact}</li>;
    })}</ul>, `${persona.title}. ${persona.evidence.join('. ')}.`);
  add('recap', data.figure ? ["One last thing.", "We made you something."] : ["Take one last look.", "Here’s your music in a single frame."],
    null, data.figure ? null : <RecapCard data={data} />, recap);
  return stories;
}

function createGroupStories(data: WrappedData): Chapter[] {
  const summary = `Compusic Wrapped · All Time: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.memberCount ?? 0)} contributors and ${count(data.reactions)} reactions.${archiveEnd(data)}`;
  const stories: Chapter[] = [];
  const add = (id: string, beats: string[], title: StoryContent["title"], body: ReactNode) => stories.push({ id, beats, title, body, share: summary });
  const welcome = ["One chat.", "Everyone who pressed send."];
  if (data.membership) {
    const { date, days } = data.membership;
    const start = displayDate(date, true);
    stories.push({
      id: 'welcome',
      beats: welcome,
      membership: {
        opening: 'Compusic has been here for',
        days,
        ending: days === 1 ? 'day on record.' : 'days on record.',
        tagline: `Our recorded history began on ${start}.`,
      },
      share: `Compusic’s recorded history began on ${start}, ${count(days)} ${days === 1 ? 'day' : 'days'} before the archive cutoff.${archiveEnd(data)}`,
    });
  } else add('welcome', welcome, 'Our story,\nin music.', null);
  add('shares', ["How many songs", "did we send?"], <span className="cw-number"><RollingStat value={data.sharedCount} /></span>, <><h2>music shares.</h2><p><RollingStat value={data.memberCount ?? 0} /> contributors.<br /><RollingStat value={data.uniqueTracks} /> different tracks.</p></>);
  const firstShare = firstShareStory(data);
  if (firstShare) stories.push(firstShare);
  stories.push(...musicRankings(data));
  const month = monthStory(data);
  if (month) stories.push(month);
  add('received', ["The music kept coming.", "The chat kept reacting."], <span className="cw-number"><RollingStat value={data.reactions} /></span>, <h2>reactions on shares.</h2>);
  if (data.reactionLeaders) {
    const { reactors, receivers } = data.reactionLeaders;
    for (const { id, heading, leaders } of [
      { id: 'top-reactors', heading: 'Who reacted the most?', leaders: reactors },
      { id: 'top-receivers', heading: 'Who got the most reactions?', leaders: receivers },
    ]) {
      if (!leaders.length) continue;
      stories.push({
        id,
        ranking: {
          kind: 'people', heading,
          entries: leaders.map(({ name, count, portrait }, i) => ({ name, count, portrait, rank: i + 1 })),
        },
        share: `${heading} ${leaders.map(person => `${person.name} (${count(person.count)})`).join(', ')}.${archiveEnd(data)}`,
      });
    }
  }
  if (data.crowd) stories.push({ id: 'crowd', title: null, body: null, share: summary });
  add('recap', ["And that was", "Compusic Wrapped."], null, null);
  return stories;
}
