# Telegram Wrapped Maker

**What would your group chat’s Wrapped look like?**

Telegram Wrapped Maker turns a Telegram group’s JSON export into an interactive music recap for the whole community and a personal story for each member. It matches shared songs against Deezer, brings back the album covers and audio previews, and uses the chat’s own reactions to tell you which tracks people loved.

Compusic is the community we built it for. You can run the same project on your own chat history.

[**Play Compusic Wrapped ↗**](https://compusic.vercel.app/wrapped) · [Try it locally](#try-it-locally) · [Build your own](#build-your-own-wrapped)

[![Compusic Wrapped home screen with album covers orbiting the personal and group recap options](docs/compusic-wrapped.webp)](https://compusic.vercel.app/wrapped)

## One chat, two ways to play

**The group’s story** starts with the first song anyone shared. Follow the artists who kept coming back, spin the genre wheel, and find the month everyone hit send. Then see which songs got the most reactions and whose posts brought the chat to life.

**Your story** starts with your name. Find your first share, replay your biggest hit, and meet your closest musical match when you have enough artists in common. Save a story as an image to send back to the group.

In our archive, it all started with *Flying* by Anathema on November 14, 2023. By December 17, 2026, the chat looked like this.

| People who shared music | Audio posts | Distinct tracks | Reactions on music |
| ---: | ---: | ---: | ---: |
| 271 | 12,740 | 9,113 | 56,116 |

A track can win two different ways. If three people post the same recording and it gets 4, 7 and 2 reactions, that’s **three shares**, **one track** and **13 reactions**. The biggest single post got seven. Telegram gives us shares and reactions. It can’t tell us how many times anyone played the song.

## Try it locally

The repository includes a prebuilt recap. Use Node.js 22 and npm. If you already have a checkout, start with `cd web` from the repository root.

```sh
git clone https://github.com/BobRashSuperSecretOrganization/telegram-wrapped-maker.git
cd telegram-wrapped-maker
cd web
npm ci
npm run dev
```

Open [localhost:3000/wrapped](http://localhost:3000/wrapped) and choose **Compusic’s Wrapped**. The app reads precomputed JSON, so you can explore the included edition without Python or Telegram credentials.

## Build your own Wrapped

Use a fresh checkout for each group. These commands assume a macOS or Linux shell, Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 22 and npm. Start in the repository root.

### 1. Export one Telegram chat

In Telegram Desktop, open the group and choose **Export chat history** from the group menu. Select **Machine-readable JSON** and save the export’s `result.json` as `raw-data/result.json`. You can skip downloading the audio files.

The importer reads posts marked `audio_file`. A message containing only a song link won’t count as a music share.

### 2. Match the music

```sh
uv venv --python 3.12
uv pip install -e .
.venv/bin/foozool run raw-data/result.json
```

The [Python pipeline](src/foozool/cli.py) reads the messages and reactions, cleans up titles and artist credits, and groups repeat shares in `data/foozool.db`. It searches [Deezer](src/foozool/enrich/deezer.py) by artist and title, scores candidates against the track’s duration when available, and adds album, genre and release details. [MusicBrainz](src/foozool/enrich/musicbrainz.py) fills in artist and recording information.

The export stays on your machine. Catalog lookups send search terms and music identifiers to the providers. Large archives can take hours. Responses are cached, so you can resume interrupted lookups with `.venv/bin/foozool enrich` and check coverage with `.venv/bin/foozool report`.

### 3. Play your recap

> [!IMPORTANT]
> The next command replaces the tracked file `web/data/runtime/wrapped-all-time.json`. It includes display names and may include usernames. Keep your test build local and review changes before committing anything.

```sh
FOOZOOL_DB=data/foozool.db .venv/bin/python scripts/build_wrapped.py
cd web
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [your Wrapped](http://127.0.0.1:3000/wrapped). Search for a display name from the export or play the group story. The recap covers the entire export and uses the Tehran time zone. This step rebuilds Wrapped alone. The other dashboard pages still use the bundled data.

The Compusic branding and the collectible **CompGuy** figures belong to the original edition. The [web app](web/lib/wrapped.ts) checks the archive fingerprint before assigning figures, so a fresh export gets the standard recap cards.

## Under the hood

| Layer | What happens there |
| --- | --- |
| [Import](src/foozool/ingest/json_export.py) · [SQLite schema](src/foozool/schema.sql) | Store each audio post, its sender, emoji totals and any named reactions in the export. |
| [Track matching](src/foozool/songs/) | Strip channel tags, split featured artists and distinguish alternate versions such as live recordings and remixes. |
| [Story builder](scripts/build_wrapped.py) | Compute group and personal rankings, monthly activity, genre shares and musical matches from shared artists. |
| [Player](web/app/wrapped/) | Next.js and React turn the JSON into interactive stories. Matched tracks can play Deezer previews when available. [Rive](docs/rive-workflow.md) and Three.js power the animated artwork and figure reveal. |
| [Analytics](src/foozool/analysis/) | Explore who reacts to whom, how taste changes over time and whether shared taste helps predict a reaction. |

<details>
<summary><strong>Reaction coverage and optional Telegram sync</strong></summary>

Telegram’s export can include the full emoji count while naming only some people who reacted. The song rankings use the totals. Person-to-person stories can only use named reactions.

For more complete attribution, install `uv pip install -e '.[telethon]'`, copy [config.example.toml](config.example.toml) to `config.local.toml`, and fill in your own [Telegram API credentials](https://my.telegram.org). Run `.venv/bin/foozool sync <chat-id>` with the group ID from the export, then rebuild your recap. Keep the config and session files private.

</details>

<details>
<summary><strong>Analytics commands and anonymized builds</strong></summary>

From the repository root, run `.venv/bin/foozool dash` for the local Streamlit dashboard or `.venv/bin/foozool analyze` for the reaction model and network summary. To compare activity around specific dates, adapt [events.example.yaml](events.example.yaml) and run `.venv/bin/foozool events events.yaml` first.

For a version with listener labels in place of names, build a separate snapshot and audit it. The final command regenerates the entire tracked `web/data/runtime/` directory, including Wrapped. Run it in a separate checkout with the Python environment and web dependencies installed.

```sh
.venv/bin/foozool publish --source data/foozool.db --output artifacts/public.db
.venv/bin/foozool audit-public artifacts/public.db
FOOZOOL_DB=artifacts/public.db npm --prefix web run build:data
```

Review the generated files before sharing. The Next.js app serves the prepared JSON without a running Python server.

</details>

## Before sharing

Keep Telegram exports, credentials, session files and SQLite databases on your own machine. The player uses precomputed JSON and never needs a copy of your source database in Git or on Vercel.

The bundled Compusic stories include display names and group activity. Review every generated file before publishing a different community’s recap. Rebuilding Wrapped alone leaves the other dashboard pages unchanged. See the [privacy and release guide](docs/public-privacy-contract.md) for the anonymized build and audit steps.
