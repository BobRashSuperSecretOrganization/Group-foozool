"""Load the database into pandas frames used by all analyses."""
from __future__ import annotations

import sqlite3
from dataclasses import dataclass

import jdatetime
import pandas as pd

TZ = "Asia/Tehran"
JALALI_MONTHS = ["Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
                 "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand"]


@dataclass
class Frames:
    posts: pd.DataFrame
    reactions: pd.DataFrame
    reaction_counts: pd.DataFrame
    tracks: pd.DataFrame
    track_artists: pd.DataFrame
    artists: pd.DataFrame
    accounts: pd.DataFrame
    genres: pd.DataFrame
    events: pd.DataFrame


def _local(unix: pd.Series) -> pd.Series:
    return pd.to_datetime(unix, unit="s", utc=True).dt.tz_convert(TZ)


def add_calendar(df: pd.DataFrame, col: str = "sent_unix", prefix: str = "") -> pd.DataFrame:
    dt = _local(df[col])
    df[prefix + "dt"] = dt
    df[prefix + "date"] = dt.dt.date
    df[prefix + "hour"] = dt.dt.hour
    # Iranian week starts Saturday; keep names explicit
    df[prefix + "weekday"] = dt.dt.day_name()
    df[prefix + "month"] = dt.dt.strftime("%Y-%m")
    j = [jdatetime.date.fromgregorian(date=d) for d in df[prefix + "date"]]
    df[prefix + "jyear"] = [x.year for x in j]
    df[prefix + "jmonth"] = [x.month for x in j]
    df[prefix + "jmonth_name"] = [JALALI_MONTHS[x.month - 1] for x in j]
    return df


def load(con: sqlite3.Connection) -> Frames:
    q = lambda s: pd.read_sql_query(s, con)
    posts = q("""SELECT p.message_id, p.account_id, p.sent_unix, p.track_id, p.n_reactions, p.is_forward,
                        p.raw_performer, p.raw_title, p.parse_quality, a.display_name AS poster
                 FROM post p LEFT JOIN account a ON a.id = p.account_id""")
    posts = add_calendar(posts)
    reactions = q("""SELECT r.message_id, r.emoji, r.account_id, r.reacted_unix, r.source, a.display_name AS reactor
                     FROM reaction r JOIN post p ON p.message_id = r.message_id
                     LEFT JOIN account a ON a.id = r.account_id""")
    rc = q("""SELECT rc.message_id, rc.emoji, rc.count FROM reaction_count rc JOIN post p ON p.message_id = rc.message_id""")
    tracks = q("SELECT * FROM track")
    ta = q("""SELECT ta.track_id, ta.artist_id, ta.role, ta.position, a.name AS artist
              FROM track_artist ta JOIN artist a ON a.id = ta.artist_id""")
    artists = q("SELECT * FROM artist")
    accounts = q("SELECT * FROM account")
    genres = q("SELECT * FROM track_genre WHERE source='derived'")
    events = q("SELECT * FROM calendar_event")
    return Frames(posts, reactions, rc, tracks, ta, artists, accounts, genres, events)


def attribution_complete(f: Frames) -> pd.Series:
    """message_ids where every reaction is attributed to a person."""
    tot = f.reaction_counts.groupby("message_id")["count"].sum()
    named = f.reactions.groupby("message_id").size()
    named = named.reindex(tot.index, fill_value=0)
    return tot.index[named >= tot]
