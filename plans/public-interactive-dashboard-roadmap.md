# Foozool Public Interactive Dashboard Roadmap

**Written against:** `df12d70` (`feat/web-ui`)

## Goal

Turn the current read-only Next.js/FastAPI migration into a polished, interactive, privacy-safe, deployable public analytics application. The existing Python pipeline remains the source of truth for ingestion, normalization, enrichment, and statistical analysis. The browser should consume stable API responses and should not reimplement pandas/network analysis.

## Current state

- Python pipeline and analysis modules live under `src/foozool/`.
- SQLite is the current data store; the committed `shared/foozool.db` contains real names and must remain private.
- FastAPI is in `api/app.py` and currently exposes read-only endpoints for overview, tracks, people, time, graph, theory, and quality.
- Next.js is in `web/`, using TypeScript, Recharts, and Webpack mode because the local Darwin ARM environment cannot run Turbopack with the available native SWC binary.
- Shared frontend components and fetch logic are currently concentrated in `web/app/dashboard.tsx` and `web/lib/api.ts`.
- Existing validation commands:

```bash
.venv/bin/pytest -q
npm --prefix web run build
npm --prefix web exec tsc --noEmit
```

- Existing route smoke-test target: start FastAPI on port `8000`, start the production Next server on port `3000`, then load `/`, `/songs-artists`, `/people`, `/time-events`, `/graph`, `/theory`, and `/data-quality` in a browser.

## Non-negotiable boundaries

1. Do not make the current real-name database public.
2. Do not expose raw Telegram messages, message IDs, account IDs, reactor identities, file names, captions, or API cache contents in public responses.
3. Keep expensive graph/theory work out of ordinary request paths where practical; precompute or cache it and expose status to the UI.
4. Preserve statistical definitions from `src/foozool/analysis/`; frontend interactivity must change filters and presentation, not silently change the analysis.
5. All user-controlled query parameters must be validated, bounded, and encoded into shareable URLs.
6. Every interactive chart needs a readable table or text summary alternative.

## Recommended execution order

```text
1. Product and privacy contract
2. API contract and data-access hardening
3. Public/anonymized dataset generation
4. Frontend foundation and URL state
5. Songs & artists exploration
6. People exploration
7. Time & events exploration
8. Graph exploration
9. Theory and data-quality presentation
10. Background analysis and refresh operations
11. Automated tests and observability
12. Deployment and public launch
```

Do not skip steps 1–3. The app is currently technically able to render names from the private snapshot, so public deployment before those steps is unsafe.

---

## 1. Define the public product and privacy contract

### Objective

Decide exactly what a visitor can see, what a maintainer can see, and which identifiers are allowed to leave the server.

### Actions

1. Write a short product specification in `docs/` covering the public pages:
   - Overview: aggregate counts, trends, top tracks/artists, no person-level identity.
   - Songs & artists: searchable catalog, genre/language/year/match filters, track detail.
   - People: anonymized participant profiles only if consent exists; otherwise aggregate taste map and anonymized labels.
   - Time & events: posting patterns and explicitly approved event labels.
   - Graph: anonymized nodes and aggregate metrics.
   - Theory: model explanation, coefficients, uncertainty, and limitations.
   - Data quality: coverage and review counts, never raw review records containing source data.
2. Choose one identity policy before implementation:
   - **Recommended public default:** replace every account display name with stable labels such as `Listener 001`; do not expose Telegram IDs or usernames.
   - If real names are required, make the site private behind authentication and record consent.
3. Decide whether the public site is a single frozen snapshot or periodically refreshed. Start with a versioned snapshot; add refresh jobs only after the public contract is stable.
4. Define an attribution statement for heuristic fields: language, genre, country, popularity, catalog match, and reaction completeness.
5. Define deletion/withdrawal behavior: how a participant is removed from the public snapshot and how cached/precomputed outputs are regenerated.

### Done criteria

- A maintainer can answer whether a given field is public without reading source code.
- The contract explicitly lists forbidden fields.
- A public/non-public dataset decision is recorded.

### Verify

