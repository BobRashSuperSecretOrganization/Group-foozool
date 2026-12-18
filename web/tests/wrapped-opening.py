"""Check coordinated startup: .venv/bin/python web/tests/wrapped-opening.py [URL]."""
import os
import re
import sys
import time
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
        # Artwork now starts after the graphics capability check on hydration.
        deadline = time.monotonic() + 10
        while not held and time.monotonic() < deadline:
            page.wait_for_timeout(50)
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

    # Unsupported or constrained devices must choose the static path before
    # downloading the renderer, and must still be able to enter the picker.
    for capability in ['no-webgl', 'low-memory', 'low-cores', 'no-resize-observer', 'no-web-animations']:
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        requests, errors = [], []
        page.on('request', lambda request: requests.append(request.url))
        # Next's development overlay itself requires ResizeObserver. The production
        # app must work without that API, and unrelated application errors still fail.
        page.on('pageerror', lambda error: errors.append(str(error))
                if not (capability == 'no-resize-observer' and 'next-devtools' in (error.stack or '')) else None)
        if capability == 'no-webgl':
            page.add_init_script("""const getContext = HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                return type === 'webgl2' ? null : getContext.call(this, type, ...args);
              };""")
        elif capability == 'low-memory':
            page.add_init_script("Object.defineProperty(navigator, 'deviceMemory', {value: 2})")
        elif capability == 'low-cores':
            page.add_init_script("Object.defineProperty(navigator, 'hardwareConcurrency', {value: 2})")
        elif capability == 'no-resize-observer':
            page.add_init_script("Object.defineProperty(window, 'ResizeObserver', {value: undefined})")
        else:
            page.add_init_script("Object.defineProperty(Element.prototype, 'animate', {value: undefined})")
        page.goto(base, wait_until='domcontentloaded', timeout=60000)
        expect(page.locator('.cw-app')).to_have_attribute('data-graphics', 'static')
        expect(page.locator('.cw-app')).to_have_attribute('data-ready', 'true', timeout=15000)
        expect(page.locator('.cw-home-poster')).to_be_visible()
        expect(page.locator('.cw-home-art canvas')).to_have_count(0)
        page.get_by_role('button', name='Get your wrapped').click()
        expect(page.get_by_role('combobox')).to_be_visible()
        expect(page.locator('.cw-people-poster')).to_be_visible()
        expect(page.locator('.cw-picker-art canvas')).to_have_count(0)
        assert not any('/rive/' in url and url.endswith(('.wasm', '.riv')) for url in requests), requests
        assert not errors, errors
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
