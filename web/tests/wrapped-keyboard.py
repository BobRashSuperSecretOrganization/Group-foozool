"""Run against next dev: .venv/bin/python web/tests/wrapped-keyboard.py [URL]."""
import sys
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page(is_mobile=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for width, height in [(375, 812), (812, 375), (1280, 900)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.goto(url)
        page.wait_for_load_state('networkidle')
        expect(page.get_by_role('combobox')).to_have_count(0)
        expect(page.get_by_role('button', name='Compusic’s Wrapped')).to_be_visible()
        page.evaluate('''() => {
          window.flights = [];
          document.startViewTransition = undefined;
          const animate = Element.prototype.animate;
          Element.prototype.animate = function(...args) {
            const a = animate.apply(this, args); if (args[0].some(frame => 'transform' in frame)) { a.pause(); window.flights.push(a); } return a;
          };
        }''')
        page.get_by_role('button', name='Get your wrapped').click()
        page.wait_for_function('window.flights.length === 2')
        expect(page.get_by_role('combobox')).not_to_be_visible()
        expect(page.locator('.cw-app > .cw-brand-title')).to_have_text('compusic')
        page.evaluate('window.flights.forEach(a => a.currentTime = 450)')
        assert page.locator('.cw-app > .cw-logo').bounding_box()['width'] > page.locator('.cw-story-toolbar .cw-logo').bounding_box()['width']
        page.evaluate('window.flights.forEach(a => a.finish())')
        field = page.get_by_role('combobox')
        expect(field).to_be_focused()
        assert page.locator('.cw-input').evaluate('el => getComputedStyle(el).outlineStyle') == 'none'
        assert field.evaluate('el => getComputedStyle(el).outlineStyle') == 'none'
        def input_layout():
            return page.locator('.cw-input').evaluate('el => { const r = el.getBoundingClientRect(); return [r.width, r.height, r.top + scrollY]; }')
        before = input_layout()
        field.fill('a')
        expect(page.get_by_role('option').first).to_be_visible()
        page.evaluate("Object.defineProperty(visualViewport, 'height', {configurable:true, value:360}); visualViewport.dispatchEvent(new Event('resize'))")
        assert input_layout() == before
        if width == 375:
            first = page.get_by_role('option').first.bounding_box()
            assert first['y'] + first['height'] <= 360
        page.get_by_role('option').last.scroll_into_view_if_needed()
        expect(page.get_by_role('option').last).to_be_in_viewport()
        field.fill('kiyarash')
        expect(page.get_by_role('option')).to_have_count(1)
        page.get_by_role('option').get_by_role('button').click()
        expect(page.get_by_role('button', name='Close stories')).to_be_visible()
        assert page.evaluate('window.flights.length') == 2  # No second branding animation.
        page.get_by_role('button', name='Close stories').click()
        expect(field).to_have_value('kiyarash')
        page.get_by_role('button', name='Back to home').click()
        expect(page.get_by_role('button', name='Get your wrapped')).to_be_visible()

    page.goto(url)
    page.emulate_media(reduced_motion='reduce')
    page.get_by_role('button', name='Get your wrapped').click()
    expect(page.get_by_role('combobox')).to_be_visible()
    page.get_by_role('button', name='Back to home').click()
    page.get_by_role('button', name='Compusic’s Wrapped').click()
    expect(page.get_by_role('button', name='Close stories')).to_be_visible()
    expect(page.locator('.cw-story-content')).to_contain_text('Our year,')
    total = page.locator('.cw-story-progress button').count()
    for _ in range(total - 1):
        page.get_by_role('button', name='Next story').click()
    expect(page.locator('.cw-story-content')).to_contain_text('Made by')
    page.get_by_role('button', name='Close stories').click()
    expect(page.get_by_role('button', name='Get your wrapped')).to_be_visible()
    assert not errors, errors
    browser.close()
    print('Passed: home, animated search, keyboard, selection, return navigation, group stories, reduced motion')