Review the document with the data owner before continuing. Stop if consent or anonymization policy is undecided.

---

## 2. Stabilize the API contract and data access

### Objective

Make API responses predictable, bounded, documented, and safe for a public frontend.

### Backend work in `api/`

1. Split `api/app.py` into small modules:
   - `api/app.py`: application creation, middleware, route registration.
   - `api/config.py`: environment-driven database path, allowed origins, public mode.
   - `api/cache.py`: database mtime and analysis-result cache.
   - `api/serializers.py`: JSON-safe conversion and public-field filtering.
   - `api/routes/overview.py`, `songs.py`, `people.py`, `time.py`, `graph.py`, `theory.py`, `quality.py`.
2. Add typed response models with Pydantic. Every endpoint should have an explicit response schema instead of returning unconstrained dictionaries.
3. Add a consistent envelope for list endpoints:

```json
{
  "items": [],
  "total": 0,
  "limit": 50,
  "offset": 0,
  "dataset_version": "..."
}
```

4. Add `dataset_version`, `generated_at`, and `analysis_version` to responses. The frontend can display when a snapshot was generated and invalidate stale caches.
5. Bound all parameters:
   - Search length and allowed characters.
   - `limit` maximum.
   - `offset` maximum or cursor pagination.
   - Graph `top`, `min_items`, and network type.
   - Time range and event kind.
6. Replace unbounded full-frame calculations in request handlers with SQL aggregation or precomputed result tables where possible.
7. Ensure public responses use an allowlist of columns. Never serialize whole `account`, `post`, `reaction`, or `message` rows.
8. Add `/api/metadata` with dataset date range, row counts, version, public-mode flag, and attribution notes.
9. Add `/api/export` only after privacy review; restrict it to aggregate CSVs and enforce the same public-field allowlist.
10. Add OpenAPI descriptions and examples for each route. The frontend types should be derived from or manually checked against these schemas.

### Done criteria

- `GET /docs` describes every public endpoint and response schema.
- Invalid parameters return `422` with useful validation details.
- Public mode cannot return a Telegram account ID, username, raw message text, caption, filename, or reactor identity.
- Every list endpoint supports bounded pagination and reports its dataset version.

### Verify

```bash
.venv/bin/pytest -q
.venv/bin/python - <<'PY'
from fastapi.testclient import TestClient
from api.app import app

client = TestClient(app)
for path in [
    "/health", "/api/metadata", "/api/overview",
    "/api/tracks?limit=2", "/api/people?limit=2", "/api/time",
    "/api/graph?top=10", "/api/theory", "/api/data-quality",
]:
    response = client.get(path)
    assert response.status_code == 200, (path, response.text[:300])
print("API smoke test passed")
PY
```

---

## 3. Create and validate a public/anonymized dataset

### Objective

Produce a deployable database that contains only approved public information.

### Actions

1. Add a repeatable CLI command, for example `foozool publish`, that reads a private source database and writes a separate public database.
2. Generate a deterministic account mapping using a secret local salt or a generated mapping file that is never deployed. Prefer stable labels over hashes in the UI.
3. Copy only approved tables/columns into the public database. At minimum, remove or transform:
   - `account.id`, `account.display_name`, usernames, and Telegram-specific IDs.
   - `message` rows and raw text.
   - `post.message_id`, source filenames, captions, links, and raw performer/title values unless explicitly approved.
   - `reaction.account_id` and exact reaction timestamps.
   - `api_cache` and provider responses.
4. Recompute graph and theory outputs after anonymization if their rows contain account identifiers.
5. Generate a manifest containing dataset version, source commit, creation time, row counts, and the columns intentionally omitted.
6. Add a redaction audit script that scans the public database and API JSON for forbidden field names and suspicious raw Telegram values.
7. Keep `shared/foozool.db` private. Store the public snapshot under a separate ignored/deployment path unless the repository’s privacy policy explicitly changes.

### Done criteria

- The public database can be used by the API without opening the private source database.
- Re-running publication with the same source and mapping produces the same public labels and versioned output.
- The redaction audit passes and has a failing test fixture for accidental identity leakage.

