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
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(page.get_by_role('button', name='Compusic’s Wrapped')).to_be_visible()
        page.evaluate('''() => {
          window.flights = [];
          document.startViewTransition = undefined;
          const animate = Element.prototype.animate;
          Element.prototype.animate = function(...args) {
            const a = animate.apply(this, args); a.pause(); window.flights.push(a); return a;
          };
        }''')
        page.evaluate('window.originalCanvas = document.querySelector(".cw-home-art canvas")')
        page.get_by_role('button', name='Get your wrapped').click()
        page.wait_for_function('window.flights.length >= 4')
        flight_count = page.evaluate('window.flights.length')
        expect(page.get_by_role('combobox')).not_to_be_visible()
        assert page.evaluate('document.querySelector(".cw-home-art canvas") === window.originalCanvas'), 'Rive must stay mounted throughout the handoff'
        assert [el.replace('\n', '') for el in page.locator('.cw-app > .cw-brand-title').all_text_contents()] == ['All TimeWrapped', 'Compusic']
        page.evaluate('window.flights.forEach(a => a.currentTime = Math.min(640, a.effect.getTiming().duration))')
        assert page.locator('.cw-app > .cw-logo').bounding_box()['width'] > page.locator('.cw-story-toolbar .cw-logo').bounding_box()['width']
        assert page.locator('.cw-app > .cw-brand-title').last.evaluate('el => getComputedStyle(el).visibility') == 'visible'
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.evaluate('window.flights.forEach(a => a.finish())')
        field = page.get_by_role('combobox')
        expect(field).to_be_focused()
        expect(page.get_by_role('heading', name='Your story,')).to_be_visible()
        shortcut = page.get_by_role('button', name='Play the group recap')
        expect(shortcut).to_be_in_viewport()
        shortcut.click()
        expect(page.locator('.cw-story-content')).to_contain_text('Compusic has been here for')
        page.get_by_role('button', name='Close stories').click()
        expect(field).to_be_focused()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(page.locator('.cw-home-art')).to_have_count(0)
        expect(page.locator('.cw-app > [inert]')).to_have_count(0)
        assert page.locator('.cw-input').evaluate('el => getComputedStyle(el).outlineStyle') == 'none'
        assert field.evaluate('el => getComputedStyle(el).outlineStyle') == 'none'
        field.fill('kiy')
        expect(shortcut).to_have_count(0)
        expect(page.get_by_role('option').first).to_be_visible()
        cards = page.get_by_role('option')
        assert cards.first.get_by_role('button').bounding_box()['height'] >= 44
        page.evaluate("Object.defineProperty(visualViewport, 'height', {configurable:true, value:360}); visualViewport.dispatchEvent(new Event('resize'))")
        page.wait_for_function("document.querySelector('.cw-app').style.getPropertyValue('--cw-viewport-height') === '360px'")
        for target in [page.locator('.cw-input'), cards.first.get_by_role('button')]:
            box = target.bounding_box()
            assert box['height'] >= 44 and box['y'] >= 0 and box['y'] + box['height'] <= 361
        page.get_by_role('option').last.scroll_into_view_if_needed()
        expect(page.get_by_role('option').last).to_be_in_viewport()
        field.fill('kiyarash')
        expect(page.get_by_role('option')).to_have_count(1)
        field.press('ArrowDown')
        expect(cards.first).to_have_attribute('aria-selected', 'true')
        field.press('Enter')
        expect(page.get_by_role('button', name='Close stories')).to_be_visible()
        assert page.evaluate('window.flights.length') == flight_count  # No second branding animation.
        page.get_by_role('button', name='Close stories').click()
        expect(field).to_have_value('kiyarash')
        page.get_by_role('button', name='Clear search').click()
        expect(shortcut).to_be_visible()
        page.get_by_role('link', name='Compusic home').click()
        expect(page.get_by_role('button', name='Get your wrapped')).to_be_enabled()

        # The group destination uses the same mounted canvas and cinematic handoff.
        page.evaluate('window.originalCanvas = document.querySelector(".cw-home-art canvas")')
        page.get_by_role('button', name='Compusic’s Wrapped').click()
        page.wait_for_function(f'window.flights.length > {flight_count}')
        expect(page.locator('.cw-home-animation')).to_have_attribute('data-motion', 'gathering')
        assert page.evaluate('document.querySelector(".cw-home-art canvas") === window.originalCanvas')
        page.evaluate(f'window.flights.slice({flight_count}).forEach(a => a.currentTime = Math.min(640, a.effect.getTiming().duration))')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(page.locator('.cw-story-content')).not_to_be_visible()
        page.evaluate(f'window.flights.slice({flight_count}).forEach(a => a.finish())')
        expect(page.get_by_role('button', name='Pause stories')).to_be_focused()
        expect(page.locator('.cw-story-content')).to_contain_text('Compusic has been here for')
        expect(page.locator('.cw-home-art')).to_have_count(0)
        expect(page.locator('.cw-app > [inert]')).to_have_count(0)
        page.get_by_role('button', name='Close stories').click()
        expect(page.get_by_role('button', name='Compusic’s Wrapped')).to_be_enabled()

    page.goto(url)
    page.emulate_media(reduced_motion='reduce')
    page.get_by_role('button', name='Get your wrapped').click()
    expect(page.get_by_role('combobox')).to_be_visible()
    page.get_by_role('link', name='Compusic home').click()
    page.get_by_role('button', name='Compusic’s Wrapped').click()
    expect(page.get_by_role('button', name='Close stories')).to_be_visible()
    expect(page.locator('.cw-story-content')).to_contain_text('Compusic has been here for')
    total = page.locator('.cw-story-progress button').count()
    for _ in range(total - 1):
        page.get_by_role('button', name='Next story').click()
    expect(page.locator('.cw-story-content')).to_contain_text('Made by')
    page.get_by_role('button', name='Close stories').click()
    expect(page.get_by_role('button', name='Get your wrapped')).to_be_visible()
    assert not errors, errors
    browser.close()
    print('Passed: home, animated search, keyboard, selection, return navigation, group stories, reduced motion')
