import { Portrait } from "./figure/portrait";
import { RollingStat } from "./rolling-stat";
import { PersonalMonthChart } from "./personal-month-chart";
import type { MembershipContent } from "./membership-card";
import type { FirstShareContent } from "./first-share-card";
import type { RankingContent } from "./ranking-card";
import { type StoryTrack } from "./story-audio";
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

export function storyTrack(data: WrappedData, chapter: string | undefined, genreIndex = 0): StoryTrack | null {
  if (chapter === 'genres') {
    const song = data.genres[genreIndex]?.topSongs?.find(track => track.deezerId);
    return song?.deezerId ? { title: song.title, deezerId: song.deezerId } : null;
  }
  const [top, opener, closer] = data.tracks.filter((track): track is WrappedData['tracks'][number] & StoryTrack => Boolean(track.deezerId));
  const hit = data.biggestHit?.deezerId ? { title: data.biggestHit.title, deezerId: data.biggestHit.deezerId } : null;
  if (chapter === 'first-share' && data.firstShare?.deezerId && data.firstShare.title) {
    return { title: data.firstShare.title, deezerId: data.firstShare.deezerId };
  }
  if (chapter === 'welcome' || chapter === 'shares' || chapter === 'artists') return opener ?? top ?? hit;
  if (chapter === 'hit' || chapter === 'received' || chapter === 'given') return hit ?? top ?? null;
  if (chapter === 'twin' || chapter === 'standout' || chapter === 'persona' || chapter === 'recap') return closer ?? opener ?? top ?? hit;
  return top ?? hit;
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
  const { artists, tracks, biggestHit: hit } = data;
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
      note: data.hitMerged ? hit?.tied ? 'First track also tied for biggest single-share hit.' : 'First track was also the biggest single-share hit.' : undefined,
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

export function createStories(data: WrappedData): (LeadStory | ResultStory)[] {
  const chapters = data.scope === 'group' ? createGroupStories(data) : createPersonalStories(data);
  return chapters.flatMap(({ id, beats, ...result }): (LeadStory | ResultStory)[] =>
    beats ? [{ id: `lead-${id}`, leadsTo: id, beats }, { id, ...result }] : [{ id, ...result }]);
}

function createPersonalStories(data: WrappedData): Chapter[] {
  const { person, artists, tracks, reactionPeople: reactions, biggestHit: hit, twin, standout, persona } = data;
  const name = person.name;
  const recap = `${name}’s Compusic Wrapped · All Time: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.reactions)} reactions received.${artists[0] ? ` Top artist: ${artists[0].name}.` : ''}${tracks[0] ? ` Most reacted-to song: ${tracks[0].title}.` : ''}${persona ? ` ${persona.title}.` : ''}${standout ? ` ${standout.value} ${standout.label}.` : ''}${archiveEnd(data)}`;
  const stories: Chapter[] = [{ id: 'welcome', title: `Welcome,\n${name}`, body: person.portrait !== undefined ? <Portrait slot={person.portrait} /> : null, share: recap }];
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
    const share = `${data.reactions} total reactions received.${reactions.received.length ? ` Most recorded reactions from: ${reactions.received.map(p => `${p.name} (${p.count})`).join(', ')}. People rankings may be incomplete.` : ''}`;
    if (reactions.received.length) stories.push({
      id: 'received', beats,
      ranking: {
        kind: 'people', heading,
        entries: reactions.received.map((p, i) => ({ name: p.name, portrait: p.portrait, count: p.count, rank: i + 1 })),
        note: reactions.complete ? undefined : 'Some reactor identities are missing.',
      },
      share: `${name} · All Time.${archiveEnd(data)}\n${share}`,
    });
    else add('received', beats, heading, reactions.complete ? null : <p className="cw-footnote">Some reactor identities are missing.</p>, share);
  }
  if (reactions.givenCount) {
    const heading = `You gave ${count(reactions.givenCount)} reactions.`;
    const beats = ["And when someone else hit send,", "you were there to react, too."];
    const note = `Recorded across ${count(reactions.givenPosts)} ${reactions.givenPosts === 1 ? 'post' : 'posts'} from ${count(reactions.givenPeople)} ${reactions.givenPeople === 1 ? 'person' : 'people'}.`;
    const share = `${reactions.givenCount} recorded reactions given. Most recorded reactions to: ${reactions.given.map(p => `${p.name} (${p.count})`).join(', ')}. Records may be incomplete.`;
    if (reactions.given.length) stories.push({
      id: 'given', beats,
      ranking: {
        kind: 'people', heading,
        entries: reactions.given.map((p, i) => ({ name: p.name, portrait: p.portrait, count: p.count, rank: i + 1 })),
        note,
      },
      share: `${name} · All Time.${archiveEnd(data)}\n${share}`,
    });
    else add('given', beats, heading, <p className="cw-footnote">{note}</p>, share);
  }
  if (twin) add('twin', ["Somewhere in the chat,", "someone was on your wavelength."], twin.mutual ? 'Your musical\ntwin.' : 'Closest musical\nmatch.', <>{twin.person.portrait !== undefined && <Portrait slot={twin.person.portrait} />}<h2 className="cw-match-name" dir="auto">{twin.person.name}</h2><p><RollingStat value={twin.sharedArtistCount} /> artists in common{twin.sharedTracks ? <> · <RollingStat value={twin.sharedTracks} /> shared tracks</> : null}.</p><ul className="cw-tags">{twin.sharedArtists.map(a => <li key={a} dir="auto">{a}</li>)}</ul></>, `${twin.mutual ? 'Musical twin' : 'Closest musical match'}: ${twin.person.name}. Shared artists include ${twin.sharedArtists.join(', ')}.`);
  if (standout) add('standout', ["There’s one more thing", "that made your shares stand out."], 'Your standout\nstat.', <><div className="cw-stat"><span className="cw-number"><RollingStat value={standout.value} /></span><span className="cw-stat-label">{standout.label}</span></div><p>{standout.detail}</p></>, `${standout.value} ${standout.label}. ${standout.detail}`);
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
  } else add('welcome', welcome, 'Our story,\nin music.', data.cutoff && <p className="cw-footnote">Through {displayDate(data.cutoff, true)}</p>);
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
  add('recap', ["And that was", "Compusic Wrapped."], null, <RecapCard data={data} />);
  return stories;
}
