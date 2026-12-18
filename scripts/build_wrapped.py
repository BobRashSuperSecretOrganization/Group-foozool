"""Precompute music-sharing stories for the full archive; keep source IDs private."""
from __future__ import annotations

import json
import math
import os
import re
import sqlite3
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
TZ = ZoneInfo('Asia/Tehran')
FILENAME = 'wrapped-all-time.json'


def alphabetical(name):
    return ''.join(char for char in unicodedata.normalize('NFKD', name.strip()).lower()
                   if not unicodedata.category(char).startswith('M'))


def ranked(counter, name=None):
    return sorted(counter, key=lambda key: (-counter[key], alphabetical(name(key)) if name else str(key), str(key)))


def build_wrapped(database: Path | None = None) -> dict:
    database = database or Path(os.environ.get('FOOZOOL_DB', ROOT / 'shared/foozool.db'))
    with sqlite3.connect(f'file:{database.resolve()}?mode=ro', uri=True) as connection:
        connection.row_factory = sqlite3.Row
        connection.execute('BEGIN')
        columns = {row['name'] for row in connection.execute('PRAGMA table_info(account)')}
        username_column = 'username' if 'username' in columns else 'NULL AS username'
        accounts = connection.execute(f'SELECT id, display_name, {username_column} FROM account ORDER BY id').fetchall()
        activity = {row['account_id']: row for row in connection.execute("""SELECT account_id,
            min(sent_unix) AS first_seen, max(sent_unix) AS last_seen,
            min(CASE WHEN kind = 'service' AND action IN ('join_group_by_link', 'join_group_via_community')
                THEN sent_unix END) AS joined
            FROM message GROUP BY account_id""")}
        rows = connection.execute('''SELECT p.message_id, p.account_id, p.sent_unix, p.track_id,
            p.n_reactions, t.title, t.display_artist, t.genre,
            CASE WHEN t.match_status = 'matched' THEN t.deezer_id END AS deezer_id
            FROM post p LEFT JOIN track t ON t.id=p.track_id
            ORDER BY p.sent_unix, p.message_id''').fetchall()
        credits = connection.execute('''SELECT ta.track_id, a.id, a.name FROM track_artist ta
            JOIN artist a ON a.id=ta.artist_id WHERE ta.role='main' ORDER BY a.id''').fetchall()
        reactions = connection.execute('''SELECT r.message_id, r.account_id, r.emoji FROM reaction r
            JOIN post p ON p.message_id=r.message_id''').fetchall()
    latest = [row['last_seen'] for row in activity.values()]
    if rows:
        latest.append(rows[-1]['sent_unix'])
    cutoff_date = datetime.fromtimestamp(max(latest), TZ).date() if latest else None
    cutoff = cutoff_date.isoformat() if cutoff_date else None
    identities = {
        a['id']: {'id': a['id'] if re.fullmatch(r'listener-\d{1,9}', a['id']) else f'listener-{i:03d}',
                  'name': a['display_name'] or f'Listener {i:03d}'}
        for i, a in enumerate(accounts, 1)
    }
    artist_names, track_artists = {}, defaultdict(set)
    for credit in credits:
        if credit['name']:
            key = f"artist:{credit['id']}"
            track_artists[credit['track_id']].add(key)
            artist_names[key] = credit['name']
    posts_by_person, posts_by_message = defaultdict(list), {}
    for row in rows:
        posts_by_person[row['account_id']].append(row)
        posts_by_message[row['message_id']] = row
        if row['track_id'] is not None and not track_artists[row['track_id']] and row['display_artist']:
            key = f"credit:{row['display_artist'].casefold().strip()}"
            track_artists[row['track_id']].add(key)
            artist_names[key] = row['display_artist']
    incoming, outgoing, given_posts = defaultdict(Counter), defaultdict(Counter), defaultdict(set)
    attributed, given, group_reactors, group_receivers = Counter(), Counter(), Counter(), Counter()
    for row in rows:
        if row['account_id'] in identities and row['n_reactions']:
            group_receivers[row['account_id']] += row['n_reactions']
    for reaction in reactions:
        poster = posts_by_message[reaction['message_id']]['account_id']
        reactor = reaction['account_id']
        attributed[poster] += 1
        if reactor != poster and reactor in identities:
            group_reactors[reactor] += 1
        if reactor == poster or reactor not in identities or poster not in identities:
            continue
        incoming[poster][reactor] += 1
        outgoing[reactor][poster] += 1
        given[reactor] += 1
        given_posts[reactor].add(reaction['message_id'])

    def people_ranking(counts):
        order = ranked(counts, lambda key: identities[key]['name'])
        return [{**identities[key], 'count': counts[key]} for key in order[:3]]

    people, profiles, artist_owners, artist_months_by_person = [], {}, defaultdict(set), {}
    group_id = '__compusic_group__'
    identities[group_id] = {'id': 'group', 'name': 'Compusic'}
    posts_by_person[group_id] = rows
    group_starts = [row['first_seen'] for row in activity.values()]
    for account in [*accounts, {'id': group_id, 'username': None}]:
        uid = account['id']
        username = (account['username'] or '').strip().removeprefix('@')
        posts = posts_by_person[uid]
        member = activity.get(uid)
        starts = group_starts.copy() if uid == group_id else [member['first_seen']] if member else []
        if posts:
            starts.append(posts[0]['sent_unix'])
        start = datetime.fromtimestamp(min(starts), TZ).date() if starts else None
        membership = None
        if start:
            membership = {
                'date': start.isoformat(),
                'source': 'joined' if member and member['joined'] == min(starts) else 'first_activity',
                'days': (cutoff_date - start).days,
            }
        first_share = None
        if posts:
            first = posts[0]
            first_share = {'date': datetime.fromtimestamp(first['sent_unix'], TZ).date().isoformat(),
                           'title': first['title'], 'artist': first['display_artist']}
            if first['genre']:
                first_share['genre'] = first['genre']
            if uid == group_id:
                first_share['sender'] = identities.get(first['account_id'])
            if first['deezer_id']:
                first_share['deezerId'] = first['deezer_id']
        artists, genres, months, tracks = Counter(), Counter(), Counter(), {}
        artist_genres = defaultdict(Counter)
        artist_tracks, artist_months = defaultdict(set), defaultdict(set)
        periods = defaultdict(list)
        for row in posts:
            date = datetime.fromtimestamp(row['sent_unix'], TZ)
            month = date.strftime('%Y-%m')
            months[month] += 1
            periods[date.year * 4 + (date.month - 1) // 3].append(row)
            if row['genre']:
                genres[row['genre']] += 1
            for key in track_artists[row['track_id']]:
                artists[key] += 1
                if row['genre']:
                    artist_genres[key][row['genre']] += 1
                artist_tracks[key].add(row['track_id'])
                artist_months[key].add(month)
                if uid != group_id:
                    artist_owners[key].add(uid)
            if row['track_id'] is not None:
                tid = row['track_id']
                if tid not in tracks:
                    tracks[tid] = {'title': row['title'] or 'Untitled track',
                                   'artist': row['display_artist'] or 'Unknown artist', 'count': 0, 'reactions': 0}
                    if row['genre']:
                        tracks[tid]['genre'] = row['genre']
                    if row['deezer_id']:
                        tracks[tid]['deezerId'] = row['deezer_id']
                track = tracks[tid]
                track['count'] += 1
                track['reactions'] += row['n_reactions'] or 0
        # A repeat share affects favorites, but does not add evidence to taste matching.
        profile = Counter()
        covered = 0
        for tid in tracks:
            keys = track_artists[tid]
            if keys:
                covered += 1
                for key in keys:
                    profile[key] += 1 / len(keys)
        if uid != group_id and len(tracks) >= 15 and len(profile) >= 3 and covered / len(tracks) >= .6:
            profiles[uid] = profile
        artist_months_by_person[uid] = artist_months
        order = sorted(tracks, key=lambda tid: (-tracks[tid]['reactions'], alphabetical(tracks[tid]['title']),
                                               alphabetical(tracks[tid]['artist']), tid))
        crowd = [dict(tracks[tid], rank=rank) for rank, tid in enumerate(order[:5], 1) if tracks[tid]['reactions'] > 0]
        hit_rows = [row for row in posts if row['track_id'] in tracks and row['n_reactions']]
        hit_rows.sort(key=lambda row: (-row['n_reactions'], row['sent_unix'], row['message_id']))
        hit = None
        hit_merged = False
        if hit_rows:
            row = hit_rows[0]
            hit = {**tracks[row['track_id']], 'reactions': row['n_reactions'],
                   'month': datetime.fromtimestamp(row['sent_unix'], TZ).strftime('%Y-%m'),
                   'tied': sum(other['n_reactions'] == row['n_reactions'] for other in hit_rows) > 1}
            hit_merged = bool(order and order[0] == row['track_id'] and tracks[order[0]]['count'] == 1)
        chapters = []
        for period, group in sorted(periods.items()):
            known = [row for row in group if track_artists[row['track_id']]]
            if len(known) < 5:
                continue
            counts = Counter(key for row in known for key in track_artists[row['track_id']])
            leader = ranked(counts)[0]
            year, quarter = divmod(period, 4)
            begin = max(f'{year}-{quarter * 3 + 1:02d}', start.isoformat()[:7])
            finish = min(f'{year}-{quarter * 3 + 3:02d}', cutoff[:7])
            if chapters and chapters[-1]['key'] == leader and chapters[-1]['period'] == period - 1:
                chapters[-1].update(end=finish, period=period, count=chapters[-1]['count'] + len(group))
            else:
                chapters.append({'key': leader, 'period': period, 'start': begin, 'end': finish,
                                 'artist': artist_names[leader], 'count': len(group)})
        if len({chapter['key'] for chapter in chapters}) < 2:
            chapters = []
        else:
            # ponytail: fixed quarters keep phases explainable; revisit if richer change detection is needed.
            strongest = sorted(chapters, key=lambda c: (-c['count'], c['start']))[:3]
            chapters = [{key: c[key] for key in ('start', 'end', 'artist', 'count')}
                        for c in sorted(strongest, key=lambda c: c['start'])]
        known_genres = sum(genres.values())
        genre_coverage = known_genres / len(posts) if posts else 0
        # Reuse the song ranking, including repeat shares, within each genre.
        genre_songs = defaultdict(list)
        if known_genres >= 10 and round(genre_coverage, 3) >= .6:
            for tid in order:
                genre = tracks[tid].get('genre')
                if genre and len(genre_songs[genre]) < 3:
                    genre_songs[genre].append(tracks[tid])
        active_months = len(months)
        persona = None
        if len(posts) >= 5:
            leader = ranked(artists)[0] if artists else None
            evidence = [f'{len(tracks)} different tracks shared', f'{active_months} active {"month" if active_months == 1 else "months"}']
            if leader and artists[leader] / len(posts) >= .4 and artists[leader] >= 3:
                title = 'The Loyal Regular'
                evidence = [f'{artists[leader]} shares featuring {artist_names[leader]}', f'{len(artist_tracks[leader])} different tracks by them']
            elif known_genres >= 10 and genre_coverage >= .6 and len(genres) >= 4 and max(genres.values()) / known_genres <= .6:
                title = 'The Genre Jumper'
                evidence = [f'{len(genres)} genres shared', f'{len(artists)} artists in your picks']
            elif active_months >= 6:
                title = 'The Consistent Curator'
            else:
                title = 'The Group Curator'
            persona = {'title': title, 'evidence': evidence}
        timeline = []
        if start:
            for index in range(start.year * 12 + start.month - 1, cutoff_date.year * 12 + cutoff_date.month):
                year, month = divmod(index, 12)
                key = f'{year}-{month + 1:02d}'
                timeline.append({'month': key, 'count': months[key]})
        people.append({
            'person': identities[uid], 'sharedCount': len(posts), 'uniqueTracks': len(tracks),
            'membership': membership, 'firstShare': first_share,
            'artists': [{'name': artist_names[key], 'count': artists[key], 'uniqueTracks': len(artist_tracks[key]),
                         'genre': ranked(artist_genres[key])[0] if artist_genres[key] else None,
                         'rank': rank} for rank, key in enumerate(ranked(artists, artist_names.__getitem__)[:5], 1)],
            'genres': [{'name': name, 'count': genres[name], 'percent': round(genres[name] / known_genres * 100, 1),
                        'topSongs': genre_songs[name]} for name in ranked(genres)],
            'genreCoverage': round(genre_coverage, 3), 'classifiedShares': known_genres,
            'tracks': crowd, 'biggestHit': hit, 'hitMerged': hit_merged,
            'months': timeline,
            'chapters': chapters, 'reactions': sum(row['n_reactions'] or 0 for row in posts),
            'reactionPeople': {'received': people_ranking(incoming[uid]), 'given': people_ranking(outgoing[uid]),
                               'givenCount': given[uid], 'givenPosts': len(given_posts[uid]), 'givenPeople': len(outgoing[uid]),
                               'attributedReceived': attributed[uid], 'complete': attributed[uid] == sum(row['n_reactions'] or 0 for row in posts)},
            'twin': None, 'standout': None, 'persona': persona, 'cutoff': cutoff,
        })
        if re.fullmatch(r'[A-Za-z0-9_]{1,32}', username):
            people[-1]['username'] = username
    group = people.pop()
    group.update(scope='group', memberCount=sum(bool(posts_by_person[a['id']]) for a in accounts),
                 reactionLeaders={'reactors': people_ranking(group_reactors),
                                  'receivers': people_ranking(group_receivers)})
    by_uid = dict(zip((a['id'] for a in accounts), people))
    matches = {}
    for uid, profile in profiles.items():
        candidates = []
        norm = math.sqrt(sum(n * n for n in profile.values()))
        for other, theirs in profiles.items():
            shared = profile.keys() & theirs.keys()
            if other == uid or len(shared) < 2:
                continue
            similarity = sum(profile[key] * theirs[key] for key in shared) / (norm * math.sqrt(sum(n * n for n in theirs.values())))
            if similarity >= .5:
                shared_tracks = len({row['track_id'] for row in posts_by_person[uid]} & {row['track_id'] for row in posts_by_person[other]} - {None})
                candidates.append((other, similarity, shared_tracks, shared))
        if candidates:
            matches[uid] = sorted(candidates, key=lambda c: (-c[1], -c[2], -len(c[3]), identities[c[0]]['id']))[0]
    for uid, person in by_uid.items():
        if uid in matches:
            other, similarity, shared_tracks, shared = matches[uid]
            person['twin'] = {'person': identities[other], 'mutual': other in matches and matches[other][0] == uid,
                              'sharedArtists': [artist_names[key] for key in sorted(shared, key=lambda key: (-(profiles[uid][key] + profiles[other][key]), artist_names[key]))[:3]],
                              'sharedArtistCount': len(shared), 'sharedTracks': shared_tracks}
        posts = posts_by_person[uid]
        if len(posts) < 3:
            continue
        exclusive = sum(owners == {uid} for owners in artist_owners.values())
        recurring = artist_months_by_person[uid]
        recurring_key = sorted(recurring, key=lambda key: (-len(recurring[key]), artist_names[key]))[0] if recurring else None
        days = len({datetime.fromtimestamp(row['sent_unix'], TZ).date() for row in posts})
        if exclusive >= 3:
            person['standout'] = {'value': exclusive, 'label': 'artists only you shared', 'detail': 'Across the group’s music archive.'}
        elif recurring_key and len(recurring[recurring_key]) >= 3:
            person['standout'] = {'value': len(recurring[recurring_key]), 'label': 'months with the same favorite', 'detail': f'{artist_names[recurring_key]} kept returning to your shares.'}
        else:
            person['standout'] = {'value': days, 'label': 'different days with a music share', 'detail': 'Your contribution, one day at a time.'}
    return {'timezone': str(TZ), 'cutoff': cutoff,
            'reactionScope': 'Recorded reactions on archived music posts.',
            'people': people, 'group': group}


def main() -> None:
    output = ROOT / 'web/data/runtime' / FILENAME
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(build_wrapped(), ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
