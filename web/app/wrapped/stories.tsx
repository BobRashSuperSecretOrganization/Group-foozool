import { RankArt } from "./recap-art";
import { RollingStat } from "./rolling-stat";
import { PersonalMonthChart } from "./personal-month-chart";
import type { MembershipContent } from "./membership-card";
import type { FirstShareContent } from "./first-share-card";
import type { RankingContent } from "./ranking-card";
import { PlayTrack, PreviewCredit, type StoryTrack } from "./story-audio";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import type { WrappedData } from "../../lib/wrapped";

const count = (n: number) => n.toLocaleString();
const displayDate = (value: string, day = false) => new Date(`${day ? value : `${value}-01`}T12:00:00Z`)
  .toLocaleDateString("en", { year: "numeric", month: "long", day: day ? "numeric" : undefined, timeZone: "UTC" });
const archiveEnd = (data: WrappedData) => data.cutoff ? ` Through ${displayDate(data.cutoff, true)}.` : "";
type StoryContent = { title: string | ReactElement; body: ReactNode };
type ResultStory = { id: string; share: string } & (StoryContent | { membership: MembershipContent } | { firstShare: FirstShareContent } | { ranking: RankingContent });
type LeadStory = { id: string; leadsTo: string; beats: string[] };
type Chapter = ResultStory & { beats?: string[] };

