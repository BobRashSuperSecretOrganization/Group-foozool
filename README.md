# Group-foozool

Turns a Telegram music-sharing group export into a song / artist / people database,
enriches every song from music catalogs, and tests whether people react more to
songs that match their taste. Python processes the data offline; the public dashboard
runs as a standalone Next.js app with precomputed analytics.

## Just look at the results (no export needed)

```bash
git clone -b feat/pipeline https://github.com/barbodak/Group-foozool && cd Group-foozool
uv venv --python 3.12 && uv pip install -e .
.venv/bin/foozool dash --db shared/foozool.db      # opens the dashboard
```

`shared/foozool.db` is a snapshot of the analysed group (messages, songs, artists, reactions,
enrichment) without the raw API cache. It contains real names: keep this repo private.

## Quick start

```bash
uv venv --python 3.12 && uv pip install -e '.[dev,telethon]'

# 1. Telegram Desktop -> group -> ⋮ -> Export chat history -> Format: "Machine-readable JSON"
#    (media not needed). Put result.json in raw-data/ (git-ignored).
foozool ingest raw-data/result.json      # messages, people, posts, reactions
foozool normalize                        # clean titles, split artists, dedupe -> tracks
foozool enrich                           # Deezer + MusicBrainz (cached, resumable; ~2-4 h first time)
foozool events events.yaml               # optional: exam/holiday windows (see events.example.yaml)
foozool report                           # coverage numbers
foozool dash                             # dashboard at http://localhost:8501
```

`foozool run raw-data/result.json` chains ingest → normalize → enrich → report.

## Web dashboard runtime

The deployed dashboard does not require Python, FastAPI, pandas, or the private
database. Python is only used to publish the redacted dataset and precompute the
analytics payloads.

```bash
# From the repository root, after processing data:
foozool publish --source shared/foozool.db --output artifacts/public.db
cd web
npm install
FOOZOOL_DB=../artifacts/public.db npm run build:data
npm run dev              # dashboard at http://localhost:3000
```

`npm run build:data` is an offline build step. The Next.js runtime reads the
generated JSON files from `web/data/runtime` and serves the existing `/api/...`
contract through Next.js route handlers. Deploy the `web` app after generating
those files; no Python process is needed at runtime.

The generated runtime includes metadata, catalog and people data, graph payloads,
theory results, quality results, and all insight analytics. Regenerate it whenever
the published dataset changes.

For the animated Wrapped home screen, see the [Rive artwork workflow](docs/rive-workflow.md): editable source, export, the tested splash-flag modification, React integration, and browser validation.

### Optional: complete reaction data

The export names at most **3 recent reactors per emoji**, so about half of all
reactions are anonymous counts. To get every reactor (with timestamp):

1. Create an app at <https://my.telegram.org> → *API development tools*.
2. `cp config.example.toml config.local.toml` and fill `api_id` / `api_hash`.
3. `foozool sync <chat id>` (the id is in `result.json` → `"id"`). The first run asks for your phone
   number and login code. It is resumable and respects Telegram's rate limits.

Then open the Theory page and switch on **Use all posts**.

### Wrapped story previews

Top Songs and Biggest Hit can play 30-second Deezer previews for matched tracks.
The Wrapped build includes the Deezer track IDs. On play, Next.js looks up the
preview URL and redirects the browser to Deezer's CDN, which serves the audio.
The player also preloads the next eligible track preview to reduce the wait
when you advance to its story.

## Pipeline

| Step | What it does | Source of truth |
|---|---|---|
| `ingest` | messages, accounts (stable `user…` ids), audio posts, reaction counts, named reactors with time | export |
| `normalize` | strips watermarks (`[@channel]`, `( site.ir )`, YouTube junk), splits `feat/ft/x/&/,`, pulls version tags (remix, live, slowed…), folds Finglish spelling variants, groups posts into tracks | rules (`songs/normalize.py`) |
| `enrich` deezer | name search + scoring (title, artist, duration) → canonical credits, album, release date, ISRC, BPM, popularity rank, album genre, artist fans | Deezer API |
| `enrich` musicbrainz | artist country / type / genre tags; first-release year and recording tags via ISRC | MusicBrainz API |
| `derive` | genre + sub-genre tree, language, country, merges tracks that hit the same recording | heuristics, labeled in `field_source` |
| `sync` | full reactor lists | Telegram API |

Every API response is stored in `api_cache`, so re-runs never re-query and derived
fields can be recomputed for free (`foozool derive`).

## Data model (SQLite, `data/foozool.db`)

`account`, `message`, `post` (one audio share, raw + parsed fields), `reaction` (who/emoji/when),
`reaction_count` (totals), `track`, `artist`, `track_artist` (role main/featured), `album`,
`track_genre`, `artist_genre`, `field_source` (which source set which field), `api_cache`, `calendar_event`.

## Analyses (dashboard pages)

- **Overview / Songs & artists**: top tracks, artists, genres, sub-genres, languages, release years.
- **People**: per-person profile (genres posted vs reacted to, artists, languages, hours) and a taste map of everyone.
- **Time & events**: weekday × hour heatmap, genre share over months, Jalali months, inside-vs-outside event windows with a day-block permutation test.
- **Graph**: who-reacts-to-whom network and taste-similarity network, communities (Louvain), reciprocity, clustering, centrality, and a Mantel test of *taste similarity vs mutual reactions*.
- **Theory**: logistic model of *did person U react to post P* using only information from before P: taste similarity, knows the artist, knows the track, popularity, social tie, base rate. Clustered by person, with a shuffled-profile null.

## Known limits

- Spotify stream counts, monthly listeners, and audio features (BPM etc.) are not available through any
  official API for new apps. Popularity comes from Deezer rank; BPM from Deezer when present (often empty).
- Persian-script titles rarely match catalogs; they show up in the **Data quality → Review queue**.
  `songs/resolver.py` is the planned hook for a cheap LLM pass.
- Language is heuristic (title script, then artist country) and labeled as such in `field_source`.
- Without `sync`, the theory test uses only posts whose reactions are fully attributed, which skews toward low-reaction posts.

## Privacy

The export contains classmates' real names. `raw-data/`, `data/`, `*.db`, `config.local.toml` and the
Telegram session are git-ignored. The one exception is `shared/foozool.db`, a snapshot committed on purpose
so collaborators can open the dashboard; because of it this repo must stay private.
