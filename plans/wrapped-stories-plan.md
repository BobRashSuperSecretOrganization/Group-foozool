# Compusic Wrapped story plan

Status: implemented and verified 2026-11-30. Originally planned against `ed69a2e`. No new dependencies or services.

Final agreement: artists rank by shares; songs always rank by total received reactions across repeat shares, with visible ties. A biggest-hit story merges into crowd favorites when the leading song was shared once and is also the biggest individual hit. Mobile member search compacts around the visual viewport while the keyboard is open.

Verification: 40 Python tests passed, TypeScript passed, production build passed. Playwright verified the mobile picker at 390×420, sparse/full profiles at 320×640 and 390×844, twin and hit eligibility, replay, keyboard/swipe navigation, native-share text and clipboard fallback. The project uses Webpack, so browser verification used Playwright rather than the Turbopack-only next-dev-loop checks. The current snapshot yields 49 chapter stories, 67 genre recipes, and 2 mutual twin stories; the 0.5 similarity gate is retained.

Story rendering lives in `web/app/wrapped/stories.tsx`; the page owns search and playback. Standouts select exclusive artists, then an artist returning across months, then active sharing days. Personas use deterministic genre breadth, artist loyalty, and active-month rules. Image export and reaction-only recaps remain deferred.

## Goal and decisions

Build a personal recap about music shared with the group and reactions to those shares. The user selected ideas 32 (biggest hit), 42 (musical twin, subject to a credible method), 4 (top artists), 23 (chapters), 17 (alter ego), 61 (ending), 41 (standout stat), and 8 (genre recipe). Include top songs and both directions of person-to-person reactions. Keep the existing welcome and contribution total.

Use a maximum of 13 cards. Omit unsupported stories rather than padding the experience. Build on the existing page and offline pipeline; no new service, recommendation engine, or general-purpose story framework is necessary.

Spotify inspiration: familiar favorites followed by change over time, social discoveries, identity, and a shareable ending. These are editorial principles, not a claim about Spotify's exact screen order. Sources: https://newsroom.spotify.com/2025-12-03/2025-wrapped-user-experience/ and https://newsroom.spotify.com/2024-12-04/everything-you-need-to-know-about-your-music-evolution/ .

## Baseline before implementation

- `web/app/wrapped/page.tsx` has `const total = 6` and six inline step renderers: welcome; shares/unique tracks; top five artists; top five songs; busiest month plus reactions received; recap. Keyboard, swipe, pause, reduced motion, replay, and text sharing already exist. Sharing currently sends text or copies it; there is no image export.
- `scripts/build_wrapped.py` precomputes 2026 summaries in Asia/Tehran time. Its track ordering is `(-track['count'], -track['reactions'], track['title'])`. It computes genres but the page does not show them. Artist rankings currently count the whole `display_artist` string, including collaborations.
- `web/lib/wrapped.ts` defines the runtime types and reads `wrapped-2026.json`. Members without shares currently receive an `empty` response, even if they reacted to music.
- `scripts/build_runtime_artifacts.py` calls `build_wrapped()` during the offline runtime build. Keep analytics here rather than in browser/request code.
- `src/foozool/analysis/taste.py` builds genre/language/decade profiles; posts weigh 1 and attributed reactions weigh 0.5 by default. `graph.py:taste_graph` calculates cosine similarity. This is reusable mathematical groundwork, but does not currently implement artist-based Wrapped twins or year-scoped Wrapped matches.
- `src/foozool/analysis/graph.py:reaction_graph` calculates directed reaction edges, excludes self-reactions, and drops edges below weight 2 by default. Do not reuse filtered graph totals for exact personal counts.
- `api/app.py:taste_evolution` is group-wide monthly analysis, not individual chapters.
- Runtime snapshot inspected: cutoff 2026-11-10; 373 members; 176 with shares; 61 with at least 15 shares; 167 sharing members have at least one genre. This does not establish that 61 qualify for twins: unique-track and artist coverage must also be measured.
- Read-only inspection of `shared/foozool.db`: reactions have source `export` only. On posts shared in 2026, total reactions are 24,140 and attributed reaction records are 8,124 (33.7%). The other reactions cannot be assigned to people. This is aggregate attribution coverage, not a per-person completeness estimate.
- `src/foozool/schema.sql` defines `post.message_id`, `post.account_id`, `post.sent_unix`, `post.track_id`, `post.n_reactions`; attributed reactions have message, account, emoji, optional time, and source. Multiple emoji records can exist for one person/post.
- Follow `docs/public-privacy-contract.md`: approved participant details may appear in public-group mode; anonymized mode uses stable listener labels. Never emit internal Telegram IDs, source message IDs, raw messages, credentials, or provider caches. The older roadmap has stricter identity language; use the current contract.

## Story sequence and acceptance rules

