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
    # Catalog preloading continues after the controls are ready.
    page.goto(f"{url}/wrapped", wait_until="domcontentloaded")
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
    # The moving arc crosses the midpoint. Sample the quiet paper above it.
    grain_patch = """el => [...el.getContext('2d').getImageData(el.width / 2 - 10, el.height * .4 - 10, 20, 20).data]"""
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
    transition = progress.nth(-2).evaluate("""button => new Promise(resolve => {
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
    progress.nth(1).click()
    expect(page.get_by_role("heading", name=f'Compusic has been here for {group["membership"]["days"]:,} days on record.')).to_be_visible()
    expect(page.locator(".liner-membership .calendar-orbit")).to_be_visible(timeout=12000)
    expect(page.locator(".liner-membership .liner-body p")).to_be_visible()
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
    assert all(wheel["start"] == "0" and 0 < wheel["duration"] <= 1300 for wheel in wheels), wheels
    assert all(wheel["easing"].startswith("cubic-bezier") for wheel in wheels), wheels
    assert any(wheel["moves"] for wheel in wheels) or group["sharedCount"] == 0
    assert "".join(wheel["end"] for wheel in wheels) == result.replace(",", "")
    expect(reel.locator(".cw-reel-display")).to_have_css("mask-image", re.compile(r"linear-gradient"))
    expect(reel.locator(".cw-reel-strip").first).to_have_css("filter", "none")
    edge = reel.locator(".cw-reel-display").evaluate("""el => {
      const style = getComputedStyle(el, '::after');
      return { blur: style.backdropFilter, mask: style.maskImage };
    }""")
    assert edge["blur"].startswith("blur(") and "16%" in edge["mask"] and "84%" in edge["mask"], edge
    page.wait_for_function("""() => {
      const reel = document.querySelector('.liner-shares h1 .cw-reel-display');
      return reel && getComputedStyle(reel, '::after').opacity === '0';
    }""")

    expect(page.locator(".cw-scatter")).to_have_count(0)

    # The next chart is already visible behind the top card during the swipe.
    progress.nth(13).click()
    expect(page.locator('.liner-month[data-paused="false"]')).to_be_visible(timeout=12000)
    cards = page.locator(".cw-year-stack .card-swap-slot")
    expect(cards.first).to_have_attribute("aria-hidden", "false")
    expect(cards.nth(1)).to_be_visible()
    expect(cards.nth(1)).to_have_attribute("aria-hidden", "true")
    cards.first.hover()
    stack = cards.first.bounding_box()
    x, y = stack["x"] + stack["width"] / 2, stack["y"] + stack["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - stack["width"] * .4, y, steps=6)
    page.wait_for_function("""x => document.querySelector('.card-swap-slot')
        .getBoundingClientRect().left < x - 30""", arg=stack["x"])
    page.mouse.up()
    expect(cards.nth(1)).to_have_attribute("aria-hidden", "false")
    expect(cards.first).to_have_attribute("aria-hidden", "true")
    expect(cards.nth(1).locator(".cw-personal-month-bar")).to_have_count(12)

    page.evaluate("""() => {
      window.revealOrder = [];
      document.addEventListener('animationend', e => {
        if (e.target.matches('.cw-first-cover')) window.revealOrder.push('cover');
        if (e.animationName === 'liner-roll') {
          const card = e.target.closest('.cw-ranked-podium');
          if (card && !window.revealOrder.includes(card.value)) window.revealOrder.push(card.value);
        }
      }, true);
      document.addEventListener('animationstart', e => {
        if (e.target.matches('.cw-ranked-art')) window.revealOrder.push('rank ' + e.target.closest('li').value);
      }, true);
    }""")
    progress.nth(5).click()
    expect(page.get_by_role("heading", name="Our first song.")).to_be_visible(timeout=12000)
    expect(page.locator(".liner-first-share")).to_contain_text(group["firstShare"]["title"])
    expect(page.locator(".cw-first-share-sender")).to_be_visible(timeout=5000)
    expect(page.locator(".cw-first-share-sender strong")).to_have_text(group["firstShare"]["sender"]["name"])
    expect(content).to_have_attribute("data-paused", "false")
    assert canvas.evaluate("(el, original) => el === original", original_canvas)
    if group["firstShare"].get("deezerId"):
        assert page.evaluate("window.revealOrder") == ["cover"]

    page.set_viewport_size({"width": 412, "height": 915})
    for slide, key in [(7, "artists"), (9, "tracks")]:
        page.evaluate("window.revealOrder = []")
        progress.nth(slide).click()
        profiles = page.locator(".cw-ranked-podium")
        expect(profiles.nth(4)).to_be_visible(timeout=12000)
        page.wait_for_function("window.revealOrder.includes(5)", timeout=5000)
        order = page.evaluate("window.revealOrder")
        assert order == [v for i in range(1, 6) for v in (f"rank {i}", i)], order
        for profile, item in zip(profiles.all(), group[key]):
            assert profile.get_attribute("data-genre") == item.get("genre")
            expect(profile.locator(".cw-genre-print")).to_be_visible()
        fourth, fifth = (profiles.nth(i).bounding_box() for i in (3, 4))
        assert fourth["x"] < fifth["x"] and fourth["y"] == fifth["y"]
        assert fourth["y"] > profiles.first.bounding_box()["y"]
        assert content.evaluate("el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight")
    progress.nth(4).click()
    expect_sequential_reveal(page, ".liner-beat")
    progress.nth(3).click()
    expect(background).to_have_attribute("data-background", "shares")

    for width, height in [(320, 640), (812, 375)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator(".liner-layout").evaluate("el => el.scrollWidth <= el.clientWidth")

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

    for offset, story, key in [(-6, "top-reactors", "reactors"), (-5, "top-receivers", "receivers")]:
        progress.nth(offset).click()
        podium = page.locator(f".liner-{story} .cw-ranked-podium")
        expect(podium).to_have_count(3)
        for card, leader in zip(podium.all(), group["reactionLeaders"][key]):
            expect(card.locator(".cw-ranked-name")).to_have_text(leader["name"])
            expect(card.locator(".cg-face")).to_be_visible()
        assert page.locator(".liner-layout").evaluate("el => el.scrollWidth <= el.clientWidth")

    progress.nth(-4).click()
    expect(page.get_by_role("button", name="Zoom in")).to_be_visible()
    page.get_by_role("button", name="Zoom in").click()
    expect(page.locator(".cg-crowd")).to_have_attribute("data-zoom", "true")
    progress.nth(-2).click()
    expect(page.get_by_role("heading", name=group["person"]["name"], exact=True)).to_be_visible()
    assert "/rive/recap-stories/recap.webp" in poster.evaluate("el => getComputedStyle(el).backgroundImage")
    assert page.request.get(f"{url}/rive/recap-stories/recap.webp").ok

    progress.last.click()
    expect(page.get_by_role("heading", name="Brought to you by")).to_be_visible()
    expect(page.get_by_role("link", name="Kiyarash N. Farahani on Telegram")).to_have_attribute("href", "https://t.me/KiyarashNF")
    expect(page.get_by_role("link", name="Barbod Coliaie on GitHub")).to_have_attribute("href", "https://github.com/barbodak")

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
    progress.nth(-2).click()
    stage = page.locator(".cg-stage")
    expect(stage).to_be_enabled(timeout=12000)
    expect(page.locator(".cg-heading")).to_have_text("Your CompGuy")
    # All forward controls follow the current action until the card is made.
    page.mouse.click(313, 320)
    expect(stage).to_have_accessible_name("Tap to lift the lid")
    page.keyboard.press("ArrowRight")
    expect(stage).to_have_accessible_name("Tap to open")
    progress.last.click()
    expect(stage).to_have_accessible_name("Tap to pop out")
    stage.click()
    expect(stage).to_have_accessible_name("Rotate figure")
    expect(page.locator(".cg-details > :not(.cg-drag, .cg-action)")).to_have_count(0)
    expect(page.locator(".cg-card select")).to_have_count(0)
    stage.focus()
    page.keyboard.press("Enter")
    before = stage.locator("canvas").evaluate("canvas => canvas.toDataURL()")
    page.mouse.click(313, 320)
    assert page.locator(".cg-ticket img").get_attribute("src") == before
    expect(page.locator(".cg-ticket .cg-stats")).to_contain_text("Tracks")
    expect(page.locator(".cg-ticket .cg-stats")).to_contain_text("Reactions")
    ticket = page.locator(".cg-ticket")
    for style in ["Afterglow", "Orbit", "Groove", "Velvet", "Afterglow"]:
        expect(ticket).to_have_attribute("data-scene", style)
        assert ticket.locator("img").get_attribute("src") == before
        assert ticket.locator(".cg-credit span, .cg-serial span, .cg-serial b").evaluate_all(
            """labels => labels.every(el => el.scrollWidth <= el.clientWidth + 1 &&
               el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1)"""
        )
        page.get_by_role("button", name="Change card style").click()
    # The export stage unmounts once the PNG is ready. Changing style must
    # invalidate the previous preview even when the pose stays the same.
    preview = page.get_by_alt_text("Preview of the story image")
    previous = None
    for style in ["Orbit", "Groove"]:
        expect(ticket).to_have_attribute("data-scene", style)
        page.get_by_role("button", name="Share card").click()
        expect(preview).to_be_visible(timeout=12000)
        assert preview.evaluate("async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight] }") == [1080, 1920]
        assert preview.get_attribute("src") != previous
        previous = preview.get_attribute("src")
        page.get_by_role("button", name="Close share sheet").click()
        if style == "Orbit":
            page.get_by_role("button", name="Change card style").click()
    page.get_by_role("button", name="Change pose").click()
    expect(stage).to_have_accessible_name("Rotate figure")
    expect(page.locator(".cg-card select")).to_have_count(0)
    expect(stage).to_be_enabled()
    page.keyboard.press("ArrowRight")
    expect(ticket).to_have_attribute("data-scene", "Groove")
    page.keyboard.press("ArrowRight")
    expect(page.locator(".cw-credits")).to_be_visible()
    page.keyboard.press("ArrowLeft")
    expect(ticket).to_be_visible()
    assert not errors, errors
    browser.close()
    print("Passed group and personal stories, BlurText reveals, Rive transitions, rolling numbers, and reduced motion.")
