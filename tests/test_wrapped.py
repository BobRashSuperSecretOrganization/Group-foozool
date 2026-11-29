"""Run with python3 tests/test_wrapped.py; checks year boundaries and aggregation."""
import sqlite3
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_wrapped import build_wrapped


def test_year_scope():
    with tempfile.TemporaryDirectory() as directory:
        database = Path(directory) / 'fixture.db'
        with sqlite3.connect(database) as connection:
            connection.executescript('''
                CREATE TABLE account(id TEXT, display_name TEXT);
                CREATE TABLE track(id INTEGER, title TEXT, display_artist TEXT, genre TEXT);
                CREATE TABLE post(account_id TEXT, sent_unix INTEGER, track_id INTEGER, n_reactions INTEGER);
                INSERT INTO account VALUES ('private-user', 'Test');
                INSERT INTO track VALUES (1, 'Song', 'Artist', 'Rock');
            ''')
            zone = ZoneInfo('Asia/Tehran')
            start = int(datetime(2026, 1, 1, tzinfo=zone).timestamp())
            end = int(datetime(2027, 1, 1, tzinfo=zone).timestamp())
            connection.executemany('INSERT INTO post VALUES (?, ?, 1, 2)', [('private-user', stamp) for stamp in [start - 1, start, end - 1, end]])
        data = build_wrapped(database)
        person = data['people'][0]
        assert person['person']['id'] == 'listener-001'
        assert person['sharedCount'] == 2 and person['uniqueTracks'] == 1
        assert person['reactions'] == 4
        assert person['months'][0]['count'] == person['months'][-1]['count'] == 1
        assert person['artists'] == [{'name': 'Artist', 'count': 2}]


if __name__ == '__main__':
    test_year_scope()
    print('Wrapped year-boundary and aggregation checks passed')
