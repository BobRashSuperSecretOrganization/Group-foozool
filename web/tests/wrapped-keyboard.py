"""Run against next dev: .venv/bin/python web/tests/wrapped-keyboard.py [URL]."""
import sys

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    for width, height in [(1280, 900), (375, 812), (812, 375)]:
        page.set_viewport_size({"width": width, "height": height})
        page.goto(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000")
        page.wait_for_load_state("networkidle")
        field = page.get_by_role("combobox")
        # Document coordinates ignore the browser scrolling to reveal the field.
        def layout():
            return page.locator(".cw-entry").evaluate("""el => {
              const rect = el.getBoundingClientRect();
              return [rect.width, rect.height, rect.top + scrollY,
                getComputedStyle(el.querySelector('h1')).fontSize,
                getComputedStyle(el.querySelector('.cw-logo-large')).display];
            }""")

        original = layout()
        assert page.locator('.cw-entry .cw-story-toolbar').count() == 0
        assert page.locator('.cw-logo').count() == 1
        field.fill("a")
        expect(page.get_by_role("option").first).to_be_visible()
        page.evaluate("""() => {
          Object.defineProperty(visualViewport, 'height', {configurable: true, value: 360});
          visualViewport.dispatchEvent(new Event('resize'));
        }""")
        assert layout() == original, "Focus or keyboard changed the entry layout"
        expect(page.get_by_role("heading", level=1)).to_be_visible()
        assert page.get_by_role("button", name="Back to Wrapped").count() == 0
        last = page.get_by_role("option").last
        last.scroll_into_view_if_needed()
        expect(last).to_be_in_viewport()
        field.blur()
        expect(field).to_have_value("a")
        page.evaluate("delete visualViewport.height")

    for mode in ['animated', 'reduced', 'unsupported']:
        page.set_viewport_size({"width": 375, "height": 812})
        page.emulate_media(reduced_motion='reduce' if mode == 'reduced' else 'no-preference')
        page.goto(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000")
        page.wait_for_load_state('networkidle')
        page.evaluate("""mode => {
          window.brandAnimations = [];
          if (mode === 'unsupported') document.startViewTransition = undefined;
          const animate = Element.prototype.animate;
          Element.prototype.animate = function(...args) {
            const animation = animate.apply(this, args);
            window.brandAnimations.push(animation);
            return animation;
          };
        }""", mode)
        page.get_by_role('combobox').fill('kiyarash')
        expect(page.get_by_role('option')).to_have_count(1)
        source = page.locator('.cw-logo-large').bounding_box()
        page.get_by_role('option').get_by_role('button').click()
        if mode != 'reduced':
            page.wait_for_function('window.brandAnimations.length === 3')
            # Pause the real animation to inspect its start, midpoint, and landing.
            animation = page.evaluate("""() => {
              const animations = window.brandAnimations;
              animations.forEach(a => { a.pause(); a.currentTime = 0; });
              return animations.map(a => ({duration: a.effect.getTiming().duration,
                easing: a.effect.getTiming().easing}));
            }""")
            assert all(a['duration'] == 900 for a in animation)
            assert all(a['easing'] == 'cubic-bezier(0.65, 0, 0.35, 1)' for a in animation)
            expect(page.locator('.cw-story-content')).not_to_be_visible()
            expect(page.locator('.cw-story-progress')).not_to_be_visible()
            assert page.locator('.cw-story-progress span').first.evaluate('el => el.style.width') == '0%'
            page.evaluate('window.brandAnimations.forEach(a => a.currentTime = 450)')
            midway = page.locator('.cw-app > .cw-logo').bounding_box()
            destination = page.locator('.cw-story-toolbar .cw-logo').bounding_box()
            assert destination['width'] < midway['width'] < source['width']
            assert destination['y'] < midway['y'] < source['y']
            page.evaluate('window.brandAnimations.forEach(a => a.finish())')
        else:
            assert page.evaluate('window.brandAnimations.length === 0')
        expect(page.locator('.cw-story-content')).to_be_visible()
        expect(page.get_by_role('button', name='Close stories')).to_be_visible()
        expect(page.locator('.cw-app > .cw-logo')).to_have_count(0)
        expect(page.locator('.cw-brand-title')).to_have_text('Compusic')
        logo = page.locator('.cw-story-toolbar .cw-logo').bounding_box()
        assert abs(logo['width'] - 48 * 1.6) < 0.1
        page.get_by_role('button', name='Next story').click()
        assert page.locator('.cw-story-toolbar .cw-logo').bounding_box() == logo
        expect(page.locator('.cw-brand-title')).to_have_text('Compusic')
        page.get_by_role('button', name='Close stories').click()
        expect(page.get_by_role('combobox')).to_have_value('kiyarash')
        expect(page.locator('.cw-logo-large')).to_be_visible()
    assert not errors, errors
    browser.close()
    print("Passed: stable layout, keyboard, scrolling, landscape, brand animation, reduced motion, fallback")