### Verify

```bash
.venv/bin/foozool publish --source shared/foozool.db --output artifacts/public.db
.venv/bin/python scripts/audit_public_dataset.py artifacts/public.db
.venv/bin/pytest -q
```

Stop and report if any forbidden identity/raw-message field is needed to render a page. Do not work around the policy in the frontend.

---

## 4. Build the frontend foundation and URL state

### Objective

Make the web app feel like one coherent product and make every view shareable.

### Frontend work in `web/`

1. Split `web/app/dashboard.tsx` into reusable components:
   - `web/components/layout/dashboard-frame.tsx`
   - `web/components/data/table.tsx`
   - `web/components/data/stat-card.tsx`
   - `web/components/data/chart-card.tsx`
   - `web/components/feedback/loading-state.tsx`, `error-state.tsx`, `empty-state.tsx`
   - `web/lib/api.ts` and `web/lib/types.ts`.
2. Keep the current visual language—warm paper background, ink typography, orange accent, compact mono labels—but convert raw colors and spacing into CSS variables.
3. Add a responsive navigation pattern:
   - Sidebar on desktop.
   - Compact labeled menu on mobile.
   - Visible active state and keyboard focus.
4. Add a dataset/version banner and a privacy/limitations link.
5. Use URL search parameters for all filters, sorting, pagination, selected person, selected network, event kind, and time range. Back/forward navigation must restore the view.
6. Add request cancellation with `AbortController` when filters change quickly.
7. Add a retry action to every API error state and a useful empty state for missing data.
8. Add an API base URL validation message instead of silently displaying a permanent spinner.
9. Add reduced-motion CSS and ensure charts do not convey meaning through color alone.

### Done criteria

- Refreshing a filtered route preserves the same state.
- Copying a filtered URL to a new browser loads the same result.
- All controls have labels, keyboard focus, and touch targets of at least 44px.
- All charts have an adjacent summary or table.

### Verify

```bash
npm --prefix web run build
npm --prefix web exec tsc --noEmit
```

Use Playwright to test desktop and 375px mobile viewports, navigation, back/forward state, API error, loading, and empty states.

---

## 5. Make Songs & artists genuinely exploratory

### Backend

1. Extend `/api/tracks` with exact filters for artist/title search, genre, subgenre, language, catalog match, release-year range, and minimum posts.
2. Add stable sorting fields and a whitelist of sort directions.
3. Use cursor or bounded offset pagination; return `has_more`.
4. Add `/api/tracks/{track_id}` with approved metadata, posting trend, top posting labels if public, reaction totals, and source/coverage indicators.
5. Add `/api/artists` and `/api/artists/{artist_id}` only if artist detail is a real product requirement; otherwise keep artist filtering inside tracks.

### Frontend

1. Add a debounced search input with URL synchronization.
2. Add filter chips/selects for genre, subgenre, language, catalog status, year, and minimum posts.
3. Add sortable columns and pagination controls.
4. Add a track detail drawer/page with trend chart, metadata, match confidence, and field-source labels.
5. Add an aggregate CSV export button that includes only approved columns.

### Verify

- Search, filters, sort, pagination, deep links, empty results, and API errors are covered by browser tests.
- A request with an oversized limit or unsupported sort field returns `422`.

---

## 6. Make People safe and useful

### Backend

1. Add a public-safe participant profile endpoint with the anonymized label, aggregate post/reaction counts, genre/language shares, posting hours, and top artists only when the privacy contract permits it.
2. Add `/api/people/map` returning 2D taste coordinates, label, dominant genre, and aggregate size. Do not return account IDs in public mode; use opaque public IDs that cannot be reversed.
3. Add a minimum-profile threshold and communicate it in the response.
4. Add suppression rules for small groups or individuals where re-identification is possible.

### Frontend

1. Make the people table sortable and searchable by public label.
2. Add a profile drawer with genre mix, languages, hours, and top artists.
3. Replace the current taste-map placeholder/list with an interactive scatterplot:
   - Pan/zoom.
   - Hover/focus details.
   - Click to select a participant and synchronize the URL.
   - Reset view control.
   - Text table alternative.
