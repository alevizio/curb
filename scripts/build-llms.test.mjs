import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cities, llms, llmsFull } from './build-llms.mjs';
import { PUBLIC } from './cities/public.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

describe('llms.txt and llms-full.txt', () => {
  const list = cities();
  it('are what a fresh build writes (run npm run build:llms)', () => {
    expect(fs.readFileSync(ROOT + 'llms.txt', 'utf8')).toBe(llms(list));
    expect(fs.readFileSync(ROOT + 'llms-full.txt', 'utf8')).toBe(llmsFull(list));
  });
  it('name every public city with its map, rules page and JSON', () => {
    const short = llms(list), full = llmsFull(list);
    for (const id of PUBLIC) {
      expect(short).toContain(`https://curb.guide/${id}/about`);
      expect(short).toContain(`https://curb.guide/data/${id}/city.json`);
      expect(full).toContain(`Map: https://curb.guide/${id}.`);
    }
    expect(short).toContain(`maps for ${PUBLIC.length + 2} cities`);
  });
  it('have no em or en dashes (but a license\'s own name, "Open Government Licence – Toronto")', () => {
    expect((llms(list) + llmsFull(list)).replace(/\(license: [^)]*\)/g, '')).not.toMatch(/[–—]/);
  });
});
