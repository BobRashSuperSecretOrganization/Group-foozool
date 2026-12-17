// Run from web after generating the studio portraits, full figures and crowd.
// node scripts/import-figures.mjs /path/to/studio/.cache
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const cache = process.argv[2];
const archive = readFileSync('data/runtime/wrapped-all-time.json');
const { people } = JSON.parse(archive);
const profiles = JSON.parse(readFileSync(cache + '/profiles.json'));
assert.equal(profiles.length, 420, 'Rebuild the 20 × 21 layout for a new edition');
assert.equal(people.length, profiles.length);
const members = {};
const used = new Set();
for (const p of people) {
  const matches = profiles.filter(r => r.name === p.person.name && r.shares === p.sharedCount &&
    r.days === (p.membership?.days ?? 0) && r.artist === (p.artists[0]?.name ?? '') &&
    r.song === (p.tracks[0]?.title ?? '') && r.months === p.months.filter(m => m.count > 0).length &&
    r.genres && Object.keys(r.genres).length === p.genres.length && p.genres.every(g => r.genres[g.name] === g.count));
  assert.equal(matches.length, 1, 'Studio profiles do not uniquely match the Wrapped archive');
  const { slot, genes, night } = matches[0];
  assert.equal(profiles[slot], matches[0]);
  assert.match(p.person.id, /^listener-\d+$/);
  assert(!used.has(slot) && !members[p.person.id]);
  used.add(slot);
  members[p.person.id] = { slot, genes, night };
}
const sha256 = createHash('sha256').update(archive).digest('hex');
writeFileSync('lib/figure-edition.json', JSON.stringify({ sha256, members }) + '\n');
for (const [source, dest] of [['atlas','faces'], ['full/atlas','figures'], ['crowd/teaser','crowd']]) {
  copyFileSync(cache + '/' + source + '.webp', 'public/figures/' + dest + '.webp');
}

// Preserve the picker animation, replacing only its nine embedded JPEGs.
// These Rive file assets have a two-byte varint length before the JPEG.
const path = 'public/rive/wrapped-people.riv';
const file = readFileSync(path);
const chunks = [];
let cursor = 0;
for (const slot of [13, 118, 166, 350, 24, 305, 379, 73, 250]) {
  const start = file.indexOf(Buffer.from([255, 216, 255]), cursor);
  const size = (file[start - 2] & 127) + (file[start - 1] << 7);
  assert(start > cursor && file.readUInt16BE(start + size - 2) === 0xffd9);
  const jpg = await sharp('public/figures/faces.webp')
    .extract({ left: slot % 20 * 100, top: Math.floor(slot / 20) * 100, width: 100, height: 100 })
    .resize(128, 128).jpeg({ quality: 95 }).toBuffer();
  assert(jpg.length >= 128 && jpg.length < 16384);
  chunks.push(file.subarray(cursor, start - 2), Buffer.from([128 | (jpg.length & 127), jpg.length >> 7]), jpg);
  cursor = start + size;
}
writeFileSync(path, Buffer.concat([...chunks, file.subarray(cursor)]));
