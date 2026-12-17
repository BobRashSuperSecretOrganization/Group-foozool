"""Ingest a Telegram Desktop machine-readable (JSON) chat export."""
from __future__ import annotations

import calendar
import json
import sqlite3
import time
from pathlib import Path


def _text(t) -> str:
    if isinstance(t, str):
        return t
    return "".join(p if isinstance(p, str) else p.get("text", "") for p in t)


def _links(m: dict) -> list[str]:
    out = []
    for e in m.get("text_entities", []):
        if e.get("type") == "link":
            out.append(e["text"])
        elif e.get("type") == "text_link" and e.get("href"):
            out.append(e["href"])
    return out


def ingest(con: sqlite3.Connection, path: Path) -> dict:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    # Desktop can emit ID-only placeholders for unsupported messages.
    msgs = [m for m in data["messages"] if not (m["type"] == "unsupported" and "date_unixtime" not in m)]

    con.execute(
        "INSERT OR REPLACE INTO chat(id, name, type, source_file, imported_at) VALUES (?,?,?,?,?)",
        (data.get("id"), data.get("name"), data.get("type"), str(path), time.strftime("%Y-%m-%dT%H:%M:%S")),
    )

    accounts: dict[str, dict] = {}

    def touch(aid: str | None, name: str | None, ts: int) -> None:
        if not aid:
            return
        a = accounts.setdefault(aid, {"name": None, "first": ts, "last": ts})
        if name:  # keep the latest non-empty name
            a["name"] = name
        a["first"] = min(a["first"], ts)
        a["last"] = max(a["last"], ts)

    msg_rows, post_rows, rc_rows, r_rows = [], [], [], []
    for m in msgs:
        ts = int(m["date_unixtime"])
        # exported "date" strings are naive local times of the exporting machine;
        # derive that machine's offset from this message so reaction dates convert correctly
        offset = ts - calendar.timegm(time.strptime(m["date"], "%Y-%m-%dT%H:%M:%S"))
        aid = m.get("from_id") or m.get("actor_id")
        touch(aid, m.get("from") or m.get("actor"), ts)
        msg_rows.append((
            m["id"], aid, ts, m["type"], m.get("media_type"), m.get("action"), _text(m.get("text", "")),
            m.get("reply_to_message_id"), m.get("forwarded_from"), m.get("forwarded_from_id"), m.get("via_bot"),
        ))
        total = 0
        for r in m.get("reactions", []):
            emoji = r.get("emoji") or r.get("document_id") or r.get("type")
            rc_rows.append((m["id"], emoji, r["count"]))
            total += r["count"]
            for who in r.get("recent", []):
                rid = who.get("from_id")
                if not rid:
                    continue
                rts = (calendar.timegm(time.strptime(who["date"], "%Y-%m-%dT%H:%M:%S")) + offset
                       if who.get("date") else None)
                touch(rid, who.get("from"), ts)
                r_rows.append((m["id"], emoji, rid, rts, "export"))
        if m.get("media_type") == "audio_file":
            post_rows.append((
                m["id"], aid, ts, m.get("performer"), m.get("title"), m.get("file_name"),
                m.get("duration_seconds"), m.get("file_size"), m.get("mime_type"),
                _text(m.get("text", "")), json.dumps(_links(m)), int("forwarded_from" in m), total,
            ))

    con.executemany(
        """INSERT INTO account(id, display_name, is_deleted, first_seen, last_seen) VALUES (?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,
             first_seen=min(first_seen, excluded.first_seen), last_seen=max(last_seen, excluded.last_seen)""",
        [(k, v["name"] or "Deleted Account", int(not v["name"]), v["first"], v["last"]) for k, v in accounts.items()],
    )
    con.executemany("INSERT OR REPLACE INTO message VALUES (?,?,?,?,?,?,?,?,?,?,?)", msg_rows)
    con.executemany(
        """INSERT INTO post(message_id, account_id, sent_unix, raw_performer, raw_title, file_name, duration_s,
             file_size, mime_type, caption, links, is_forward, n_reactions) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(message_id) DO UPDATE SET n_reactions=excluded.n_reactions""",
        post_rows,
    )
    con.executemany("INSERT OR REPLACE INTO reaction_count VALUES (?,?,?)", rc_rows)
    # don't overwrite api-sourced rows with export rows
    con.executemany("INSERT OR IGNORE INTO reaction VALUES (?,?,?,?,?)", r_rows)
    refresh_account_counts(con)
    con.commit()
    return {"messages": len(msg_rows), "posts": len(post_rows), "accounts": len(accounts),
            "reaction_total": sum(r[2] for r in rc_rows), "reactions_named": len(r_rows)}


def refresh_account_counts(con: sqlite3.Connection) -> None:
    con.executescript("""
        UPDATE account SET
          n_messages = (SELECT count(*) FROM message WHERE account_id = account.id),
          n_posts = (SELECT count(*) FROM post WHERE account_id = account.id),
          n_reactions_given = (SELECT count(*) FROM reaction WHERE account_id = account.id);
    """)
