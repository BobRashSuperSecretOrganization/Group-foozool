# Foozool public snapshot and privacy contract

This contract supports two release modes. **Public-group mode is the default**:
the group is public and the primary dashboard may show approved real participant
names and participant details without authentication. The private SQLite source
and operational secrets are still never served directly. **Anonymized snapshot
mode is optional** for exports, mirrors, or deployments where participant
identity should not be exposed.

Every release declares its mode in its deployment documentation and manifest.

## Public product

- Overview: aggregate counts, trends, top tracks and artists.
- Songs and artists: catalog metadata, filters, match/coverage indicators.
- People: in public-group mode, approved real display names and participant
  details are shown without authentication; in anonymized snapshot mode they
  are replaced with stable labels such as `Listener 001`.
- Time and events: aggregate posting patterns. Calendar events are omitted by
  default until their labels are explicitly approved.
- Graph: named participant nodes and approved relationship/centrality details in
  public-group mode; anonymized nodes and aggregate metrics in anonymized mode.
- Theory: model explanation and aggregate coefficients only. Event-level model
  rows and reaction timestamps are not public.
- Data quality: aggregate coverage and review counts; no raw review queue.

## Intentionally public participant fields

In public-group mode the dashboard may show:

- the participant's real public-group display name;
- participant aggregate counts (posts, reactions, and activity over time);
- approved taste summaries, genres/languages, top artists, posting patterns,
  graph relationships, and model-derived participant metrics;
- a public username, profile link, or avatar only when the data owner has
  explicitly approved that field for the dashboard.

These fields are intentionally public because the group itself is public. They
must still be presented as descriptive/analytic data, not as claims about a
person's identity beyond their public group identity, nationality, or tastes.

## Optional anonymized snapshot mode

An anonymized export/deployment replaces every participant display name with a
stable `Listener NNN` label and uses synthetic `listener-NNN` join identifiers.
It must not include the reverse mapping. This mode is appropriate for public
mirrors, downloadable artifacts, demos, or any deployment that does not have
the data owner's approval to show participant identities.

## Allowed analytical fields

The public database may contain:

- synthetic post/message identifiers used only for joins;
- approved real participant names/details in public-group mode, or deterministic
  `listener-NNN` identifiers and `Listener NNN` labels in anonymized mode;
- post dates/times, track IDs, reaction totals, emoji totals, and aggregate
  reaction edges;
- normalized/catalog track, artist, album, genre, language, country, release
  year, duration, BPM, popularity, match, and coverage fields;
- explicitly approved, non-identifying event kind/date fields.

`language`, `genre`, `country`, `popularity`, catalog match, and reaction
completeness are heuristic or provider-derived fields. They are not claims of
identity, nationality, taste certainty, or complete engagement.

## Operationally private fields

The following remain private in **both** modes, even though participant details
are public in public-group mode:

- Telegram/API credentials, session files, access tokens, local configuration,
  secret salts, private label mappings, and deployment secrets;
- provider/API caches and raw provider responses;
- raw credentials, account recovery data, internal logs, and database backups;
- Telegram numeric/account IDs, source message IDs, and reactor IDs used only
  for joins or ingestion;
- exact reactor timestamps when they are not needed for an approved aggregate;
- raw messages, captions, filenames, links, and forwarded-from metadata unless
  separately approved as a product field.

## Forbidden fields

Never publish operational secrets, provider/API responses, private cache
contents, raw credentials, Telegram IDs, unapproved usernames/profile data,
source message IDs, or raw message content. Real display names are forbidden
only in anonymized snapshot mode; they are intentionally allowed in
public-group mode as described above.
Legacy nullable columns may remain solely for compatibility with the existing

## Identity and withdrawal policy

In public-group mode, participant withdrawal removes the participant's approved
details from the next release and from regenerated caches. In anonymized mode,
the default policy is stable labels (`Listener NNN`) and no reverse mapping in
the public artifact. Labels are assigned deterministically from sorted private
account IDs. A maintainer may provide a private mapping file to preserve labels
across snapshots; that file must stay outside deployment artifacts.

To withdraw a participant, remove them from the private source before running
`foozool publish`, or remove their private mapping entry and republish. The
publisher atomically replaces the database and manifest; never edit a public
database in place. Cached/precomputed analysis is regenerated as part of the
publication step.

## Release procedure

```bash
foozool publish --source shared/foozool.db --output artifacts/public.db
python scripts/audit_public_dataset.py artifacts/public.db
```

The command above produces the optional anonymized mode. A public-group release
must use a separately reviewed allowlist for participant fields and must never
place credentials, provider caches, or the private source database in the
deployment bundle. The manifest beside an anonymized database records a
content-derived dataset version, source commit when available, generation time,
row counts, and omitted fields. Every public artifact must pass the audit before
deployment.
