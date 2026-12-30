import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

// Ordinary tests are read-only with respect to committed fixtures and repo-local
// evidence. An explicitly chosen fresh destination retains review artifacts.
export async function writeOptionalEvidence(
  scope: 'roundtrip' | 'benchmark',
  files: Record<string, string | Uint8Array>,
  root = process.env.MF_EVIDENCE_DIR,
): Promise<void> {
  if (!root) return;
  for (const name of Object.keys(files)) {
    if (basename(name) !== name || name === '.' || name === '..') throw new Error('Evidence names must be basenames');
  }
  const directory = join(root, scope);
  await mkdir(root, { recursive: true });
  // A previous run is never silently overwritten, even when it used the same scope.
  await mkdir(directory);
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(directory, name), content, { flag: 'wx' });
  }
}
