"""Audits public Foozool snapshots for identity and raw-content leakage."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from .publish import PUBLIC_LABEL, is_suspicious_text

FORBIDDEN_COLUMNS = {"text", "caption", "file_name", "links", "source_file", "body", "username", "forwarded_from", "forwarded_from_id", "via_bot"}
def audit_database(path: Path | str) -> list[str]:
    errors: list[str] = []
    with sqlite3.connect(path) as con:
        for table, in con.execute("SELECT name FROM sqlite_master WHERE type='table'"):
            cols = [r[1] for r in con.execute(f"PRAGMA table_info({table})")]
            for col in cols:
                if col in FORBIDDEN_COLUMNS and con.execute(f"SELECT count(*) FROM {table} WHERE {col} IS NOT NULL").fetchone()[0]:
                    errors.append(f"{table}.{col} contains non-null data")
            if table == "account":
                for value, in con.execute("SELECT display_name FROM account WHERE display_name IS NOT NULL"):
                    if not PUBLIC_LABEL.fullmatch(value):
                        errors.append("account.display_name is not an anonymized Listener label")
            for col in cols:
                if col in {"text", "caption", "file_name", "links", "source_file", "body", "username", "forwarded_from", "forwarded_from_id", "via_bot"}:
                    continue
                for value, in con.execute(f"SELECT {col} FROM {table} WHERE typeof({col})='text'"):
                    if is_suspicious_text(value):
                        errors.append(f"suspicious value in {table}.{col}")
                        break
    return sorted(set(errors))


def audit_json(path: Path | str) -> list[str]:
    errors: list[str] = []
    data = json.loads(Path(path).read_text())
    def walk(value, key=""):
        if isinstance(value, dict):
            for k, v in value.items():
                if k.lower() in {"text", "caption", "filename", "file_name", "username", "message_id", "account_id", "reactor_id"}:
                    errors.append(f"forbidden JSON field: {k}")
                walk(v, k)
        elif isinstance(value, list):
            for item in value: walk(item, key)
        elif isinstance(value, str) and is_suspicious_text(value):
            errors.append(f"suspicious JSON value at {key}")
    walk(data)
    return sorted(set(errors))


def audit(path: Path | str) -> list[str]:
    path = Path(path)
    return audit_json(path) if path.suffix.lower() == ".json" else audit_database(path)