4. Show a clear note that profiles are based on a minimum number of enriched songs and that reactions may be incomplete.

### Verify

- Public responses contain no private identity fields.
- Selecting a point updates the profile and URL.
- Keyboard users can reach and select a participant without relying on hover.

---

## 7. Make Time & events interactive

### Backend

1. Add `start`, `end`, granularity, and timezone parameters to `/api/time`.
2. Return separate series for monthly trend, weekday, hour, Jalali month, genre share, and event comparison instead of overloading one response.
3. Return explicit empty/insufficient-sample states for permutation comparisons.
4. Include event metadata and significance caveats in the response.

### Frontend

1. Add date-range and granularity controls.
2. Add tabs or segmented controls for heatmap, genre share, weekday, Jalali month, and event comparison.
3. Add hover/tap tooltips with exact values and timezone labels.
4. Add event-window overlays and a table of event comparisons.
5. Provide a textual summary such as “Most posts occur on …” generated from returned data, not hardcoded assumptions.

### Verify

- Switching each analysis does not trigger unrelated API calls.
- Dates are rendered in the documented timezone.
- Charts remain readable at mobile width and with reduced motion.

---

## 8. Replace the Graph placeholder with a real network explorer

### Backend

1. Add a graph response version with explicit node/edge schemas and a server-side node limit.
2. Support `network=reaction|taste`, minimum weight/similarity, community, and top-node controls.
3. Add graph layout coordinates server-side for a stable initial render, or document the deterministic client layout.
4. Return node metadata separately from edge data and remove any private identifiers in public mode.
5. Add an endpoint for centrality rows with whitelisted metrics.

### Frontend

1. Add a dedicated graph visualization library only after verifying bundle size and accessibility support. Prefer SVG/canvas with a table fallback; do not render the current node list as the final experience.
2. Add network switch, minimum relationship threshold, top-N control, zoom, pan, reset, and community filtering.
3. Highlight a selected node and its neighbors; show a side panel with metrics.
4. Add legend and explanations for edge weight, community, reciprocity, clustering, and Mantel results.
5. Add a sortable centrality table below the graph.
6. Make the graph usable with keyboard through a synchronized node table, even if the canvas itself is not fully keyboard navigable.

### Verify

- Graph rendering is bounded for the largest dataset.
- Changing network/threshold produces the expected request and updates the table.
- A graph with zero edges renders a meaningful empty state.
- No layout or interaction blocks the main thread for noticeable periods.

---

## 9. Make Theory and Data Quality scientifically legible

### Theory

1. Add backend metadata for model version, inclusion rule, complete-attribution rule, sample size, and limitations.
2. Return predictor labels, odds ratios, confidence intervals, p-values where available, and the shuffled-profile null distribution.
3. Add a frontend coefficient plot with a zero/null reference line, confidence intervals, exact-value tooltip, and table fallback.
4. Add a toggle for complete-attribution versus all-post mode only if the server can explain the data requirement and expensive computation is cached.
5. Explain that association is not causation and that catalog popularity/reaction attribution have known limitations.

### Data quality

1. Return coverage percentages, counts, and field-source breakdowns.
2. Keep raw review queues private unless they are redacted; expose aggregate counts publicly.
3. Add filters for review type to private/admin mode only.
4. Add links from a quality metric to the affected public-safe page, not to raw records.

### Verify

- The UI never implies causal certainty from the theory model.
- Confidence intervals, missing values, insufficient samples, and anonymization are visible.
- Public quality responses contain no raw title/artist/message records unless explicitly approved.

---

## 10. Add background refresh and analysis lifecycle

### Objective

Make graph/theory computation operational instead of tying it to an interactive request.

### Actions

1. Add an offline analysis command that reads a database and writes versioned JSON/materialized tables for overview, time, graph, theory, and quality.
2. Store a manifest with status: `pending`, `running`, `ready`, or `failed`, plus timestamps and error summaries.
3. Make the API serve the latest ready snapshot while a new snapshot is generated.
4. Add a protected/admin-only refresh command or scheduled job. Never expose a public endpoint that can trigger arbitrary pipeline work.
5. Add atomic publication: write to a temporary directory/database, run validation, then replace the active version.
6. Add retention for the last known-good version and a rollback command.

