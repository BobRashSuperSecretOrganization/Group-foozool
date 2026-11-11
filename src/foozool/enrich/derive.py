"""Derive final per-track fields from everything cached so far.

- genre (parent) + subgenre (most specific tag) from Deezer album genres + MB tags
- language: chat script > artist country heuristic (labelled as such)
- country: main artist's MusicBrainz country
- merges tracks that resolved to the same Deezer recording
Cheap and deterministic; safe to rerun any time.
"""
from __future__ import annotations

import collections
import re
import sqlite3

from ..db import set_source
from ..songs.dedupe import merge_by_external_id

# ordered: first match wins for the parent genre
GENRE_TREE: list[tuple[str, str]] = [
    ("Persian Traditional", r"persian (?:traditional|classical)|radif|dastgah|avaz|iranian (?:traditional|classical)|santur|setar|tar\b|kamancheh|golha"),
    ("Persian Pop", r"persian pop|iranian pop|los angeles persian|losangelesi|persian|iranian|farsi"),
    ("Metal", r"metal|metalcore|deathcore|djent|grindcore|thrash|doom|sludge|black metal|nu metal|djent"),
    ("Hip Hop", r"hip ?hop|rap|trap|drill|grime|boom bap|phonk|persian rap"),
    ("Electronic", r"electro|electronic|edm|house|techno|trance|dubstep|drum and bass|dnb|synthwave|synth-?pop|ambient|idm|downtempo|chillwave|lo-?fi|dance|electronica|trip hop|breakbeat|garage|hardstyle|future bass"),
    ("Rock", r"rock|punk|grunge|emo|post-?hardcore|shoegaze|britpop|new wave|post-?punk|stoner|psychedelic|hardcore"),
    ("Indie / Alternative", r"indie|alternative|alt-|bedroom pop|dream pop|art pop|lo-fi indie"),
    ("R&B / Soul", r"r&b|rnb|soul|funk|neo soul|motown|disco"),
    ("Jazz", r"jazz|swing|bebop|bossa nova|big band"),
    ("Blues", r"blues"),
    ("Classical", r"classical|baroque|opera|orchestral|symphon|romantic era|piano|contemporary classical|chamber"),
    ("Soundtrack", r"soundtrack|film|score|video game|anime|musical|films/games|ost"),
    ("Folk / Singer-Songwriter", r"folk|singer[- ]songwriter|acoustic|americana|country|bluegrass"),
    ("Latin", r"latin|reggaeton|salsa|bachata|cumbia|flamenco|tango|kompa"),
    ("World", r"world|turkish|arabic|kurdish|afghan|armenian|azerbaijani|k-pop|j-pop|asian|african|greek|balkan|reggae"),
    ("Pop", r"pop"),
]
NON_GENRE = re.compile(
    r"^(?:seen live|favorites?|female vocalists?|male vocalists?|british|american|english|iranian female singers|"
    r"iranian singers|persian female singers|\d{2,4}s?|uk|usa|canadian|swedish|german|french|.*singers?)$")
DEEZER_COARSE = {"Rap/Hip Hop": "hip hop", "Films/Games": "soundtrack", "Electro": "electronic", "Dance": "dance",
                 "Alternative": "alternative", "Rock": "rock", "Pop": "pop", "Metal": "metal", "Jazz": "jazz",
                 "Classical": "classical", "R&B": "r&b", "Soul & Funk": "soul", "Reggae": "reggae",
                 "Latin Music": "latin", "Asian Music": "asian", "Folk": "folk", "Blues": "blues",
                 "Country": "country", "Singer & Songwriter": "singer-songwriter", "African Music": "african",
                 "Brazilian Music": "latin", "Indian Music": "world", "Kids": "kids"}

COUNTRY_LANG = {
    "IR": "fa", "AF": "fa", "TJ": "fa", "US": "en", "GB": "en", "CA": "en", "AU": "en", "IE": "en", "NZ": "en",
    "FR": "fr", "BE": "fr", "TR": "tr", "KR": "ko", "JP": "ja", "ES": "es", "MX": "es", "AR": "es", "CO": "es",
    "CL": "es", "PR": "es", "CU": "es", "BR": "pt", "PT": "pt", "IT": "it", "RU": "ru", "UA": "uk", "AM": "hy",
    "AZ": "az", "GR": "el", "IL": "he", "IN": "hi", "PK": "ur", "EG": "ar", "LB": "ar", "SA": "ar", "IQ": "ar",
    "SY": "ar", "JO": "ar", "MA": "ar", "DZ": "ar", "TN": "ar",
    # mostly English-singing scenes; still a guess
    "SE": "en", "NO": "en", "FI": "en", "DK": "en", "NL": "en", "IS": "en", "JM": "en", "ZA": "en",
    "DE": "de", "AT": "de", "CH": "de",
}


def classify(tag: str) -> str | None:
    t = tag.lower().strip()
    if NON_GENRE.match(t):
        return None
    for parent, pat in GENRE_TREE:
        if re.search(pat, t):
            return parent
    return None


