"""Run against Next dev with .venv/bin/python web/tests/wrapped-stories.py [URL]."""
import re
import sys

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="en-US")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(f"{url}/wrapped", wait_until="networkidle")
    group = page.request.get(f"{url}/api/wrapped?group=1").json()["wrapped"]

    page.get_by_role("button", name="Compusic’s Wrapped").click()
    background = page.locator(".liner-background")
    motion = background.locator(".cw-recap-motion")
    expect(motion).to_have_attribute("data-motion", "playing", timeout=25000)
    beats = page.locator(".liner-beat")
    reveal = beats.last.evaluate("""el => {
      const animation = el.getAnimations().find(a => a.animationName === 'liner-reveal');
      return animation?.effect.getKeyframes().map(frame => frame.clipPath);
    }""")
    assert reveal and reveal[0].startswith("inset(100%"), reveal
    delays = beats.evaluate_all("els => els.map(el => parseFloat(getComputedStyle(el).animationDelay))")
    assert delays == sorted(set(delays)), delays

    canvas = motion.locator("canvas")
    # Read a quiet patch of the canvas where both colorways have solid pigment.
    scene_pixel = """() => {
      const canvas = document.querySelector('.cw-recap-motion canvas');
      return [...canvas.getContext('2d').getImageData(canvas.width * .18, canvas.height * .24, 1, 1).data];
    }"""
    page.wait_for_function(f"() => ({scene_pixel})()[3] === 255")
    red, green, blue, _ = page.evaluate(scene_pixel)
    assert red > green and blue > green and max(red, green, blue) < 120, (red, green, blue)
    frame = canvas.evaluate("el => el.toDataURL()")
    page.wait_for_function(
        """previous => document.querySelector('.cw-recap-motion canvas').toDataURL() !== previous""",
        arg=frame,
    )
    assert canvas.evaluate("el => Math.abs(el.clientWidth - el.closest('section').clientWidth) < 2")

    progress = page.get_by_role("navigation", name="Stories").get_by_role("button")
    original_canvas = canvas.element_handle()
    progress.last.click()
    expect(page.get_by_role("heading", name="Group recap.")).to_be_visible()
    page.wait_for_function(f"() => {{ const [r, g] = ({scene_pixel})(); return g > r; }}")
    assert canvas.evaluate("(el, original) => el === original", original_canvas)
    frame = canvas.evaluate("el => el.toDataURL()")
    page.wait_for_function(
        """previous => document.querySelector('.cw-recap-motion canvas').toDataURL() !== previous""",
        arg=frame,
    )
    expect(page.locator(".cw-story-wipe")).to_be_hidden()
    progress.nth(3).click()
    result = f'{group["sharedCount"]:,}'
    reel = page.locator("h1 .cw-reel")
    expect(page.get_by_role("heading", name=result, exact=True)).to_be_visible()
    page.wait_for_function(f"() => {{ const [r, g, b] = ({scene_pixel})(); return r > g && b > g; }}")
    wheels = reel.evaluate("""el => Array.from(el.querySelectorAll('.cw-reel-strip'), strip => {
      const animation = strip.getAnimations()[0];
      const frames = animation?.effect.getKeyframes();
      return {
        start: strip.firstElementChild.textContent,
        end: strip.lastElementChild.textContent,
        moves: frames?.[0].transform !== frames?.[1].transform,
        duration: animation?.effect.getTiming().duration
      };
    })""")
    assert all(wheel["start"] == "0" and wheel["duration"] < 650 for wheel in wheels), wheels
    assert any(wheel["moves"] for wheel in wheels) or group["sharedCount"] == 0
    assert "".join(wheel["end"] for wheel in wheels) == result.replace(",", "")

    for width, height in [(320, 640), (812, 375)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator(".liner-layout").evaluate("el => el.scrollWidth <= el.clientWidth")

    expect(page.locator(".cw-story-wipe")).to_be_hidden()
    page.keyboard.press("ArrowLeft")
    expect(page.locator(".liner-lead-shares")).to_be_visible()
    page.emulate_media(reduced_motion="reduce")
    expect(canvas).to_have_count(0)
    progress.nth(3).click()
    expect(reel.locator(".cw-reel-value")).to_have_text(result)
    expect(reel.locator(".cw-reel-display")).to_be_hidden()
    assert "recap-spectrum-coral.webp" in background.evaluate("el => getComputedStyle(el).backgroundImage")

    progress.last.click()
    expect(page.get_by_role("heading", name="Group recap.")).to_be_visible()
    assert "recap-spectrum-mint.webp" in background.evaluate("el => getComputedStyle(el).backgroundImage")
    assert page.request.get(f"{url}/rive/recap-spectrum-mint.webp").ok

    page.keyboard.press("Escape")
    page.get_by_role("button", name="Get your wrapped").click()
    page.get_by_role("combobox").fill("kiyarash")
    page.get_by_role("option").first.get_by_role("button").click()
    expect(page.locator(".liner-lead-welcome")).to_be_visible()
    progress.nth(3).click()
    expect(reel.locator(".cw-reel-value")).to_have_text(re.compile(r"^\d[\d,]*$"))
    expect(reel.locator(".cw-reel-display")).to_be_hidden()
    assert not errors, errors
    browser.close()
    print("Passed group and personal story entry, masked reveals, Rive playback, digit rolls, and reduced motion.")
