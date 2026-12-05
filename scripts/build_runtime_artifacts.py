"""Precompute the public API payloads consumed by the Next.js runtime."""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.extend((str(ROOT), str(ROOT / "src")))

from api import app
from build_wrapped import FILENAME as WRAPPED_FILENAME, build_wrapped


OUT = ROOT / "web" / "data" / "runtime"


def write(path: Path, value, metadata: dict | None = None) -> None:
    if metadata and isinstance(value, dict):
        value = {**value, **{key: metadata[key] for key in ("dataset_version", "generated_at", "analysis_version")}}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n")


def main() -> None:
    shutil.rmtree(OUT, ignore_errors=True)
    metadata = app.metadata()
    write(OUT / "metadata.json", metadata)
    write(OUT / WRAPPED_FILENAME, build_wrapped(), metadata)
    write(OUT / "overview.json", app.overview(), metadata)
    write(OUT / "catalog-summary.json", app.catalog_summary(), metadata)
    write(OUT / "tracks.json", app.tracks(q="", genre=None, language=None, catalog_match="all", limit=100_000, offset=0), metadata)
    people = app.people(limit=500, offset=0)
    write(OUT / "people.json", people, metadata)
    for item in people["items"]:
        write(OUT / "people" / f"{item['id']}.json", app.person(item["id"]), metadata)

    write(OUT / "time.json", app.time_analysis(None, "genre"), metadata)
    write(OUT / "events.json", app.events(None, 100_000, 0), metadata)
    for network in ("reaction", "taste"):
        for top in (25, 50, 100):
            write(OUT / f"graph-{network}-{top}.json", app.graph(15, network, top), metadata)
    write(OUT / "theory.json", app.theory_analysis(False), metadata)
    write(OUT / "theory-all.json", app.theory_analysis(True), metadata)
    write(OUT / "quality.json", app.quality(""), metadata)

    for name, function in {
        "consensus": lambda: app.consensus_tracks(200),
        "taste-evolution": app.taste_evolution,
        "lifecycle": lambda: app.lifecycle(200),
        "influence": lambda: app.listener_influence(200),
        "collaborations": lambda: app.collaborations(200),
        "diversity": app.diversity,
    }.items():
        write(OUT / "analytics" / f"{name}.json", function(), metadata)


if __name__ == "__main__":
    main()
