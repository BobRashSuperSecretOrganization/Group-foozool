"""Rule-based cleanup of Telegram audio metadata into (artists, title, version).

This is deliberately conservative: it removes watermarks and noise, splits
featured artists, and pulls version tags out of the title. Ambiguous cases are
marked parse_quality='guessed' or 'bad' so a smarter resolver (catalog match or
an LLM later) can fix them.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

DASHES = r"\s+[-–—]\s+|\s[–—]|[–—]\s"
SITE = r"(?:[\w-]+\.)+(?:com|ir|net|org|in|me|fm|co|io|info|biz|app)\b"
NOISE_WORDS = (
    r"official\s*(?:music\s*)?(?:audio|video|lyric\s*video|visualizer|m/?v|clip)|lyrics?|lyric\s*video|with\s+lyrics|"
    r"audio(?:\s*only)?|video|hd|hq|4k|full[- ]hd|explicit|clean|clip\s*officiel|m/?v|visuali[sz]er|"
    r"\d{2,3}\s*k(?:bps)?|\d{3}|prod\.?\s*by\s+[^)\]]+|tiktok\s*version|bonus\s*track|original\s*mix|"
    r"album\s*version|single\s*version|mono|stereo|youtube"
)

# version buckets: same song, different recording that should NOT be merged with the original
VERSION_PATTERNS = [
    ("slowed", r"slowed|reverb|sped\s*up|speed\s*up|nightcore|8d|bass\s*boost"),
    ("remix", r"remix|rmx|mashup|bootleg|\bedit\b|\bmix\b|flip|vip"),
    ("live", r"\blive\b|live\s+at|live\s+from|unplugged|session|lounge"),
    ("acoustic", r"acoustic|piano\s*version|guitar\s*version|stripped|orchestral|unplugged"),
    ("instrumental", r"instrumental|karaoke|backing\s*track"),
    ("cover", r"\bcover\b"),
    ("demo", r"\bdemo\b"),
]
# tags that are the same recording/song for our purposes
SAME_SONG = r"remaster(?:ed)?|\d{4}\s*remaster(?:ed)?|remaster(?:ed)?\s*\d{4}|radio\s*edit|extended(?:\s*version)?|deluxe|re-?recorded|taylor'?s\s*version"

FEAT_RE = re.compile(
    r"[(\[]\s*(?:feat\.?|ft\.?|featuring|with)\s+([^)\]]+)[)\]]"   # (feat. X) / [with X]
    r"|\s\b(?:feat\.?|ft\.?|featuring)\s+([^()\[\]]+?)\s*(?=$|[(\[])",  # ... ft X
    re.I,
)
SPLIT_RE = re.compile(r"\s*,\s*|\s+&\s+|\s+[xX×]\s+|\s+(?:feat\.?|ft\.?|featuring)\s+|\s*/\s*|\s+vs\.?\s+|\s*;\s*", re.I)


@dataclass
class Parsed:
    artists: list[str] = field(default_factory=list)   # main artists in order
    featured: list[str] = field(default_factory=list)
    title: str = ""
    version: str | None = None
    quality: str = "ok"                                  # ok | guessed | bad

    @property
    def all_artists(self) -> list[str]:
        seen, out = set(), []
        for a in self.artists + self.featured:
            k = norm_key(a)
            if k and k not in seen:
                seen.add(k)
                out.append(a)
        return out


def nfkc(s: str) -> str:
    s = unicodedata.normalize("NFKC", s or "")
    s = s.replace("­", "").replace("‌", " ").replace("‏", "").replace("‎", "")
    s = s.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه")
    return re.sub(r"\s+", " ", s).strip()


def norm_key(s: str) -> str:
    """Comparison key: case/punct/space-insensitive, keeps script."""
    s = nfkc(s).casefold()
    s = re.sub(r"[\"'`´’‘.!?¿¡,:;()\[\]{}*_~|#@+]", "", s)
    s = s.replace("&", " and ").replace("-", " ")
    s = re.sub(r"^the\s+", "", s)
    return re.sub(r"\s+", " ", s).strip()


def has_persian(s: str) -> bool:
    return bool(re.search(r"[؀-ۿ]", s or ""))


def strip_noise(s: str) -> str:
    """Remove watermarks, channel handles, site names and video-noise brackets."""
    s = nfkc(s)
    if not s:
        return ""
    s = re.sub(r"(?i)^y2mate\.(?:com|is)\s*-\s*", "", s)
    # bracketed groups that are pure noise
    def bracket(m: re.Match) -> str:
        inner = m.group(2).strip()
        if not inner or re.search(r"@|t\.me|www\.|" + SITE, inner, re.I) or has_persian(inner) and len(inner) < 20 and "music" in inner.lower():
            return " "
        if re.fullmatch(r"(?i)(?:" + NOISE_WORDS + r")(?:\s*[-/,&+]\s*(?:" + NOISE_WORDS + r"))*", inner):
            return " "
        if re.fullmatch(r"[\d\s\-]+", inner):          # phone numbers, bitrates
            return " "
        if re.search(r"(?i)موزیک|music$", inner) and len(inner) < 25 and not re.search(r"(?i)\b(remix|version|mix)\b", inner):
            return " "
        return m.group(0)
    for _ in range(3):
        s = re.sub(r"([\[(])([^\[\]()]*)([\])])", bracket, s)
    s = re.sub(r"\[\s*\]|\(\s*\)", " ", s)
    s = re.sub(r"(?i)\s*\|\s*@?\w*$", "", s)             # "Artist | @channel"
    s = re.sub(r"(?i)(?:telegram\s*)?@[\w.]+", " ", s)   # @handles
    s = re.sub(r"(?i)(?:https?://)?(?:www\.)?" + SITE + r"(?:/\S*)?", " ", s)
    s = re.sub(r"(?i)\bwww\.\S+", " ", s)
    s = re.sub(r"\s*[-–—|•✹]+\s*$", "", s)                # trailing separators
    s = re.sub(r"^\s*[-–—|•✹]+\s*", "", s)
    s = re.sub(r"(?i)\s+(?:-\s*)?(?:320|128|256)(?:\s*kbps)?$", "", s)
    return re.sub(r"\s+", " ", s).strip(" -–—_|~")


def extract_version(title: str) -> tuple[str, str | None]:
    """Return (title without version brackets, version bucket or None)."""
    version = None

    def repl(m: re.Match) -> str:
        nonlocal version
        inner = m.group(2)
        if re.search(r"(?i)" + SAME_SONG, inner) and not re.search(r"(?i)remix|live", inner):
            return " "
        for name, pat in VERSION_PATTERNS:
            if re.search(r"(?i)" + pat, inner):
                version = version or name
                return " "
        if re.fullmatch(r"(?i)\s*(?:" + NOISE_WORDS + r")\s*", inner):
            return " "
        return m.group(0)

    t = re.sub(r"([\[(])([^\[\]()]*)([\])])", repl, title)
    # unbracketed "- Live", "- Remastered 2011", "- Slowed"
    m = re.search(r"(?i)\s+[-–]\s+([^-–]*)$", t)
    if m:
        tail = m.group(1)
        if re.search(r"(?i)" + SAME_SONG, tail) and not re.search(r"(?i)remix|live", tail):
            t = t[: m.start()]
        else:
            for name, pat in VERSION_PATTERNS:
                if re.search(r"(?i)" + pat, tail) and len(tail) < 40:
                    version = version or name
                    t = t[: m.start()]
                    break
    return re.sub(r"\s+", " ", t).strip(" -–_"), version


def extract_feats(s: str) -> tuple[str, list[str]]:
    feats: list[str] = []

    def repl(m: re.Match) -> str:
        feats.extend(split_artists(m.group(1) or m.group(2)))
        return " "

    out = FEAT_RE.sub(repl, s)
    return re.sub(r"\s+", " ", out).strip(" -–"), feats


def split_artists(s: str) -> list[str]:
    s = strip_noise(s)
    parts = [p.strip(" .-–") for p in SPLIT_RE.split(s) if p and p.strip(" .-–…")]
    return [p for p in parts if p and not re.fullmatch(r"\W+", p)]


def _clean_filename(fn: str) -> str:
    fn = re.sub(r"\.(mp3|m4a|flac|ogg|wav|aac|opus|mp4)$", "", fn or "", flags=re.I)
    fn = re.sub(r"_[A-Za-z0-9_-]{11}(?:_\d{3})?$", "", fn)       # youtube id suffix
    fn = re.sub(r"(?i)-?\d{3}_-_audio_only_\w+$", "", fn)
    fn = re.sub(r"^\d{8,}", "", fn)                               # timestamp prefixes
    fn = re.sub(r"(?i)^ahang-?jadid", "", fn)
    if " " not in fn:
        fn = fn.replace("_", " ")
    return fn.strip()


def _split_dash(s: str) -> tuple[str, str] | None:
    parts = re.split(DASHES, s, maxsplit=1)
    if len(parts) == 2 and parts[0].strip() and parts[1].strip():
        return parts[0].strip(), parts[1].strip()
    return None


def parse(performer: str | None, title: str | None, file_name: str | None = None) -> Parsed:
    perf = strip_noise(performer or "")
    if perf.lower() in {"<unknown>", "unknown", "unknown artist", "various artists", "various", "artist", "va"}:
        perf = ""
    if re.fullmatch(r"[\d\W_]*", perf):
        perf = ""
    ttl = strip_noise(title or "")
    if re.fullmatch(r"[\W_]*", ttl) or (not perf and re.fullmatch(r"[\d\W_]*", ttl)):
        ttl = ""
    if ttl and " " not in ttl and "_" in ttl:
        ttl = strip_noise(ttl.replace("_", " "))
    quality = "ok"

    # "Ey Vay Ey Vay ~ UpMusic – Ey Vay Ey Vay ~ UpMusic"
    if perf and ttl and norm_key(perf) == norm_key(ttl):
        perf = ""

    # strip a leading track number "05. Song" / "1|3 - Song"
    ttl = re.sub(r"^\s*\d{1,3}\s*(?:[.|)]\s*|\s*-\s+)(?=\D)", "", ttl)
    ttl = re.sub(r"^\d+\|\d+\s*-\s*", "", ttl)

    if not perf and ttl:
        sp = _split_dash(ttl)
        if sp:
            perf, ttl = sp
            quality = "guessed"
    if not ttl and not perf and file_name:
        fn = _clean_filename(file_name)
        m = re.match(r"^\d+\s*[|_ ]\s*\d+\s*-\s*(.+?)\s+-\s+(.+?)(?:\s*\(\d{3}\))?$", fn)  # deezer-bot "1|3 - Title - Artist (320)"
        if m:
            ttl, perf = m.group(1), m.group(2)
        else:
            fn = re.sub(r"^\d{1,3}\s*[.\-_ ]\s*", "", fn)
            sp = _split_dash(fn)
            if not sp and " " not in fn and "-" in fn:
                head, *rest = fn.split("-")
                sp = (head, " ".join(rest))
            elif not sp and fn.count("-") == 1:
                sp = tuple(fn.split("-", 1))
            if sp:
                perf, ttl = sp[0].strip(), sp[1].strip()
            else:
                ttl = fn
        perf, ttl = strip_noise(perf), strip_noise(ttl)
        quality = "guessed"
    elif not ttl and file_name:
        ttl = strip_noise(_clean_filename(file_name))
        if perf and ttl.lower().startswith(perf.lower()):
            ttl = ttl[len(perf):].strip(" -–_")
        quality = "guessed"

    # performer field sometimes holds "Artist - Title" or is the whole credit
    if perf and ttl and norm_key(perf).endswith(norm_key(ttl)) and _split_dash(perf):
        perf = _split_dash(perf)[0]
    # title sometimes repeats the artist: "Artist - Title"
    if perf and ttl:
        sp = _split_dash(ttl)
        if sp and norm_key(sp[0]) == norm_key(perf):
            ttl = sp[1]

    ttl, feats_t = extract_feats(ttl)
    perf, feats_p = extract_feats(perf)
    ttl, version = extract_version(ttl)
    # leftover trailing "ft(X)" like "Sabr II Ft(Justina)"
    m = re.search(r"(?i)\s+ft\s*\(([^)]+)\)$", ttl)
    if m:
        feats_t += split_artists(m.group(1))
        ttl = ttl[: m.start()]

    artists = split_artists(perf) if perf else []
    if not artists:
        quality = "bad"
    if not ttl:
        quality = "bad"
    return Parsed(artists=artists, featured=[f for f in feats_p + feats_t if f], title=ttl.strip(), version=version, quality=quality)


def loose_key(s: str) -> str:
    """Spelling-insensitive key, mainly for Finglish transliteration variants
    (Gole Bi Goldoun == Gol Bi Goldoon, Ageh Yeh Rooz == Age Ye Rooz). Keeps digits."""
    words = []
    for w in norm_key(s).split():
        w = re.sub(r"(?<=[aeiou])h$", "", w)          # ageh -> age, yeh -> ye
        words.append(w)
    w = "".join(words)
    for a, b in (("ou", "u"), ("oo", "u"), ("ee", "i"), ("aa", "a"), ("ei", "i"), ("q", "gh"), ("w", "v"), ("y", "i")):
        w = w.replace(a, b)
    w = re.sub(r"(.)\1+", r"\1", w)                  # collapse doubled letters
    w = re.sub(r"(?<=[^aeiu])e(?=[^aeiu]|$)", "", w)  # drop ezafe/short e between consonants
    return w


def track_key(p: Parsed) -> str:
    primary = loose_key(p.artists[0]) if p.artists else "?"
    return f"{primary}|{loose_key(p.title)}|{p.version or ''}"
