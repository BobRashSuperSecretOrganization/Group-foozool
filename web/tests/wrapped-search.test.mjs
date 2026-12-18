// Run: node --experimental-strip-types --test web/tests/wrapped-search.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findWrapped, normalize } from '../lib/wrapped.ts';

test('member search normalizes names, preserves ambiguity and requires selection', async () => {
  const cwd = process.cwd();
  const directory = await mkdtemp(path.join(tmpdir(), 'wrapped-search-'));
  const person = (id, name, sharedCount = 1) => ({ person: { id, name }, sharedCount, cutoff: '2026-11-10' });
  const people = [person('a', 'Kiyarash NF'), person('b', '𝙰𝙼𝙸𝚁'), person('c', 'علی کیارش'), person('d', 'José • Music'), person('e', 'Kiyarash NF', 0), person('f', 'Amir H'), ...Array.from({ length: 25 }, (_, i) => person(`other-${i}`, `Other Member ${i}`))];
  people.push({ ...person('g', 'Parsa'), username: 'Example_Handle' }, person('h', 'Parsa'));
  people.push({ ...person('listener', 'Quiet Listener', 0), membership: { date: '2025-01-01' }, tracks: [] });
  const group = { tracks: [
    { title: 'Group Song', artist: 'Group Artist', deezerId: 123, count: 10, reactions: 20, rank: 1 },
  ] };
  try {
    await mkdir(path.join(directory, 'data/runtime'), { recursive: true });
    await writeFile(path.join(directory, 'data/runtime/wrapped-all-time.json'), JSON.stringify({ people, group, cutoff: '2026-11-10' }));
    process.chdir(directory);
    assert.equal(normalize('  @𝙰𝙈𝙄𝙍✨ '), 'amir');
    assert.equal(normalize('عَلِي كيارش'), normalize('علی کیارش'));
    for (const query of ['@kiyarash', 'NF kiyarash', 'Jose music', 'علي كيارش']) {
      const result = await findWrapped(query, null, true);
      assert.equal(result.status, 'choose', query);
      assert.ok(result.candidates.length > 0, query);
    }
    assert.equal((await findWrapped('José', null, true)).status, 'choose');
    for (const query of ['@EXAMPLE_HANDLE', 'example_handle', 'Parsa example']) {
      const { candidates } = await findWrapped(query, null, true);
      assert.deepEqual(candidates, [{ id: 'g', name: 'Parsa', sharedCount: 1, username: 'Example_Handle' }]);
    }
    const parsa = await findWrapped('Parsa', null, true);
    assert.equal(parsa.total, 2);
    assert.equal(parsa.candidates[1].username, undefined);
    assert.equal((await findWrapped('', 'g')).wrapped.username, undefined);
    const duplicate = await findWrapped('Kiyarash NF');
    assert.equal(duplicate.status, 'choose');
    assert.deepEqual(duplicate.candidates.map(p => p.id), ['a', 'e']);
    assert.equal(duplicate.candidates[1].sharedCount, 0);
    const sharer = await findWrapped('', 'a');
    assert.equal(sharer.status, 'ok');
    assert.equal(sharer.wrapped.groupSoundtrack, undefined);
    const listener = await findWrapped('', 'listener');
    assert.equal(listener.status, 'ok');
    assert.deepEqual(listener.wrapped.tracks, []);
    assert.deepEqual(listener.wrapped.groupSoundtrack, [{ title: 'Group Song', artist: 'Group Artist', deezerId: 123 }]);
    assert.equal((await findWrapped('', 'e')).status, 'empty');
    assert.equal((await findWrapped('', 'missing')).status, 'not_found');
    assert.equal((await findWrapped('unmatched')).status, 'not_found');
    assert.equal((await findWrapped('✨', null, true)).status, 'not_found');
    assert.equal((await findWrapped('x'.repeat(101))).status, 'not_found');
    for (const query of ['a', '  am  ']) {
      assert.deepEqual(await findWrapped(query, null, true), {
        status: 'not_found', message: 'Enter at least 3 characters to search.',
      });
    }
    assert.equal((await findWrapped('ami', null, true)).status, 'choose');
    const many = await findWrapped('Other', null, true);
    assert.equal(many.total, 25);
    assert.equal(many.candidates.length, 20);
  } finally {
    process.chdir(cwd);
    await rm(directory, { recursive: true, force: true });
  }
});
