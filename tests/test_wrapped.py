"""Regression checks for all-time Wrapped stories and incomplete reactions."""
import json
import sqlite3
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_wrapped import build_wrapped


def stamp(month=1, day=1, year=2026):
    return int(datetime(year, month, day, tzinfo=ZoneInfo('Asia/Tehran')).timestamp())


def database(tmp_path, members=('a', 'b')):
    path = tmp_path / 'fixture.db'
    with sqlite3.connect(path) as con:
        con.executescript('''
            CREATE TABLE account(id TEXT, display_name TEXT);
            CREATE TABLE message(id INTEGER, account_id TEXT, sent_unix INTEGER, kind TEXT, action TEXT);
            CREATE TABLE track(id INTEGER, title TEXT, display_artist TEXT, genre TEXT, deezer_id INTEGER, match_status TEXT);
            CREATE TABLE post(message_id INTEGER PRIMARY KEY, account_id TEXT, sent_unix INTEGER, track_id INTEGER, n_reactions INTEGER);
            CREATE TABLE artist(id INTEGER, name TEXT);
            CREATE TABLE track_artist(track_id INTEGER, artist_id INTEGER, role TEXT);
            CREATE TABLE reaction(message_id INTEGER, account_id TEXT, emoji TEXT, PRIMARY KEY(message_id, account_id, emoji));
        ''')
        con.executemany('INSERT INTO account VALUES (?, ?)', [(uid, f'Member {uid}') for uid in members])
    return path


def track(con, tid, artist=1, genre='Rock'):
    con.execute('INSERT INTO track(id, title, display_artist, genre) VALUES (?, ?, ?, ?)', (tid, f'Song {tid}', f'Artist {artist}', genre))
    con.execute('INSERT INTO track_artist VALUES (?, ?, ?)', (tid, artist, 'main'))


def post(con, mid, uid, tid, reactions=0, month=1, day=1):
    con.execute('INSERT INTO post VALUES (?, ?, ?, ?, ?)', (mid, uid, stamp(month, day), tid, reactions))


