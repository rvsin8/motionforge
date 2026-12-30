import { it, expect } from 'vitest';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeOptionalEvidence } from './optional-evidence';

it('writes nothing by default and retains opt-in evidence without overwriting', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'motionforge-evidence-'));
  try {
    await writeOptionalEvidence('roundtrip', { 'fixture.glb': Uint8Array.of(1, 2) }, '');
    expect(await readdir(directory)).toEqual([]);
    await writeOptionalEvidence('roundtrip', { 'fixture.glb': Uint8Array.of(1, 2) }, directory);
    await writeOptionalEvidence('benchmark', { 'report.json': '{}' }, directory);
    expect(await readFile(join(directory, 'roundtrip', 'fixture.glb'))).toEqual(Buffer.from([1, 2]));
    await expect(writeOptionalEvidence('roundtrip', { 'fixture.glb': 'changed' }, directory)).rejects.toThrow();
    expect(await readFile(join(directory, 'roundtrip', 'fixture.glb'))).toEqual(Buffer.from([1, 2]));
    await expect(writeOptionalEvidence('roundtrip', { '../fixture.glb': 'bad' }, directory)).rejects.toThrow(/basenames/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