export function storyTrack(data: WrappedData, chapter: string | undefined): StoryTrack | null {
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

function TrackRanking({ tracks }: { tracks: WrappedData['tracks'] }) {
  const ranking = <ol className="cw-ranking cw-tracks">{tracks.map((track, i) => {
    const cover = <RankArt artist={track.artist} title={track.title} imageUrl={track.coverUrl} />;
    return <li key={i} data-rank={track.rank}>
      {track.deezerId ? <PlayTrack id={track.deezerId} title={track.title}>{cover}</PlayTrack> : cover}
      <span dir="auto">{track.title}<small dir="auto">{track.artist}</small></span>
      <small><RollingStat value={track.reactions} /> reactions</small>
    </li>;
  })}</ol>;
  return <>{ranking}{tracks.some(track => track.deezerId) && <PreviewCredit />}</>;
}

function ShareChart({ months, annual }: { months: WrappedData["months"]; annual: boolean }) {
  const totals = new Map<string, number>();
  for (const { month, count } of months) {
    const key = annual ? month.slice(0, 4) : month;
    totals.set(key, (totals.get(key) ?? 0) + count);
  }
  const peak = Math.max(0, ...totals.values());
  const values = Array.from(totals, ([key, count]) => ({
    key, count, label: annual ? key : displayDate(key), isPeak: peak > 0 && count === peak,
  }));
  const description = values.map(m =>
    `${m.label}: ${count(m.count)} ${m.count === 1 ? 'share' : 'shares'}${m.isPeak ? ' (peak)' : ''}`
  ).join(', ');

  return <>
    <div className="cw-months" role="img" aria-label={`Music shares by ${annual ? 'year' : 'month'}. ${description}.`}>
      {values.map(m => <div key={m.key} className={m.isPeak ? 'cw-month-peak' : undefined}>
        <i style={{ height: `${peak ? m.count / peak * 100 : 0}%` }} />
        {m.isPeak && <b className="cw-month-count" data-long={count(m.count).length > 5 || undefined}><RollingStat value={m.count} /></b>}
        <span>{annual ? m.label : m.label.slice(0, 3)}</span>
      </div>)}
    </div>
  </>;
}

function firstShareStory(data: WrappedData): Chapter | null {
  const first = data.firstShare;
  if (!first) return null;
  const group = data.scope === 'group';
  const date = displayDate(first.date, true);
  const title = first.title || 'Track title unavailable';
  const chapter = {
    id: 'first-share',
    beats: group ? ['Every soundtrack has a first track.'] : ['Do you remember', 'the first song you sent?'],
    share: `${group ? 'Compusic’s' : data.person.name + '’s'} first archived share · ${date}. ${title}${first.artist ? ` by ${first.artist}` : ''}.`,
  };
  if (!group) return { ...chapter, firstShare: { ...first, title, date } };
  return {
    ...chapter,
    title: 'Our first song.',
    body: <div className="cw-hit"><h2 dir="auto">{title}</h2>{first.artist && <p dir="auto">{first.artist}</p>}<span>First archived share · {date}</span>
      {first.deezerId && first.title && <><PlayTrack id={first.deezerId} title={first.title} /><PreviewCredit /></>}
    </div>,
  };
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
  const stories: Chapter[] = [{ id: 'welcome', title: `Welcome, ${name}`, body: null, share: recap }];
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
  const personalShare = `${name} · All Time.${archiveEnd(data)}\n`;
  if (artists.length) stories.push({
    id: 'artists',
    beats: ["Of all the names in those shares,", "these kept coming back."],
    ranking: { kind: 'artists', entries: artists },
    share: `${personalShare}Most shared artists: ${artists.map(a => `${a.name} (${a.count} shares)`).join(', ')}.`,
  });
  if (tracks.length) stories.push({
    id: 'songs',
    beats: ["Some tracks hit differently.", "Here’s what got the chat reacting."],
    ranking: {
      kind: 'songs',
      entries: tracks.map(({ title, artist, coverUrl, deezerId, reactions, rank }) =>
        ({ name: title, artist, imageUrl: coverUrl, deezerId, count: reactions, rank })),
      note: data.hitMerged ? hit?.tied ? 'First track also tied for biggest single-share hit.' : 'First track was also the biggest single-share hit.' : undefined,
    },
    share: `${personalShare}Most reacted-to songs: ${tracks.map(t => `${t.title} by ${t.artist} (${t.reactions} reactions)`).join(', ')}.`,
  });
  if (data.classifiedShares >= 10 && data.genreCoverage >= .6) {
    const genres = data.genres.slice(0, 3);
    add('genres', ["What kind of music", "did you bring to the chat?"], 'Your genre\nmix.', <>
      <ul className="cw-genres">
        {genres.map(({ name, percent }) => <li key={name}>
          <div><strong dir="auto">{name}</strong><span><RollingStat value={percent} />%</span></div>
          <div className="cw-genre-bar cw-genre-bar-split" style={{ '--genre-share': `${percent}%` } as CSSProperties} aria-hidden="true"><i /></div>
        </li>)}
      </ul>
      <p className="cw-footnote">Of <RollingStat value={data.classifiedShares} /> classified shares.</p>
    </>, `Genre recipe: ${genres.map(g => `${g.name} ${g.percent}%`).join(', ')} of genre-classified shares.`);
  }
  if (data.chapters.length) add('chapters', ["Over time,", "the names in your shares started to change."], 'Your music,\nin chapters.', <ol className="cw-chapters">{data.chapters.map(c => <li key={c.start}><span>{displayDate(c.start)}{c.start !== c.end ? ` – ${displayDate(c.end)}` : ''}</span><strong dir="auto">{c.artist}</strong><small><RollingStat value={c.count} /> shares</small></li>)}</ol>, data.chapters.map(c => `${displayDate(c.start)}–${displayDate(c.end)}: ${c.artist}`).join('; '));
  if (data.sharedCount && (data.months.length > 12 || !data.chapters.length)) {
    const busiest = [...data.months].sort((a, b) => b.count - a.count)[0];
    const peaks = data.months.filter(m => m.count === busiest.count);
    const peakLabel = peaks.length === 1 ? 'Busiest month' : `Busiest month (one of ${peaks.length} tied)`;
    const peak = `${peakLabel} · ${displayDate(busiest.month)} · ${count(busiest.count)} music shares`;
    add('month', ['Here’s when you sent the most music.'], data.months.length > 12 ? 'Shares by month.' : peaks.length > 1 ? 'Busiest months.' : 'Busiest month.',
      <PersonalMonthChart months={data.months} busiest={busiest} />, peak);
  }
  if (hit && !data.hitMerged) add('hit', ["A lot of songs got reactions.", "One share stood out."], hit.tied ? 'A tied top hit.' : 'Your biggest hit.', <><div className="cw-hit"><h2 dir="auto">{hit.title}</h2><p dir="auto">{hit.artist}</p><strong><RollingStat value={hit.reactions} /></strong><span>reactions on one share · {displayDate(hit.month)}</span>{hit.deezerId && <><PlayTrack id={hit.deezerId} title={hit.title} /><PreviewCredit /></>}</div></>, `${hit.title} by ${hit.artist}: ${hit.reactions} reactions on one share${hit.tied ? ' (tied biggest hit)' : ''}.`);
  if (data.reactions) {
    const heading = `You got ${count(data.reactions)} reactions.`;
    const beats = ["You brought the music.", "The chat had a response."];
    const share = `${data.reactions} total reactions received.${reactions.received.length ? ` Most recorded reactions from: ${reactions.received.map(p => `${p.name} (${p.count})`).join(', ')}. People rankings may be incomplete.` : ''}`;
    if (reactions.received.length) stories.push({
      id: 'received', beats,
      ranking: {
        kind: 'people', heading,
        entries: reactions.received.map((p, i) => ({ name: p.name, count: p.count, rank: i + 1 })),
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
        entries: reactions.given.map((p, i) => ({ name: p.name, count: p.count, rank: i + 1 })),
        note,
      },
      share: `${name} · All Time.${archiveEnd(data)}\n${share}`,
    });
    else add('given', beats, heading, <p className="cw-footnote">{note}</p>, share);
  }
  if (twin) add('twin', ["Somewhere in the chat,", "someone was on your wavelength."], twin.mutual ? 'Your musical\ntwin.' : 'Closest musical\nmatch.', <><h2 className="cw-match-name" dir="auto">{twin.person.name}</h2><p><RollingStat value={twin.sharedArtistCount} /> artists in common{twin.sharedTracks ? <> · <RollingStat value={twin.sharedTracks} /> shared tracks</> : null}.</p><ul className="cw-tags">{twin.sharedArtists.map(a => <li key={a} dir="auto">{a}</li>)}</ul></>, `${twin.mutual ? 'Musical twin' : 'Closest musical match'}: ${twin.person.name}. Shared artists include ${twin.sharedArtists.join(', ')}.`);
  if (standout) add('standout', ["There’s one more thing", "that made your shares stand out."], 'Your standout\nstat.', <><div className="cw-stat"><RollingStat value={standout.value} /><span className="cw-stat-label">{standout.label}</span></div><p>{standout.detail}</p></>, `${standout.value} ${standout.label}. ${standout.detail}`);
  if (persona) add('persona', ["You brought something of your own", "to the group’s mix."], persona.title, <ul className="cw-evidence">{persona.evidence.map(fact => <li key={fact} dir="auto">{fact}</li>)}</ul>, `${persona.title}. ${persona.evidence.join('. ')}.`);
  add('recap', ["Take one last look.", "Here’s your music in a single frame."], 'Your recap.', <div className="cw-recap"><div className="cw-recap-name"><strong dir="auto">{name}</strong></div>{persona && <span className="cw-recap-persona">{persona.title}</span>}<div className="cw-recap-stats"><span><b><RollingStat value={data.sharedCount} /></b>shares</span><span><b><RollingStat value={data.reactions} /></b>reactions</span></div>{artists[0] && <p>Top artist<strong dir="auto">{artists[0].name}</strong></p>}{tracks[0] && <p>Most reacted-to song<strong dir="auto">{tracks[0].title}</strong></p>}</div>, recap);
  return stories;
}

function createGroupStories(data: WrappedData): Chapter[] {
  const summary = `Compusic Wrapped · All Time: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.memberCount ?? 0)} contributors and ${count(data.reactions)} reactions.${archiveEnd(data)}`;
  const stories: Chapter[] = [];
  const add = (id: string, beats: string[], title: StoryContent["title"], body: ReactNode) => stories.push({ id, beats, title, body, share: summary });
  add('welcome', ["One chat.", "Years of music.", "Everyone who pressed send."], 'Our story,\nin music.', data.cutoff && <p className="cw-footnote">Through {displayDate(data.cutoff, true)}</p>);
  add('shares', ["Every track somebody sent", "became part of our story."], <span className="cw-number"><RollingStat value={data.sharedCount} /></span>, <><h2>music shares.</h2><p><RollingStat value={data.memberCount ?? 0} /> contributors.<br /><RollingStat value={data.uniqueTracks} /> different tracks.</p></>);
  const firstShare = firstShareStory(data);
  if (firstShare) stories.push(firstShare);
  if (data.artists.length) add('artists', ["Of all the names in those shares,", "these kept coming back."], 'Our top\nartists.', <ol className="cw-ranking">{data.artists.map(a => <li key={a.name} data-rank={a.rank}><RankArt artist={a.name} imageUrl={a.imageUrl} /><span dir="auto">{a.name}</span><small><RollingStat value={a.count} /> shares</small></li>)}</ol>);
  if (data.tracks.length) add('songs', ["Some tracks got a bigger response.", "The chat made its favorites clear."], 'Our top\nsongs.', <TrackRanking tracks={data.tracks} />);
  if (data.classifiedShares >= 10 && data.genreCoverage >= .6) add('genres', ["One track gives you a sound.", "Taken together, the shares give you ours."], 'Our genre\nmix.', <><ul className="cw-genres">{data.genres.slice(0, 5).map(g => <li key={g.name}><div><span>{g.name}</span><strong><RollingStat value={g.percent} />%</strong></div><div className="cw-genre-bar"><i style={{ width: `${g.percent}%` }} /></div></li>)}</ul><p className="cw-footnote">Of <RollingStat value={data.classifiedShares} /> classified shares.</p></>);
  const annual = data.months.length > 12;
  if (data.sharedCount) add('month', ['Here’s how our music archive grew.'], annual ? 'Shares by year.' : 'Shares by month.', <ShareChart months={data.months} annual={annual} />);
  add('received', ["The music kept coming.", "The chat kept reacting."], <span className="cw-number"><RollingStat value={data.reactions} /></span>, <h2>reactions on shares.</h2>);
  add('recap', ["Put it all together.", "Here’s the soundtrack we made as a group."], 'Group recap.', <div className="cw-recap"><div className="cw-recap-stats"><span><b><RollingStat value={data.sharedCount} /></b>shares</span><span><b><RollingStat value={data.uniqueTracks} /></b>tracks</span></div><p><RollingStat value={data.memberCount ?? 0} /> contributors · <RollingStat value={data.reactions} /> reactions</p></div>);
  return stories;
}