def script_lang(s: str) -> str | None:
    if re.search(r"[پچژگ]", s):
        return "fa"
    if re.search(r"[؀-ۿ]", s):
        return "fa?"           # Arabic script without Persian-only letters
    if re.search(r"[Ѐ-ӿ]", s):
        return "ru"
    if re.search(r"[가-힯]", s):
        return "ko"
    if re.search(r"[぀-ヿ]", s):
        return "ja"
    if re.search(r"[԰-֏]", s):
        return "hy"
    if re.search(r"[ğışĞİŞ]", s):
        return "tr"
    return None


def run(con: sqlite3.Connection) -> dict:
    merged = merge_by_external_id(con)

    # ---- genres
    con.execute("DELETE FROM track_genre WHERE source='derived'")
    tracks = con.execute("SELECT id, version_tag FROM track").fetchall()
    main_artists = collections.defaultdict(list)
    for r in con.execute("SELECT track_id, artist_id FROM track_artist WHERE role='main' ORDER BY position"):
        main_artists[r[0]].append(r[1])
    agenres = collections.defaultdict(list)
    for r in con.execute("SELECT artist_id, genre, weight FROM artist_genre"):
        agenres[r[0]].append((r[1], r[2]))
    tgenres = collections.defaultdict(list)
    for r in con.execute("SELECT track_id, genre, weight, source FROM track_genre WHERE source!='derived'"):
        tgenres[r[0]].append((r[1], r[2], r[3]))

    n_genre = 0
    for t in tracks:
        votes: collections.Counter = collections.Counter()
        fine: collections.Counter = collections.Counter()
        for g, w, src in tgenres[t["id"]]:
            tag = DEEZER_COARSE.get(g, g) if src == "deezer_album" else g
            p = classify(tag)
            if p:
                weight = 2.0 if src == "deezer_album" else 1.5 * min(w, 5)
                votes[p] += weight
                if src != "deezer_album":
                    fine[tag] += w
        for aid in main_artists[t["id"]][:2]:
            for g, w in agenres[aid]:
                p = classify(g)
                if p:
                    votes[p] += min(w, 5)
                    fine[g] += min(w, 5)
        if not votes:
            con.execute("UPDATE track SET genre=NULL, subgenre=NULL WHERE id=?", (t["id"],))
            continue
        parent = votes.most_common(1)[0][0]
        # subgenre: most supported fine tag that belongs to the chosen parent and isn't just the parent word
        sub = next((g for g, _ in fine.most_common() if classify(g) == parent and g.lower() != parent.lower()), None)
        con.execute("UPDATE track SET genre=?, subgenre=? WHERE id=?", (parent, sub, t["id"]))
        for g, w in votes.most_common(4):
            con.execute("INSERT OR REPLACE INTO track_genre VALUES (?,?,?,?)", (t["id"], g, round(w, 2), "derived"))
        n_genre += 1

    # ---- country & language
    country = {r[0]: r[1] for r in con.execute("SELECT id, country FROM artist WHERE country IS NOT NULL")}
    raw = collections.defaultdict(str)
    for r in con.execute("SELECT track_id, coalesce(raw_performer,'') || ' ' || coalesce(raw_title,'') FROM post"):
        raw[r[0]] += " " + r[1]
    n_lang = 0
    for t in tracks:
        tid = t["id"]
        c = next((country[a] for a in main_artists[tid] if a in country), None)
        con.execute("UPDATE track SET country=? WHERE id=?", (c, tid))
        if c:
            set_source(con, "track", tid, "country", "musicbrainz_artist")
        lang, src = None, None
        if t["version_tag"] == "instrumental":
            lang, src = "instrumental", "version_tag"
        sl = script_lang(raw[tid])
        if not lang and sl and sl != "fa?":
            lang, src = sl, "chat_script"
        if not lang and sl == "fa?":
            lang, src = ("fa", "chat_script") if c in (None, "IR", "AF", "TJ") else ("ar", "chat_script")
        if not lang and c in COUNTRY_LANG:
            lang, src = COUNTRY_LANG[c], "heuristic_country"
        if not lang and c is None and sl is None:
            # Iranian label/artist without MB entry: Persian genre is a strong hint
            g = con.execute("SELECT genre FROM track WHERE id=?", (tid,)).fetchone()[0]
            if g and g.startswith("Persian"):
                lang, src = "fa", "heuristic_genre"
        if lang and not c and lang == "fa":
            con.execute("UPDATE track SET country='IR' WHERE id=?", (tid,))
            set_source(con, "track", tid, "country", "heuristic_language")
        con.execute("UPDATE track SET language=? WHERE id=?", (lang, tid))
        if lang:
            set_source(con, "track", tid, "language", src)
            n_lang += 1
    con.commit()
    return {"merged_duplicates": merged, "tracks_with_genre": n_genre, "tracks_with_language": n_lang,
            "tracks": len(tracks)}
