// Run from web after generating the studio portraits, full figures and crowd.
// node scripts/import-figures.mjs /path/to/studio/.cache
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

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
