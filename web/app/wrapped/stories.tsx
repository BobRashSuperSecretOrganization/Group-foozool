import { RankArt } from "./recap-art";
import type { ReactNode } from "react";
import type { WrappedData } from "../../lib/wrapped";

const count = (n: number) => n.toLocaleString();
export const monthName = (value: string) => new Date(`${value}-01T12:00:00Z`).toLocaleDateString("en", { month: "long", timeZone: "UTC" });
type Story = { id: string; kicker?: string; title: ReactNode; body: ReactNode; share?: string; leadsTo?: string };

const leadCopy: Record<string, readonly [string, string]> = {
  shares: ['Every share starts with a play.', 'Let’s see how many made it into the chat.'],
  artists: ['Some names kept coming back.', 'Here are the artists that stayed in rotation.'],
  songs: ['Some tracks got the chat talking.', 'These were the songs that drew the most reactions.'],
  received: ['The chat had a reaction.', 'Here’s how often it happened.'],
  twin: ['Someone was on your frequency.', 'Meet the listener whose artist mix was closest to yours.'],
  persona: ['Your picks left a signature.', 'Here’s the part you played in the group’s soundtrack.'],
};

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
        {m.isPeak && <b className="cw-month-count" data-long={count(m.count).length > 5 || undefined}>{count(m.count)}</b>}
        <span>{m.label.slice(0, 3)}</span>
      </div>)}
    </div>
    {peak === 0 && <p>No music shares in these months.</p>}
  </>;
}

export function createStories(data: WrappedData): Story[] {
  const stories = data.scope === 'group' ? createGroupStories(data) : createPersonalStories(data);
  return stories.flatMap(story => {
    const cue = leadCopy[story.id];
    if (!cue || (story.id === 'received' && data.scope !== 'group')) return [story];
    return [{
      id: `lead-${story.id}`,
      leadsTo: story.id,
      title: cue[0],
      body: <p>{cue[1]}</p>,
    }, story];
  });
}

