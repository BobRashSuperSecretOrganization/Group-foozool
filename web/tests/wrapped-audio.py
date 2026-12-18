"""Exercise Wrapped track playback with a local audio fixture and Next dev."""
import io
import json
import re
import sys
import wave
from pathlib import Path
from time import monotonic

from playwright.sync_api import expect, sync_playwright

expect.set_options(timeout=12000)
url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
buffer = io.BytesIO()
with wave.open(buffer, 'wb') as audio:
    audio.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
    audio.writeframes(b'\0\0' * 48000)
wrapped_data = Path(__file__).resolve().parents[1] / 'data/runtime/wrapped-all-time.json'
data = json.loads(wrapped_data.read_text())
person = next(entry['person'] for entry in data['people']
              if entry['biggestHit'] and not entry['hitMerged'])


def add_audio(route):
    response = route.fetch()
    payload = response.json()
    for index, track in enumerate(payload['wrapped']['tracks'][:3]):
        track['deezerId'] = 100 + index
    payload['wrapped']['tracks'][3].pop('deezerId', None)
    payload['wrapped']['tracks'][4]['deezerId'] = 105
    route.fulfill(response=response, json=payload)


def add_hit_audio(route, opening_id):
    response = route.fetch()
    payload = response.json()
    for track in payload['wrapped']['tracks']:
        track.pop('deezerId', None)
    payload['wrapped']['tracks'][0]['deezerId'] = opening_id + 1000
    payload['wrapped']['firstShare']['deezerId'] = opening_id
    payload['wrapped']['biggestHit']['deezerId'] = 100
    route.fulfill(response=response, json=payload)


