// Real <lastmod> dates for the sitemaps: the day a page's content last changed, not the build day.
// A committed file's date is its last git commit; a file with uncommitted edits changed today.
// Needs git history (data-refresh checks out with fetch-depth: 0); without it → null, and the
// sitemap omits <lastmod> rather than inventing one.
import { execFileSync } from 'node:child_process';
import { readFileSync, openSync, readSync, closeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const today = () => new Date().toISOString().slice(0, 10);

export function gitDate(rel) {
  try {
    const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (git('status', '--porcelain', '--', rel)) return today();
    return git('log', '-1', '--format=%cs', '--', rel) || null;
  } catch { return null; }
}

// The day a city's data was built ("YYYY-MM-DD"), the lastmod of its pages in sitemap.xml (scripts/build-hood-pages.mjs) and
// sitemap-cities.xml (scripts/cities/city-hoods.mjs): its segments.json starts with _meta.generated, so the file's first
// bytes tell it (Chicago's is 20 MB); the whole file is read only if they don't.
export function cityDataDate(id) {
  const file = `${ROOT}data/${id}/segments.json`;
  try {
    const fd = openSync(file, 'r'), buf = Buffer.alloc(4096);
    const n = readSync(fd, buf, 0, buf.length, 0); closeSync(fd);
    const m = /"generated"\s*:\s*"(\d{4}-\d{2}-\d{2})/.exec(buf.toString('utf8', 0, n));
    return m ? m[1] : String(JSON.parse(readFileSync(file, 'utf8'))._meta.generated).slice(0, 10);
  } catch { return null; }
}
