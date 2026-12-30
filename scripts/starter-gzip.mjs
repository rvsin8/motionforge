import fs from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';

// Compression implementations can produce different bytes from the same source.
// Keep the canonical published transfer whenever its decoded content is exact.
export async function ensureStarterGzip(output, source) {
  let existing;
  try { existing = await fs.readFile(output); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (existing) {
    try { if (gunzipSync(existing).equals(source)) return existing; }
    catch (error) { if (!['Z_DATA_ERROR','Z_BUF_ERROR','Z_NEED_DICT'].includes(error.code)) throw error; }
  }
  const compressed = gzipSync(source, { level: 9 });
  if (!gunzipSync(compressed).equals(source)) throw Error('Starter compression changed source bytes.');
  await fs.writeFile(output, compressed);
  return compressed;
}