def hold_preview(page, track_id, start, retry=False):
    pattern = f'**/api/wrapped/preview?id={track_id}' + ('&retry=*' if retry else '')
    pending = []
    page.route(pattern, lambda route: pending.append(route), times=1)
    with page.expect_request(pattern):
        start()
    return pending


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    page.add_init_script("""window.previewVolumes = [];
      window.openingFade = null;
      // Model browsers that grant playback permission to the specific element used during a gesture.
      const unlocked = new WeakSet();
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (window.event?.isTrusted && ['click', 'submit'].includes(window.event.type)) unlocked.add(this);
        if (!unlocked.has(this)) return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
        return play.call(this);
      };
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        if (this.matches('.cw-person-loading') && keyframes.opacity?.[1] === 0) {
          const audio = document.querySelector('audio');
          window.openingFade = audio && {
            src: audio.getAttribute('src'),
            playing: !audio.paused && audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA,
          };
        }
        return animate.call(this, keyframes, options);
      };
      document.addEventListener('volumechange', event => {
        const audio = event.target;
        if (audio instanceof HTMLAudioElement) window.previewVolumes.push([audio.getAttribute('src'), audio.volume, audio.paused]);
      }, true);""")
    page.route('**/api/wrapped?group=1', add_audio)
    page.route('**/api/wrapped/preview?id=*', lambda route: route.fulfill(
        status=404 if route.request.resource_type == 'fetch' or route.request.url.endswith('id=102') else 200,
        body=buffer.getvalue(), content_type='audio/wav',
    ))
    page.goto(f'{url}/wrapped', wait_until='networkidle')
    page.get_by_role('button', name='Compusic’s Wrapped').click()
    stories = page.get_by_role('navigation', name='Stories').get_by_role('button')
    pill = page.locator('.cw-now-playing')
    player = page.locator('audio')
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    assert player.evaluate('audio => audio.loop')
    opening_player = player.element_handle()
    opening_time = player.evaluate('audio => audio.currentTime')
    stories.nth(1).click()
    stories.nth(2).click()
    assert opening_player.evaluate('audio => audio === document.querySelector("audio")')
    assert player.evaluate('audio => audio.currentTime') >= opening_time
    expect(player).to_have_attribute('src', '/api/wrapped/preview?id=105')

    pill.click()
    stories.nth(9).click()
    expect(page.get_by_role('heading', name='Our top songs.')).to_be_visible()
    planned_song = pill.inner_text()
    assert planned_song in [track['title'] for track in data['group']['tracks']]
    expect(pill).to_have_accessible_name(re.compile(r'^Play preview'))
    page.wait_for_function("document.querySelector('audio').paused")
    for width in (1440, 521, 320):
        page.set_viewport_size({'width': width, 'height': 844})
        pill_bounds = pill.bounding_box()
        assert abs(pill_bounds['x'] + pill_bounds['width'] / 2 - width / 2) < 1
        brand = page.get_by_role('link', name='Compusic home').bounding_box()
        share = page.get_by_role('button', name='Share this story').bounding_box()
        assert brand['x'] + brand['width'] < pill_bounds['x']
        assert pill_bounds['x'] + pill_bounds['width'] < share['x']
    tracks = page.locator('.cw-ranked-list li')
    first, second, unavailable = (tracks.nth(index).get_by_role('button') for index in range(3))
    expect(tracks.nth(3).get_by_role('button')).to_have_count(0)

    pending = hold_preview(page, 100, lambda: first.press('Space'))
    expect(first).to_have_attribute('aria-busy', 'true')
    expect(first).to_have_accessible_name(re.compile(r'^Loading preview'))
    expect(first.locator('.cw-play-spinner')).to_be_visible()
    assert player.evaluate('audio => audio.currentTime') == 0
    pending[0].fulfill(body=buffer.getvalue(), content_type='audio/wav')
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    expect(first).to_have_accessible_name(re.compile(r'^Pause '))
    expect(first.locator('.cw-play-spinner')).to_have_count(0)
    page.wait_for_function("document.querySelector('audio').volume === .55")
    assert page.evaluate("window.previewVolumes.some(([src, volume, paused]) => src?.endsWith('id=100') && volume > 0 && volume < .55 && !paused)")
    page.evaluate('window.previewVolumes.length = 0')
    first.press('Space')
    page.wait_for_function("document.querySelector('audio').paused")
    assert player.evaluate('audio => audio.volume') == 0
    assert page.evaluate('window.previewVolumes.some(([, volume, paused]) => volume > 0 && volume < .55 && !paused)')
    expect(first).to_have_accessible_name(re.compile(r'^Play '))

    pending = hold_preview(page, 101, second.click)
    expect(second).to_have_attribute('aria-busy', 'true')
    expect(second.locator('.cw-play-spinner')).to_be_visible()
    second.click()
    expect(second).to_have_accessible_name(re.compile(r'^Play '))
    assert player.get_attribute('src') is None
    pending[0].abort()

    first.click()
    page.wait_for_function("!document.querySelector('audio').paused && document.querySelector('audio').volume === .55")
    page.evaluate('window.previewVolumes.length = 0')
    pending = hold_preview(page, 101, second.click)
    expect(second).to_have_attribute('aria-busy', 'true')
    expect(first).to_have_accessible_name(re.compile(r'^Play '))
    assert page.evaluate("window.previewVolumes.some(([src, volume, paused]) => src?.endsWith('id=100') && volume > 0 && volume < .55 && !paused)")
    pending[0].fulfill(body=buffer.getvalue(), content_type='audio/wav')
    expect(second).to_have_accessible_name(re.compile(r'^Pause '))
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    expect(player).to_have_count(1)

    pending = hold_preview(page, 102, unavailable.click)
    expect(unavailable).to_have_attribute('aria-busy', 'true')
    pending[0].fulfill(status=404)
    expect(pill).to_have_accessible_name(re.compile(r'^Retry preview'))
    expect(pill).to_contain_text('Retry')
    expect(page.get_by_role('link', name='Open in Deezer')).to_have_count(0)
    expect(unavailable).to_have_accessible_name(re.compile(r'^Play '))
    pending = hold_preview(page, 102, pill.click, retry=True)
    expect(pill).to_have_attribute('aria-busy', 'true')
    pending[0].fulfill(body=buffer.getvalue(), content_type='audio/wav')
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    # The catalog has recovered, including future automatic prefetches.
    page.route('**/api/wrapped/preview?id=102*', lambda route: route.fulfill(
        body=buffer.getvalue(), content_type='audio/wav'))
    first.click()
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    stories.nth(5).click()
    expect(page.get_by_role('heading', name='Our first song.')).to_be_visible()
    first_share = page.locator('.liner-first-share').get_by_role('button')
    expect(first_share).to_have_count(0)
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    page.wait_for_function("document.querySelector('audio').currentTime > .1")

    # Enter the wheel from the preceding story, including its question slide.
    stories.nth(9).click()
    page.keyboard.press('ArrowRight')
    expect(page.locator('.liner-lead-genres')).to_be_visible()
    page.keyboard.press('ArrowRight')
    genres = data['group']['genres']
    wheel = page.locator('.mix-record')
    expect(wheel).to_be_visible()
    expect(page.locator('.mix-slice')).to_have_count(len(genres))
    wheel_song = genres[0]['topSongs'][0]['title']
    expect(pill).to_have_text(wheel_song)
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    expect(player).to_have_attribute('src', f"/api/wrapped/preview?id={genres[0]['topSongs'][0]['deezerId']}")
    # If the lead song has disappeared from Deezer, try the next song in this genre.
    missing = genres[1]['topSongs'][0]['deezerId']
    pattern = f'**/api/wrapped/preview?id={missing}*'
    page.route(pattern, lambda route: route.fulfill(status=404))
    wheel.press("ArrowDown")
    expect(pill).to_have_text(genres[1]['topSongs'][1]['title'])
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    page.unroute(pattern)
    wheel.press("ArrowUp")
    expect(pill).to_have_text(wheel_song)
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    # A manual pick must be cleared when the needle moves.
    page.locator('.mix-tracks button').nth(1).click()
    expect(pill).to_have_text(genres[0]['topSongs'][1]['title'])
    assert page.locator('.mix-tracks').evaluate('''element =>
        element.dispatchEvent(new WheelEvent('wheel', {deltaY: 210, bubbles: true, cancelable: true}))
    ''')
    # The entire genre slide fits on a short screen without scrolling.
    page.set_viewport_size({'width': 320, 'height': 440})
    heading = page.locator('.mix-result h1')
    viewport = page.locator('.cw-story-viewport')
    page.wait_for_function("""() => {
        const viewport = document.querySelector('.cw-story-viewport');
        const slide = viewport.querySelector('.genre-mix').getBoundingClientRect();
        const frame = viewport.getBoundingClientRect();
        return slide.top >= frame.top - 1 && slide.bottom <= frame.bottom + 1;
    }""")
    heading.hover()
    page.mouse.wheel(0, 320)
    expect(heading).to_have_text(genres[0]['name'])
    expect(viewport).to_have_css('overflow', 'clip')
    assert viewport.evaluate("el => el.scrollTop") == 0
    page.set_viewport_size({'width': 320, 'height': 844})
    wheel.evaluate('''element => {
        for (const deltaY of [20, 180, 90, 45, 10, 4, 1]) {
            element.dispatchEvent(new WheelEvent('wheel', {deltaY, bubbles: true, cancelable: true}));
        }
    }''')
    expect(page.locator('.mix-result h1')).to_have_text(genres[1]['name'])
    expect(pill).to_have_text(genres[1]['topSongs'][0]['title'])
    expect(player).to_have_attribute('src', f"/api/wrapped/preview?id={genres[1]['topSongs'][0]['deezerId']}")
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    assert opening_player.evaluate('audio => audio === document.querySelector("audio")')
    pill.click()
    wheel.press('ArrowUp')
    wheel.blur()
    # Grab the left edge, follow a quarter turn across the angle seam, then release.
    rect = wheel.bounding_box()
    x, y = rect['x'] + rect['width']/2, rect['y'] + rect['height']/2
    radius = rect['width'] * .39
    rotor = wheel.locator('.mix-rotor')
    initial = rotor.get_attribute('style')
    page.mouse.move(x - radius, y)
    page.mouse.down()
    page.mouse.move(x, y + radius, steps=12)
    assert rotor.get_attribute('style') != initial
    expect(wheel).to_have_attribute('data-held', 'true')
    expect(heading).to_have_text(genres[0]['name'])
    expect(wheel).to_have_attribute('aria-valuenow', '2')
    page.mouse.up()
    expect(wheel).to_have_attribute('data-held', 'false')
    expect(heading).to_have_text(genres[1]['name'])
    wheel.press('ArrowUp')
    wheel.blur()
    expect(pill).to_have_text(wheel_song)
    page.keyboard.press('ArrowRight')
    expect(page.locator('.liner-lead-month')).to_be_visible()

    active_player = player.element_handle()
    page.keyboard.press('Escape')
    expect(player).to_have_count(0)
    assert active_player.evaluate("audio => audio.paused && !audio.hasAttribute('src')")

    page.route('**/api/wrapped?search=1&*', lambda route: route.fulfill(
        json={'status': 'choose', 'candidates': [person], 'total': 1},
    ))
    page.route(f'**/api/wrapped?id={person["id"]}', lambda route: add_hit_audio(route, 103))
    page.get_by_role('button', name='Get your wrapped', exact=True).click()
    page.get_by_role('combobox', name='Name on Telegram').fill(person['name'])
    page.emulate_media(reduced_motion='no-preference')
    pending = hold_preview(page, 103, page.get_by_role('option').get_by_role('button').click)
    loader = page.get_by_role('region', name='Preparing your Wrapped')
    assert player.evaluate('audio => audio.paused && audio.currentTime === 0')
    # Keep the opening clip unavailable past the minimum loader duration and old one-second grace period.
    page.wait_for_timeout(5500)
    expect(loader).to_be_visible()
    expect(stories).to_have_count(0)
    opening_player = player.element_handle()
    pending[0].fulfill(body=buffer.getvalue(), content_type='audio/wav')
    page.wait_for_function('window.openingFade !== null')
    assert page.evaluate('window.openingFade') == {
        'src': '/api/wrapped/preview?id=103', 'playing': True,
    }
    expect(stories.first).to_be_visible(timeout=7000)
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    assert opening_player.evaluate('audio => audio === document.querySelector("audio")')
    page.emulate_media(reduced_motion='reduce')
    pill.click()
    hit = page.locator('.liner-hit .cw-ranked-card')
    for step in range(2, stories.count(), 2):
        stories.nth(step).click()
        expect(stories.nth(step)).to_have_attribute('aria-current', 'step')
        if hit.is_visible():
            break
    expect(hit).to_be_visible()
    hit_play = hit.get_by_role('button')
    pending = hold_preview(page, 100, hit_play.click)
    expect(hit_play).to_have_accessible_name(re.compile(r'^Loading preview'))
    pending[0].fulfill(body=buffer.getvalue(), content_type='audio/wav')
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    active_player = player.element_handle()
    page.keyboard.press('Escape')
    expect(player).to_have_count(0)
    assert active_player.evaluate("audio => audio.paused && !audio.hasAttribute('src')")

    # A failed speculative preload can recover when playback starts on the same element.
    page.route('**/api/wrapped/preview?id=103', lambda route: route.fulfill(status=503), times=1)
    search = page.get_by_role('combobox', name='Name on Telegram')
    search.press('ArrowDown')
    started_at = monotonic()
    search.press('Enter')
    page.wait_for_function("""() => {
      const audio = document.querySelector('audio');
      return audio?.error && audio.currentSrc.endsWith('id=103');
    }""")
    expect(stories.first).to_be_visible(timeout=10000)
    assert monotonic() - started_at >= 4, 'A fast recap should still show the loader for four seconds.'
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    page.wait_for_function("!document.querySelector('audio').paused && document.querySelector('audio').currentTime > .1")

    page.keyboard.press('Escape')
    page.emulate_media(reduced_motion='no-preference')
    page.route(f'**/api/wrapped?id={person["id"]}', lambda route: add_hit_audio(route, 104), times=1)
    preview_pattern = '**/api/wrapped/preview?id=104'
    pending = []
    page.route(preview_pattern, lambda route: pending.append(route))
    # Measure from the actual click and sample each frame. Playwright's click
    # can wait for motion to settle, and visibility assertions poll at intervals.
    option = page.get_by_role('option').get_by_role('button')
    option.evaluate('''button => button.addEventListener('click', () => {
        window.recapStartedAt = performance.now();
    }, {once: true, capture: true})''')
    with page.expect_request(preview_pattern):
        option.click()
    page.wait_for_function("() => document.querySelector('.cw-story-progress button')?.checkVisibility()", timeout=11000)
    elapsed = page.evaluate('performance.now() - window.recapStartedAt') / 1000
    expect(stories.first).to_be_visible()
    assert 9.5 <= elapsed < 11, f'The recap revealed after {elapsed:.2f} seconds.'
    expect(loader).to_have_count(0)
    expect(pill).to_have_attribute('aria-busy', 'true')
    page.unroute(preview_pattern)
    for route in pending:
        route.fulfill(body=buffer.getvalue(), content_type='audio/wav')
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))

    page.emulate_media(reduced_motion='reduce')
    page.keyboard.press('Escape')
    page.get_by_role('link', name='Compusic home').click()
    # Allow speculative prefetches for the complete automatic soundtrack check.
    page.route('**/api/wrapped/preview?id=*', lambda route: route.fulfill(
        body=buffer.getvalue(), content_type='audio/wav'))
    page.get_by_role('button', name='Compusic’s Wrapped').click()
    expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
    expect(player).to_have_attribute('src', '/api/wrapped/preview?id=105')
    played = []
    previous_title = None
    for step in range(stories.count()):
        stories.nth(step).click()
        expect(stories.nth(step)).to_have_attribute('aria-current', 'step')
        expect(pill).to_have_accessible_name(re.compile(r'^Pause preview'))
        title = pill.inner_text()
        if page.locator('.mix-record').count():
            assert title == wheel_song
            continue
        if title != previous_title:
            assert title not in played, (title, played)
            played.append(title)
            previous_title = title
        if page.locator('.liner-layout').get_attribute('class').split()[-1].startswith('liner-lead-'):
            lead_title = title
            stories.nth(step + 1).click()
            expect(pill).to_have_text(wheel_song if page.locator('.mix-record').count() else lead_title)
    assert played[-1] == 'Outlaws From The West'
    assert played[:-1] == [data['group']['tracks'][index]['title'] for index in (4, 2, 1, 0)]
    stories.first.click()
    expect(pill).to_have_text('Outlaws From The West')
    browser.close()

print('Passed soundtrack fades, autoplay, continuous chapters, pill controls, loading, switching, errors, and cleanup.')
