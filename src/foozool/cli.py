"""foozool command line."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import typer

from . import db as dbm

app = typer.Typer(no_args_is_help=True, add_completion=False)
DB = typer.Option(dbm.DEFAULT_DB, "--db", help="SQLite database path")


@app.command()
def ingest(export: Path = typer.Argument(..., help="result.json from a Telegram Desktop JSON export"), db: Path = DB):
    """Load a Telegram JSON export into the database."""
    from .ingest.json_export import ingest as run
    con = dbm.connect(db)
    typer.echo(json.dumps(run(con, export), indent=1))


@app.command()
def normalize(db: Path = DB):
    """Clean titles, split artists, and group posts into unique tracks."""
    from .songs.dedupe import normalize_and_dedupe
    con = dbm.connect(db)
    typer.echo(json.dumps(normalize_and_dedupe(con), indent=1))


@app.command()
def enrich(
    db: Path = DB,
    source: str = typer.Option("all", help="deezer | musicbrainz | all"),
    limit: int = typer.Option(0, help="max items per source (0 = all)"),
    offline: bool = typer.Option(False, help="Deezer: use only cached responses, no network"),
):
    """Look up tracks/artists in music catalogs (cached, resumable)."""
    con = dbm.connect(db)
    if source in ("deezer", "all"):
        from .enrich.deezer import run as dz
        typer.echo(json.dumps(dz(con, limit=limit, offline=offline), indent=1))
    if source in ("musicbrainz", "all"):
        from .enrich.musicbrainz import run as mb
        typer.echo(json.dumps(mb(con, limit=limit), indent=1))
    from .enrich.derive import run as derive
    typer.echo(json.dumps(derive(con), indent=1))


@app.command()
def derive(db: Path = DB):
    """Recompute derived fields (language, genre tree, merges) from cached data."""
    from .enrich.derive import run
    con = dbm.connect(db)
    typer.echo(json.dumps(run(con), indent=1))


@app.command()
def sync(
    chat: str = typer.Argument(..., help="chat id, @username or invite link of the group"),
    db: Path = DB,
    config: Path = typer.Option(Path("config.local.toml"), help="file with [telegram] api_id/api_hash"),
):
    """Fetch the full reactor lists from Telegram (needs your own API credentials)."""
    from .ingest.telethon_sync import run
    con = dbm.connect(db)
    typer.echo(json.dumps(run(con, chat, config), indent=1))


@app.command()
def events(path: Path = typer.Argument(Path("events.yaml")), db: Path = DB):
    """Load exam/holiday/event windows from a YAML file."""
    from .analysis.temporal import load_events
    con = dbm.connect(db)
    typer.echo(f"loaded {load_events(con, path)} events")


@app.command()
def analyze(db: Path = DB, all_posts: bool = typer.Option(False, help="use all posts, not only fully-attributed ones")):
    """Print the theory test and graph summary."""
    from .analysis import graph, theory
    from .analysis.data import load
    con = dbm.connect(db)
    f = load(con)
    t = theory.run(f, only_complete=not all_posts)
    typer.echo(f"theory: {t.n_posts} posts x {t.n_users} people, {len(t.rows)} pairs. {t.note}")
    if not t.model.empty:
        typer.echo(t.model.round(3).to_string())
        typer.echo(t.by_quintile.round(3).to_string())
        typer.echo(f"taste_sim coef {t.observed_coef:.3f}; shuffled-profile null coefs {[round(x, 3) for x in t.null_coefs]}")
    g = graph.run(f)
    typer.echo(json.dumps(g.metrics, indent=1, default=float))
    typer.echo(f"mantel(taste similarity ~ mutual reactions): r={g.mantel_r:.3f} p={g.mantel_p:.3f}")


@app.command()
def report(db: Path = DB):
    """Print a data-quality / coverage summary."""
    from .analysis.quality import coverage
    con = dbm.connect(db)
    typer.echo(json.dumps(coverage(con), indent=1, ensure_ascii=False))


@app.command("publish")
def publish_public(
    source: Path = typer.Option(..., "--source", help="Private source SQLite database"),
    output: Path = typer.Option(..., "--output", help="Separate public SQLite database"),
    mapping: Path | None = typer.Option(None, "--mapping", help="Private JSON label mapping; never deploy it"),
):
    """Create an atomic, anonymized public snapshot and manifest."""
    from .publish import publish
    typer.echo(json.dumps(publish(source, output, mapping), indent=2, ensure_ascii=False))


@app.command("audit-public")
def audit_public(path: Path = typer.Argument(..., help="Public SQLite database or API JSON")):
    """Audit a public artifact for forbidden fields and suspicious values."""
    from .redaction import audit
    errors = audit(path)
    typer.echo(json.dumps({"ok": not errors, "errors": errors}, indent=2))
    if errors:
        raise typer.Exit(1)


@app.command()
def dash(db: Path = DB, port: int = 8501):
    """Open the dashboard."""
    app_path = Path(__file__).parent / "dashboard" / "app.py"
    subprocess.run([sys.executable, "-m", "streamlit", "run", str(app_path), "--server.port", str(port),
                    "--", "--db", str(db.resolve())], check=False)


@app.command()
def run(export: Path, db: Path = DB, skip_enrich: bool = False):
    """Full pipeline: ingest -> normalize -> enrich -> derive."""
    ingest(export, db)
    normalize(db)
    if not skip_enrich:
        enrich(db, "all", 0)
    report(db)


if __name__ == "__main__":
    app()
