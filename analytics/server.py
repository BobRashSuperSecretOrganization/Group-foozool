"""Compusic's private reporting service. Only the local TLS gateway talks to this process."""
import hmac
import json
import os
import re
import shutil
import sqlite3
import statistics
import time
from contextlib import closing
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).parent
STATE = Path(os.environ.get("STATE_DIRECTORY", "/var/lib/compusic"))
DB = STATE / "plays.sqlite3"
CHAPTERS = ("welcome membership shares first-share chapters artists songs hit genres month "
            "received given top-reactors top-receivers twin standout persona crowd recap credits").split()
SCREENS = set(CHAPTERS) | {"lead-" + key for key in CHAPTERS}


def connect():
    db = sqlite3.connect(DB, timeout=4)
    db.row_factory = sqlite3.Row
    return db


def init():
    with closing(connect()) as db:
        db.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS recap_counts (
          day TEXT, edition TEXT, subject TEXT, count INTEGER NOT NULL,
          PRIMARY KEY(day,edition,subject)
        ) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS visits (
          id TEXT PRIMARY KEY, started INTEGER, device TEXT
        ) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS plays (
          id TEXT PRIMARY KEY, started INTEGER, updated INTEGER, edition TEXT,
          subject TEXT, device TEXT, deck TEXT, release TEXT, seq INTEGER, last TEXT
        ) WITHOUT ROWID;
        CREATE INDEX IF NOT EXISTS by_start ON plays(started);
        CREATE TABLE IF NOT EXISTS views (
          play TEXT, idx INTEGER, screen TEXT, ms INTEGER, opens INTEGER, saves INTEGER,
          PRIMARY KEY(play,idx)
        ) WITHOUT ROWID;
        """)


def require(test):
    if not test:
        raise ValueError("invalid event")


def tehran_day(timestamp):
    return time.strftime("%Y-%m-%d", time.gmtime(timestamp + 12600))


def ingest(db, body, labels, now):
    require(isinstance(body, dict))
    if body["kind"] == "count":
        require(set(body) == {"kind", "edition", "subject"})
        edition, subject = body["edition"], body["subject"]
        require(isinstance(edition, str) and isinstance(subject, str) and subject in labels.get(edition, {}))
        db.execute("""INSERT INTO recap_counts VALUES(?,?,?,1)
            ON CONFLICT(day,edition,subject) DO UPDATE SET count=count+1""",
            (tehran_day(now), edition, subject))
        return
    key, device = body["id"], body["device"]
    require(isinstance(key, str) and re.fullmatch("[a-f0-9]{32}", key))
    require(device in ("mobile", "desktop"))
    if body["kind"] == "visit":
        db.execute("INSERT OR IGNORE INTO visits VALUES(?,?,?)", (key, now, device))
        return
    require(body["kind"] == "play")
    deck, edition, subject = body["deck"], body["edition"], body["subject"]
    require(isinstance(edition, str) and isinstance(subject, str) and subject in labels.get(edition, {}))
    require(isinstance(deck, list) and 1 <= len(deck) <= 50 and all(
        isinstance(s, str) and s in SCREENS for s in deck) and len(set(deck)) == len(deck))
    release = body.get("release", "")
    require(isinstance(release, str) and re.fullmatch("[a-f0-9]{0,12}", release))
    views = body["views"]
    require(isinstance(views, list) and 1 <= len(views) <= 64)
    for row in views:
        require(isinstance(row, list) and len(row) == 5)
        idx, screen, ms, opens, saves = row
        require(screen in deck and all(type(v) is int and v >= 0 for v in (idx, ms, opens, saves)))
        require(idx < 1000 and ms <= 3600000 and max(opens, saves) <= 99)
    seq, last, *_ = max(views, key=lambda v: v[0])
    order = ",".join(deck)
    current = db.execute("SELECT subject,edition,deck FROM plays WHERE id=?", (key,)).fetchone()
    if current:
        require(tuple(current) == (subject, edition, order))
    db.execute("""INSERT INTO plays VALUES(?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,
        last=CASE WHEN excluded.seq>=seq THEN excluded.last ELSE last END,
        seq=max(seq,excluded.seq)""",
        (key, now, now, edition, subject, device, order, release, seq, last))
    db.executemany("""INSERT INTO views VALUES(?,?,?,?,?,?)
        ON CONFLICT(play,idx) DO UPDATE SET ms=max(ms,excluded.ms),
        opens=max(opens,excluded.opens), saves=max(saves,excluded.saves)
        WHERE screen=excluded.screen""", [(key, *v) for v in views])


def summary(db, labels, days, selection, now):
    # Align all sources to the same Tehran calendar days as the chart.
    midnight = now - (now + 12600) % 86400
    start = midnight - (days - 1)*86400 if days else 0
    counts = db.execute("SELECT * FROM recap_counts WHERE day>=?", (tehran_day(start),)).fetchall()
    every = db.execute("SELECT * FROM plays WHERE started>=? ORDER BY started", (start,)).fetchall()
    visits = db.execute("SELECT count(*) FROM visits WHERE started>=?", (start,)).fetchone()[0]
    def selected(p):
        return (selection == "all" or (selection == "personal" and p["subject"] != "group")
                or selection in (p["subject"], p["edition"]+"/"+p["subject"]))
    plays = [p for p in every if selected(p)]
    by_id = {p["id"]: {} for p in plays}
    for v in db.execute("""SELECT v.* FROM views v JOIN plays p ON p.id=v.play
                           WHERE p.started>=?""", (start,)):
        if v["play"] not in by_id:
            continue
        item = by_id[v["play"]].setdefault(v["screen"], [0, 0, 0, 0])
        for i, value in enumerate((v["ms"], 1, v["opens"], v["saves"])):
            item[i] += value
    def counters():
        return dict(plays=0, measured=0, done=0, ms=0, opens=0, saves=0, mobile=0, group=0)
    total, targets, slides, daily = counters(), {}, {}, {}
    def buckets(p, day):
        key = p["edition"]+"/"+p["subject"]
        name = labels.get(p["edition"], {}).get(p["subject"], p["subject"])
        person = targets.setdefault(key, dict(key=key, name=name, **counters()))
        return total, person, daily.setdefault(day, counters())

    for p in counts:
        if selected(p):
            for bucket in buckets(p, p["day"]):
                bucket["plays"] += p["count"]
                if p["subject"] == "group":
                    bucket["group"] += p["count"]
    for p in plays:
        screens = by_id[p["id"]]
        for bucket in buckets(p, tehran_day(p["started"])):
            bucket["plays"] += 1
            bucket["measured"] += 1
            bucket["done"] += "recap" in screens
            bucket["mobile"] += p["device"] == "mobile"
            bucket["group"] += p["subject"] == "group"
            for ms, _, opens, saves in screens.values():
                bucket["ms"] += ms
                bucket["opens"] += opens
                bucket["saves"] += saves
        for name in p["deck"].split(","):
            stat = slides.setdefault(name, dict(name=name, eligible=0, reached=0, times=[],
                                                 replays=0, exits=0, opens=0, saves=0))
            stat["eligible"] += 1
            if name in screens:
                ms, count, opens, saves = screens[name]
                stat["reached"] += 1
                stat["times"].append(ms)
                stat["replays"] += count > 1
                stat["opens"] += opens
                stat["saves"] += saves
                stat["exits"] += (name == p["last"] and now-p["updated"] >= 1800 and "recap" not in screens)
    for s in slides.values():
        times = s.pop("times")
        s["median"] = statistics.median(times) if times else 0
        s["mean"] = sum(times)/max(1, len(times))
    choices = sorted({(p["edition"]+"/"+p["subject"],labels.get(p["edition"],{}).get(p["subject"],p["subject"]))
                      for p in every + counts if p["subject"] != "group"}, key=lambda x:x[1].casefold())
    return dict(visits=visits, total=total, choices=choices, days=daily, subjects=sorted(
        targets.values(), key=lambda x:-x["plays"]), slides=list(slides.values()),
        disk=shutil.disk_usage(STATE).free//1048576)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, data=b"", kind="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlsplit(self.path)
        if path.path == "/analytics":
            return self.reply(200, (ROOT/"index.html").read_bytes(), "text/html; charset=utf-8")
        if path.path != "/report":
            return self.reply(404)
        args = parse_qs(path.query)
        days = args.get("days", ["7"])[0]
        if days not in {"1", "7", "30", "90", "0"}:
            return self.reply(400)
        with closing(connect()) as db, db:
            db.execute("BEGIN")
            stats = summary(db, LABELS, int(days), args.get("subject", ["all"])[0], int(time.time()))
        self.reply(200, json.dumps(stats).encode())

    def do_POST(self):
        if self.path != "/collect" or not hmac.compare_digest(
                self.headers.get("Authorization", "").encode(), TOKEN):
            return self.reply(403)
        try:
            size = int(self.headers.get("Content-Length", 0))
            require(0 < size <= 8192)
            body = json.loads(self.rfile.read(size))
            if shutil.disk_usage(STATE).free < 64*1048576:
                return self.reply(507)
            with closing(connect()) as db, db:
                ingest(db, body, LABELS, int(time.time()))
        except (TypeError, ValueError, KeyError, RecursionError):
            return self.reply(400)
        except sqlite3.Error:
            return self.reply(503)
        self.reply(204)


if __name__ == "__main__":
    LABELS = json.loads((ROOT/"labels.json").read_text())
    TOKEN = b"Bearer " + (Path(os.environ["CREDENTIALS_DIRECTORY"])/"secret").read_bytes().strip()
    init()
    HTTPServer(("127.0.0.1", 9411), Handler).serve_forever()
