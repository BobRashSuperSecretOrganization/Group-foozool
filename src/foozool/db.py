"""SQLite helpers."""
from __future__ import annotations

import sqlite3
from importlib.resources import files
from pathlib import Path

DEFAULT_DB = Path("data/foozool.db")


def connect(path: Path | str = DEFAULT_DB) -> sqlite3.Connection:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path, timeout=60)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=NORMAL")
    con.executescript(files("foozool").joinpath("schema.sql").read_text())
    _migrate(con)
    return con


# columns added after the first schema version: (table, column, type)
_ADDED = [("track", "genre", "TEXT"), ("track", "subgenre", "TEXT")]


def _migrate(con: sqlite3.Connection) -> None:
    for table, col, typ in _ADDED:
        cols = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
        if col not in cols:
            con.execute(f"ALTER TABLE {table} ADD COLUMN {col} {typ}")
    con.commit()


def set_source(con: sqlite3.Connection, entity: str, entity_id: int, field: str, source: str) -> None:
    con.execute(
        "INSERT OR REPLACE INTO field_source(entity, entity_id, field, source) VALUES (?,?,?,?)",
        (entity, entity_id, field, source),
    )
