// /about (about.html) is written by hand, so a city going public (scripts/cities/public.mjs) needs an edit there too:
// its map and its own about page in the list of cities, and the count everywhere the page says how many. This fails
// until that edit is made, so the page can't fall behind the list without a word.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PUBLIC, BOSTON } from './cities/public.mjs';

const about = readFileSync(fileURLToPath(new URL('../about.html', import.meta.url)), 'utf8');

describe('/about', () => {
  it('links every public city, and Boston, to its map and its own about page', () => {
    for (const id of [...PUBLIC, BOSTON.id]) {
      expect(about, `about.html has no link to /${id}`).toContain(`href="/${id}"`);
      expect(about, `about.html has no link to /${id}/about`).toContain(`href="/${id}/about"`);
    }
  });

  it('links San Francisco to its map and to its landing page, like every city (its research stays here, at #sf)', () => {
    expect(about).toContain('<a class="cn" href="/">San Francisco</a><a class="ca" href="/san-francisco" aria-label="How it works in San Francisco">How it works</a>');
    expect(about).toContain('id="sf"');
  });

  it('says the right number of cities wherever it counts them', () => {
    const n = PUBLIC.length + 2;   // + San Francisco and Boston
    const said = [...about.matchAll(/\b(\d+) cities\b/gi)].map((m) => Number(m[1]));
    expect(said.length).toBeGreaterThan(0);
    for (const k of said) expect(k, `about.html says ${k} cities, the list has ${n}`).toBe(n);
  });
});
