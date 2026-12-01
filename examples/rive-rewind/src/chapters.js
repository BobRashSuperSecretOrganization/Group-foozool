// Motion animates these HTML elements. Inspect the heading in DevTools.
import { animate } from 'motion';
import { listening } from './data.js';

const chapters = [
  ['Your year,\non repeat.', listening.minutes.toLocaleString('en-US') + ' minutes', 'That’s how long music kept you company.'],
  ['The one\nyou replayed.', listening.tracks[0].title, listening.tracks[0].artist + ' · ' + listening.tracks[0].plays + ' plays'],
  ['Your sonic\nsignature.', listening.topGenre, 'Your favorite out of ' + listening.genres + ' genres this year.']
];

export function mountChapters() {
  let index = 0;
  let transition;
  const buttons = [...document.querySelectorAll('[data-story]')];
  const next = document.querySelector('#next');
  const copy = document.querySelector('.copy');
  function show(value) {
    index = value;
    const [title, stat, caption] = chapters[index];
    document.querySelector('#headline').textContent = title;
    document.querySelector('#stat').textContent = stat;
    document.querySelector('#caption').textContent = caption;
    document.querySelector('#poster').dataset.chapter = String(index);
    buttons.forEach((button, i) => button.setAttribute('aria-current', i === index ? 'step' : 'false'));
    next.textContent = index === chapters.length - 1 ? 'Replay recap' : 'Next chapter';
    transition?.stop();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      transition = animate(copy, { opacity: [0.3, 1], y: [12, 0] }, { duration: 0.32 });
    }
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
  next.addEventListener('click', () => show((index + 1) % chapters.length));
  show(0);
}
