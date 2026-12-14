import json
import sqlite3

import pytest

from foozool import db as dbm
from foozool.analysis.data import load
from foozool.publish import publish
from foozool.redaction import audit_database, audit_json


def private_db(path):
    con = dbm.connect(path)
    con.executescript("""
        INSERT INTO account(id, display_name, username, n_posts) VALUES ('user42', 'Ada Example', 'Ada_Handle', 1);
        INSERT INTO message(id, account_id, sent_unix, kind, text) VALUES (99, 'user42', 1700000000, 'message', 'secret');
        INSERT INTO track(id, norm_key, title, display_artist, n_posts, n_posters) VALUES (7, 'artist|song', 'Song', 'Artist', 1, 1);
        INSERT INTO artist(id, name, norm_name) VALUES (1, 'Telegram', 'telegram');
        INSERT INTO track_artist(track_id, artist_id, role, position) VALUES (7, 1, 'main', 0);
        INSERT INTO track_genre(track_id, genre, weight, source) VALUES (7, 'http musicbrainz org tag', 1, 'provider');
        INSERT INTO artist_genre(artist_id, genre, weight, source) VALUES (1, 'contact@example.com', 1, 'provider');
        INSERT INTO artist_genre(artist_id, genre, weight, source) VALUES (1, 'rock', 1, 'provider');
        INSERT INTO post(message_id, account_id, sent_unix, raw_performer, raw_title, file_name, caption, track_id, n_reactions, parse_quality)
            VALUES (99, 'user42', 1700000000, 'Ada', 'Secret Song', 'secret.mp3', 'private caption', 7, 1, 'ok');
        INSERT INTO reaction_count(message_id, emoji, count) VALUES (99, '❤', 1);
        INSERT INTO reaction(message_id, emoji, account_id, reacted_unix, source) VALUES (99, '❤', 'user42', 1700000100, 'export');
    """)
    con.commit()
    return con


def test_publish_is_repeatable_and_redacts(tmp_path):
    source = tmp_path / "private.db"
    private_db(source).close()
    first = tmp_path / "one.db"
    second = tmp_path / "two.db"
    m1 = publish(source, first)
    m2 = publish(source, second)
    assert m1["dataset_version"] == m2["dataset_version"]
    assert m1["listener_count"] == 1
    assert audit_database(first) == []
    with sqlite3.connect(first) as con:
        assert con.execute("SELECT id, display_name, username FROM account").fetchone() == ("listener-001", "Listener 001", None)
        assert con.execute("SELECT raw_title, caption FROM post").fetchone() == (None, None)
        assert con.execute("SELECT reacted_unix FROM reaction").fetchone()[0] is None
        assert con.execute("SELECT count(*) FROM reaction_count").fetchone()[0] == 1
        assert con.execute("SELECT name FROM artist").fetchone()[0] == "Telegram"
        assert con.execute("SELECT genre FROM artist_genre").fetchall() == [("rock",)]
        assert con.execute("SELECT count(*) FROM track_genre").fetchone()[0] == 0
    with dbm.connect(first) as con:
        assert len(load(con).posts) == 1


def test_audit_fails_for_identity_and_raw_json(tmp_path):
    source = tmp_path / "bad.db"
    private_db(source).close()
    assert audit_database(source)
    payload = tmp_path / "response.json"
    payload.write_text(json.dumps({"text": "secret", "account_id": "listener-001"}))
    assert audit_json(payload)


def test_audit_allows_ordinary_catalog_name_but_not_url_or_email(tmp_path):
    payload = tmp_path / "catalog.json"
    payload.write_text(json.dumps({"artist": "Telegram", "genre": "rock"}))
    assert audit_json(payload) == []
    payload.write_text(json.dumps({"artist": "Telegram", "genre": "https://example.test/tag"}))
    assert audit_json(payload)
