"""Run against Next dev with .venv/bin/python web/tests/wrapped-stories.py [URL]."""
import re
import sys

from playwright.sync_api import expect, sync_playwright


def expect_sequential_reveal(page, selector):
    page.wait_for_function(
        """selector => {
          const lines = [...document.querySelectorAll(selector)].map(line =>
            [...line.querySelectorAll('span[aria-hidden="true"]')]);
          if (lines.length < 2 || lines.some(line => !line.length)) return false;
          if (lines.some(line => line.length !== 1)) throw new Error('Each line must animate as one unit.');
          const styles = lines.map(([line]) => getComputedStyle(line));
          const revealed = line => line.opacity === '1' && line.filter === 'blur(0px)';
          for (let i = 1; i < lines.length; i++) {
            if (Number(styles[i].opacity) > 0 && !revealed(styles[i - 1])) {
              throw new Error('A story line started before the previous line finished.');
            }
          }
          return styles.every(revealed);
        }""",
        arg=selector,
        timeout=12000,
    )


url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1440, "height": 900}, locale="en-US")
    page.route("**/api/wrapped/preview?id=*", lambda route: route.fulfill(status=404))
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(f"{url}/wrapped", wait_until="networkidle")
    page.add_style_tag(content="nextjs-portal { display: none !important }")
    group = page.request.get(f"{url}/api/wrapped?group=1").json()["wrapped"]

    page.get_by_role("button", name="Compusic’s Wrapped").click()
    background = page.locator(".liner-background")
    motion = background.locator(".cw-recap-motion")
    content = page.locator(".liner-layout")
    pieces = ".liner-beat span[aria-hidden='true']"
    expect(motion).to_have_attribute("data-motion", "playing", timeout=25000)
    expect(content).to_be_hidden()
    page.wait_for_function(
        """selector => {
          const lines = document.querySelectorAll(selector);
          if (lines.length !== 2) return false;
          const first = getComputedStyle(lines[0]);
          const last = getComputedStyle(lines[lines.length - 1]);
          return Number(first.opacity) > 0 && parseFloat(first.filter.slice(5)) > 0 && last.opacity === '0';
        }""",
        arg=pieces,
    )

    canvas = motion.locator("canvas")
    expect(background).to_have_attribute("data-background", "lead-welcome")
    # Measure the decoration against the quiet center of the underlying paper.
    page.evaluate("""() => {
      const sample = document.createElement('canvas');
      sample.width = 32;
      sample.height = 24;
      const context = sample.getContext('2d', { willReadFrequently: true });
      window.storyFrame = () => {
        const canvas = document.querySelector('.cw-recap-motion canvas');
        context.clearRect(0, 0, 32, 24);
        context.drawImage(canvas, 0, 0, 32, 24);
        const pixels = context.getImageData(0, 0, 32, 24).data;
        const center = 4 * (12 * 32 + 16);
        const paper = Array.from(pixels.slice(center, center + 3));
        if (pixels[3] !== 255) return { paper, exposure: 0 };
        let exposure = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          exposure += Math.abs(pixels[i] - paper[0]) + Math.abs(pixels[i + 1] - paper[1]) + Math.abs(pixels[i + 2] - paper[2]);
        }
        return { paper, exposure: exposure / (32 * 24) };
      };
    }""")
    page.wait_for_function("() => window.storyFrame().exposure > 25")
    page.wait_for_timeout(700)
    thumb = "el => { const s = document.createElement('canvas'); s.width = 64; s.height = 48; s.getContext('2d').drawImage(el, 0, 0, 64, 48); return s.toDataURL(); }"
    grain_patch = """el => [...el.getContext('2d').getImageData(el.width / 2, el.height / 2, 20, 20).data]"""
    paper_pixels = canvas.evaluate(grain_patch)
    frame = canvas.evaluate(thumb)
    page.wait_for_function(
        f"previous => ({thumb})(document.querySelector('.cw-recap-motion canvas')) !== previous",
        arg=frame,
    )
    assert canvas.evaluate(grain_patch) == paper_pixels
    assert canvas.evaluate("el => Math.abs(el.clientWidth - el.closest('section').clientWidth) < 2")
    expect_sequential_reveal(page, ".liner-beat")
    expect(page.get_by_role("heading", name="One chat. Everyone who pressed send.")).to_be_visible()

    progress = page.get_by_role("navigation", name="Stories").get_by_role("button")
    original_canvas = canvas.element_handle()
    transition = progress.last.evaluate("""button => new Promise(resolve => {
      const frames = [];
      const background = document.querySelector('.liner-background');
      const content = document.querySelector('.liner-layout');
      const record = () => frames.push({
        story: background.dataset.background,
        waiting: content.dataset.paused === 'true',
        ...window.storyFrame(),
      });
      record();
      const start = performance.now();
      button.click();
      const sample = () => {
        record();
        if (performance.now() - start < 1600) requestAnimationFrame(sample);
        else resolve(frames);
      };
      requestAnimationFrame(sample);
    })""")
    incoming = [frame for frame in transition if frame["story"] == "recap"]
    assert incoming, transition
    quiet = min(range(len(incoming)), key=lambda index: incoming[index]["exposure"])
    assert 0 < quiet < len(incoming) - 1, incoming
    assert incoming[0]["waiting"] and incoming[quiet]["waiting"], incoming
    assert incoming[quiet]["exposure"] < min(transition[0]["exposure"], incoming[-1]["exposure"]) * .45, incoming
    assert sum(abs(a - b) for a, b in zip(transition[0]["paper"], incoming[-1]["paper"])) > 8, incoming
    expect(content).to_have_attribute("data-paused", "false")
    expect(page.get_by_role("heading", name=group["person"]["name"], exact=True)).to_be_visible()
    expect(page.locator(".liner-heading")).to_have_count(0)
    assert canvas.evaluate("(el, original) => el === original", original_canvas)
    assert canvas.evaluate(thumb) != frame
    expect(page.locator(".cw-story-wipe")).to_be_hidden()
    progress.nth(1).click()
    expect(page.get_by_role("heading", name=f'Compusic has been here for {group["membership"]["days"]:,} days on record.')).to_be_visible()
    expect(page.locator(".liner-membership [data-tagline-ready=true]")).to_be_visible(timeout=12000)
    progress.nth(3).click()
    result = f'{group["sharedCount"]:,}'
    reel = page.locator("h1 .cw-reel")
    expect(page.get_by_role("heading", name=result, exact=True)).to_be_visible()
    expect(background).to_have_attribute("data-background", "shares")
    wheels = reel.evaluate("""el => Array.from(el.querySelectorAll('.cw-reel-strip'), strip => {
      const animation = strip.getAnimations()[0];
      const frames = animation?.effect.getKeyframes();
      return {
        start: strip.firstElementChild.textContent,
        end: strip.lastElementChild.textContent,
        moves: frames?.[0].transform !== frames?.[1].transform,
        duration: animation?.effect.getTiming().duration,
        easing: frames?.[0].easing
      };
    })""")
    assert all(wheel["start"] == "0" and wheel["duration"] == 3000 for wheel in wheels), wheels
    assert all(wheel["easing"].startswith("cubic-bezier") for wheel in wheels), wheels
    assert any(wheel["moves"] for wheel in wheels) or group["sharedCount"] == 0
    assert "".join(wheel["end"] for wheel in wheels) == result.replace(",", "")

    progress.nth(5).click()
    expect(page.get_by_role("heading", name="Our first song.")).to_be_visible(timeout=12000)
    expect(page.locator(".liner-first-share")).to_contain_text(group["firstShare"]["title"])
    expect(page.locator(".cw-first-share-sender strong")).to_have_text(group["firstShare"]["sender"]["name"])
    expect(content).to_have_attribute("data-paused", "false")
    assert canvas.evaluate("(el, original) => el === original", original_canvas)
    progress.nth(4).click()
    expect_sequential_reveal(page, ".liner-beat")
    progress.nth(3).click()
    expect(background).to_have_attribute("data-background", "shares")

    for width, height in [(320, 640), (812, 375)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator(".liner-layout").evaluate("el => el.scrollWidth <= el.clientWidth")

    expect(page.locator(".cw-story-wipe")).to_be_hidden()
    page.keyboard.press("ArrowLeft")
    expect(page.locator(".liner-lead-shares")).to_be_visible()
    page.set_viewport_size({"width": 320, "height": 640})
    assert page.locator(".liner-layout").evaluate("el => el.scrollWidth <= el.clientWidth")
    page.emulate_media(reduced_motion="reduce")
    expect(canvas).to_have_count(0)
    expect(page.locator(pieces)).to_have_count(0)
    expect(page.locator(".liner-beat").first).to_be_visible()
    progress.nth(3).click()
    expect(reel.locator(".cw-reel-value")).to_have_text(result)
    expect(reel.locator(".cw-reel-display")).to_be_hidden()
    poster = background.locator(".liner-poster")
    assert "/rive/recap-stories/shares.webp" in poster.evaluate("el => getComputedStyle(el).backgroundImage")

    for offset, story, key in [(-4, "top-reactors", "reactors"), (-3, "top-receivers", "receivers")]:
        progress.nth(offset).click()
        podium = page.locator(f".liner-{story} .cw-ranked-podium")
        expect(podium).to_have_count(3)
        for card, leader in zip(podium.all(), group["reactionLeaders"][key]):
            expect(card.locator(".cw-ranked-name")).to_have_text(leader["name"])
        assert page.locator(".liner-layout").evaluate("el => el.scrollWidth <= el.clientWidth")

    progress.last.click()
    expect(page.get_by_role("heading", name=group["person"]["name"], exact=True)).to_be_visible()
    assert "/rive/recap-stories/recap.webp" in poster.evaluate("el => getComputedStyle(el).backgroundImage")
    assert page.request.get(f"{url}/rive/recap-stories/recap.webp").ok

    page.keyboard.press("Escape")
    page.get_by_role("button", name="Get your wrapped").click()
    page.get_by_role("combobox").fill("kiyarash")
    page.get_by_role("option").first.get_by_role("button").click()
    expect(page.get_by_role("heading", name=re.compile(r"^Welcome, .+"))).to_be_visible(timeout=12000)
    progress.nth(2).click()
    membership = page.locator(".liner-membership")
    expect(membership.get_by_role("heading")).to_have_accessible_name(
        re.compile(r"^(You joined Compusic|Your first recorded activity was) [\d,]+ days? ago$")
    )
    expect(membership.locator(".liner-body")).to_contain_text("as of")
    progress.nth(4).click()
    expect(page.get_by_role("heading", name="Your first song.")).to_be_visible()
    progress.nth(6).click()
    expect(reel.locator(".cw-reel-value")).to_have_text(re.compile(r"^\d[\d,]*$"))
    expect(reel.locator(".cw-reel-display")).to_be_hidden()
    assert not errors, errors
    browser.close()
    print("Passed group and personal stories, BlurText reveals, Rive transitions, rolling numbers, and reduced motion.")
