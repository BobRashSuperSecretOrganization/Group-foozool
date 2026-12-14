"""Run against Next dev: .venv/bin/python web/tests/wrapped-preview.py [URL]."""
import sys

from playwright.sync_api import expect, sync_playwright


url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(reduced_motion="reduce", viewport={"width": 320, "height": 640})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/api/wrapped/preview?id=*", lambda route: route.fulfill(status=404))
    page.goto(f"{url}/wrapped/preview", wait_until="networkidle")
    picker = page.get_by_role("combobox", name="Story preview")
    heading = page.get_by_role("heading", level=1)
    background = page.locator(".liner-background")
    chapters = {
        "Personal": "membership first-share shares artists songs genres chapters month hit received given twin standout persona recap",
        "Group": "welcome shares first-share artists songs genres month received recap",
    }
    for deck, ids in chapters.items():
        expected = [f"{deck} / {screen}" for chapter in ids.split() for screen in (f"lead-{chapter}", chapter)]
        if deck == "Personal":
            expected.insert(0, "Personal / welcome")
        assert picker.locator(f'optgroup[label="{deck}"] option').all_text_contents() == expected

    for label in picker.locator("option").all_text_contents():
        picker.select_option(label=label)
        expect(background).to_have_attribute("data-background", label.split(" / ")[1])
        expect(heading).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    membership = page.locator(".liner-membership")
    picker.select_option(label="Personal / membership")
    expect(heading).to_have_accessible_name("You joined Compusic 483 days ago")
    expect(membership.locator(".liner-body")).to_have_text("About 1.3 years as of April 30, 2025.")
    expect(membership.locator(".cw-reel-display")).to_be_hidden()
    assert membership.evaluate("el => el.getBoundingClientRect().right <= innerWidth")
    picker.select_option(label="Alternate / membership")
    expect(heading).to_have_accessible_name("Your first recorded activity was 483 days ago")
    picker.select_option(label="Group monthly / month")
    expect(heading).to_have_text("Shares by month.")
    picker.select_option(label="Tied / month")
    expect(heading).to_have_text("Busiest months.")
    page.get_by_role("navigation", name="Stories").get_by_role("button").first.focus()
    page.keyboard.press("ArrowRight")
    expect(heading).to_have_attribute("aria-label", "A lot of songs got reactions. One share stood out.")

    page.emulate_media(reduced_motion="no-preference")
    picker.select_option(label="Personal / welcome")
    expect(background.locator(".cw-recap-motion")).to_have_attribute("data-motion", "playing", timeout=15000)
    expect(heading).to_have_attribute("aria-label", "Welcome, Alex (sample)", timeout=15000)
    expect(page.locator(".liner-body")).to_have_count(0)
    expect(heading).to_be_visible(timeout=15000)
    picker.select_option(label="Group / welcome")
    expect(heading).to_have_attribute("aria-label", "Our story, in music.")
    expect(heading).to_be_visible(timeout=15000)
    page.set_viewport_size({"width": 1440, "height": 900})
    picker.select_option(label="Personal / membership")
    expect(membership).to_have_css("grid-template-areas", '"heading" "body"')
    page.wait_for_function("""() => {
      const card = document.querySelector('.liner-membership[data-paused="false"]');
      const phrases = card?.querySelectorAll('h1 .liner-title-line [aria-hidden="true"]');
      if (phrases?.length !== 2) return false;
      const opacities = [...phrases].map(phrase => Number(getComputedStyle(phrase).opacity));
      return opacities.every(opacity => opacity > 0 && opacity < 1)
        && card.querySelector('[data-roll-ready="false"]')
        && card.querySelector('[data-tagline-ready="false"]');
    }""", timeout=15000)
    page.wait_for_function("""() => {
      const card = document.querySelector('.liner-membership');
      const strip = card?.querySelector('.cw-reel-strip');
      return strip?.getAnimations().some(animation => animation.playState === 'running'
        && animation.effect.getTiming().duration === 3000)
        && card.querySelector('[data-tagline-ready="false"]');
    }""")
    tagline = membership.locator('[data-tagline-ready="true"] [aria-hidden="true"]')
    expect(tagline).to_have_text("About 1.3 years as of April 30, 2025.")
    assert membership.locator(".cw-reel-strip").first.evaluate(
        "strip => strip.getAnimations().every(animation => animation.playState === 'finished')"
    )
    expect(tagline).to_have_css("filter", "blur(0px)")
    assert not errors, errors
    browser.close()
    print("Passed all Wrapped preview screens, mobile layout, and animated deck switching.")
