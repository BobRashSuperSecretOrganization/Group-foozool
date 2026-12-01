import generator from '../examples/walk/build-walk.mjs?raw';
import player from './player.js?raw';
import chapters from './chapters.js?raw';
import data from './data.js?raw';
import record from '../examples/record/scene.rml?raw';

export function mountExamples() {
  const files = [
    ['Walk source', 'This script draws the girl and pavement, and places one footfall on each beat.', generator],
    ['Rive player', 'src/player.js sets the walk pose and background color from the audio clock.', player],
    ['Motion', 'src/chapters.js animates the HTML story heading as you change chapters.', chapters],
    ['Listening data', 'src/data.js holds the fictional listening history. Edit it and reload the page.', data],
    ['RML scene', 'examples/record/scene.rml is a separate, code-authored spinning record. Preview it with rive examples/record.', record]
  ];
  const tabs = document.querySelector('.source-tabs');
  function show(index) {
    document.querySelector('#source-note').textContent = files[index][1];
    document.querySelector('#source').textContent = files[index][2];
    [...tabs.children].forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)));
  }
  files.forEach(([label], i) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', () => show(i));
    tabs.append(button);
  });
  show(0);
}
