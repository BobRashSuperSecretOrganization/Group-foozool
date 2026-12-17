"""Check coordinated startup: .venv/bin/python web/tests/wrapped-opening.py [URL]."""
import os
import re
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000').rstrip('/')
os.environ['PW_TEST_SCREENSHOT_NO_FONTS_READY'] = '1'
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    for delayed in ['font', 'story font', 'artwork']:
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        held, errors = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))
        paths = {
            'font': '**/*.woff2',
            'story font': '**/fonts/dm-mono/medium.ttf',
            'artwork': '**/rive/wrapped-covers.riv',
        }
        page.route(paths[delayed], lambda route: held.append(route))
        page.goto(base, wait_until='domcontentloaded', timeout=60000)
        if delayed == 'font':
            expect(page.locator('.cw-home-animation')).to_have_attribute('data-motion', 'ready', timeout=60000)
        else:
            page.wait_for_function("[...document.fonts].some(f => f.family.includes('allo') && f.status === 'loaded')")
        expect(page.locator('.cw-app')).to_have_attribute('data-ready', 'false')
        expect(page.locator('.cw-opening')).to_be_visible()
        expect(page.locator('.cw-entry')).to_have_attribute('inert', '')
        expect(page.get_by_role('button', name='Get your wrapped', include_hidden=True)).not_to_be_visible()
        assert held, f'The {delayed} request must be held to exercise loading.'
        page.screenshot(path=f'/tmp/wrapped-waiting-{delayed}.png')
        for route in held:
            route.continue_()
        expect(page.locator('.cw-app')).to_have_attribute('data-ready', 'true')
        expect(page.locator('.cw-home-animation')).to_have_attribute('data-motion', 'playing')
        expect(page.locator('.cw-opening')).not_to_be_visible()
        expect(page.get_by_role('button', name='Get your wrapped')).to_be_visible()
        assert page.evaluate("[...document.fonts].some(f => f.family.includes('allo') && f.status === 'loaded')")
        assert page.evaluate("[...document.fonts].some(f => f.family.includes('anton') && f.status === 'loaded')")
        assert page.evaluate("[...document.fonts].some(f => f.family.includes('DM Mono') && f.weight === '500' && f.status === 'loaded')")
        assert not errors, errors
        page.close()

    for reduced in [False, True]:
        page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce' if reduced else 'no-preference')
        page.route('**/rive/wrapped-covers.riv', lambda route: route.abort())
        page.goto(base, wait_until='domcontentloaded', timeout=60000)
        expect(page.locator('.cw-app')).to_have_attribute('data-ready', 'true', timeout=15000)
        expect(page.locator('.cw-home-poster')).to_be_visible()
        assert page.locator('.cw-home-poster').evaluate('el => el.complete && el.naturalWidth > 0')
        if reduced:
            expect(page.locator('.cw-home-art canvas')).to_have_count(0)
        page.get_by_role('button', name='Get your wrapped').click()
        expect(page.get_by_role('combobox')).to_be_focused()
        page.close()

    # A connection that never completes cannot leave the visitor behind the opening.
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    held = []
    page.route('**/*.woff2', lambda route: held.append(route))
    page.goto(base, wait_until='domcontentloaded', timeout=60000)
    expect(page.locator('.cw-app')).to_have_attribute('data-ready', 'true', timeout=15000)
    expect(page.locator('.cw-app')).to_have_class(re.compile(r'.*cw-font-fallback.*'))
    for route in held:
        route.continue_()
    page.wait_for_function("[...document.fonts].some(f => f.family.includes('allo') && f.status === 'loaded')")
    expect(page.locator('.cw-app')).not_to_have_class(re.compile(r'.*cw-font-fallback.*'))
    expect(page.get_by_role('button', name='Get your wrapped')).to_be_visible()
    page.close()
    browser.close()
    print('Passed: delayed font/artwork gate, paused entrance, coordinated reveal, failed-artwork/reduced-motion fallback, and late font recovery')
