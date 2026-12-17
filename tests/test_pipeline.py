"""End-to-end on a tiny synthetic export (no real chat data in the repo)."""
import json

import pytest

from foozool import db as dbm
from foozool.analysis import theory
from foozool.analysis.data import attribution_complete, load
from foozool.ingest.json_export import ingest
from foozool.songs.dedupe import normalize_and_dedupe


def _msg(i, uid, t, performer=None, title=None, reactions=None, **kw):
    m = {"id": i, "type": "message", "date": "2024-01-01T12:00:00", "date_unixtime": str(t),
         "from": f"User {uid}", "from_id": f"user{uid}", "text": "", "text_entities": []}
    if title is not None or performer is not None:
        m.update({"media_type": "audio_file", "performer": performer, "title": title,
                  "file_name": f"{performer} - {title}.mp3", "duration_seconds": 200, "file_size": 1})
    if reactions:
        m["reactions"] = reactions
    m.update(kw)
    return m


@pytest.fixture
def con(tmp_path):
    base = 1704100000  # 2024-01-01 12:36:40 local (+03:30) ~ the date string offset is derived per message
    msgs = [
        _msg(1, 1, base, "Radiohead", "Creep", [
            {"type": "emoji", "count": 2, "emoji": "🔥",
             "recent": [{"from": "User 2", "from_id": "user2", "date": "2024-01-01T13:00:00"},
                        {"from": "User 3", "from_id": "user3", "date": "2024-01-01T13:05:00"}]}]),
        _msg(2, 2, base + 60, "Radiohead", "Creep (Remastered 2009)"),          # duplicate of 1
        _msg(3, 3, base + 120, "<unknown>", "Radiohead - Creep (Live)"),        # live version, separate track
        _msg(4, 2, base + 180, "Googoosh", "Gol Bi Goldoon", [
            {"type": "emoji", "count": 5, "emoji": "❤", "recent": [
                {"from": "User 1", "from_id": "user1", "date": "2024-01-01T14:00:00"}]}]),   # 4 anonymous
        _msg(5, 1, base + 240, "Googoosh", "Gole Bi Goldoun"),                  # spelling variant of 4
        _msg(6, 3, base + 300, text="hello"),
        {"id": 7, "type": "unsupported"},
    ]
    p = tmp_path / "result.json"
    p.write_text(json.dumps({"name": "t", "type": "public_supergroup", "id": 1, "messages": msgs}))
    c = dbm.connect(tmp_path / "t.db")
    stats = ingest(c, p)
    assert stats["messages"] == 6 and stats["posts"] == 5
    assert stats["reaction_total"] == 7 and stats["reactions_named"] == 3
    return c


def test_reaction_time_uses_message_offset(con):
    # message date string 12:00 <-> unix base; reaction at 13:00 local must be base + 1h
    t = con.execute("SELECT reacted_unix FROM reaction WHERE account_id='user2'").fetchone()[0]
    assert t == 1704100000 + 3600


def test_dedupe(con):
    out = normalize_and_dedupe(con)
    assert out["tracks"] == 3  # Creep, Creep (live), Gol Bi Goldoon
    creep = con.execute("SELECT n_posts, version_tag FROM track WHERE title='Creep' AND version_tag IS NULL").fetchone()
    assert creep[0] == 2
    live = con.execute("SELECT version_of FROM track WHERE version_tag='live'").fetchone()
    assert live[0] is not None
    g = con.execute("SELECT n_posts, title FROM track WHERE display_artist='Googoosh'").fetchone()
    assert g[0] == 2


def test_attribution_complete(con):
    normalize_and_dedupe(con)
    f = load(con)
    complete = set(attribution_complete(f))
    assert 1 in complete and 4 not in complete


def test_theory_uses_only_past(con):
    """A user's own reaction to P must never feed into P's predictors."""
    normalize_and_dedupe(con)
    con.execute("UPDATE track SET language='en'")
    con.execute("UPDATE track SET language='fa' WHERE display_artist='Googoosh'")
    con.commit()
    f = load(con)
    rows = theory.build_rows(f, only_complete=False)
    # first post (message 1): nobody has history yet -> no candidate rows at all
    assert 1 not in set(rows["message_id"])
