"""Exercise Wrapped track playback with a local audio fixture and Next dev."""
import io
import json
import re
import sys
import wave
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
buffer = io.BytesIO()
with wave.open(buffer, 'wb') as audio:
    audio.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
    audio.writeframes(b'\0\0' * 48000)
wrapped_data = Path(__file__).resolve().parents[1] / 'data/runtime/wrapped-2026.json'
person = next(entry['person'] for entry in json.loads(wrapped_data.read_text())['people']
              if entry['biggestHit'] and not entry['hitMerged'])


def add_audio(route):
    response = route.fetch()
    payload = response.json()
    for index, track in enumerate(payload['wrapped']['tracks'][:3]):
        track['deezerId'] = 100 + index
    payload['wrapped']['tracks'][3].pop('deezerId', None)
    route.fulfill(response=response, json=payload)


def add_hit_audio(route):
    response = route.fetch()
    payload = response.json()
    payload['wrapped']['biggestHit']['deezerId'] = 100
    route.fulfill(response=response, json=payload)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    page.route('**/api/wrapped?group=1', add_audio)
    page.route('**/api/wrapped/preview?id=*', lambda route: route.fulfill(
        status=404 if route.request.url.endswith('id=102') else 200,
        body=buffer.getvalue(), content_type='audio/wav',
    ))
    page.goto(f'{url}/wrapped', wait_until='networkidle')
    page.get_by_role('button', name='Compusic’s Wrapped').click()
    stories = page.get_by_role('navigation', name='Stories').get_by_role('button')
    stories.nth(7).click()
    expect(page.get_by_role('heading', name='Our top songs.')).to_be_visible()
    tracks = page.locator('.cw-tracks li')
    first, second, unavailable = (tracks.nth(index).get_by_role('button') for index in range(3))
    expect(tracks.nth(3).get_by_role('button')).to_have_count(0)
    player = page.locator('audio')
    assert player.get_attribute('src') is None

    first.press('Space')
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    expect(first).to_have_accessible_name(re.compile(r'^Pause '))
    first.press('Space')
    assert player.evaluate('audio => audio.paused')
    expect(first).to_have_accessible_name(re.compile(r'^Play '))

    first.click()
    second.click()
    expect(first).to_have_accessible_name(re.compile(r'^Play '))
    expect(second).to_have_accessible_name(re.compile(r'^Pause '))
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    expect(player).to_have_count(1)

    unavailable.click()
    expect(page.get_by_role('status').get_by_role('link', name='Open in Deezer')).to_have_attribute(
        'href', 'https://www.deezer.com/track/102',
    )
    expect(unavailable).to_have_accessible_name(re.compile(r'^Play '))
    first.click()
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    active_player = player.element_handle()
    page.keyboard.press('ArrowRight')
    expect(player).to_have_count(0)
    assert active_player.evaluate("audio => audio.paused && !audio.hasAttribute('src')")

    page.route('**/api/wrapped?search=1&*', lambda route: route.fulfill(
        json={'status': 'choose', 'candidates': [person], 'total': 1},
    ))
    page.route(f'**/api/wrapped?id={person["id"]}', add_hit_audio)
    page.keyboard.press('Escape')
    page.get_by_role('button', name='Get your wrapped', exact=True).click()
    page.get_by_role('combobox', name='Name on Telegram').fill(person['name'])
    page.get_by_role('option').get_by_role('button').click()
    expect(stories.first).to_be_visible()
    hit = page.locator('.cw-hit')
    for step in range(1, stories.count(), 2):
        stories.nth(step).click()
        expect(stories.nth(step)).to_have_attribute('aria-current', 'step')
        if hit.is_visible():
            break
    expect(hit).to_be_visible()
    hit.get_by_role('button', name=re.compile(r'^Play ')).click()
    page.wait_for_function("document.querySelector('audio').currentTime > .1")
    active_player = player.element_handle()
    page.keyboard.press('Escape')
    expect(player).to_have_count(0)
    assert active_player.evaluate("audio => audio.paused && !audio.hasAttribute('src')")
    browser.close()

print('Passed keyboard playback, track switching, unavailable audio, and playback cleanup.')