### Verify

- A failed refresh leaves the current public snapshot available.
- Concurrent refreshes cannot produce a partially written public dataset.
- The API reports the active dataset version and analysis readiness.
- Expensive graph/theory endpoints do not recompute on every browser refresh.

---

## 11. Add test, accessibility, and observability coverage

### Backend tests

1. Unit-test public serializers and redaction allowlists.
2. Test parameter validation and pagination boundaries.
3. Test empty database, missing database, missing events, incomplete reactions, and insufficient graph/theory sample sizes.
4. Test cache invalidation when the database or manifest version changes.
5. Test every endpoint against a small fixture database; do not require the private snapshot for unit tests.

### Frontend tests

1. Add component tests for loading, error, empty, table, filter, chart-summary, and pagination behavior.
2. Add Playwright route tests for all seven routes.
3. Add interaction tests for URL filters, back/forward, mobile navigation, graph selection, person selection, and export.
4. Add accessibility checks for headings, labels, focus order, contrast, keyboard operation, and reduced motion.
5. Add a responsive smoke matrix at 375px, 768px, 1024px, and 1440px.

### Observability

1. Log request path, status, latency, dataset version, and analysis version; never log raw query data or identities.
2. Add health checks for API process, active dataset, and analysis readiness.
3. Add slow-request logging for graph/theory and cache-hit/miss counters.
4. Add a frontend error boundary and report route/API failures without sensitive payloads.

### Verification gates

```bash
.venv/bin/pytest -q
npm --prefix web exec tsc --noEmit
npm --prefix web run build
```

The release gate should also run the Playwright suite against an anonymized fixture dataset.

---

## 12. Deploy privately, then launch publicly

### Recommended first deployment

- Deploy FastAPI and Next.js as separate services.
- Attach the public snapshot as read-only data.
- Configure `FOOZOOL_DB`, `FOOZOOL_CORS_ORIGINS`, and `NEXT_PUBLIC_API_URL` through deployment secrets/environment settings.
- Use HTTPS and a single allowed production origin.
- Do not ship `.venv`, `node_modules`, `.next`, private databases, raw exports, Telegram sessions, or provider caches.

### Deployment stages

1. Local production-like run using the anonymized snapshot.
2. Private preview protected with access control.
3. Data-owner review of every page and downloaded export.
4. Security review of CORS, headers, rate limits, logs, and error messages.
5. Load test with realistic graph/theory request patterns.
6. Public launch with monitoring and rollback prepared.

### Production checklist

- [ ] Public dataset is anonymized and redaction audit passes.
- [ ] No route exposes private IDs or raw Telegram content.
- [ ] API is read-only in the public deployment.
- [ ] Rate limiting and request-size limits are active.
- [ ] CORS allows only the deployed frontend origin.
- [ ] Health/readiness checks are wired to deployment.
- [ ] Dataset version and limitations are visible in the UI.
- [ ] Backups and rollback snapshot exist.
- [ ] Privacy/withdrawal contact is published.
- [ ] All backend, frontend, browser, accessibility, and production-build checks pass.

## Suggested progress commits

Use focused commits as work lands:

```text
feat: define public dataset and privacy contract
feat: harden dashboard API contracts
feat: publish anonymized dashboard snapshot
feat: add shared dashboard interaction primitives
feat: add interactive songs and people exploration
feat: add interactive time and graph exploration
feat: add theory and quality explanations
feat: add versioned analysis refresh workflow
test: add API and browser regression coverage
chore: deploy private dashboard preview
```

## Final definition of done

Foozool is ready for public use when a clean deployment can be built from the repository, pointed only at an anonymized versioned snapshot, and passes all API, frontend, browser, accessibility, privacy, and operational checks above. A visitor can explore every analysis page through filters, selections, charts, tables, and shareable URLs without needing Streamlit or access to the private source database.
