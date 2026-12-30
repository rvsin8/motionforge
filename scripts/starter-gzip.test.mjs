import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync, gunzipSync } from 'node:zlib';
import { ensureStarterGzip } from './starter-gzip.mjs';

test('same decoded starter preserves transfer bytes; stale/corrupt/missing starters regenerate', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'motionforge-starter-'));
  const output = join(directory, 'starter.glb.gz');
  const source = Buffer.from('synthetic starter '.repeat(500));
  try {
    const equivalent = gzipSync(source, { level: 1 });
    await writeFile(output, equivalent);
    assert.deepEqual(await ensureStarterGzip(output, source), equivalent);
    assert.deepEqual(await readFile(output), equivalent);
    const changed = Buffer.from('new synthetic starter');
    assert.deepEqual(gunzipSync(await ensureStarterGzip(output, changed)), changed);
    await writeFile(output, Buffer.from('not gzip'));
    assert.deepEqual(gunzipSync(await ensureStarterGzip(output, source)), source);
    await rm(output);assert.deepEqual(gunzipSync(await ensureStarterGzip(output, source)), source);
  } finally { await rm(directory, {recursive:true,force:true}); }
});
