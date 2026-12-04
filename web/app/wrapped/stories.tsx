import { RankArt } from "./recap-art";
import { RollingStat } from "./rolling-stat";
import { PlayTrack, PreviewCredit, type StoryTrack } from "./story-audio";
import type { ReactElement, ReactNode } from "react";
import type { WrappedData } from "../../lib/wrapped";

const count = (n: number) => n.toLocaleString();
export const monthName = (value: string) => new Date(`${value}-01T12:00:00Z`).toLocaleDateString("en", { month: "long", timeZone: "UTC" });
type ResultStory = { id: string; title: string | ReactElement; body: ReactNode; share: string };
type LeadStory = { id: string; leadsTo: string; beats: string[] };
type Chapter = ResultStory & { beats: string[] };

export function storyTrack(data: WrappedData, chapter: string | undefined): StoryTrack | null {
  const [top, opener, closer] = data.tracks.filter((track): track is WrappedData['tracks'][number] & StoryTrack => Boolean(track.deezerId));
  const hit = data.biggestHit?.deezerId ? { title: data.biggestHit.title, deezerId: data.biggestHit.deezerId } : null;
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

function MonthChart({ months }: { months: WrappedData["months"] }) {
  if (!months.length) return <p>No monthly share counts are available.</p>;

  const peak = Math.max(...months.map(m => m.count));
  const values = months.map(m => ({
    ...m,
    label: monthName(m.month),
    isPeak: peak > 0 && m.count === peak
  }));
  const description = values.map(m =>
    `${m.label}: ${count(m.count)} ${m.count === 1 ? 'share' : 'shares'}${m.isPeak ? ' (peak)' : ''}`
  ).join(', ');

  return <>
    <div className="cw-months" role="img" aria-label={`Music shares by month. ${description}.`}>
      {values.map(m => <div key={m.month} className={m.isPeak ? 'cw-month-peak' : undefined}>
        <i style={{ height: `${peak ? m.count / peak * 100 : 0}%` }} />
        {m.isPeak && <b className="cw-month-count" data-long={count(m.count).length > 5 || undefined}><RollingStat value={m.count} /></b>}
        <span>{m.label.slice(0, 3)}</span>
      </div>)}
    </div>
    {peak === 0 && <p>No music shares in these months.</p>}
  </>;
}

export function createStories(data: WrappedData): (LeadStory | ResultStory)[] {
  const chapters = data.scope === 'group' ? createGroupStories(data) : createPersonalStories(data);
  return chapters.flatMap(({ id, beats, ...result }) => [
    { id: `lead-${id}`, leadsTo: id, beats },
    { id, ...result },
  ]);
}

function createPersonalStories(data: WrappedData): Chapter[] {
  const { person, artists, tracks, reactionPeople: reactions, biggestHit: hit, twin, standout, persona } = data;
  const name = person.name;
  const recap = `${name}’s Compusic Wrapped ${data.year}: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.reactions)} reactions received.${artists[0] ? ` Top artist: ${artists[0].name}.` : ''}${tracks[0] ? ` Most reacted-to song: ${tracks[0].title}.` : ''}${persona ? ` ${persona.title}.` : ''}${standout ? ` ${standout.value} ${standout.label}.` : ''} Through ${data.cutoff}.`;
  const stories: Chapter[] = [];
  function add(id: string, beats: string[], title: ResultStory["title"], body: ReactNode, share: string) {
    stories.push({ id, beats, title, body, share: `${name} · ${data.year} through ${data.cutoff}\n${share}` });
  }
  add('welcome', ["Let’s go back", "through the music you brought to the chat."], 'Your year,\nin music.', <p dir="auto">{name}</p>, recap);
  add('shares', ["It starts", "with every time you sent a track."], <span className="cw-number"><RollingStat value={data.sharedCount} /></span>, <><h2>music shares.</h2><p><RollingStat value={data.uniqueTracks} /> different tracks.</p></>, `${count(data.sharedCount)} music shares. ${count(data.uniqueTracks)} different tracks.`);
  if (artists.length) add('artists', ["Of all the names in those shares,", "these kept coming back."], 'Your top\nartists.', <ol className="cw-ranking">{artists.map(a => <li key={a.name} data-rank={a.rank}><RankArt artist={a.name} imageUrl={a.imageUrl} /><span dir="auto">{a.name}</span><small><RollingStat value={a.count} /> {a.count === 1 ? 'share' : 'shares'}</small></li>)}</ol>, `Most shared artists: ${artists.map(a => `${a.name} (${a.count} shares)`).join(', ')}.`);
  if (tracks.length) add('songs', ["Some tracks hit differently.", "Here’s what got the chat reacting."], 'Your top\nsongs.', <><TrackRanking tracks={tracks} />{data.hitMerged && <p className="cw-footnote">{hit?.tied ? 'First track also tied for biggest single-share hit.' : 'First track was also the biggest single-share hit.'}</p>}</>, `Most reacted-to songs: ${tracks.map(t => `${t.title} by ${t.artist} (${t.reactions} reactions)`).join(', ')}.`);
  if (data.classifiedShares >= 10 && data.genreCoverage >= .6) add('genres', ["Pull back a little", "and a mix of sounds comes into focus."], 'Your genre\nmix.', <><ul className="cw-genres">{data.genres.slice(0, 3).map(g => <li key={g.name}><div><strong dir="auto">{g.name}</strong><span><RollingStat value={g.percent} />%</span></div><div className="cw-genre-bar"><i style={{ width: `${g.percent}%` }} /></div></li>)}</ul><p className="cw-footnote">Of <RollingStat value={data.classifiedShares} /> classified shares.</p></>, `Genre recipe: ${data.genres.slice(0, 3).map(g => `${g.name} ${g.percent}%`).join(', ')} of genre-classified shares.`);
  if (data.chapters.length) add('chapters', ["As the year went on,", "the names in your shares started to change."], 'Your year,\nin chapters.', <ol className="cw-chapters">{data.chapters.map(c => <li key={c.start}><span>{monthName(c.start)}{c.start !== c.end ? ` – ${monthName(c.end)}` : ''}</span><strong dir="auto">{c.artist}</strong><small><RollingStat value={c.count} /> shares</small></li>)}</ol>, data.chapters.map(c => `${monthName(c.start)}–${monthName(c.end)}: ${c.artist}`).join('; '));
  else if (data.months.some(m => m.count)) {
    const busiest = [...data.months].sort((a, b) => b.count - a.count)[0];
    const tied = data.months.filter(m => m.count === busiest.count).length > 1;
    add('month', ["Month by month,", "your shares tell a different story."], tied ? 'Busiest months.' : 'Busiest month.', <MonthChart months={data.months} />, `${monthName(busiest.month)}: ${count(busiest.count)} music shares${tied ? ' (tied for busiest month)' : ', your busiest month'}.`);
  }
  if (hit && !data.hitMerged) add('hit', ["A lot of songs got reactions.", "One share stood out."], hit.tied ? 'A tied top hit.' : 'Your biggest hit.', <><div className="cw-hit"><h2 dir="auto">{hit.title}</h2><p dir="auto">{hit.artist}</p><strong><RollingStat value={hit.reactions} /></strong><span>reactions on one share · {monthName(hit.month)}</span>{hit.deezerId && <><PlayTrack id={hit.deezerId} title={hit.title} /><PreviewCredit /></>}</div></>, `${hit.title} by ${hit.artist}: ${hit.reactions} reactions on one share${hit.tied ? ' (tied biggest hit)' : ''}.`);
  if (data.reactions) add('received', ["You brought the music.", "The chat had a response."], 'Reactions\nreceived.', <><div className="cw-stat"><RollingStat value={data.reactions} /><span className="cw-stat-label">on your shares</span></div>{reactions.received.length > 0 && <><p className="cw-list-label">Most recorded reactions from</p><ul className="cw-people">{reactions.received.map(p => <li key={p.id}><bdi>{p.name}</bdi><strong><RollingStat value={p.count} /></strong></li>)}</ul></>}{!reactions.complete && reactions.received.length > 0 && <p className="cw-footnote">Some reactor identities are missing.</p>}</>, `${data.reactions} total reactions received.${reactions.received.length ? ` Most recorded reactions from: ${reactions.received.map(p => `${p.name} (${p.count})`).join(', ')}. People rankings may be incomplete.` : ''}`);
  if (reactions.givenCount) add('given', ["And when someone else hit send,", "you were there to react, too."], 'Reactions\ngiven.', <><div className="cw-stat"><RollingStat value={reactions.givenCount} /><span className="cw-stat-label">recorded across <RollingStat value={reactions.givenPosts} /> posts from <RollingStat value={reactions.givenPeople} /> people</span></div><p className="cw-list-label">Most recorded reactions to</p><ul className="cw-people">{reactions.given.map(p => <li key={p.id}><bdi>{p.name}</bdi><strong><RollingStat value={p.count} /></strong></li>)}</ul></>, `${reactions.givenCount} recorded reactions given. Most recorded reactions to: ${reactions.given.map(p => `${p.name} (${p.count})`).join(', ')}. Records may be incomplete.`);
  if (twin) add('twin', ["Somewhere in the chat,", "someone was on your wavelength."], twin.mutual ? 'Your musical\ntwin.' : 'Closest musical\nmatch.', <><h2 className="cw-match-name" dir="auto">{twin.person.name}</h2><p><RollingStat value={twin.sharedArtistCount} /> artists in common{twin.sharedTracks ? <> · <RollingStat value={twin.sharedTracks} /> shared tracks</> : null}.</p><ul className="cw-tags">{twin.sharedArtists.map(a => <li key={a} dir="auto">{a}</li>)}</ul></>, `${twin.mutual ? 'Musical twin' : 'Closest musical match'}: ${twin.person.name}. Shared artists include ${twin.sharedArtists.join(', ')}.`);
  if (standout) add('standout', ["There’s one more thing", "that made your year stand out."], 'Your standout\nstat.', <><div className="cw-stat"><RollingStat value={standout.value} /><span className="cw-stat-label">{standout.label}</span></div><p>{standout.detail}</p></>, `${standout.value} ${standout.label}. ${standout.detail}`);
  if (persona) add('persona', ["You brought something of your own", "to the group’s mix."], persona.title, <ul className="cw-evidence">{persona.evidence.map(fact => <li key={fact} dir="auto">{fact}</li>)}</ul>, `${persona.title}. ${persona.evidence.join('. ')}.`);
  add('recap', ["Take one last look.", "Here’s your year in a single frame."], 'Your recap.', <div className="cw-recap"><div className="cw-recap-name"><strong dir="auto">{name}</strong></div>{persona && <span className="cw-recap-persona">{persona.title}</span>}<div className="cw-recap-stats"><span><b><RollingStat value={data.sharedCount} /></b>shares</span><span><b><RollingStat value={data.reactions} /></b>reactions</span></div>{artists[0] && <p>Top artist<strong dir="auto">{artists[0].name}</strong></p>}{tracks[0] && <p>Most reacted-to song<strong dir="auto">{tracks[0].title}</strong></p>}</div>, recap);
  return stories;
}

function createGroupStories(data: WrappedData): Chapter[] {
  const cutoff = new Date(`${data.cutoff}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const summary = `Compusic Wrapped ${data.year}: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.memberCount ?? 0)} contributors and ${count(data.reactions)} reactions. Through ${cutoff}.`;
  const stories: Chapter[] = [];
  const add = (id: string, beats: string[], title: ResultStory["title"], body: ReactNode) => stories.push({ id, beats, title, body, share: summary });
  add('welcome', ["One chat.", "A year of music.", "Everyone who pressed send."], 'Our year,\nin music.', null);
  add('shares', ["Every track somebody sent", "became part of our year."], <span className="cw-number"><RollingStat value={data.sharedCount} /></span>, <><h2>music shares.</h2><p><RollingStat value={data.memberCount ?? 0} /> contributors.<br /><RollingStat value={data.uniqueTracks} /> different tracks.</p></>);
  if (data.artists.length) add('artists', ["Of all the names in those shares,", "these kept coming back."], 'Our top\nartists.', <ol className="cw-ranking">{data.artists.map(a => <li key={a.name} data-rank={a.rank}><RankArt artist={a.name} imageUrl={a.imageUrl} /><span dir="auto">{a.name}</span><small><RollingStat value={a.count} /> shares</small></li>)}</ol>);
  if (data.tracks.length) add('songs', ["Some tracks got a bigger response.", "The chat made its favorites clear."], 'Our top\nsongs.', <TrackRanking tracks={data.tracks} />);
  if (data.classifiedShares >= 10 && data.genreCoverage >= .6) add('genres', ["One track gives you a sound.", "Taken together, the shares give you ours."], 'Our genre\nmix.', <><ul className="cw-genres">{data.genres.slice(0, 5).map(g => <li key={g.name}><div><span>{g.name}</span><strong><RollingStat value={g.percent} />%</strong></div><div className="cw-genre-bar"><i style={{ width: `${g.percent}%` }} /></div></li>)}</ul><p className="cw-footnote">Of <RollingStat value={data.classifiedShares} /> classified shares.</p></>);
  add('month', ["That soundtrack", "took shape month by month."], 'Shares\nby month.', <MonthChart months={data.months} />);
  add('received', ["The music kept coming.", "The chat kept reacting."], <span className="cw-number"><RollingStat value={data.reactions} /></span>, <h2>reactions on shares.</h2>);
  add('recap', ["Put it all together.", "Here’s the soundtrack we made as a group."], 'Group recap.', <div className="cw-recap"><div className="cw-recap-stats"><span><b><RollingStat value={data.sharedCount} /></b>shares</span><span><b><RollingStat value={data.uniqueTracks} /></b>tracks</span></div><p><RollingStat value={data.memberCount ?? 0} /> contributors · <RollingStat value={data.reactions} /> reactions</p></div>);
  return stories;
}
