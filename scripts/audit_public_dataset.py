#!/usr/bin/env python
"""Fail if a public Foozool database or JSON response contains red flags."""
from __future__ import annotations

import json
import sys
from pathlib import Path

from foozool.redaction import audit

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: audit_public_dataset.py DATABASE_OR_JSON")
    errors = audit(Path(sys.argv[1]))
    print(json.dumps({"ok": not errors, "errors": errors}, indent=2))
    raise SystemExit(1 if errors else 0)
