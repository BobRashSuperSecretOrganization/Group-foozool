"""Run against next dev: .venv/bin/python web/tests/wrapped-people.py [URL]."""
import sys
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000/wrapped'
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, device_scale_factor=3)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url, wait_until='networkidle')
    page.wait_for_function("document.querySelector('.cw-app')?.dataset.ready === 'true'", timeout=60000)
    page.wait_for_timeout(1200)
    title_lines = '.cw-picker-copy h1 span[aria-hidden="true"]'
    page.evaluate("""selector => {
      const sample = () => {
        const [first, second] = [...document.querySelectorAll(selector)].map(e => getComputedStyle(e));
        if (second && Number(first.opacity) > 0 && second.opacity === '0'
          && first.filter !== 'blur(0px)') {
          window.sawPickerTitleBlur = true;
        } else {
          requestAnimationFrame(sample);
        }
      };
      requestAnimationFrame(sample);
    }""", title_lines)
    page.get_by_role('button', name='Get your wrapped', exact=True).click()
    page.wait_for_timeout(850)
    # The incoming scene is prepared but cannot play over the departing home.
    expect(page.locator('.cw-people-motion')).to_have_attribute('data-motion', 'waiting')
    assert page.locator('.cw-people-motion').evaluate("e => getComputedStyle(e).visibility") == 'hidden'
    assert page.locator('.cw-people-motion canvas').evaluate("e => getComputedStyle(e).visibility") == 'hidden'
    overlay = page.locator('.cw-home-art')
    if overlay.count():
        assert float(overlay.evaluate('e => getComputedStyle(e).opacity')) < .95
    motion = page.locator('.cw-people-motion')
    expect(motion).to_have_attribute('data-motion', 'playing', timeout=15000)
    expect(page.locator('.cw-home-art')).to_have_count(0)
    layout = page.locator('.cw-picker-layout')
    expect(layout).to_have_css('overflow-y', 'visible')
    expect(page.locator('.cw-search-page')).to_have_css('overflow-y', 'clip')
    page.wait_for_function("""() => {
      const canvas = document.querySelector('.cw-people-motion canvas');
      const anchor = canvas.parentElement;
      const { width, height } = canvas;
      const left = Math.floor(width * (1 - anchor.clientWidth / canvas.clientWidth) / 2);
      const top = Math.floor(height * (1 - anchor.clientHeight / canvas.clientHeight) / 2);
      if (left <= 0 || top <= 0) return false;
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      for (let y = 0; y < height; y += 4) {
        for (let x = 0; x < width; x += 4) {
          if (x >= left && x < width - left && y >= top && y < height - top) continue;
          if (pixels[(y * width + x) * 4 + 3] > 128) return true;
        }
      }
      return false;
    }""", timeout=1000)
    assert motion.locator('canvas').evaluate('c => c.width * c.height') <= 2_000_000
    motion.locator('canvas').evaluate("""canvas => {
      const density = canvas.width / canvas.clientWidth;
      const observer = new MutationObserver(() => {
        if (canvas.clientWidth !== canvas.parentElement.clientWidth) return;
        observer.disconnect();
        const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        window.portraitHandoff = {
          densityChange: Math.abs(density - canvas.width / canvas.clientWidth),
          painted: pixels.some((value, i) => i % 4 === 3 && value > 128),
        };
      });
      observer.observe(canvas, { attributeFilter: ['width', 'height'] });
    }""")
    title = page.get_by_role('heading', name='Get Your Wrapped.', exact=True)
    expect(title.locator('span[aria-hidden="true"]')).to_have_text(['Get Your', 'Wrapped.'])
    assert not page.get_by_role('combobox').evaluate('e => e === document.activeElement'), 'Search must not focus when the portrait entrance starts.'
    page.wait_for_timeout(500)
    assert not page.get_by_role('combobox').evaluate('e => e === document.activeElement'), 'Search must wait through the portrait entrance.'
    page.wait_for_timeout(1800)
    expect(page.get_by_role('combobox', name='Name on Telegram')).to_be_focused()
    handoff = page.wait_for_function('window.portraitHandoff', timeout=2000).json_value()
    assert handoff['densityChange'] < .01, handoff
    assert handoff['painted'], 'The resized buffer must be repainted before the browser presents it.'
    expect(layout).to_have_css('overflow-y', 'auto')
    expect(page.locator(title_lines).last).to_have_css('filter', 'blur(0px)')
    assert page.evaluate('window.sawPickerTitleBlur'), 'The headline must blur in one line at a time.'
    assert page.locator('.cw-search-content').evaluate("e => Number(getComputedStyle(e).opacity)") == 1
    canvas = motion.locator('canvas')
    pixels = canvas.evaluate('''c => {
      const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let visible=0; for(let i=3;i<p.length;i+=4) if(p[i]>128) visible++;
      return visible/(p.length/4);
    }''')
    assert .03 < pixels < .65, f'Expected transparent portrait artwork, got {pixels}'
    frame = lambda: canvas.evaluate('c => c.toDataURL()')
    before = frame(); page.wait_for_timeout(900)
    assert before != frame(), 'The portrait field must visibly drift.'
    for width, height in [(390, 844), (375, 667), (844, 390), (390, 450), (1440, 1000)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_timeout(500)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(page.get_by_role('combobox')).to_be_in_viewport()
        art = page.locator('.cw-picker-art').bounding_box()
        assert abs(canvas.evaluate('c => parseFloat(getComputedStyle(c).width)') - art['width']) < 1
    page.get_by_role('link', name='Compusic home').click()
    page.get_by_role('button', name='Get your wrapped', exact=True).click()
    page.wait_for_timeout(100)
    page.keyboard.press('Escape')
    expect(page.get_by_role('button', name='Get your wrapped', exact=True)).to_be_visible()
    expect(motion).to_have_count(0)
    page.emulate_media(reduced_motion='reduce')
    page.get_by_role('button', name='Get your wrapped', exact=True).click()
    expect(page.locator('.cw-people-motion')).to_have_count(0)
    poster = page.locator('.cw-picker-art .cw-people-poster')
    expect(poster).to_be_visible()
    expect(title).to_be_visible()
    expect(page.locator(title_lines)).to_have_count(0)
    page.wait_for_function("document.querySelector('.cw-picker-art .cw-people-poster')?.naturalWidth > 0")
    page.emulate_media(reduced_motion='no-preference')
    page.get_by_role('link', name='Compusic home').click()
    page.route('**/wrapped-people.riv', lambda route: route.abort())
    page.get_by_role('button', name='Get your wrapped', exact=True).click()
    expect(page.locator('.cw-people-motion')).to_have_attribute('data-motion', 'fallback', timeout=15000)
    expect(page.locator('.cw-picker-art .cw-people-poster')).to_be_visible()
    assert not errors, errors
    mobile = browser.new_context(**{**p.devices['iPhone 13'], 'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 1})
    phone = mobile.new_page()
    # A phone/tablet may report a fine pointer when a mouse is connected.
    phone.add_init_script('''{
      const original = window.matchMedia.bind(window);
      window.matchMedia = query => {
        const result = original(query);
        if (query === '(hover: hover) and (pointer: fine)') Object.defineProperty(result, 'matches', {value: true});
        return result;
      };
    }''')
    phone.on('pageerror', lambda error: errors.append(str(error)))
    phone.goto(url, wait_until='networkidle')
    phone.wait_for_function("document.querySelector('.cw-app')?.dataset.ready === 'true'", timeout=60000)
    phone.get_by_role('button', name='Get your wrapped', exact=True).tap()
    expect(phone.locator('.cw-people-motion')).to_have_attribute('data-motion', 'playing', timeout=15000)
    phone.wait_for_timeout(2000)
    assert not phone.get_by_role('combobox').evaluate('e => e === document.activeElement'), 'Touch entry must not open the keyboard automatically.'
    art = phone.locator('.cw-picker-art').bounding_box()
    assert abs(art['x'] + art['width'] / 2 - 195) < 1
    title = phone.locator('.cw-picker-copy h1')
    assert abs(title.bounding_box()['x'] - phone.locator('.cw-search-content').bounding_box()['x']) < 1
    assert title.evaluate("e => getComputedStyle(e).textAlign === 'start' && e.scrollWidth <= e.clientWidth")
    phone.screenshot(path='/tmp/wrapped-search-mobile-centered.png')
    phone.get_by_role('combobox').tap()
    phone.evaluate('''() => {
      window.keyboardHeight = visualViewport.height;
      Object.defineProperty(visualViewport, 'height', { get: () => window.keyboardHeight, configurable: true });
      window.keyboardFrames = []; window.sampleKeyboard = true;
      const sample = (time) => {
        const c = document.querySelector('.cw-people-motion canvas');
        const r = c.getBoundingClientRect();
        window.keyboardFrames.push({t:time, x:r.x+r.width/2, y:r.y, visualWidth:r.width, width:c.width, height:c.height});
        if (window.sampleKeyboard) requestAnimationFrame(sample);
      }; requestAnimationFrame(sample);
    }''')
    for height in [790, 730, 670, 610, 550, 490, 430]:
        phone.evaluate('h => { window.keyboardHeight=h; visualViewport.dispatchEvent(new Event("resize")); }', height)
        phone.wait_for_timeout(45)
    phone.wait_for_timeout(500)
    phone.evaluate('window.sampleKeyboard = false')
    frames = phone.evaluate('window.keyboardFrames')
    assert len({(f['width'], f['height']) for f in frames}) == 1, 'Keyboard must not resize the Rive backing surface.'
    assert 290 < frames[-1]['x'] < 310, 'Portraits must settle in the right pane.'
    speeds = [abs(b['y'] - a['y']) / (b['t'] - a['t']) for a, b in zip(frames, frames[1:]) if b['t'] > a['t']]
    assert max(speeds) < 1.5, f'Keyboard compression must move continuously: {max(speeds)} px/ms'
    assert any(150 < f['visualWidth'] < 300 for f in frames), 'Compression must render intermediate scales.'
    heading = phone.locator('.cw-picker-copy h1').bounding_box()
    art = phone.locator('.cw-people-motion canvas').bounding_box()
    assert heading['x'] + heading['width'] <= art['x'] + 12, 'Text and portrait panes must not overlap.'
    assert abs(heading['y'] + heading['height'] / 2 - art['y'] - art['height'] / 2) < 20, 'The two panes must align vertically.'
    assert phone.get_by_role('combobox').bounding_box()['y'] + phone.get_by_role('combobox').bounding_box()['height'] < 430
    assert phone.locator('.cw-picker-copy h1').evaluate("e => e.getAnimations().every(a => a.playState === 'finished')"), 'Keyboard opening must not replay the entrance.'
    phone.screenshot(path='/tmp/wrapped-search-mobile-keyboard.png')
    phone.route('**/api/wrapped?search=1&*', lambda route: route.fulfill(json={
        'status': 'choose', 'total': 5,
        'candidates': [{'id': str(i), 'name': f'Amir {i}', 'sharedCount': 1} for i in range(5)],
    }))
    phone.evaluate("""() => {
      window.resultHeightAnimations = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function(frames, options) {
        if (this.matches('.cw-search-results')) {
          resultHeightAnimations.push([parseFloat(frames[0].height), parseFloat(frames.at(-1).height)]);
        }
        return animate.call(this, frames, options);
      };
    }""")
    field = phone.get_by_role('combobox')
    field.fill('ami')
    expect(phone.get_by_role('option')).to_have_count(5)
    phone.wait_for_function('resultHeightAnimations.some(([from, to]) => to > from + 40)')
    results = phone.locator('.cw-search-results')
    phone.wait_for_function("""document.querySelector('.cw-search-results').getAnimations().length === 0""")
    assert results.evaluate('e => e.scrollHeight > e.clientHeight'), 'Long results must scroll with the keyboard open.'
    phone.evaluate('resultHeightAnimations = []')
    field.fill('am')
    expect(phone.get_by_role('option')).to_have_count(0)
    phone.wait_for_function('resultHeightAnimations.some(([from, to]) => from > to + 40)')
    phone.get_by_role('button', name='Clear search').tap()
    expect(field).to_have_value('')
    expect(field).not_to_be_focused()
    phone.evaluate('window.keyboardHeight=844;visualViewport.dispatchEvent(new Event("resize"))')
    phone.wait_for_timeout(500)
    assert not phone.locator('.cw-app').evaluate('e => e.hasAttribute("data-keyboard")')
    bounds = phone.locator('.cw-people-motion canvas').bounding_box()
    assert abs(bounds['x'] + bounds['width'] / 2 - 195) < 1, 'Dismissal must restore the centered constellation.'
    assert not errors, errors
    print('PASS: spatial entrance, playback, fallbacks, centered mobile, touch focus, animated dual panes, stable canvas, keyboard dismissal')
    browser.close()