function createPersonalStories(data: WrappedData): Story[] {
  const { person, artists, tracks, reactionPeople: reactions, biggestHit: hit, twin, standout, persona } = data;
  const name = person.name;
  const recap = `${name}’s Compusic Wrapped ${data.year}: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.reactions)} reactions received.${artists[0] ? ` Top artist: ${artists[0].name}.` : ''}${tracks[0] ? ` Most reacted-to song: ${tracks[0].title}.` : ''}${persona ? ` ${persona.title}.` : ''}${standout ? ` ${standout.value} ${standout.label}.` : ''} Through ${data.cutoff}.`;
  const stories: Story[] = [];
  function add(id: string, kicker: string, title: ReactNode, body: ReactNode, share: string) {
    stories.push({ id, kicker, title, body, share: `${name} · ${data.year} through ${data.cutoff}\n${share}` });
  }
  add('welcome', `Hey, ${name}.`, <>You brought<br />the music.</>, <p>Let’s rewind the soundtrack you brought to the group.</p>, recap);
  add('shares', 'You kept the group playing.', <span className="cw-number">{count(data.sharedCount)}</span>, <><h2>music shares.</h2><p>{count(data.uniqueTracks)} different tracks.</p></>, `${count(data.sharedCount)} music shares. ${count(data.uniqueTracks)} different tracks.`);
  if (artists.length) add('artists', 'Ranked by how often you shared them.', <>Your heavy<br />rotation.</>, <ol className="cw-ranking">{artists.map(a => <li key={a.name} data-rank={a.rank}><RankArt artist={a.name} imageUrl={a.imageUrl} /><span dir="auto">{a.name}<small>{count(a.uniqueTracks)} different {a.uniqueTracks === 1 ? 'track' : 'tracks'}</small></span><small>{count(a.count)} {a.count === 1 ? 'share' : 'shares'}</small></li>)}</ol>, `Most shared artists: ${artists.map(a => `${a.name} (${a.count} shares)`).join(', ')}.`);
  if (tracks.length) add('songs', 'Ranked by total reactions on your shares.', <>Your crowd<br />favorites.</>, <><ol className="cw-ranking cw-tracks">{tracks.map((t, i) => <li key={i} data-rank={t.rank}><RankArt artist={t.artist} title={t.title} imageUrl={t.coverUrl} /><span dir="auto">{t.title}<small dir="auto">{t.artist}</small></span><small>{count(t.reactions)} reacts</small></li>)}</ol><p className="cw-footnote">{data.hitMerged ? `${hit?.tied ? 'A tied' : 'Your'} biggest single-share hit leads the list, too. ` : ''}Reactions combined across repeat shares. Equal counts are tied.</p></>, `Most reacted-to songs: ${tracks.map(t => `${t.title} by ${t.artist} (${t.reactions} reactions)`).join(', ')}.`);
  if (data.classifiedShares >= 10 && data.genreCoverage >= .6) add('genres', 'A little of this. A lot of you.', <>Your genre<br />recipe.</>, <><ul className="cw-genres">{data.genres.slice(0, 3).map(g => <li key={g.name}><div><strong dir="auto">{g.name}</strong><span>{g.percent}%</span></div><div className="cw-genre-bar"><i style={{ width: `${g.percent}%` }} /></div></li>)}</ul><p className="cw-footnote">Among {count(data.classifiedShares)} genre-classified shares · {Math.round(data.genreCoverage * 100)}% of your shares.</p></>, `Genre recipe: ${data.genres.slice(0, 3).map(g => `${g.name} ${g.percent}%`).join(', ')} of genre-classified shares.`);
  if (data.chapters.length) add('chapters', 'Your favorites moved with the year.', <>Your year,<br />in chapters.</>, <ol className="cw-chapters">{data.chapters.map(c => <li key={c.start}><span>{monthName(c.start)}{c.start !== c.end ? ` – ${monthName(c.end)}` : ''}</span><strong dir="auto">{c.artist}</strong><small>{c.count} music shares in this chapter</small></li>)}</ol>, data.chapters.map(c => `${monthName(c.start)}–${monthName(c.end)}: ${c.artist}`).join('; '));
  else if (data.months.some(m => m.count)) {
    const busiest = [...data.months].sort((a, b) => b.count - a.count)[0];
    const tied = data.months.filter(m => m.count === busiest.count).length > 1;
    add('month', tied ? 'One of your busiest months.' : 'Your busiest month.', <>{monthName(busiest.month)}<br />was your moment.</>, <><MonthChart months={data.months} /><p>{count(busiest.count)} music shares in {monthName(busiest.month)}.</p></>, `${monthName(busiest.month)}: ${count(busiest.count)} music shares${tied ? ' (tied for busiest month)' : ', your busiest month'}.`);
  }
  if (hit && !data.hitMerged) add('hit', hit.tied ? 'One of your tied biggest single-share hits.' : 'One share. A big response.', <>The group<br />felt that.</>, <><div className="cw-hit"><h2 dir="auto">{hit.title}</h2><p dir="auto">{hit.artist}</p><strong>{count(hit.reactions)}</strong><span>reactions on one share · {monthName(hit.month)}</span></div></>, `${hit.title} by ${hit.artist}: ${hit.reactions} reactions on one share${hit.tied ? ' (tied biggest hit)' : ''}.`);
  if (data.reactions) add('received', 'Your music started a conversation.', <>You got<br />a reaction.</>, <><div className="cw-stat">{count(data.reactions)}<span>total reactions on your shares</span></div>{reactions.received.length > 0 && <><p className="cw-list-label">Most recorded reactions from</p><ul className="cw-people">{reactions.received.map(p => <li key={p.id}><bdi>{p.name}</bdi><strong>{count(p.count)}</strong></li>)}</ul></>}<p className="cw-footnote">{!reactions.complete ? 'Some reactor identities are missing. People counts reflect recorded reactions only. ' : ''}People rankings exclude self-reactions. Reactions can express different things.</p></>, `${data.reactions} total reactions received.${reactions.received.length ? ` Most recorded reactions from: ${reactions.received.map(p => `${p.name} (${p.count})`).join(', ')}. People rankings may be incomplete.` : ''}`);
  if (reactions.givenCount) add('given', 'You brought the reactions, too.', <>You passed<br />it back.</>, <><div className="cw-stat">{count(reactions.givenCount)}<span>recorded reactions given</span></div><p>Across {count(reactions.givenPosts)} music posts from {count(reactions.givenPeople)} people.</p><p className="cw-list-label">Most recorded reactions to</p><ul className="cw-people">{reactions.given.map(p => <li key={p.id}><bdi>{p.name}</bdi><strong>{count(p.count)}</strong></li>)}</ul><p className="cw-footnote">Recorded reactions on shares in this recap period. Missing identities can change rankings. Self-reactions excluded.</p></>, `${reactions.givenCount} recorded reactions given. Most recorded reactions to: ${reactions.given.map(p => `${p.name} (${p.count})`).join(', ')}. Records may be incomplete.`);
  if (twin) add('twin', twin.mutual ? 'You are each other’s closest artist match.' : 'Your closest match by shared artists.', twin.mutual ? <>Your musical<br />twin.</> : <>On the same<br />wavelength.</>, <><h2 className="cw-match-name" dir="auto">{twin.person.name}</h2><p>{twin.sharedArtistCount} artists in common{twin.sharedTracks ? ` · ${twin.sharedTracks} shared tracks` : ''}.</p><ul className="cw-tags">{twin.sharedArtists.map(a => <li key={a} dir="auto">{a}</li>)}</ul><p className="cw-footnote">Based on the artist mix of your distinct shared tracks. Repeat shares and reactions don’t affect the match.</p></>, `${twin.mutual ? 'Musical twin' : 'Closest musical match'}: ${twin.person.name}. Shared artists include ${twin.sharedArtists.join(', ')}.`);
  if (standout) add('standout', 'One detail worth remembering.', <>Your standout<br />stat.</>, <><div className="cw-stat">{count(standout.value)}<span>{standout.label}</span></div><p>{standout.detail}</p></>, `${standout.value} ${standout.label}. ${standout.detail}`);
  if (persona) add('persona', 'Your role in the soundtrack.', <span className="cw-persona-title">{persona.title}</span>, <><ul className="cw-evidence">{persona.evidence.map(fact => <li key={fact} dir="auto">{fact}</li>)}</ul><p className="cw-footnote">A playful title, grounded in the music you shared.</p></>, `${persona.title}. ${persona.evidence.join('. ')}.`);
  add('recap', `Compusic Wrapped ${data.year}`, <>Your year,<br />in music.</>, <div className="cw-recap"><div className="cw-recap-name"><strong dir="auto">{name}</strong></div>{persona && <span className="cw-recap-persona">{persona.title}</span>}<div className="cw-recap-stats"><span><b>{count(data.sharedCount)}</b>shares</span><span><b>{count(data.reactions)}</b>reactions</span></div>{artists[0] && <p>Top artist<strong dir="auto">{artists[0].name}</strong></p>}{tracks[0] && <p>Most reacted-to song<strong dir="auto">{tracks[0].title}</strong></p>}{standout && <p>{standout.value} {standout.label}</p>}<p>Thanks for sharing your corner of the soundtrack.</p></div>, recap);
  return stories;
}

