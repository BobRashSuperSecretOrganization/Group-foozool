"""Check the real group opening, including two consecutive missing previews."""
import io
import sys
import wave
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
clip = io.BytesIO()
with wave.open(clip, "wb") as audio:
    audio.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
    audio.writeframes(bytes(2 * 48000))

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    opening_tracks = [138539977, 1109739, 2993906781]
    for failures, title in enumerate(["Exit Music (For A Film)", "Mockingbird", "Ma Yademoon Nemire", None]):
        page = browser.new_page(reduced_motion="reduce")
        requested = []

        def preview(route):
            track = int(parse_qs(urlsplit(route.request.url).query)["id"][0])
            assert track != 1483825282, "No requests for the unavailable Metallica recording"
            if route.request.resource_type == "fetch":
                route.fulfill(status=404)
                return
            requested.append(track)
            if track in opening_tracks[:failures]:
                route.fulfill(status=404 if track == opening_tracks[0] else 502)
            else:
                route.fulfill(body=clip.getvalue(), content_type="audio/wav")

        page.route("**/api/wrapped/preview?*", preview)
        page.route("**/api/measure", lambda route: route.fulfill(status=204))
        page.goto(base, wait_until="domcontentloaded")
        page.locator(".cw-secondary-button").click()
        pill = page.locator(".cw-now-playing")
        if title:
            expect(pill).to_have_accessible_name(f"Pause preview of {title}", timeout=12000)
            page.wait_for_function("document.querySelector('audio').currentTime > .1")
        else:
            expect(pill).to_have_accessible_name("Retry preview of Ma Yademoon Nemire", timeout=12000)
        before = requested[:]
        page.locator(".cw-story-progress button").nth(1).click()
        page.wait_for_timeout(350)
        assert requested == before, (before, requested)
        assert len(requested) == min(6, 2 * failures + 1), requested
        if title:
            expect(pill).to_have_accessible_name(f"Pause preview of {title}")
        page.close()
        print(f"{failures} failed previews -> {title or 'Retry'}", flush=True)
    browser.close()
