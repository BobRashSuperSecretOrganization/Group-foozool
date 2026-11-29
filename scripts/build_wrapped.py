"""Build year-scoped Wrapped summaries without exposing Telegram account IDs."""
from __future__ import annotations

import json
import os
import re
import sqlite3
from collections import Counter
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
YEAR = 2026
TZ = ZoneInfo('Asia/Tehran')


def build_wrapped(database: Path | None = None) -> dict:
    database = database or Path(os.environ.get('FOOZOOL_DB', ROOT / 'shared/foozool.db'))
    start = int(datetime(YEAR, 1, 1, tzinfo=TZ).timestamp())
    end = int(datetime(YEAR + 1, 1, 1, tzinfo=TZ).timestamp())
    with sqlite3.connect(f'file:{database.resolve()}?mode=ro', uri=True) as connection:
        connection.row_factory = sqlite3.Row
        accounts = connection.execute('SELECT id, display_name FROM account ORDER BY id').fetchall()
        rows = connection.execute('''SELECT p.account_id, p.sent_unix, p.track_id,
            p.n_reactions, t.title, t.display_artist, t.genre
            FROM post p LEFT JOIN track t ON t.id=p.track_id
            WHERE p.sent_unix >= ? AND p.sent_unix < ?''', (start, end)).fetchall()
    cutoff = datetime.fromtimestamp(max((row['sent_unix'] for row in rows), default=start), TZ).date().isoformat()
    people = []
    for index, account in enumerate(accounts, 1):
        public_id = account['id'] if re.fullmatch(r'listener-\d{1,9}', account['id']) else f'listener-{index:03d}'
        posts = [row for row in rows if row['account_id'] == account['id']]
        artists, genres, months, tracks = Counter(), Counter(), Counter(), {}
        for row in posts:
            months[datetime.fromtimestamp(row['sent_unix'], TZ).strftime('%Y-%m')] += 1
            if row['genre']:
                genres[row['genre']] += 1
            # Display artist is catalog text and may represent a collaboration.
            if row['display_artist']:
                artists[row['display_artist']] += 1
            if row['track_id'] is not None:
                track = tracks.setdefault(row['track_id'], {'title': row['title'] or 'Untitled track', 'artist': row['display_artist'] or 'Unknown artist', 'count': 0, 'reactions': 0})
                track['count'] += 1
                track['reactions'] += row['n_reactions'] or 0
        people.append({
            'year': YEAR,
            'person': {'id': public_id, 'name': account['display_name'] or f'Listener {index:03d}'},
            'sharedCount': len(posts), 'uniqueTracks': len(tracks),
            'artists': [{'name': name, 'count': count} for name, count in artists.most_common(5)],
            'genres': [{'name': name, 'count': count} for name, count in genres.most_common(5)],
            'tracks': sorted(tracks.values(), key=lambda track: (-track['count'], -track['reactions'], track['title']))[:5],
            'months': [{'month': f'{YEAR}-{month:02d}', 'count': months[f'{YEAR}-{month:02d}']} for month in range(1, 13)],
            'reactions': sum(row['n_reactions'] or 0 for row in posts), 'cutoff': cutoff,
        })
    return {'year': YEAR, 'timezone': str(TZ), 'cutoff': cutoff, 'people': people}


def main() -> None:
    output = ROOT / 'web/data/runtime/wrapped-2026.json'
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(build_wrapped(), ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
