"""Run with Playwright against Next dev. No catalog or audio network required."""
import sys
from pathlib import Path
import json

from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
engine = sys.argv[2] if len(sys.argv) > 2 else "webkit"
archive = json.loads((Path(__file__).resolve().parents[1] / "data/runtime/wrapped-all-time.json").read_text())
data = next(item for item in archive["people"] if len(item["artists"]) >= 5 and item["genres"])
data["artists"] = [dict(artist, name=f"Fixture {i}", imageUrl=None) for i, artist in enumerate(data["artists"][:5])]
# Include narrow wedges that would disappear in an equal-size fixture.
data["genres"] = [dict(genre, topSongs=[]) for genre in archive["group"]["genres"]]
data.update(classifiedShares=sum(g["count"] for g in data["genres"]), genreCoverage=1)
assert data["genres"][-1]["count"] * 30 < data["classifiedShares"]
project = "https://github.com/BobRashSuperSecretOrganization/telegram-wrapped"

with sync_playwright() as pw:
    browser = getattr(pw, engine).launch()
    page = browser.new_page(viewport={"width": 390, "height": 680}, is_mobile=True,
                            has_touch=True, reduced_motion="reduce")
    page.add_init_script("""Object.defineProperties(navigator, {
      canShare: {value: ({files}) => files[0].type === 'image/png'},
      share: {value: async ({files}) => { window.sharedFile = files[0].name; }}
    })""")
    page.route("**/api/wrapped/preview?*", lambda r: r.fulfill(status=404))
    page.route("**/api/wrapped/cover?*", lambda r: r.fulfill(status=404))
    page.route("**/api/wrapped?search=1&*", lambda r: r.fulfill(
        json={"status": "choose", "total": 1, "candidates": [data["person"]]}))
    page.route("**/api/wrapped?id=*", lambda r: r.fulfill(json={"status": "ok", "wrapped": data}))
    group = []
    page.route("**/api/wrapped?group=1", lambda r: group.append(r))
    pending = []
    requests = []
    green = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="lime"/></svg>'

    offline = False

    def artist(route):
        requests.append(route.request.url)
        if "Fixture%204" in route.request.url:
            pending.append(route)
        elif offline:
            route.abort()
        else:
            route.fulfill(content_type="image/svg+xml", body=green, headers={"Cache-Control": "no-store"})

    page.route("**/api/wrapped/artist-image?*", artist)
    with page.expect_request("**/api/wrapped?group=1"):
        page.goto(base + "/wrapped", wait_until="domcontentloaded")
    expect(page.locator(".cw-home-header .cw-project-link")).to_have_attribute("href", project)
    github = page.get_by_role("link", name="View Telegram Wrapped on GitHub")
    expect(github).to_have_text("")
    expect(github.locator("svg")).to_have_count(1)
    expect(page.locator(".cw-home-actions small")).to_have_count(0)
    page.locator(".cw-primary-button").tap()
    field = page.locator("#telegram-name")
    field.tap()
    page.evaluate("""() => {
      Object.defineProperties(visualViewport, {
        height: {value: 310, configurable: true}, offsetTop: {value: 140, configurable: true}
      });
      visualViewport.dispatchEvent(new Event('resize'));
      visualViewport.dispatchEvent(new Event('scroll'));
    }""")
    expect(page.locator("#cw-search-status")).to_be_empty()
    field.fill("ab")
    expect(page.locator("#cw-search-status")).to_have_text("Enter at least 3 characters to search.")
    for selector in ("#telegram-name", "#cw-search-status"):
        box = page.locator(selector).bounding_box()
        assert 140 <= box["y"] and box["y"] + box["height"] <= 450, box
    field.fill("abc")
    member = page.locator("#cw-members button").first
    expect(member).to_be_visible()
    assert member.bounding_box()["y"] < 450
    page.evaluate("""() => {
      delete visualViewport.height; delete visualViewport.offsetTop;
      visualViewport.dispatchEvent(new Event('resize'));
    }""")
    member.tap()
    steps = page.locator(".cw-story-progress button")
    expect(steps.first).to_be_visible(timeout=15000)
    assert requests, "Artists should start loading during the opening"
    assert group and group[0].request.failure, "Personal search should cancel speculative group requests"

    def jump_to(chapter):
        for step in steps.all():
            step.click()
            expect(step).to_have_attribute("aria-current", "step")
            if page.locator(f".story-{chapter}:not(.story-lead)").count():
                return
        raise AssertionError(chapter)

    jump_to("artists")
    expect(page.locator(".cw-story-content .rank-art img[data-loaded]")).to_have_count(4)
    offline = True  # Previously visible photos can no longer be fetched.
    page.locator(".cw-story-share").click()
    imprint = page.locator(".cw-share-artwork .cw-project-imprint")
    expect(imprint).to_have_text(project.removeprefix("https://"))
    assert imprint.evaluate("""el => {
      const text = document.createRange();
      text.selectNodeContents(el.lastChild);
      return text.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
    }"""), "The full GitHub address must fit on one line in the exported story"
    expect(page.locator(".cw-project-imprint svg")).to_have_attribute("data-testid", "GitHubIcon")
    brand = page.locator(".cw-share-artwork-brand")
    logo = brand.locator("img").bounding_box()
    artwork_box = page.locator(".cw-share-artwork").bounding_box()
    logo_box = {"x": logo["x"] - artwork_box["x"], "y": logo["y"] - artwork_box["y"],
                "width": logo["width"], "height": logo["height"]}
    wordmark = brand.locator("span").bounding_box()
    assert logo["x"] + logo["width"] <= wordmark["x"]
    assert logo["height"] <= brand.bounding_box()["height"]
    page.wait_for_timeout(1500)
    preview = page.locator(".cw-share-preview img")
    expect(preview).to_have_count(0)
    assert pending
    for request in pending:
        request.fulfill(content_type="image/svg+xml", body=green)
    expect(preview).to_be_visible(timeout=15000)
    # Compare the exported logo with the original asset, including its top and
    # bottom halves, to catch clipping or partial rasterization in the PNG.
    logo_coverage = preview.evaluate("""async (img, box) => {
      await img.decode();
      const original = new Image();
      original.src = '/compusic-logo-no-bg.png';
      await original.decode();
      const canvas = document.createElement('canvas');
      canvas.width = box.width * 2; canvas.height = box.height * 2;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(original, 0, 0, canvas.width, canvas.height);
      const expected = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, box.x * 2, box.y * 2, canvas.width, canvas.height,
        0, 0, canvas.width, canvas.height);
      const actual = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const count = [0, 0], matches = [0, 0];
      for (let i = 0; i < expected.length; i += 4) {
        if (expected[i+3] < 245) continue;
        const half = i / 4 < canvas.width * canvas.height / 2 ? 0 : 1;
        count[half]++;
        if ([0, 1, 2].every(c => Math.abs(expected[i+c] - actual[i+c]) < 40)) matches[half]++;
      }
      return matches.map((n, i) => n / count[i]);
    }""", logo_box)
    assert min(logo_coverage) > .85, logo_coverage
    # Verify actual PNG pixels. Each of the five artist images forms one green island.
    areas = preview.evaluate("""async img => {
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 270; c.height = 480;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const pixels = ctx.getImageData(0,0,c.width,c.height).data;
      const green = new Set();
      for (let i=0; i<pixels.length; i+=4) {
        if (pixels[i]<45 && pixels[i+1]>210 && pixels[i+2]<45) green.add(i/4);
      }
      const areas = [];
      while (green.size) {
        let n=0;
        const stack=[green.values().next().value];
        while (stack.length) {
          const i=stack.pop();
          if (!green.delete(i)) continue;
          n++; stack.push(i-1,i+1,i-c.width,i+c.width);
        }
        if (n>300) areas.push(n);
      }
      return areas;
    }""")
    assert len(areas) == 5, areas
    image_url = preview.get_attribute("src")
    download = page.get_by_role("link", name="Download PNG")
    expect(download).to_have_count(0)
    share = page.get_by_role("button", name="Share image")
    share.tap()
    page.wait_for_function("window.sharedFile === 'compusic-artists.png'")
    expect(preview).to_have_count(0)
    page.locator(".cw-story-share").click()
    expect(preview).to_have_attribute("src", image_url)
    expect(page.locator(".cw-share-export-stage")).to_have_count(0)
    page.locator(".cw-share-close").click()
    # Do not export a fresh PNG in the background on every turn of the wheel.
    page.evaluate("""() => {
      window.genreExports = [];
      const create = URL.createObjectURL;
      URL.createObjectURL = function(file) {
        const url = create.call(this, file);
        if (file instanceof File && file.name === "compusic-genres.png") window.genreExports.push(url);
        return url;
      };
    }""")
    jump_to("genres")
    expect(page.locator(".mix-sticker > *")).to_have_count(len(data["genres"]))
    page.locator(".mix-record").press("End")
    expect(page.locator(".mix-label .mix-active-icon")).to_be_visible()
    page.wait_for_timeout(3000)
    assert page.evaluate("window.genreExports.length") == 0
    page.locator(".cw-story-share").click()
    expect(preview).to_be_visible(timeout=15000)
    assert preview.get_attribute("src") == page.evaluate("window.genreExports[0]")
    expect(download).to_have_count(0)
    expect(share).to_be_enabled()
    expect(page.locator(".cw-share-export-stage")).to_have_count(0)
    page.locator(".cw-share-close").click()
    steps.last.click()
    expect(page.locator(".cw-credits-wrap .cw-project-link")).to_have_attribute("href", project)
    browser.close()
    print("Passed mobile viewport, preload cancellation, five exported photos, native sharing and on-demand wheel exports, genre icons and GitHub links")
