"""Simulate a deployment during a personal Wrapped. Run against Next dev (webpack)."""
import re
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
engine = sys.argv[2] if len(sys.argv) > 2 else "webkit"

with sync_playwright() as pw:
    browser = getattr(pw, engine).launch()
    page = browser.new_page(viewport={"width": 412, "height": 915}, has_touch=True,
                            is_mobile=True, reduced_motion="reduce")
    page.route("**/api/wrapped/preview?*", lambda r: r.fulfill(status=404))
    page.route("**/api/wrapped/cover?*", lambda r: r.fulfill(status=404))
    page.route("**/api/wrapped/artist-image?*", lambda r: r.fulfill(status=404))
    visits = []

    def document(route):
        visits.append(route.request.url)
        route.continue_()

    def retired_module(route):
        if len(visits) == 1:
            route.fulfill(status=404)
        else:
            route.continue_()

    page.route(base + "/", document)
    page.route(re.compile(r"/_next/static/chunks/[^/?]*figure_stage_js\.js"), retired_module)

    def open_recap():
        page.goto(base + "/", wait_until="domcontentloaded")
        page.locator(".cw-primary-button").first.click()
        page.locator("#telegram-name").fill("Kiyarash NF")
        page.locator("#cw-members button").first.click()
        page.locator(".cw-story-progress button").nth(-2).click()

    open_recap()
    stage = page.locator(".cg-stage")
    expect(stage).to_be_enabled(timeout=25000)
    assert len(visits) == 2, visits
    assert page.evaluate("sessionStorage.getItem('compusic:resume-box')") is None
    for action in ("Tap to turn", "Tap to lift the lid", "Tap to open", "Tap to pop out"):
        expect(stage).to_have_accessible_name(action)
        page.keyboard.press("ArrowRight")
    expect(stage).to_have_accessible_name("Rotate figure")
    expect(page.locator(".cg-heading")).to_have_text("Kiyarash NF")
    page.keyboard.press("ArrowRight")
    expect(page.locator(".cg-ticket")).to_be_visible()

    # No WebGL is a graphics limitation, not a reason to reload.
    page.add_init_script("""(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            return type === 'webgl2' ? null : get.call(this, type, ...args);
        };
    })();""")
    open_recap()
    box = page.locator(".cg-sealed")
    expect(box.locator(".cg-carton-record")).to_be_visible()
    for action in ("Tap to turn", "Tap to lift the lid", "Tap to open", "Tap to pop out"):
        expect(box).to_have_accessible_name(action)
        box.tap()
    expect(page.locator(".cg-details .cg-action")).to_be_visible()
    assert len(visits) == 3, visits
    browser.close()
    print("Passed retired script recovery, 3D unboxing, card creation and no-WebGL reveal")
