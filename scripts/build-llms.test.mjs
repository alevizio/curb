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
  it('name the countries the README names (until 2026-12-22 llms.txt stopped at France, eight countries short)', () => {
    const countries = (s) => s.match(/ cities in (the US, [^.]+)\./)[1];
    expect(countries(llms(list))).toBe(countries(fs.readFileSync(ROOT + 'README.md', 'utf8')));
  });
  it('give each city\'s fine as its rules page does (city-pages.mjs aboutPage, "What does a ticket cost?", in Camden a penalty charge notice, in Brisbane a fine)', () => {
    const full = llmsFull(list);
    for (const { id, name, region } of list) {
      const block = full.split(`\n## ${name}, ${region}\n`)[1].split('\n## ')[0];
      const answer = fs.readFileSync(`${ROOT}${id}/about.html`, 'utf8').match(/<h3>What does a (?:ticket|penalty charge notice|fine) cost\?<\/h3>\s*<p>([\s\S]*?)(?: <a |<\/p>)/)[1];
      // a page with no amount says so, and so does the file; every amount a page names is in the file
      if (/^CURB doesn't have the amount/.test(answer)) expect(block, id).not.toMatch(/^Fine: (?!not published)/m);
      else {
        expect(block, id).not.toContain('not published');
        for (const amount of (answer.match(/(?:[$€£]|SEK |DKK )\d[\d.,]*/g) || []).map((a) => a.replace(/[.,]+$/, ''))) expect(block, `${id}: ${amount}`).toContain(amount);
      }
    }
  });
  it('have no em or en dashes (but a license\'s own name, "Open Government Licence – Toronto")', () => {
    expect((llms(list) + llmsFull(list)).replace(/\(license: [^)]*\)/g, '')).not.toMatch(/[–—]/);
  });
});