| Order | Story | Content and rule |
|---|---|---|
| 1 | Welcome | Keep existing personal greeting. Show actual year/cutoff; keep “2026 so far” while the year is incomplete. |
| 2 | You kept the group playing | Keep shares and unique tracks. Count shares separately from distinct resolved tracks; do not call every share a distinct song. |
| 3 | Your top artists (#4) | Keep top five; canonical main-artist credits where available. Split collaborations using canonical credits, not punctuation. Use display credit as a fallback and avoid counting it again when canonical credit exists. Ties remain visible and deterministic. |
| 4 | Your crowd favorites | Top five tracks ordered by total received reactions across all of that person’s repeat shares. Equal counts share a rank; title and track ID order ties deterministically. Omit songs with no reactions. Never imply listening frequency. |
| 5 | Your genre recipe (#8) | Up to three leading genres, proportional bars and percentages among classified shares. Export full known/unknown totals; current top-five genre list is insufficient as a denominator. Proposed gate: at least 10 classified shares and 60% classification coverage. Omit below gate. |
| 6 | Your year in chapters (#23) | Up to three contiguous phases with date ranges, leading artist and share count. First version uses fixed calendar quarters and merges adjacent periods with the same dominant artist, then retains up to three strongest phases chronologically. Require 5 classified shares in each shown phase and meaningful differences between at least two phases. Show omitted quiet periods as gaps; do not imply complete coverage. If no distinct phases exist, reuse the busiest-month story. |
| 7 | Your biggest hit (#32) | Single post with highest total reactions, with track, artist, month, and count. Calculate across all posts, not just the existing top-five tracks. Combine no duplicate posts; this is a single-share record. Omit if all totals are zero; acknowledge ties. Never expose source message ID. |
| 8 | The people who reacted to your music | Total reactions received plus up to three leading recorded reactors. Label names “Most recorded reactions from”; include each count and a short incomplete-attribution note. If attribution is unavailable, keep the total alone. Treat emoji reactions neutrally rather than claiming every reaction means approval. |
| 9 | The music you reacted to | Count recorded reactions given, distinct other posters, and up to three leading recipients. Optional top artist from reacted-to shares as a secondary detail. Exclude self-reactions from person-to-person rankings. Title and counts explicitly refer to recorded reactions. Omit if none are recorded. |
| 10 | Your closest musical match (#42) | Use the artist-based method below. Reveal person plus up to three shared artists/tracks as evidence. Reserve “musical twins” for mutual nearest neighbors. Omit if evidence is weak. |
| 11 | Your standout stat (#41) | Select one supported numeric distinction from catalog variety, recurring artist, active months, or reaction response. Candidate priorities: distinctive variety; returning to the same artist across months; consistency across available months; reaction response with sufficient posts. Compare against eligible peers only if exporting a percentile, and name the cohort. Otherwise show an absolute fact. Do not repeat an earlier headline. |
| 12 | Your musical alter ego (#17) | Deterministic playful title supported by two visible facts. Initial titles: Genre Jumper (breadth), Loyal Regular (recurring artist), Consistent Curator (active months). Define and test qualifying rules before use; generic “Group Curator” fallback. Do not infer personality, emotional state, influence, or listening behavior. |
| 13 | Your year, in one card (#61) | Name, year/cutoff, shares, top artist, one top song, total received reactions, alter ego, and standout fact. Keep the hierarchy readable; no extra ending card. Preserve text sharing; image-card export is a separate optional follow-up. |

## Musical matching method

1. Scope to the same year/cutoff as the recap. Use shared music only in the first version; missing reactor identities must not change taste matching.
2. Build counts by canonical main artist from distinct shared tracks. Reposting a track does not add taste weight. For tracks with multiple main artists, divide one track's contribution across those main artists. Unresolved display credits can serve as fallback features, clearly separate from canonical IDs.
3. Proposed eligibility: at least 15 resolved distinct tracks, 3 identifiable artists, and artist coverage on at least 60% of resolved distinct tracks, for both members. These are initial product thresholds to validate with aggregate coverage, not statistically established cutoffs.
4. L2-normalize each member's artist-count vector; cosine similarity ranks candidates. Popular artists are not specially downweighted in version one. Do not add genre/language as a fallback that might match two people merely because both share rock or Persian-language tracks.
5. Proposed evidence gate: cosine >= 0.5 and at least 2 identifiable artists in common. Break ties by number of shared distinct tracks, shared artists, then stable public ID. Export shared examples.
6. Call the highest qualifying result “closest musical match.” Use “musical twins” only when both members select each other. Matches need not otherwise be mutual. Never show cosine as “87% identical taste.”
7. If no candidate passes, omit the card. Inspect eligibility rate, similarity distribution, and representative examples before accepting thresholds. Broad genre similarity already exists but is not sufficient evidence for this particular story.

## Reaction definitions

- Received total comes from post totals (`n_reactions`), not attributed records. Named incoming/outgoing counts come from deduplicated attributed reaction rows. Count a reaction per emoji/person/post; additionally report distinct posts reacted to where helpful. Do not silently mix these units.
- People rankings exclude self-reactions. The original post-total metric may include self-reactions, which cannot always be removed from anonymous totals; label it total reactions on your shares.
- Year means reactions recorded on music posts shared during 2026 through cutoff. It does not mean all reaction actions happened during 2026; export reaction timestamps are incomplete. Apply this convention in metadata and explanatory copy.
- Do not divide attributed incoming counts by total received to claim a complete audience distribution. Do not manufacture people for anonymous counts.
- A low-ranked person may simply have missing records. Say “recorded reactions,” never “your biggest fan” as an unqualified fact. A complete future API sync can improve attribution without changing these definitions.

## Implementation scope and order

Only change these implementation paths when executing: `scripts/build_wrapped.py`, `tests/test_wrapped.py`, `web/lib/wrapped.ts`, `web/app/wrapped/page.tsx`, `web/app/wrapped/wrapped.css`. Additional small Wrapped-specific helper files are permissible only if the primary files become hard to read. Runtime JSON is generated, not hand-edited. No ingestion/schema changes, global graph changes, deployments, dependency additions, or database writes are needed. Respect unrelated existing working-tree changes.

Before editing: compare `git diff --stat ed69a2e..HEAD -- scripts/build_wrapped.py tests/test_wrapped.py web/lib/wrapped.ts web/app/wrapped` and re-read the current files, including uncommitted changes. Read `web/AGENTS.md` and the installed Next.js guides relevant to frontend changes.

1. **Expand offline summaries and define coverage.** Add all-post biggest hit; incoming/outgoing attributed reaction aggregates; full genre denominators; per-period artist/genre counts; canonical artist counts. Build one public-ID mapping for all cross-person references. Keep source database reads read-only. Extend fixtures with canonical credits and reaction rows. Verify `.venv/bin/pytest -q tests/test_wrapped.py` exits 0, including boundary and incomplete-attribution cases.
2. **Keep and improve the existing cards.** Correct collaboration counting and top-song tie wording; expose genre recipe and separate month/reaction concepts. Update `WrappedData` alongside payload changes. Replace fixed six-step indexing with a small ordered array of eligible story IDs; navigation, progress, replay, and sharing use that array. Verify `(cd web && npx tsc --noEmit --incremental false)` exits 0 and existing text sharing uses the active story.
3. **Add social stories and matching.** Add biggest hit and separate received/given cards. Calculate artist similarity offline with explicit eligibility. Add deterministic fixtures for a clear twin, a one-way nearest neighbor, genre-only overlap, repeated tracks, and missing artist data. Verify the Wrapped test command passes and no internal IDs occur in exported fixtures.
4. **Add chapters, standout selection, and alter ego.** Apply documented thresholds and deduplication of story headlines. Keep chronology and explicit quiet gaps. Test sparse and steady catalogs, distinct phases, repeat-artist and variety personas, no reactions, and deterministic ties. Verify Wrapped tests and TypeScript checks pass.
5. **Finish the recap and verify the running experience.** Use actual eligible story count; keep recap last for every member. Test keyboard, swipe, pause/resume, reduced motion, replay, clipboard/native share, long Persian/English text, and viewport sizes around 390px and desktop. Run `.venv/bin/pytest -q tests/test_wrapped.py` and `npm --prefix web run build`; expected exit 0. Use the Next.js dev-loop skill for runtime verification. Build runtime data only from an approved source into the chosen deployment mode; the standalone Wrapped builder defaults to the private shared database, so do not publish its output blindly.

## Done criteria

- All selected ideas are represented when evidence permits; top songs and both reaction directions are present for qualifying members.
- Low-activity members receive a shorter coherent recap, without invented chapters/twins or zero-data personas.
- Received totals remain correct when only a subset of reactions have identities; person rankings are explicitly partial.
- Twins use year-scoped, post-based artist evidence and export a readable explanation.
- Tests cover year boundaries, duplicate/repeated tracks, collaboration credits, ties, unknown genre coverage, self-reactions, missing attribution, zero reactions, chapter fallback, and public-ID consistency.
- TypeScript, targeted Python tests, production build, and runtime navigation checks pass. No new dependency or runtime analytics service.
- Final card remains last, share text matches the visible story, and sparse users cannot navigate to omitted cards.

## Limits and follow-ups

Reaction-only members currently receive no recap. Keep that behavior for this release; a separate audience-only recap would need its own product sequence. Full reactor synchronization, quiz interactions, playlist export, listening previews, image-card download, and individual song recommendations are deferred. Stop implementation and report a concrete blocker if canonical/reaction tables are unavailable in the selected build source, identity policy cannot be preserved, or meaningful matching eligibility is too low; do not silently substitute misleading metrics. The initial evidence thresholds were retained after inspecting aggregate coverage; they remain product heuristics rather than statistical confidence guarantees.