def test_wrapped_keeps_known_handles_with_member_search_data(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        con.execute('ALTER TABLE account ADD COLUMN username TEXT')
        con.execute("UPDATE account SET username='@Example_Handle' WHERE id='a'")
        con.execute("UPDATE account SET username='https://example.test' WHERE id='b'")
    data = build_wrapped(path)
    assert data['people'][0]['username'] == 'Example_Handle'
    assert 'username' not in data['people'][0]['person']
    assert 'username' not in data['people'][1]
    assert 'username' not in data['group']


def test_wrapped_preview_ids_use_matched_tracks(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        track(con, 1)
        track(con, 2)
        con.execute("UPDATE track SET deezer_id=37734411, match_status='matched' WHERE id=1")
        con.execute("UPDATE track SET deezer_id=42, match_status='review' WHERE id=2")
        post(con, 71001, 'a', 1, 5)
        post(con, 71002, 'a', 2, 1)
    data = build_wrapped(path)
    personal = data['people'][0]
    assert personal['tracks'][0]['deezerId'] == personal['biggestHit']['deezerId'] == 37734411
    assert personal['firstShare']['deezerId'] == data['group']['firstShare']['deezerId'] == 37734411
    assert data['group']['tracks'][0]['deezerId'] == 37734411
    assert 'deezerId' not in personal['tracks'][1]
    assert '71001' not in json.dumps(data)


def test_all_time_scope_and_first_share(tmp_path):
    path = database(tmp_path, ('private-user',))
    with sqlite3.connect(path) as con:
        con.execute("UPDATE account SET display_name='Test'")
        con.execute("INSERT INTO track(id, title, display_artist, genre) VALUES (1, 'Song', 'Artist', 'Rock')")
        con.executemany('INSERT INTO post VALUES (?, ?, ?, 1, 2)',
                        [(3, 'private-user', stamp()), (2, 'private-user', stamp() - 1)])
        con.executemany('INSERT INTO message VALUES (?, ?, ?, ?, ?)', [
            (1, 'private-user', stamp(12, 1, 2025), 'service', 'join_group_by_link'),
            (4, 'private-user', stamp(2), 'message', None),
        ])
    data = build_wrapped(path)
    person = data['people'][0]
    assert person['person']['id'] == 'listener-001'
    assert person['sharedCount'] == 2 and person['uniqueTracks'] == 1
    assert person['reactions'] == 4
    assert person['membership'] == {'date': '2025-12-01', 'source': 'joined', 'days': 62}
    assert person['firstShare'] == {'date': '2025-12-31', 'title': 'Song', 'artist': 'Artist', 'genre': 'Rock'}
    assert data['cutoff'] == '2026-02-01'
    assert person['months'] == [
        {'month': '2025-12', 'count': 1}, {'month': '2026-01', 'count': 1}, {'month': '2026-02', 'count': 0},
    ]
    assert person['tracks'][0]['reactions'] == 4
    assert 'private-user' not in json.dumps(data)


def test_tenure_fallback_and_first_unidentified_track(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        con.executemany('INSERT INTO message VALUES (?, ?, ?, ?, ?)', [
            (1, 'a', stamp(year=2025), 'service', 'invite_members'),
            (2, 'a', stamp(2), 'service', 'join_group_via_community'),
        ])
        track(con, 1)
        post(con, 3, 'a', None, day=2)
        post(con, 4, 'a', 1, day=2)
    a, b = build_wrapped(path)['people']
    assert a['membership']['source'] == 'first_activity'
    assert a['membership']['date'] == '2025-01-01'
    assert a['firstShare'] == {'date': '2026-01-02', 'title': None, 'artist': None}
    assert b['membership'] is b['firstShare'] is None


def test_artists_credit_collaborations_and_songs_rank_by_reactions(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        con.executemany('INSERT INTO artist VALUES (?, ?)', [(1, 'One'), (2, 'Two'), (3, 'Featured')])
        track(con, 1)
        track(con, 2)
        track(con, 3)
        con.execute("UPDATE track SET display_artist='One & Two' WHERE id=1")
        con.executemany('INSERT INTO track_artist VALUES (1, ?, ?)', [(2, 'main'), (3, 'featured')])
        for mid in range(1, 5):
            post(con, mid, 'a', 1, 2)
        post(con, 5, 'a', 2, 15)
        post(con, 6, 'a', 3, 15)
    person = build_wrapped(path)['people'][0]
    assert [(a['name'], a['count'], a['uniqueTracks']) for a in person['artists']] == [('One', 6, 3), ('Two', 4, 1)]
    assert [(t['title'], t['reactions'], t['rank']) for t in person['tracks']] == [('Song 2', 15, 1), ('Song 3', 15, 2), ('Song 1', 8, 3)]
    assert person['biggestHit']['reactions'] == 15
    assert person['biggestHit']['tied']
    assert person['hitMerged']


def test_tied_rankings_sort_by_displayed_name_before_cutoff(tmp_path):
    path = database(tmp_path, ('a', 'b', 'c', 'd', 'e'))
    with sqlite3.connect(path) as con:
        names = ['Zulu', 'beta', 'Álpha', 'Delta', 'Echo', 'Charlie']
        con.executemany('INSERT INTO artist VALUES (?, ?)', enumerate(names, 1))
        for tid, name in enumerate(names, 1):
            track(con, tid, artist=tid)
            con.execute('UPDATE track SET title=?, display_artist=? WHERE id=?', (name, name, tid))
            post(con, tid, 'a', tid, 10)
        con.executemany('UPDATE account SET display_name=? WHERE id=?',
                        [('Zulu', 'b'), ('beta', 'c'), ('Álpha', 'd'), ('Charlie', 'e')])
        con.executemany('INSERT INTO reaction VALUES (1, ?, ?)', [(uid, '🔥') for uid in 'bcde'])
    data = build_wrapped(path)
    expected = ['Álpha', 'beta', 'Charlie', 'Delta', 'Echo']
    for scope in (data['people'][0], data['group']):
        assert [(a['name'], a['rank']) for a in scope['artists']] == list(zip(expected, range(1, 6)))
        assert [(t['title'], t['rank']) for t in scope['tracks']] == list(zip(expected, range(1, 6)))
    assert [p['name'] for p in data['people'][0]['reactionPeople']['received']] == expected[:3]
    assert [p['name'] for p in data['group']['reactionLeaders']['reactors']] == expected[:3]


def test_single_hit_can_differ_from_crowd_favorite(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        track(con, 1)
        track(con, 2)
        post(con, 1, 'a', 1, 8)
        post(con, 2, 'a', 1, 8)
        post(con, 3, 'a', 2, 15)
    person = build_wrapped(path)['people'][0]
    assert person['tracks'][0]['title'] == 'Song 1'
    assert person['tracks'][0]['reactions'] == 16
    assert person['biggestHit']['title'] == 'Song 2'
    assert not person['hitMerged']


def test_reactions_keep_totals_separate_from_people_and_exclude_self(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        track(con, 1)
        post(con, 1, 'a', 1, 10)
        post(con, 2, 'b', 1, 2)
        con.execute('INSERT INTO post VALUES (3, ?, ?, 1, 99)', ('a', stamp(year=2025)))
        con.executemany('INSERT INTO reaction VALUES (?, ?, ?)', [(1, 'b', '❤️'), (1, 'b', '🔥'), (1, 'a', '❤️'), (2, 'a', '❤️'), (3, 'b', '❤️')])
    a, b = build_wrapped(path)['people']
    assert a['reactions'] == 109
    assert a['reactionPeople']['attributedReceived'] == 4
    assert not a['reactionPeople']['complete']
    assert a['reactionPeople']['received'] == [{'id': 'listener-002', 'name': 'Member b', 'count': 3}]
    assert a['reactionPeople']['givenCount'] == 1
    assert b['reactionPeople']['givenCount'] == 3
    assert b['reactionPeople']['givenPosts'] == 2 and b['reactionPeople']['givenPeople'] == 1


def test_genre_songs_rank_repeated_tracks_within_scope(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        for tid in range(1, 6):
            track(con, tid, genre='Rock' if tid < 5 else 'Pop')
        for mid, tid in enumerate([1, 1, 2, 3, 4, 5, 5, 5, 5, 5], 1):
            post(con, mid, 'a', tid, [0, 4, 6, 5, 1, 0][tid])
        post(con, 11, 'b', 4, 20)
    data = build_wrapped(path)
    assert data['people'][0]['tracks'][0]['genre'] == 'Rock'
    assert data['people'][0]['biggestHit']['genre'] == 'Rock'
    assert data['people'][0]['artists'][0]['genre'] == 'Pop'  # 5 each, alphabetical tie-break
    assert data['group']['artists'][0]['genre'] == 'Rock'
    personal = {genre['name']: genre['topSongs'] for genre in data['people'][0]['genres']}
    assert [(t['title'], t['reactions']) for t in personal['Rock']] == [
        ('Song 1', 8), ('Song 2', 6), ('Song 3', 5)]
    assert [t['title'] for t in personal['Pop']] == ['Song 5']
    assert data['group']['genres'][0]['topSongs'][0]['title'] == 'Song 4'


def test_genre_denominator_and_sparse_members(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        track(con, 1, genre='Rock')
        track(con, 2, genre='Jazz')
        track(con, 3, genre=None)
        for mid, tid in enumerate([1, 2, 3, None], 1):
            post(con, mid, 'a', tid)
    a, b = build_wrapped(path)['people']
    assert a['classifiedShares'] == 2 and a['genreCoverage'] == .5
    assert [g['percent'] for g in a['genres']] == [50, 50]
    assert a['uniqueTracks'] == 3
    assert a['tracks'] == [] and a['biggestHit'] is None
    assert not a['twin'] and not a['persona']
    assert b['sharedCount'] == 0 and b['standout'] is None
    assert b['reactionPeople']['given'] == []


def test_chapters_merge_adjacent_periods_and_preserve_gaps(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        con.executemany('INSERT INTO artist VALUES (?, ?)', [(1, 'One'), (2, 'Two'), (3, 'Three')])
        for tid in (1, 2, 3):
            track(con, tid, tid)
        for offset in range(5):
            con.execute('INSERT INTO post VALUES (?, ?, ?, 1, 0)', (100 + offset, 'a', stamp(11, year=2025)))
        for quarter, artist in enumerate([1, 1, 2, 3]):
            for offset in range(5):
                post(con, quarter * 5 + offset + 1, 'a', artist, month=quarter * 3 + 1)
        for offset in range(5):
            post(con, 30+offset, 'b', 1, month=1)
            post(con, 40+offset, 'b', 1, month=7)
    a, b = build_wrapped(path)['people']
    assert [(c['start'], c['end'], c['artist']) for c in a['chapters']] == [('2025-11', '2026-06', 'One'), ('2026-07', '2026-09', 'Two'), ('2026-10', '2026-10', 'Three')]
    assert a['chapters'][0]['count'] == 15
    assert not b['chapters']


def test_matches_use_distinct_tracks_artists_and_mutual_neighbors(tmp_path):
    path = database(tmp_path, ('a', 'b', 'c', 'd', 'sparse'))
    with sqlite3.connect(path) as con:
        con.executemany('INSERT INTO artist VALUES (?, ?)', [(i, f'Artist {i}') for i in range(1, 7)])
        for tid in range(1, 31):
            track(con, tid, artist=(tid-1)//5+1)
        mid = 0
        for uid in ('a', 'b', 'c', 'd'):
            for tid in range(1 if uid != 'd' else 16, 16 if uid != 'd' else 31):
                mid += 1
                post(con, mid, uid, tid)
        for i in range(30):
            mid += 1
            post(con, mid, 'sparse', 1)
    data = build_wrapped(path)
    a, b, c, d, sparse = data['people']
    assert a['twin']['person']['id'] == b['person']['id']
    assert b['twin']['person']['id'] == a['person']['id']
    assert a['twin']['mutual'] and b['twin']['mutual']
    assert c['twin']['person']['id'] == a['person']['id'] and not c['twin']['mutual']
    assert a['twin']['sharedArtistCount'] == 3 and a['twin']['sharedTracks'] == 15
    assert d['twin'] is None  # Same genre, no shared artists.
    assert sparse['twin'] is None  # Repeat posts cannot meet distinct-track eligibility.
    assert a['persona']['title'] == 'The Group Curator'
    assert sparse['persona']['title'] == 'The Loyal Regular'
    assert build_wrapped(path) == data
    for uid in ('"a"', '"b"', '"c"', '"d"', '"sparse"'):
        assert uid not in json.dumps(data)


def test_standout_and_persona_are_backed_by_facts(tmp_path):
    path = database(tmp_path)
    with sqlite3.connect(path) as con:
        con.executemany('INSERT INTO artist VALUES (?, ?)', [(i, f'Artist {i}') for i in range(1, 6)])
        for tid in range(1, 6):
            track(con, tid, tid, genre=f'Genre {tid}')
            for repeat in range(2):
                post(con, tid * 2 + repeat, 'a', tid)
    person = build_wrapped(path)['people'][0]
    assert person['persona']['title'] == 'The Genre Jumper'
    assert person['standout']['value'] == 5
    assert person['standout']['label'] == 'artists only you shared'


def test_group_counts_distinct_tracks_across_members_across_years(tmp_path):
    path = database(tmp_path, ('a', 'b', 'inactive'))
    with sqlite3.connect(path) as con:
        con.execute("INSERT INTO artist VALUES (1, 'One')")
        track(con, 1)
        track(con, 2)
        post(con, 1, 'a', 1, 3)
        post(con, 2, 'b', 1, 5)
        post(con, 3, 'b', 2, 2, month=2)
        con.execute('INSERT INTO post VALUES (4, ?, ?, 2, 99)', ('inactive', stamp(year=2025)))
        con.execute("INSERT INTO message VALUES (1, 'a', ?, 'service', 'migrate_from_group')", (stamp(12, 31, 2024),))
        con.executemany("INSERT INTO reaction VALUES (?, ?, ?)", [(4, 'b', '👍'), (4, 'a', '👍'), (4, 'b', '❤️'), (4, 'inactive', '👍')])
    result = build_wrapped(path)
    group = result['group']
    assert group['scope'] == 'group'
    assert group['person'] == {'id': 'group', 'name': 'Compusic'}
    assert group['sharedCount'] == 4
    assert group['uniqueTracks'] == 2  # The same track shared by two people counts once.
    assert group['memberCount'] == 3
    assert group['reactions'] == 109
    assert group['membership'] == {'date': '2024-12-31', 'source': 'first_activity', 'days': 397}
    assert group['firstShare']['sender']['name'] == 'Member inactive'
    assert [(p['name'], p['count']) for p in group['reactionLeaders']['reactors']] == [('Member b', 2), ('Member a', 1)]
    assert [p['count'] for p in group['reactionLeaders']['receivers']] == [99, 7, 3]
    assert group['artists'][0]['count'] == 4
    assert group['artists'][0]['uniqueTracks'] == 2
    assert group['tracks'][0]['reactions'] == 101
    assert sum(m['count'] for m in group['months']) == 4
    assert len(result['people']) == 3
    assert all(p['twin'] is None or p['twin']['person']['id'] != 'group' for p in result['people'])
