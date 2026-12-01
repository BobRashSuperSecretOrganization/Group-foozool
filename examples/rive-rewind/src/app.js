import { listening } from './data.js';
import { mountChapters } from './chapters.js';
import { makePreview } from './audio.js';
import { mountPlayer } from './player.js';
import { mountExamples } from './examples.js';

mountChapters();
mountExamples();
const audio = makePreview();
const tracks = listening.tracks;
const listen = document.querySelector('#listen');
let selected = 0;
let elapsed = 0;
let active = false;
let starting = false;
let frameRequest;

function error(message) {
  const box = document.querySelector('#error');
  box.hidden = false;
  box.textContent = message;
}
const recordButton = document.querySelector('.record-button');
const trackLabel = document.querySelector('#record-track');
const player = mountPlayer(document.querySelector('#player'), () => error('The walking scene could not load. Check the local art and WASM files.'));

function syncTransport() {
  listen.textContent = active ? 'Pause preview' : 'Play preview';
  listen.setAttribute('aria-pressed', String(active));
  recordButton.setAttribute('aria-pressed', String(active));
  recordButton.setAttribute('aria-label', (active ? 'Pause ' : 'Play ') + tracks[selected].title);
  trackLabel.textContent = tracks[selected].title + ' · 0:' + String(Math.floor(elapsed)).padStart(2, '0');
  player.seek(elapsed);
}
async function setPlaying(wanted) {
  if (starting || wanted === active) return;
  if (wanted) {
    starting = true;
    try {
      await audio.play(tracks[selected].root, elapsed);
      active = true;
      frameRequest = requestAnimationFrame(tick);
    } catch { error('Audio could not start. Press Play preview to try again.'); }
    finally { starting = false; }
  } else {
    cancelAnimationFrame(frameRequest);
    elapsed = audio.position();
    audio.stop();
    active = false;
  }
  syncTransport();
}
function selectTrack(index) {
  if (starting) return;
  cancelAnimationFrame(frameRequest);
  const resume = active;
  audio.stop();
  active = false;
  elapsed = 0;
  selected = index;
  document.querySelectorAll('.track').forEach((row, i) => row.setAttribute('aria-pressed', String(i === index)));
  syncTransport();
  if (resume) setPlaying(true);
}
for (const [i, track] of tracks.entries()) {
  const row = document.createElement('button');
  row.className = 'track';
  row.innerHTML = '<span class="rank"></span><span class="art" aria-hidden="true"></span><span><span class="title"></span><span class="artist"></span></span><span class="count"></span>';
  row.querySelector('.rank').textContent = String(i + 1).padStart(2, '0');
  row.querySelector('.title').textContent = track.title;
  row.querySelector('.artist').textContent = track.artist;
  row.querySelector('.count').textContent = track.plays + ' plays';
  row.addEventListener('click', () => selectTrack(i));
  document.querySelector('#tracks').append(row);
}
listen.addEventListener('click', () => setPlaying(!active));
recordButton.addEventListener('click', () => setPlaying(!active));
document.querySelector('#previous-track').addEventListener('click', () => selectTrack((selected + tracks.length - 1) % tracks.length));
document.querySelector('#next-track').addEventListener('click', () => selectTrack((selected + 1) % tracks.length));
document.querySelector('#volume').addEventListener('input', event => audio.setVolume(Number(event.target.value) / 100));
selectTrack(0);
function tick() {
  if (!active) return;
  const previousSecond = Math.floor(elapsed);
  elapsed = audio.position();
  if (elapsed >= audio.length) {
    audio.stop();
    elapsed = 0;
    active = false;
    syncTransport();
    return;
  }
  if (Math.floor(elapsed) !== previousSecond) syncTransport();
  else player.seek(elapsed);
  frameRequest = requestAnimationFrame(tick);
}

window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  cancelAnimationFrame(frameRequest);
  audio.stop();
  player.dispose();
});
