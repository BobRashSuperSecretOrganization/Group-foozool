// Run: node --experimental-strip-types --test web/tests/runtime-concurrency.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../', import.meta.url));

test('concurrent production lookups preserve catalog and Wrapped results', async () => {
  const cwd = process.cwd();
  const environment = process.env.NODE_ENV;
  try {
    process.chdir(webRoot);
    process.env.NODE_ENV = 'production';
    const { GET } = await import('../app/api/[...path]/route.ts');
    const { findWrapped, findGroupWrapped } = await import('../lib/wrapped.ts');
    const catalog = JSON.parse(await readFile('data/runtime/tracks.json', 'utf8'));
    const archive = JSON.parse(await readFile('data/runtime/wrapped-all-time.json', 'utf8'));
    const genres = [...new Set(catalog.items.map(track => track.genre).filter(Boolean))];
    const members = archive.people.filter(person => person.sharedCount > 0);

    async function tracks(query = '') {
      const response = await GET(new Request(`http://localhost/api/tracks?${query}`), {
        params: Promise.resolve({ path: ['tracks'] }),
      });
      assert.equal(response.status, 200);
      return response.json();
    }

    await Promise.all(Array.from({ length: 40 }, async (_, index) => {
      const genre = genres[index % genres.length];
      const member = members[index % members.length];
      const [filtered, all, wrapped, group] = await Promise.all([
        tracks(`genre=${encodeURIComponent(genre)}&limit=5`),
        tracks(),
        findWrapped('', member.person.id),
        findGroupWrapped(),
      ]);
      assert.equal(filtered.total, catalog.items.filter(track => track.genre === genre).length);
      assert.ok(filtered.items.every(track => track.genre === genre));
      assert.equal(all.total, catalog.items.length);
      assert.equal(all.items.length, Math.min(50, catalog.items.length));
      assert.equal(wrapped.status, 'ok');
      assert.equal(wrapped.wrapped.person.id, member.person.id);
      assert.equal(group.status, 'ok');
      assert.equal(group.wrapped.sharedCount, archive.group.sharedCount);
    }));
  } finally {
    process.chdir(cwd);
    if (environment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = environment;
  }
});
