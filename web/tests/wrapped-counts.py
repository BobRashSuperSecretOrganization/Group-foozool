"""Run against Next dev. Intercept every measurement so tests never add real plays."""
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for mode in ("gpc", "dnt", "header", "normal"):
        page = browser.new_page(reduced_motion="reduce")
        page.add_init_script("""
            Object.defineProperty(navigator, 'webdriver', {get: () => false});
            Object.defineProperty(navigator, 'globalPrivacyControl', {get: () => %s});
            Object.defineProperty(navigator, 'doNotTrack', {get: () => "%s"});
        """ % ("true" if mode == "gpc" else "false",
               "1" if mode == "dnt" else "0"))
        events = []

        def collect(route):
            event = route.request.post_data_json
            events.append(event)
            privacy = mode == "header" and event["kind"] != "count"
            route.fulfill(status=204, headers={"X-Measurement": "privacy"} if privacy else {})

        page.route("**/api/measure", collect)
        page.route("**/api/wrapped/preview?*", lambda route: route.fulfill(status=404))
        page.goto(base, wait_until="domcontentloaded")
        expect(page.locator(".cw-secondary-button")).to_be_visible()
        expect(page.locator(".cw-stats-choice")).to_have_count(0)
        page.locator(".cw-secondary-button").click()
        steps = page.locator(".cw-story-progress button")
        expect(steps.first).to_be_visible(timeout=15000)
        for i in (1, 2, 0):
            steps.nth(i).click()
            expect(steps.nth(i)).to_have_attribute("aria-current", "step")
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        page.keyboard.press("Escape")
        expect(page.locator(".cw-secondary-button")).to_be_visible()
        if mode == "normal":
            assert {e["kind"] for e in events} == {"visit", "play"}
        else:
            if mode == "header":
                assert events.pop(0)["kind"] == "visit"
            assert len(events) == 1 and set(events[0]) == {"kind", "edition", "subject"}, events
            assert events[0]["kind"] == "count" and events[0]["subject"] == "group"
            page.locator(".cw-secondary-button").click()
            expect(steps.first).to_be_visible()
            page.wait_for_timeout(300)
            assert events == [events[0]] * 2
        page.close()
        print(mode, "passed", flush=True)
    browser.close()
