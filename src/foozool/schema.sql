-- foozool database schema (SQLite)
PRAGMA foreign_keys = ON;

-- ---------- raw chat layer ----------
CREATE TABLE IF NOT EXISTS chat (
    id            INTEGER PRIMARY KEY,
    name          TEXT,
    type          TEXT,
    source_file   TEXT,
    imported_at   TEXT
);

CREATE TABLE IF NOT EXISTS account (
    id            TEXT PRIMARY KEY,          -- telegram peer id, e.g. "user288898510"
    display_name  TEXT,
    username      TEXT,                      -- Telegram handle, when available
    is_deleted    INTEGER DEFAULT 0,
    first_seen    INTEGER,                   -- unix
    last_seen     INTEGER,
    n_messages    INTEGER DEFAULT 0,
    n_posts       INTEGER DEFAULT 0,
    n_reactions_given INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS message (
    id                INTEGER PRIMARY KEY,   -- telegram message id
    account_id        TEXT REFERENCES account(id),
    sent_unix         INTEGER NOT NULL,
    kind              TEXT,                  -- message | service
    media_type        TEXT,
    action            TEXT,
    text              TEXT,
    reply_to_id       INTEGER,
    forwarded_from    TEXT,
    forwarded_from_id TEXT,
    via_bot           TEXT
);
CREATE INDEX IF NOT EXISTS ix_message_account ON message(account_id);

-- one audio share in the group
CREATE TABLE IF NOT EXISTS post (
    message_id     INTEGER PRIMARY KEY REFERENCES message(id),
    account_id     TEXT REFERENCES account(id),
    sent_unix      INTEGER NOT NULL,
    raw_performer  TEXT,
    raw_title      TEXT,
    file_name      TEXT,
    duration_s     INTEGER,
    file_size      INTEGER,
    mime_type      TEXT,
    caption        TEXT,
    links          TEXT,                     -- JSON list
    is_forward     INTEGER DEFAULT 0,
    -- filled by normalize
    norm_artists   TEXT,                     -- JSON list of artist names (rules)
    norm_title     TEXT,
    version_tag    TEXT,
    parse_quality  TEXT,                     -- ok | guessed | bad
    track_id       INTEGER REFERENCES track(id),
    n_reactions    INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_post_track ON post(track_id);
CREATE INDEX IF NOT EXISTS ix_post_account ON post(account_id);

CREATE TABLE IF NOT EXISTS reaction_count (
    message_id  INTEGER REFERENCES message(id),
    emoji       TEXT,
    count       INTEGER,
    PRIMARY KEY (message_id, emoji)
);

-- individual (attributed) reactions; export only lists up to 3 recent per emoji,
-- the telethon sync fills the rest (source='api')
CREATE TABLE IF NOT EXISTS reaction (
    message_id    INTEGER REFERENCES message(id),
    emoji         TEXT,
    account_id    TEXT REFERENCES account(id),
    reacted_unix  INTEGER,
    source        TEXT,                      -- export | api
    PRIMARY KEY (message_id, emoji, account_id)
);
CREATE INDEX IF NOT EXISTS ix_reaction_account ON reaction(account_id);

-- ---------- music layer ----------
CREATE TABLE IF NOT EXISTS track (
    id            INTEGER PRIMARY KEY,
    norm_key      TEXT UNIQUE,               -- dedupe key
    title         TEXT,
    display_artist TEXT,
    version_tag   TEXT,
    version_of    INTEGER REFERENCES track(id),
    duration_s    INTEGER,
    album_id      INTEGER REFERENCES album(id),
    release_date  TEXT,
    release_year  INTEGER,
    language      TEXT,
    country       TEXT,
    genre         TEXT,                      -- parent genre (derived)
    subgenre      TEXT,
    bpm           REAL,
    isrc          TEXT,
    deezer_id     INTEGER,
    mbid          TEXT,
    popularity    REAL,                      -- deezer rank
    match_score   REAL,
    match_status  TEXT,                      -- matched | low | none | pending
    n_posts       INTEGER DEFAULT 0,
    n_posters     INTEGER DEFAULT 0,
    first_posted  INTEGER
);
CREATE INDEX IF NOT EXISTS ix_track_deezer ON track(deezer_id);

CREATE TABLE IF NOT EXISTS artist (
    id           INTEGER PRIMARY KEY,
    name         TEXT,
    norm_name    TEXT UNIQUE,
    deezer_id    INTEGER,
    mbid         TEXT,
    country      TEXT,
    area         TEXT,
    type         TEXT,
    begin_year   INTEGER,
    fans         INTEGER,                    -- deezer nb_fan
    mb_checked   INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS track_artist (
    track_id   INTEGER REFERENCES track(id),
    artist_id  INTEGER REFERENCES artist(id),
    role       TEXT,                         -- main | featured
    position   INTEGER,
    PRIMARY KEY (track_id, artist_id)
);

CREATE TABLE IF NOT EXISTS album (
    id           INTEGER PRIMARY KEY,
    deezer_id    INTEGER UNIQUE,
    title        TEXT,
    release_date TEXT,
    label        TEXT,
    record_type  TEXT
);

CREATE TABLE IF NOT EXISTS track_genre (
    track_id  INTEGER REFERENCES track(id),
    genre     TEXT,
    weight    REAL,
    source    TEXT,
    PRIMARY KEY (track_id, genre, source)
);

CREATE TABLE IF NOT EXISTS artist_genre (
    artist_id INTEGER REFERENCES artist(id),
    genre     TEXT,
    weight    REAL,
    source    TEXT,
    PRIMARY KEY (artist_id, genre, source)
);

-- which source supplied which field (so guesses can be excluded)
CREATE TABLE IF NOT EXISTS field_source (
    entity    TEXT,
    entity_id INTEGER,
    field     TEXT,
    source    TEXT,
    PRIMARY KEY (entity, entity_id, field)
);

-- raw API responses; never re-query
CREATE TABLE IF NOT EXISTS api_cache (
    source     TEXT,
    key        TEXT,
    status     INTEGER,
    body       TEXT,
    fetched_at INTEGER,
    PRIMARY KEY (source, key)
);

CREATE TABLE IF NOT EXISTS calendar_event (
    id     INTEGER PRIMARY KEY,
    name   TEXT,
    kind   TEXT,
    start  TEXT,
    end    TEXT
);
