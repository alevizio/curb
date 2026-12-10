// scripts/cities/montreal-snow.mjs: the City's static Géobase double → data/montreal/snow.json. Features shaped as the
// 2026-2027 extract writes them (the first one is the file's own first feature).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { sideId, simplify, encodeLine, decodeLine, buildSides } from './montreal-snow.mjs';

const feature = (props, coords, type = 'MultiLineString') => ({ type: 'Feature', properties: { ID_VOIE: 1, DEBUT_ADRESSE: 0, FIN_ADRESSE: 0, TYPE_F: 'rue', SENS_CIR: 0, ...props },
  geometry: { type, coordinates: coords } });
const ADHEMAR = feature({ COTE_RUE_ID: 10100011, ID_TRC: 1010001, NOM_VOIE: 'Adhémar-Mailhiot', NOM_VILLE: 'MTL', DEBUT_ADRESSE: 12323, FIN_ADRESSE: 12335,
  COTE: 'Droite', TYPE_F: 'avenue' }, [[[-73.74184520255032, 45.519662153258416], [-73.74089298647503, 45.51904834490896], [-73.74089213953862, 45.51904780673851],
  [-73.74084460900107, 45.519018479331564], [-73.74080674760128, 45.5190282783688]]]);

describe('sideId', () => {
  it('ID_TRC × 10 + 1 for Droite, 2 for Gauche', () => {
    expect(sideId(1010001, 'Droite')).toBe(10100011);
    expect(sideId('1010001', 'Gauche')).toBe(10100012);
    expect(Number.isNaN(sideId(1010001, 'Centre'))).toBe(true);
  });
});

describe('the line', () => {
  it('simplify drops points within 1.5 m of the line and keeps the ends', () => {
    const pts = [[-73.6, 45.5], [-73.59995, 45.500001], [-73.5999, 45.5]];
    expect(simplify(pts)).toEqual([pts[0], pts[2]]);
    expect(simplify([[-73.6, 45.5], [-73.5995, 45.5003], [-73.599, 45.5]]).length).toBe(3);
  });
  it('encodes to 1e-5 degree steps and decodes to [lat, lng] for Leaflet', () => {
    const ints = encodeLine([[-73.74184, 45.51966], [-73.74089, 45.51905], [-73.74089, 45.51905]]);
    expect(ints).toEqual([-7374184, 4551966, 95, -61]);
    expect(decodeLine(ints)).toEqual([[45.51966, -73.74184], [45.51905, -73.74089]]);
  });
});

describe('buildSides', () => {
  it('keeps the City of Montréal\'s sides with their street, numbers and line; leaves the other island cities out', () => {
    const other = feature({ COTE_RUE_ID: 50000011, ID_TRC: 5000001, NOM_VOIE: 'Sherbrooke', NOM_VILLE: 'WES', COTE: 'Droite' }, [[[-73.6, 45.48], [-73.59, 45.48]]]);
    const r = buildSides([ADHEMAR, other]);
    expect(r.n).toEqual(['avenue Adhémar-Mailhiot']);
    expect(r.s.length).toBe(1);
    expect(r.s[0].slice(0, 4)).toEqual([10100011, 0, 12323, 12335]);
    expect(decodeLine(r.s[0], 4)[0]).toEqual([45.51966, -73.74185]);
    expect(r.counts).toMatchObject({ kept: 1, otherCities: 1, idMismatch: 0 });
  });
  it('a side in two parts is two entries with the same id; a LineString is read too', () => {
    const two = feature({ COTE_RUE_ID: 10100012, ID_TRC: 1010001, NOM_VOIE: 'Adhémar-Mailhiot', NOM_VILLE: 'MTL', COTE: 'Gauche', TYPE_F: 'avenue' },
      [[[-73.741, 45.519], [-73.740, 45.5185]], [[-73.739, 45.518], [-73.738, 45.5175]]]);
    const line = feature({ COTE_RUE_ID: 10100021, ID_TRC: 1010002, NOM_VOIE: 'Saint-Denis', NOM_VILLE: 'MTL', COTE: 'Droite' }, [[-73.57, 45.52], [-73.571, 45.521]], 'LineString');
    const r = buildSides([two, line]);
    expect(r.s.map((e) => e[0])).toEqual([10100012, 10100012, 10100021]);
    expect(r.n).toEqual(['avenue Adhémar-Mailhiot', 'rue Saint-Denis']);
  });
  it('fails loudly when the City\'s file changes shape or its ids stop following ID_TRC', () => {
    expect(() => buildSides([])).toThrow(/no features/);
    expect(() => buildSides([{ properties: { COTE_RUE_ID: 1 }, geometry: null }])).toThrow(/changed shape/);
    const bad = feature({ COTE_RUE_ID: 10100019, ID_TRC: 1010001, NOM_VOIE: 'X', NOM_VILLE: 'MTL', COTE: 'Droite' }, [[[-73.6, 45.5], [-73.59, 45.5]]]);
    expect(() => buildSides([bad])).toThrow(/COTE_RUE_ID/);
  });
});

describe('data/montreal/snow.json as committed', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../../data/montreal/snow.json', import.meta.url), 'utf8'));
  it('has the City\'s sides, sorted, each with a street and a line, under 4 MB', () => {
    expect(d._meta.sides).toBeGreaterThan(60000);
    expect(d._meta.sources[0].license).toBe('CC BY 4.0');
    expect(d.s.every((e, i) => i === 0 || d.s[i - 1][0] <= e[0])).toBe(true);
    expect(d.s.every((e) => typeof d.n[e[1]] === 'string' && e.length >= 8 && e.length % 2 === 0)).toBe(true);
    expect(fs.statSync(new URL('../../data/montreal/snow.json', import.meta.url)).size).toBeLessThan(4 * 1048576);
  });
  it('its lines sit in Montréal', () => {
    for (const e of d.s.filter((_, i) => i % 5000 === 0)) {
      const [lat, lng] = decodeLine(e, 4)[0];
      expect(lat).toBeGreaterThan(45.39); expect(lat).toBeLessThan(45.71);
      expect(lng).toBeGreaterThan(-73.98); expect(lng).toBeLessThan(-73.47);
    }
  });
});
