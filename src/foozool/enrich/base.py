"""Cached, rate-limited HTTP fetching.

HTTP runs in worker threads; all SQLite access stays on the calling thread.
Every response (including 'not found') is stored in api_cache, so re-runs are free
and field derivation can be changed without re-querying.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Callable, Iterable

import httpx

UA = "foozool/0.1 (music-group research; https://github.com/BobRashSuperSecretOrganization/telegram-wrapped-maker)"


class RateLimiter:
    def __init__(self, per_second: float):
        self.interval = 1.0 / per_second
        self.lock = threading.Lock()
        self.next = 0.0

    def wait(self) -> None:
        with self.lock:
            now = time.monotonic()
            t = max(now, self.next)
            self.next = t + self.interval
        if t > now:
            time.sleep(t - now)


def cached(con: sqlite3.Connection, source: str, key: str):
    row = con.execute("SELECT status, body FROM api_cache WHERE source=? AND key=?", (source, key)).fetchone()
    if row is None:
        return None
    return json.loads(row["body"]) if row["body"] else {}


def fetch_many(
    con: sqlite3.Connection,
    source: str,
    keys: Iterable[str],
    url_for: Callable[[str], tuple[str, dict]],
    per_second: float,
    workers: int = 4,
    is_retryable: Callable[[dict], bool] = lambda b: False,
    progress_every: int = 500,
    breaker: int = 8,
) -> int:
    """Fetch all uncached keys, store bodies in api_cache. Returns number fetched."""
    todo = [k for k in dict.fromkeys(keys) if cached(con, source, k) is None]
    if not todo:
        return 0
    limiter = RateLimiter(per_second)
    local = threading.local()
    # circuit breaker: if the host stops answering (VPN, outage), give up fast instead of
    # backing off on thousands of keys; everything unfetched simply stays uncached.
    state = {"fails": 0, "dead": False}
    state_lock = threading.Lock()

    def note(ok: bool) -> None:
        with state_lock:
            state["fails"] = 0 if ok else state["fails"] + 1
            if state["fails"] >= breaker:
                state["dead"] = True
    timeout = httpx.Timeout(20.0, connect=10.0)

    def client() -> httpx.Client:
        # one client per worker thread: a stuck connection can't block the others
        if not hasattr(local, "c"):
            local.c = httpx.Client(headers={"User-Agent": UA, "Accept": "application/json"},
                                   timeout=timeout, follow_redirects=True)
        return local.c

    def one(key: str):
        url, params = url_for(key)
        for attempt in range(6):
            if state["dead"]:
                break
            limiter.wait()
            try:
                # stream with a hard total deadline: per-read timeouts alone don't stop a trickling socket
                deadline = time.monotonic() + 45
                with client().stream("GET", url, params=params) as r:
                    chunks = []
                    for chunk in r.iter_bytes():
                        chunks.append(chunk)
                        if time.monotonic() > deadline:
                            raise httpx.ReadTimeout("total deadline exceeded")
                    content = b"".join(chunks)
                note(True)
                if r.status_code in (429, 503) or r.status_code >= 500:
                    time.sleep(2 ** attempt)
                    continue
                body = json.loads(content) if content else {}
                if is_retryable(body):
                    time.sleep(2 ** attempt)
                    continue
                return key, r.status_code, body
            except (httpx.HTTPError, json.JSONDecodeError):
                note(False)
                if hasattr(local, "c"):  # drop a possibly-wedged connection
                    local.c.close()
                    del local.c
                time.sleep(min(2 ** attempt, 8))
        return key, None, None

    done = 0
    with ThreadPoolExecutor(workers) as pool:
        futures = [pool.submit(one, k) for k in todo]
        for f in as_completed(futures):
            key, status, body = f.result()
            if status is None:
                continue  # leave uncached; next run retries
            con.execute(
                "INSERT OR REPLACE INTO api_cache(source, key, status, body, fetched_at) VALUES (?,?,?,?,?)",
                (source, key, status, json.dumps(body, ensure_ascii=False), int(time.time())),
            )
            done += 1
            con.commit()  # short write transactions: other processes share this DB
            if done % progress_every == 0:
                print(f"  [{source}] {done}/{len(todo)}", flush=True)
    con.commit()
    if state["dead"]:
        print(f"  [{source}] host unreachable: stopped after {done}/{len(todo)} (rest stays uncached)", flush=True)
    return done
