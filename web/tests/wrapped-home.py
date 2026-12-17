"""Run against next dev: .venv/bin/python web/tests/wrapped-home.py [URL]."""
import sys
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 1280, 'height': 900})
    # An unrelated dashboard font must not make local UI tests depend on Google.
    page.route('https://fonts.googleapis.com/**', lambda route: route.abort())
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # Watch frames until embedded images decode: no opaque splash may precede the artwork.
    page.add_init_script('''(() => {
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function(...args) {
        const result = draw.apply(this, args);
        if (window.riveFirstArtwork === undefined && this.canvas.closest('.cw-home-art')) {
          const pixels = this.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
          let opaque = 0, colored = 0;
          for (let i = 0; i < pixels.length; i += 64) {
            if (pixels[i + 3] > 128) {
              opaque++;
              if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) - Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 30) colored++;
            }
          }
          if (opaque > pixels.length / 64 * .9) window.riveOpaquePreroll = true;
          if (colored > 5) window.riveFirstArtwork = colored;
        }
        return result;
      };
    })();''')
    page.goto(url, wait_until='domcontentloaded', timeout=60000)
    motion = page.locator('.cw-home-animation')
    expect(motion).to_have_attribute('data-motion', 'playing', timeout=60000)
    for text in ['A year in good company', 'Made of everything you shared', 'Your group. Your soundtrack.']:
        expect(page.get_by_text(text, exact=True)).to_have_count(0)
    expect(page.get_by_role('button', name='Pause background animation')).to_have_count(0)
    page.wait_for_function('window.riveFirstArtwork !== undefined')
    assert not page.evaluate('Boolean(window.riveOpaquePreroll)'), 'An opaque logo splash must not precede the artwork.'
    page.wait_for_timeout(1500)  # Let the one-time fan-out finish before checking idle.
    canvas = page.locator('.cw-home-art canvas')
    frame = lambda: canvas.evaluate('c => c.toDataURL()')
    art = page.locator('.cw-home-art').bounding_box()
    def point(x, y):
        page.mouse.move(art['x'] + x / 900 * art['width'], art['y'] + y / 900 * art['height'])
    def white_pixels():
        return canvas.evaluate('''c => {
          const x = Math.round(c.width * 320 / 900), y = Math.round(c.height * 280 / 900);
          const w = Math.round(c.width * 270 / 900), h = Math.round(c.height * 310 / 900);
          const pixels = c.getContext('2d').getImageData(x, y, w, h).data;
          let white = 0;
          for (let i = 0; i < pixels.length; i += 4)
            if (pixels[i] > 190 && pixels[i + 1] > 190 && pixels[i + 2] > 190 && pixels[i + 3] > 128) white++;
          return white;
        }''')
    point(20, 20)
    normal_size = white_pixels()
    point(450, 438)
    expect(page.locator('.cw-cover-caption')).to_contain_text('Radiohead')
    page.wait_for_timeout(350)
    assert white_pixels() > normal_size * 1.1, 'Hover must visibly enlarge the actual cover, not only show a label.'
    point(274, 280)
    expect(page.locator('.cw-cover-caption')).to_contain_text('Kheyli Vaghte')
    point(764, 442)
    expect(page.locator('.cw-cover-caption')).to_contain_text('Hayedeh')
    point(20, 20)
    expect(page.locator('.cw-cover-caption')).to_have_count(0)
    page.wait_for_timeout(300)
    before = frame()
    page.wait_for_timeout(700)
    assert before != frame(), 'The background should animate.'
    for width, height in [(375, 812), (812, 375), (1280, 900)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_timeout(150)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(page.get_by_role('button', name='Get your wrapped')).to_be_in_viewport()
        expect(page.get_by_role('button', name='Compusic’s Wrapped')).to_be_in_viewport()
        art = page.locator('.cw-home-art').bounding_box()
        assert abs(canvas.bounding_box()['width'] - art['width']) < 1
    expect(motion).to_have_attribute('data-motion', 'playing')
    before = frame()
    page.evaluate('''() => {
      window.widthSamples = []; window.homeBufferSizes = new Set(); window.watchWidth = true;
      const sample = () => {
        widthSamples.push([innerWidth, document.documentElement.scrollWidth]);
        const gathering = document.querySelector('.cw-home-animation[data-motion="gathering"] canvas');
        if (gathering) homeBufferSizes.add(gathering.width + 'x' + gathering.height);
        if (watchWidth) requestAnimationFrame(sample);
      };
      sample();
    }''')
    page.get_by_role('button', name='Get your wrapped').click()
    expect(motion).to_have_attribute('data-motion', 'gathering')
    page.wait_for_timeout(300)
    assert before != frame(), 'The main button must animate the collection before navigation.'
    expect(page.get_by_role('combobox')).to_be_focused()
    assert page.evaluate('() => { watchWidth = false; return widthSamples.every(([viewport, width]) => width <= viewport); }'), 'No frame of the cinematic transition may widen the page.'
    assert 1 <= page.evaluate('homeBufferSizes.size') <= 2, 'The home exit must keep a stable backing buffer after switching to the viewport size.'
    page.get_by_role('link', name='Compusic home').click()
    expect(motion).to_have_attribute('data-motion', 'playing')
    page.get_by_role('button', name='Get your wrapped').click()
    page.wait_for_timeout(200)
    page.keyboard.press('Escape')
    expect(page.get_by_role('button', name='Get your wrapped')).to_be_enabled()
    expect(motion).to_have_attribute('data-motion', 'playing')
    expect(page.locator('.cw-app > [inert]')).to_have_count(0)
    assert page.locator('.cw-home-art').evaluate('el => getComputedStyle(el).position') == 'absolute'
    page.get_by_role('button', name='Compusic’s Wrapped').click()
    expect(motion).to_have_attribute('data-motion', 'gathering')
    page.wait_for_timeout(200)
    # Group data is now requested as soon as the home screen reappears.
    page.route('**/api/wrapped?group=1', lambda route: route.fulfill(status=503, content_type='application/json', body='{}'))
    page.keyboard.press('Escape')
    expect(page.get_by_role('button', name='Compusic’s Wrapped')).to_be_enabled()
    expect(motion).to_have_attribute('data-motion', 'playing')
    expect(page.locator('.cw-app > [inert]')).to_have_count(0)
    page.get_by_role('button', name='Compusic’s Wrapped').click()
    expect(page.locator('.cw-error[role="alert"]')).to_contain_text('Couldn’t load the group’s Wrapped.')
    expect(page.get_by_role('button', name='Compusic’s Wrapped')).to_be_enabled()
    expect(motion).to_have_attribute('data-motion', 'playing')
    page.unroute('**/api/wrapped?group=1')
    page.emulate_media(reduced_motion='reduce')
    expect(canvas).to_have_count(0)
    expect(page.locator('.cw-home-poster')).to_be_visible()
    assert page.locator('.cw-home-poster').evaluate('el => el.complete && el.naturalWidth > 0')
    page.get_by_role('button', name='Get your wrapped').click()
    expect(page.get_by_role('combobox')).to_be_focused()
    page.get_by_role('link', name='Compusic home').click()
    page.emulate_media(reduced_motion='no-preference')
    page.route('**/rive/wrapped-covers.riv', lambda route: route.abort())
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('.cw-home-animation')).to_have_attribute('data-motion', 'loading')
    expect(page.locator('.cw-home-poster')).to_be_visible()
    expect(page.get_by_role('button', name='Get your wrapped')).to_be_enabled()
    page.get_by_role('button', name='Get your wrapped').click()
    expect(page.get_by_role('combobox')).to_be_focused()
    assert not errors, errors
    browser.close()
    print('Passed: simplified home, artwork on first frame, entrance, idle playback, real cover enlargement and hover labels/reset, resize, responsive actions, main-button response, reduced motion, search, asset fallback')
