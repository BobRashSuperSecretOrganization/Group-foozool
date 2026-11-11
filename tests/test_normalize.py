import pytest

from foozool.songs.normalize import parse, strip_noise, track_key

CASES = [
    # performer, title, file_name -> artists, featured, title, version
    ("Anathema", "Flying", None, ["Anathema"], [], "Flying", None),
    ("Falling In Reverse [@MetalWorld]", "Drugs", None, ["Falling In Reverse"], [], "Drugs", None),
    ("Homeyra - @videomp3", "Choob kari", None, ["Homeyra"], [], "Choob kari", None),
    ("Mehrad Hidden Ft Shayea [www.myahanghaa.ir]", "Ghale [www.myahanghaa.ir]", None, ["Mehrad Hidden"], ["Shayea"], "Ghale", None),
    ("Behzad Leito", "Highway (Ft Arown)", None, ["Behzad Leito"], ["Arown"], "Highway", None),
    ("Led Zeppelin", "Stairway to Heaven (Remaster)", None, ["Led Zeppelin"], [], "Stairway to Heaven", None),
    ("Deftones", "Please Please Please Let Me Get What I Want - 2005 Remaster", None, ["Deftones"], [], "Please Please Please Let Me Get What I Want", None),
    ("<unknown>", "Memphis May Fire - Make Believe (Official Music Video)", None, ["Memphis May Fire"], [], "Make Believe", None),
    ("<unknown>", "Ed Sheeran - Perfect (Slowed+Reverb)", None, ["Ed Sheeran"], [], "Perfect", "slowed"),
    (None, None, "Queen-The-Show-Must-Go-On-320.mp3", ["Queen"], [], "The Show Must Go On", None),
    ("Rez x Khalse x Epicure", "Song", None, ["Rez", "Khalse", "Epicure"], [], "Song", None),
    ("Dave & Central Cee", "Sprinter", None, ["Dave", "Central Cee"], [], "Sprinter", None),
    ("Shayea", "Ye Moghehaei (Ft T-Dey) [MyIRmusic.Com]", None, ["Shayea"], ["T-Dey"], "Ye Moghehaei", None),
    ("Sam Tinnesz", "Play with Fire [Extended Mix] (Ft Yacht Money)", None, ["Sam Tinnesz"], ["Yacht Money"], "Play with Fire", None),
    ("Metallica", "One (Live - Seattle '89)", None, ["Metallica"], [], "One", "live"),
    ("Ey Vay Ey Vay ~ UpMusic", "Ey Vay Ey Vay ~ UpMusic", None, ["Ey Vay Ey Vay ~ UpMusic"][:0] or [], [], "Ey Vay Ey Vay ~ UpMusic", None),
]


@pytest.mark.parametrize("perf,title,fn,artists,feats,ttl,version", CASES)
def test_parse(perf, title, fn, artists, feats, ttl, version):
    p = parse(perf, title, fn)
    assert p.artists == artists
    assert p.featured == feats
    assert p.title == ttl
    assert p.version == version


def test_strip_noise_sites():
    assert strip_noise("Nakhla [ GisoMusic.com ]") == "Nakhla"
    assert strip_noise("Rasputin ( GandomMusic.ir )") == "Rasputin"
    assert strip_noise("Shawn Mendes | @coversir") == "Shawn Mendes"


def test_key_merges_remaster_and_feat():
    a = parse("Led Zeppelin", "Stairway to Heaven (Remaster)")
    b = parse("Led Zeppelin", "Stairway To Heaven")
    assert track_key(a) == track_key(b)
    c = parse("Behzad Leito", "Highway (Ft Arown)")
    d = parse("Behzad Leito Ft Arown", "Highway")
    assert track_key(c) == track_key(d)
