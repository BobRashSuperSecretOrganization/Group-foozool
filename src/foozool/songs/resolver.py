"""Plug-in point for fixing titles the rules can't parse (e.g. with a cheap LLM later).

Contract: given the raw Telegram fields, return a Parsed (artists, featured, title,
version) or None to keep the rule result. Results should be written back with
parse_quality='resolved' and field_source='resolver:<name>' so they stay filterable.

Nothing calls an external model yet. `review_queue()` lists what would be sent.
"""
from __future__ import annotations

import sqlite3
from typing import Protocol

from .normalize import Parsed


class Resolver(Protocol):
    name: str

    def resolve(self, performer: str | None, title: str | None, file_name: str | None) -> Parsed | None: ...


def review_queue(con: sqlite3.Connection, limit: int = 1000) -> list[sqlite3.Row]:
    """Posts worth a second opinion: unparseable, guessed, or whose track found no catalog match."""
    return con.execute("""
        SELECT p.message_id, p.raw_performer, p.raw_title, p.file_name, p.duration_s, p.parse_quality, t.match_status
        FROM post p LEFT JOIN track t ON t.id = p.track_id
        WHERE p.parse_quality IN ('bad', 'guessed') OR t.match_status IN ('none', 'low')
        ORDER BY t.n_posts DESC LIMIT ?""", (limit,)).fetchall()
