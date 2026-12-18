"""Run against next dev or start: .venv/bin/python web/tests/wrapped-loading.py [URL]."""
import sys
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000').rstrip('/')
origin = urlparse(base).netloc
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    for fallback in [False, True]:
        page = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=3)
        requests, errors = [], []
        page.add_init_script('''(() => {
          const getContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            const context = getContext.call(this, type, ...args);
            if (type === 'webgl2' && args[0]?.failIfMajorPerformanceCaveat) {
              performance.mark('wrapped-graphics-checked');
            }
            return context;
          };
        })()''')
        page.on('request', lambda request: requests.append(request.url))
        page.on('pageerror', lambda error: errors.append(str(error)))
        # Group catalog warmup is separate from the local Rive startup.
        page.route('**/api/wrapped?group=1', lambda route: route.fulfill(status=503))
        if fallback:
            page.route('**/rive/rive.wasm', lambda route: route.fulfill(content_type='application/wasm', body=b'invalid wasm for fallback test'))
        page.goto(base, wait_until='domcontentloaded', timeout=60000)
        expect(page.locator('.cw-home-animation')).to_have_attribute('data-motion', 'playing', timeout=60000)
        external = [url for url in requests if urlparse(url).scheme in ['http', 'https'] and urlparse(url).netloc != origin]
        assert not external, f'Wrapped must load entirely from the local server: {external}'
        assert not any('_app_dashboard_tsx' in url for url in requests), 'Home must not load the dashboard bundle.'
        if fallback:
            assert any(urlparse(url).path == '/rive/rive_fallback.wasm' for url in requests)
        else:
            timings = page.evaluate('''() => ({
              graphicsChecked: performance.getEntriesByName('wrapped-graphics-checked')[0]?.startTime,
              assets: performance.getEntriesByType('resource').filter(r => ['/rive/rive.wasm', '/rive/wrapped-covers.riv'].includes(new URL(r.name).pathname)).map(r => ({path: new URL(r.name).pathname, start: r.startTime}))
            })''')
            assert len(timings['assets']) == 2, 'Preloaded runtime and artwork must each be fetched once.'
            assert timings['graphicsChecked'] is not None, 'The graphics probe must run before asset requests.'
            assert all(asset['start'] >= timings['graphicsChecked'] for asset in timings['assets']), timings
            # The dashboard still gets its own shell, charts, and local font when opened.
            page.goto(base + '/statistics', wait_until='domcontentloaded')
            expect(page.get_by_role('heading', name='Songs posted over time')).to_be_visible(timeout=60000)
            expect(page.get_by_role('navigation', name='Main navigation')).to_be_visible()
            assert page.evaluate('document.fonts.check("12px \'DM Mono\'")')
            # The Next.js dev tools badge covers the center of this bottom-left link.
            page.get_by_role('link', name='Main', exact=True).click(position={'x': 60, 'y': 12})
            expect(page.get_by_role('button', name='Get your wrapped')).to_be_visible()
        assert not errors, errors
        page.close()
    browser.close()
    print('Passed: local-only loading, single asset requests after graphics check, local compatibility fallback, dashboard shell and return navigation')