function createGroupStories(data: WrappedData): Story[] {
  const cutoff = new Date(`${data.cutoff}T12:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const summary = `Compusic Wrapped ${data.year}: ${count(data.sharedCount)} music shares, ${count(data.uniqueTracks)} different tracks, ${count(data.memberCount ?? 0)} contributors and ${count(data.reactions)} reactions. Through ${cutoff}.`;
  const stories: Story[] = [];
  const add = (id: string, kicker: string, title: ReactNode, body: ReactNode) => stories.push({ id, kicker, title, body, share: summary });
  add('welcome', `Compusic · ${data.year}`, <>Our year,<br />in music.</>, <p>The soundtrack we built together.<br />Through {cutoff}.</p>);
  add('shares', 'One group. So much music.', <span className="cw-number">{count(data.sharedCount)}</span>, <><h2>music shares.</h2><p>{count(data.memberCount ?? 0)} contributors.<br />{count(data.uniqueTracks)} different tracks.</p></>);
  if (data.artists.length) add('artists', 'The artists we kept coming back to.', <>Our heavy<br />rotation.</>, <ol className="cw-ranking">{data.artists.map(a => <li key={a.name} data-rank={a.rank}><RankArt artist={a.name} imageUrl={a.imageUrl} /><span dir="auto">{a.name}<small>{count(a.uniqueTracks)} different tracks</small></span><small>{count(a.count)} shares</small></li>)}</ol>);
  if (data.tracks.length) add('songs', 'Ranked by reactions across all shares.', <>The group’s<br />favorites.</>, <ol className="cw-ranking cw-tracks">{data.tracks.map((t, i) => <li key={i} data-rank={t.rank}><RankArt artist={t.artist} title={t.title} imageUrl={t.coverUrl} /><span dir="auto">{t.title}<small dir="auto">{t.artist}</small></span><small>{count(t.reactions)} reacts</small></li>)}</ol>);
  if (data.classifiedShares >= 10 && data.genreCoverage >= .6) add('genres', 'Our genre mix.', <>A little<br />of everything.</>, <><ul className="cw-genres">{data.genres.slice(0, 5).map(g => <li key={g.name}><div><span>{g.name}</span><strong>{g.percent}%</strong></div><div className="cw-genre-bar"><i style={{ width: `${g.percent}%` }} /></div></li>)}</ul><p className="cw-footnote">Among {count(data.classifiedShares)} genre-classified shares · {Math.round(data.genreCoverage * 100)}% coverage.</p></>);
  add('month', 'Our year, month by month.', <>We kept<br />it playing.</>, <MonthChart months={data.months} />);
  add('received', 'Music worth reacting to.', <span className="cw-number">{count(data.reactions)}</span>, <><h2>reactions.</h2><p>On music shared in {data.year}.</p><p className="cw-footnote">Recorded reactions; reaction dates may differ from share dates.</p></>);
  add('recap', `Compusic Wrapped ${data.year}`, <>Made by<br />all of us.</>, <><div className="cw-recap"><div className="cw-recap-stats"><span><b>{count(data.sharedCount)}</b>shares</span><span><b>{count(data.uniqueTracks)}</b>tracks</span></div><p>{count(data.memberCount ?? 0)} contributors · {count(data.reactions)} reactions</p><p>Through {cutoff}</p></div><p>Thanks for being part of the soundtrack.</p></>);
  return stories;
}
