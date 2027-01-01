// A source that is down keeps the last snapshot (exit 0, one warning); a source that changed shape still fails.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SourceDown, sourceDown, keepSnapshot } from './source-down.mjs';

// What DataSF's grouped citation query did on 1 Jan 2027: no headers for 5 minutes, four times.
const headersTimeout = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_HEADERS_TIMEOUT' } });

describe('sourceDown', () => {
  it('counts no answer, a timeout and a 429/5xx as the source being down', () => {
    expect(sourceDown(headersTimeout())).toBe(true);
    expect(sourceDown(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))).toBe(true);
    expect(sourceDown(new SourceDown(503))).toBe(true);
    expect(sourceDown(new SourceDown(500))).toBe(true);
  });
  it('never counts a 4xx or a bug of ours', () => {
    expect(sourceDown(new Error('400 {"message":"no such column: violation_desc"}'))).toBe(false);
    expect(sourceDown(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(sourceDown(new SyntaxError('Unexpected token'))).toBe(false);
    expect(sourceDown(undefined)).toBe(false);
  });
});

describe('keepSnapshot', () => {
  const dir = mkdtempSync(join(tmpdir(), 'curb-snap-'));
  const snap = pathToFileURL(join(dir, 'stats.json'));
  writeFileSync(snap, JSON.stringify({ _meta: { generated: '2026-12-01T17:40:00.000Z' } }));
  const run = (url, e) => { const out = { warned: [], code: null }; keepSnapshot(url, 'build:stats', e, { exit: (c) => { out.code = c; }, warn: (m) => out.warned.push(m) }); return out; };

  it('keeps the snapshot and exits 0 when DataSF is down', () => {
    const out = run(snap, headersTimeout());
    expect(out.code).toBe(0);
    expect(out.warned).toHaveLength(1);
    expect(out.warned[0]).toMatch(/^::warning::build:stats: DataSF unavailable \(UND_ERR_HEADERS_TIMEOUT\), kept the snapshot from 2026-12-01/);
  });
  it('still fails on a source that changed shape', () => {
    const e = new Error('400 bad column');
    expect(() => run(snap, e)).toThrow(e);
  });
  it('still fails when there is no snapshot to keep', () => {
    const e = new SourceDown(503);
    expect(() => run(pathToFileURL(join(dir, 'none.json')), e)).toThrow(e);
  });
});
