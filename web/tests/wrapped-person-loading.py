"""Check personal recap loading, cancellation, retry, and preloaded artwork."""
import json
import sys
from time import monotonic
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000').rstrip('/')
runtime = Path(__file__).resolve().parents[1] / 'data/runtime/wrapped-all-time.json'
person = next(entry['person'] for entry in json.loads(runtime.read_text())['people'] if entry['sharedCount'])
recap_api = f'**/api/wrapped?id={person["id"]}'
artwork = '/rive/recap-stories.riv'

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome', args=['--mute-audio'])
    page = browser.new_page(viewport={'width': 320, 'height': 844})
    requests = []
    page.on('request', lambda request: requests.append(urlparse(request.url).path))
    page.route('**/api/wrapped?search=1&*', lambda route: route.fulfill(
        json={'status': 'choose', 'candidates': [person], 'total': 1},
    ))
    page.route('**/api/wrapped/preview?id=*', lambda route: route.fulfill(status=404))
    page.goto(f'{base}/wrapped', wait_until='networkidle')
    page.get_by_role('button', name='Get your wrapped', exact=True).click()
    page.get_by_role('combobox').fill(person['name'])
    member = page.get_by_role('option').get_by_role('button')
    loader = page.get_by_role('region', name='Preparing your Wrapped')
    stories = page.get_by_role('navigation', name='Stories')
    welcome = page.get_by_role('heading', name=f'Welcome, {person["name"]}', exact=True)

    held = []
    page.route(recap_api, lambda route: held.append(route), times=1)
    expect(member.locator(".cg-face")).to_have_count(0)
    selected_at = monotonic()
    with page.expect_request(recap_api):
        member.click()
    expect(loader).to_contain_text(person['name'])
    expect(loader.locator('.cg-face')).to_have_count(0)
    expect(loader.get_by_role('button')).to_have_count(0)
    expect(loader.get_by_role('heading', name='Preparing your Wrapped')).to_be_focused()
    expect(page.locator('.cw-picker-layout')).to_have_count(0)
    expect(loader).to_have_css('background-color', 'rgb(23, 16, 25)')
    assert loader.bounding_box()['height'] == page.viewport_size['height']
    expect(stories).to_have_count(0)
    expect(loader.locator('.cw-person-loading')).to_have_css('animation-name', 'cw-loading-enter')
    phrase = loader.locator('.cw-loading-phrase-in')
    expect(phrase).to_have_text('Getting your Wrapped ready.')
    expect(phrase).to_have_text('Queuing that one song. Again.')
    assert monotonic() - selected_at >= 2
    expect(loader.locator('.cw-loading-phrase-out')).to_have_css('animation-name', 'cw-loading-phrase-out')
    expect(phrase).to_have_text('Counting reactions. Very scientific.')
    assert monotonic() - selected_at >= 5
    expect(phrase).to_have_css('white-space', 'nowrap')
    expect(phrase).to_have_css('animation-name', 'cw-loading-phrase-in')
    assert phrase.evaluate('element => element.scrollWidth <= element.clientWidth')
    page.keyboard.press('Escape')
    expect(loader).to_have_count(0)
    expect(member).to_be_focused()
    held[0].abort()

    page.route(recap_api, lambda route: route.fulfill(status=503), times=1)
    member.click()
    expect(page.get_by_role('alert').filter(has_text='Select your name to try again.')).to_be_visible()
    expect(member).to_be_focused()

    held.clear()
    page.route(f'**{artwork}', lambda route: held.append(route), times=1)
    selected_at = monotonic()
    with page.expect_request(f'**{artwork}'):
        member.click()
    expect(loader).to_be_visible()
    # Give a slow artwork request more than the four-second minimum to finish.
    page.wait_for_timeout(5000)
    expect(stories).to_have_count(0)
    held[0].fulfill(response=page.request.get(f'{base}{artwork}'))
    page.wait_for_function("""() => document.querySelector('.cw-person-loading')?.getAnimations()
      .some(animation => !('animationName' in animation) && animation.playState === 'running')""", timeout=10000)
    expect(loader).to_have_count(0, timeout=10000)
    assert monotonic() - selected_at >= 4
    expect(page.locator('.cw-recap-motion')).to_have_attribute('data-motion', 'playing', timeout=20000)
    expect(welcome).to_be_visible(timeout=20000)
    expect(page.locator(".liner-welcome .cg-face")).to_have_count(0)
    assert requests.count(artwork) == 1, 'The opening story should use the preloaded artwork bytes.'

    page.keyboard.press('Escape')
    page.route(f'**{artwork}', lambda route: route.fulfill(status=503), times=1)
    member.click()
    expect(welcome).to_be_visible(timeout=10000)
    expect(page.locator('.cw-recap-motion')).to_have_count(0)
    expect(loader).to_have_count(0)

    page.keyboard.press('Escape')
    held.clear()
    page.route(recap_api, lambda route: held.append(route), times=1)
    with page.expect_request(recap_api):
        member.click()
    expect(page.get_by_role('alert').filter(has_text='Your Wrapped took too long to load.')).to_be_visible(timeout=11000)
    expect(loader).to_have_count(0)
    expect(stories).to_have_count(0)
    expect(member).to_be_focused()
    browser.close()

print('Passed loading transitions, one-line rotating copy, cancellation, retry, artwork reuse, and poster fallback.')
