// Tests for the live-city lookup behind "Request a city" (api/_live-cities.js): which names count as a city CURB already
// has, and that its list and name folding stay in step with the public list and the issue filer.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { LIVE, PLACES, liveCity, nearRegion } from './_live-cities.js';
import { PUBLIC } from '../scripts/cities/public.mjs';
import { regionCode, cityKey, PLACES as REGIONS } from '../scripts/cities/city-requests.mjs';

const id = (city, region) => liveCity(city, region)?.id ?? null;

describe('the live list', () => {
  it('is San Francisco, Boston (built by hand) and exactly the public cities', () => {
    expect(LIVE.map((c) => c.id).sort()).toEqual(['sf', 'boston', ...PUBLIC].sort());
  });
  it('leaves out a city that is built but not public: a request for it is still a request', () => {
    const previews = Object.values(globalThis.CITY_CONFIGS).filter((c) => !PUBLIC.includes(c.id));
    for (const c of previews) expect(id(c.name, c.region), c.id).toBe(null);
  });
  it('knows every live city\'s state or province by the code the issue filer uses', () => {
    for (const c of LIVE) expect(c.code, c.id).toBe(regionCode(c.region));
  });
  it('folds a name the way the issue filer does', () => {
    for (const c of LIVE) expect(c.keys.has(cityKey(c.name)), c.id).toBe(true);
    expect(id('St. Paul', 'Minnesota')).toBe('saint-paul');
  });
});

describe('a community on a live map', () => {
  const FLORENCE = { id: 'la-county', name: 'Florence-Graham', url: '/la-county', map: 'LA County' };
  it('is one of that map\'s neighborhoods (or their borough), and never shares a name with a live city', () => {
    for (const p of PLACES) {
      const hoods = JSON.parse(fs.readFileSync(new URL(`../data/${p.id}/city.json`, import.meta.url), 'utf8')).neighborhoods
        .flatMap((h) => [h.name, h.borough]).filter(Boolean);
      expect(hoods, p.name).toContain(p.hood);
      expect(LIVE.some((c) => c.keys.has([...p.keys][0])), p.name).toBe(false);
    }
  });
  it('is answered with its own name and the map it is on', () => {
    expect(liveCity('Florence Graham', 'Ca')).toEqual(FLORENCE);   // the request of 2026-11-11, as typed
    for (const [city, region] of [['Florence-Graham', ''], ['florence graham, CA', ''], ['Florence Graham California', ''], ['Florence-Graham', 'CA, USA']]) {
      expect(liveCity(city, region), `${city} | ${region}`).toEqual(FLORENCE);
    }
    expect(liveCity('Florence-Firestone')).toEqual({ ...FLORENCE, name: 'Florence-Firestone' });
    expect(liveCity('East LA', 'California')).toEqual({ ...FLORENCE, name: 'East LA' });
    expect(liveCity('East Los Angeles')?.name).toBe('East Los Angeles');
    expect(liveCity('Los Nietos', 'CA')?.map).toBe('LA County');
    expect(liveCity('Hacienda Heights')?.id).toBe('la-county');
  });
  it('a New York City borough is answered with the New York City map', () => {
    const QUEENS = { id: 'new-york', name: 'Queens', url: '/new-york', map: 'New York City' };
    expect(liveCity('Queens', 'New York')).toEqual(QUEENS);   // the request of 2026-12-03 (issue #78)
    for (const [city, region] of [['Queens', 'NY'], ['Queens, NY', ''], ['queens new york', ''], ['Queens', 'New York, USA']]) {
      expect(liveCity(city, region), `${city} | ${region}`).toEqual(QUEENS);
    }
    expect(liveCity('Brooklyn', 'NY')?.name).toBe('Brooklyn');
    expect(liveCity('The Bronx')?.map).toBe('New York City');
    expect(liveCity('Bronx, NY')?.name).toBe('Bronx');
    expect(liveCity('Manhattan', 'New York')?.id).toBe('new-york');
    expect(liveCity('New York', 'NY')).toEqual({ id: 'new-york', name: 'New York City', url: '/new-york' });
  });
  it('a borough\'s name in another state, or Staten Island, is a request like any other', () => {
    expect(id('Manhattan', 'Kansas')).toBeNull();
    expect(id('Manhattan, KS')).toBeNull();
    expect(id('Brooklyn', 'Michigan')).toBeNull();
    expect(id('Brooklyn Park', 'MN')).toBeNull();
    expect(id('Staten Island', 'NY')).toBeNull();
  });
  it('a city keeps its own answer, with no map named', () => {
    expect(liveCity('LA County', 'California')).toEqual({ id: 'la-county', name: 'Unincorporated LA County', url: '/la-county' });
    expect(liveCity('Los Angeles', 'CA')).toEqual({ id: 'los-angeles', name: 'Los Angeles', url: '/los-angeles' });
  });
  it('the same name elsewhere, a city the map only borders, or part of a name is a request like any other', () => {
    expect(id('Willowbrook', 'Illinois')).toBeNull();
    expect(id('Florence', 'CA')).toBeNull();
    expect(id('Florence Graham', 'Texas')).toBeNull();
    expect(id('Whittier', 'CA')).toBeNull();
    expect(id('Arcadia', 'CA')).toBeNull();
    expect(id('San Gabriel', 'CA')).toBeNull();
    expect(id('South San Gabriel', 'CA')).toBeNull();
    expect(id('Rowland Heights Park')).toBeNull();
  });
});

describe('liveCity', () => {
  it('finds a live city by its name and state, however they are typed', () => {
    expect(liveCity('Paterson', 'New jersey')).toEqual({ id: 'paterson', name: 'Paterson', url: '/paterson' });
    for (const [city, region] of [['paterson', 'NJ'], ['PATERSON', 'N.J.'], ['Paterson, NJ', ''], ['Paterson NJ', ''],
      ['Paterson, New Jersey, USA', ''], ['Paterson', 'USA'], ['Paterson', 'New Jersey, United States']]) {
      expect(id(city, region), `${city} | ${region}`).toBe('paterson');
    }
    expect(id('Montreal', 'Québec')).toBe('montreal');
    expect(id('Montréal', 'Canada')).toBe('montreal');
    expect(id('Toronto', 'Ontario, Canada')).toBe('toronto');
    expect(liveCity('Boston', 'MA')).toEqual({ id: 'boston', name: 'Boston', url: '/boston' });
    expect(id('boston, massachusetts')).toBe('boston');
    expect(id('Boston', 'Lincolnshire')).toBeNull();
    expect(liveCity('Lodi', 'NJ')).toEqual({ id: 'lodi', name: 'Lodi', url: '/lodi' });   // public since 2026-11-19
    expect(id('Lodi Nj')).toBe('lodi');                                                  // the request that started it
    expect(id('Lodi', 'California')).toBeNull();                                         // a different Lodi
  });
  it('San Francisco is the home page', () => {
    expect(liveCity('San Francisco', 'CA')).toEqual({ id: 'sf', name: 'San Francisco', url: '/' });
    expect(id('SF')).toBe('sf');
  });
  it('knows the short names people type', () => {
    expect(id('NYC')).toBe('new-york');
    expect(id('New York', 'New York')).toBe('new-york');
    expect(id('Philly', 'PA')).toBe('philadelphia');
    expect(id('LA')).toBe('los-angeles');
    expect(id('LA County', 'California')).toBe('la-county');
    expect(id('Washington, DC')).toBe('washington-dc');
    expect(id('Washington', 'D.C.')).toBe('washington-dc');
  });
  it('a name with no state is the live city', () => {
    expect(id('Glendale')).toBe('glendale');
    expect(id('Oakland', '')).toBe('oakland');
  });
  it('the same name in another state, or a longer name, is a request like any other', () => {
    expect(id('Glendale', 'Arizona')).toBeNull();
    expect(id('Glendale, AZ')).toBeNull();
    expect(id('Washington', 'Pennsylvania')).toBeNull();
    expect(id('Paterson', 'Canada')).toBeNull();
    expect(id('Oakland Park', 'Florida')).toBeNull();
    expect(id('Oakland Park')).toBeNull();
    expect(id('West Sacramento', 'CA')).toBeNull();
    expect(id('Portland', 'Oregon')).toBeNull();
    expect(id('')).toBeNull();
  });
  it('a city in Spain is found by its country or region in the languages people type them in', () => {
    for (const [city, region] of [['Barcelona', ''], ['Barcelona', 'Spain'], ['Barcelona', 'España'], ['Barcelona, Espanya', ''], ['Barcelona', 'ES'],
      ['Barcelona', 'Catalunya'], ['Barcelona', 'Cataluña, España'], ['Barcelona, Catalonia, Spain', ''], ['Barcelona Spain', ''], ['Barcelona', 'Barcelona']]) {
      expect(id(city, region), `${city} | ${region}`).toBe('barcelona');
    }
    expect(id('Barcelona', 'Venezuela')).toBeNull();
    expect(id('Barcelona', 'Anzoátegui')).toBeNull();
    expect(id('Bilbao', 'Spain')).toBeNull();   // Madrid until 2026-12-15, when it got its map
  });
  it('Camden is found with its country or London, never by its name alone: Camden, New Jersey is a request like any other', () => {
    for (const [city, region] of [['Camden', 'UK'], ['Camden', 'United Kingdom'], ['Camden', 'London'], ['Camden, London', ''], ['Camden London', ''],
      ['Camden', 'England'], ['Camden, London, UK', ''], ['Camden', 'Greater London']]) {
      expect(id(city, region), `${city} | ${region}`).toBe('camden');
    }
    expect(id('Camden', '')).toBeNull();
    expect(id('Camden', 'NJ')).toBeNull();
    expect(id('Camden', 'New Jersey')).toBeNull();
    expect(id('London', 'UK')).toBeNull();   // all of London is more than Camden
  });
  it('Stockholm, a preview, is a request like any other; once public it is found by its country or county, in Swedish or English', () => {
    const live = PUBLIC.includes('stockholm');
    for (const [city, region] of [['Stockholm', ''], ['Stockholm', 'Sweden'], ['Stockholm', 'Sverige'], ['Stockholm, Sverige', ''], ['Stockholm', 'SE'],
      ['Stockholm', 'Stockholms län'], ['Stockholm, Stockholm, Sweden', ''], ['Stockholm Sweden', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(live ? 'stockholm' : null);
    }
    expect(id('Stockholm', 'Wisconsin')).toBeNull();   // Stockholm, WI
    expect(id('Göteborg', 'Sverige')).toBeNull();
  });
  it('Amsterdam, Den Haag and Gent are found by their names in Dutch, English and French, their country or province', () => {
    for (const [city, region, want] of [['Amsterdam', '', 'amsterdam'], ['Amsterdam', 'Netherlands', 'amsterdam'], ['Amsterdam', 'Nederland', 'amsterdam'],
      ['Amsterdam, NL', '', 'amsterdam'], ['Amsterdam', 'Noord-Holland', 'amsterdam'], ['Den Haag', '', 'den-haag'], ['The Hague', 'Netherlands', 'den-haag'],
      ["'s-Gravenhage", '', 'den-haag'], ['La Haye', 'Pays-Bas', 'den-haag'], ['The Hague', 'Zuid-Holland', 'den-haag'], ['Gent', '', 'gent'],
      ['Ghent', 'Belgium', 'gent'], ['Gent', 'België', 'gent'], ['Gand', 'Belgique', 'gent'], ['Ghent', 'East Flanders', 'gent'], ['Gent, Vlaanderen', '', 'gent']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes(want) ? want : null);
    }
    expect(id('Amsterdam', 'NY')).toBeNull();   // Amsterdam, New York
    expect(id('Ghent', 'Kentucky')).toBeNull();
    expect(id('Rotterdam', 'Netherlands')).toBe(PUBLIC.includes('rotterdam') ? 'rotterdam' : null);
    expect(id('Rotterdam', 'Zuid-Holland')).toBe(PUBLIC.includes('rotterdam') ? 'rotterdam' : null);
    expect(id('Utrecht', 'Utrecht')).toBe(PUBLIC.includes('utrecht') ? 'utrecht' : null);
    expect(id('Rotterdam', 'NY')).toBeNull();   // Rotterdam, New York
  });
  it('Brussels is found by its names in French, Dutch and English, its country or its Region', () => {
    for (const [city, region] of [['Brussels', ''], ['Bruxelles', ''], ['Brussel', ''], ['Brussels', 'Belgium'], ['Bruxelles', 'Belgique'],
      ['Brussel', 'België'], ['Bruxelles, Belgique', ''], ['Brussels', 'Brussels-Capital Region'], ['Bruxelles', 'Région de Bruxelles-Capitale'],
      ['Brussel', 'Brussels Hoofdstedelijk Gewest'], ['Brussels', 'Brussels'], ['Brussels-Capital Region', ''], ['Région de Bruxelles-Capitale', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('brussels') ? 'brussels' : null);
    }
    expect(id('Brussels', 'Wisconsin')).toBeNull();   // Brussels, WI
    expect(id('Brussels', 'Ontario')).toBeNull();
    expect(id('Antwerpen', 'België')).toBeNull();
  });
  it('Valencia and Madrid are found by their names in Spanish, Valencian and English, their country or autonomous community', () => {
    for (const [city, region, want] of [['Valencia', '', 'valencia'], ['València', '', 'valencia'], ['Valencia', 'Spain', 'valencia'],
      ['València', 'Espanya', 'valencia'], ['Valencia, España', '', 'valencia'], ['Valencia', 'Comunitat Valenciana', 'valencia'],
      ['Valencia', 'Comunidad Valenciana, España', 'valencia'], ['València', 'País Valencià', 'valencia'], ['Valencia', 'Valencia', 'valencia'],
      ['Valencia Spain', '', 'valencia'], ['Madrid', '', 'madrid'], ['Madrid', 'Spain', 'madrid'], ['Madrid', 'España', 'madrid'],
      ['Madrid, ES', '', 'madrid'], ['Madrid', 'Comunidad de Madrid', 'madrid'], ['Madrid', 'Community of Madrid, Spain', 'madrid'], ['Madrid', 'Madrid', 'madrid']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes(want) ? want : null);
    }
    expect(id('Valencia', 'Venezuela')).toBeNull();
    expect(id('Valencia', 'Carabobo')).toBeNull();
    expect(id('Valencia', 'CA')).toBeNull();   // Valencia, California
    expect(id('Madrid', 'Iowa')).toBeNull();
    expect(id('Madrid', 'NM')).toBeNull();
    expect(id('Sevilla', 'España')).toBeNull();
  });
  it('Strasbourg, Rennes and Paris are found by their country, département or region, in French, English or German', () => {
    for (const [city, region, want] of [['Paris', '', 'paris'], ['Paris', 'France', 'paris'], ['Paris, France', '', 'paris'], ['Paris', 'FR', 'paris'],
      ['Paris', 'Île-de-France', 'paris'], ['Paris France', '', 'paris'], ['Strasbourg', '', 'strasbourg'], ['Strasbourg', 'Bas-Rhin', 'strasbourg'],
      ['Strasbourg', 'Alsace', 'strasbourg'], ['Strasbourg, Grand Est', '', 'strasbourg'], ['Straßburg', 'Frankreich', 'strasbourg'], ['Rennes', '', 'rennes'],
      ['Rennes', 'Bretagne', 'rennes'], ['Rennes', 'Ille-et-Vilaine', 'rennes'], ['Rennes, Brittany', '', 'rennes']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes(want) ? want : null);
    }
    expect(id('Paris', 'Texas')).toBeNull();   // Paris, TX
    expect(id('Paris', 'Ontario')).toBeNull();
    expect(id('Lyon', 'France')).toBeNull();
  });
  it('Florence is found as Firenze, by Tuscany or Italy, and never for an American Florence', () => {
    for (const [city, region] of [['Florence', ''], ['Firenze', ''], ['Florence', 'Italy'], ['Florence, Italia', ''], ['Florence Italy', ''], ['Firenze', 'Toscana'],
      ['Florence', 'Tuscany'], ['Florence', 'FI'], ['Florenz', 'Italien'], ['Florencia', 'Italia']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('florence') ? 'florence' : null);
    }
    for (const [city, region] of [['Florence', 'SC'], ['Florence', 'Alabama'], ['Florence', 'Kentucky'], ['Florence, OR', ''], ['Florence', 'Arizona']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Florence Graham', 'CA')).toBe('la-county');   // the LA County community keeps its map
    expect(id('Pisa', 'Italy')).toBeNull();
  });
  it('Lisbon is found as Lisboa, by Portugal, and never for an American Lisbon', () => {
    for (const [city, region] of [['Lisbon', ''], ['Lisboa', ''], ['Lisbon', 'Portugal'], ['Lisbon, Portugal', ''], ['Lisbon Portugal', ''], ['Lisboa', 'Lisboa'],
      ['Lisbon', 'PT'], ['Lissabon', 'Portugal'], ['Lisbonne', 'Portugal'], ['Lisbona', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('lisbon') ? 'lisbon' : null);
    }
    for (const [city, region] of [['Lisbon', 'OH'], ['Lisbon', 'Maine'], ['Lisbon, NH', ''], ['Lisbon', 'Connecticut'], ['Lisbon', 'North Dakota']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Porto', 'Portugal')).toBeNull();
  });
  it('Vienna is found as Wien, by Austria, and never for an American Vienna', () => {
    for (const [city, region] of [['Vienna', ''], ['Wien', ''], ['Vienna', 'Austria'], ['Vienna, Austria', ''], ['Wien', 'Österreich'], ['Wien', 'Wien'],
      ['Vienna', 'AT'], ['Vienne', 'Autriche'], ['Viena', 'Austria']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('vienna') ? 'vienna' : null);
    }
    for (const [city, region] of [['Vienna', 'VA'], ['Vienna', 'Virginia'], ['Vienna, VA', ''], ['Vienna', 'Ohio'], ['Vienna', 'WV']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Graz', 'Austria')).toBeNull();
  });
  it('Prague is found as Praha, by the Czech Republic or Czechia, and never for Prague, Oklahoma or Nebraska', () => {
    for (const [city, region] of [['Prague', ''], ['Praha', ''], ['Prague', 'Czech Republic'], ['Praha', 'Česko'], ['Prague, Czechia', ''],
      ['Prag', 'Tschechien'], ['Praga', 'Chequia'], ['Prague', 'CZ'], ['Praha', 'Hlavní město Praha']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('prague') ? 'prague' : null);
    }
    for (const [city, region] of [['Prague', 'OK'], ['Prague', 'Oklahoma'], ['Prague, NE', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Brno', 'Czech Republic')).toBeNull();
  });
  it('São Paulo is found with or without its accents, by Brazil or its state, and as Sampa; no other Brazilian city', () => {
    for (const [city, region] of [['São Paulo', ''], ['Sao Paulo', ''], ['São Paulo', 'SP'], ['Sao Paulo', 'Brasil'], ['São Paulo, Brazil', ''], ['São Paulo, SP', ''],
      ['Sampa', ''], ['São Paulo', 'São Paulo'], ['Sao Paulo', 'Brazil'], ['São Paulo', 'BR']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('sao-paulo') ? 'sao-paulo' : null);
    }
    expect(id('Rio de Janeiro', 'Brazil')).toBeNull();
    expect(id('Campinas', 'SP')).toBeNull();
  });
  it('Copenhagen is found as København, by Denmark, and never for Copenhagen, New York', () => {
    for (const [city, region] of [['Copenhagen', ''], ['København', ''], ['Kobenhavn', ''], ['Copenhagen', 'Denmark'], ['Copenhagen, Denmark', ''],
      ['København', 'Danmark'], ['Copenhagen', 'DK'], ['Kopenhagen', 'Dänemark'], ['Copenhague', 'Dinamarca'], ['Copenhagen', 'Hovedstaden']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('copenhagen') ? 'copenhagen' : null);
    }
    for (const [city, region] of [['Copenhagen', 'NY'], ['Copenhagen', 'New York'], ['Copenhagen, NY', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Aarhus', 'Denmark')).toBeNull();
  });
  it('Malmö is found as Malmo (without its dots), Malmø or Malmoe, by Sweden or Skåne, and never for Malmo, Nebraska or Minnesota', () => {
    for (const [city, region] of [['Malmö', ''], ['Malmo', ''], ['MALMO', ''], ['Malmø', ''], ['Malmoe', ''], ['Malmö', 'Sweden'], ['Malmo, Sweden', ''],
      ['Malmö', 'Sverige'], ['Malmo', 'SE'], ['Malmö', 'Skåne'], ['Malmo', 'Skane'], ['Malmö', 'Skåne län'], ['Malmö, Skåne, Sverige', ''], ['Malmo Sweden', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('malmo') ? 'malmo' : null);
    }
    for (const [city, region] of [['Malmo', 'NE'], ['Malmo', 'Nebraska'], ['Malmo, NE', ''], ['Malmo', 'Minnesota'], ['Malmo, MN', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Lund', 'Skåne')).toBeNull();
  });
  it('Geneva is found as Genève, Genf or Ginevra, by Switzerland or its canton, and never for an American Geneva', () => {
    for (const [city, region] of [['Geneva', ''], ['Genève', ''], ['Geneve', ''], ['Geneva', 'Switzerland'], ['Geneva, Switzerland', ''], ['Geneva Switzerland', ''],
      ['Genève', 'Suisse'], ['Genf', 'Schweiz'], ['Ginevra', 'Svizzera'], ['Geneva', 'CH'], ['Geneva', 'GE'], ['Genève', 'Canton de Genève']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('geneva') ? 'geneva' : null);
    }
    for (const [city, region] of [['Geneva', 'IL'], ['Geneva', 'New York'], ['Geneva, NY', ''], ['Geneva', 'Ohio'], ['Geneva', 'Alabama'], ['Lake Geneva', 'WI']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Lausanne', 'Switzerland')).toBeNull();
  });
  it('Brisbane is found by Australia or Queensland, and never for Brisbane, California', () => {
    for (const [city, region] of [['Brisbane', ''], ['Brisbane', 'Australia'], ['Brisbane, Australia', ''], ['Brisbane QLD', ''], ['Brisbane', 'Queensland'],
      ['Brisbane', 'QLD'], ['Brissie', ''], ['Brisbane', 'AU']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('brisbane') ? 'brisbane' : null);
    }
    for (const [city, region] of [['Brisbane', 'CA'], ['Brisbane', 'California'], ['Brisbane, CA', '']]) expect(id(city, region), `${city} | ${region}`).toBeNull();
    // (another Australian city is a request like any other; Melbourne is its own map since 2026-12-16, below)
    expect(id('Adelaide', 'Australia')).toBeNull();
    // (another city in Queensland is a request like any other; the Gold Coast is its own map since 2026-12-16, below)
    expect(id('Sunshine Coast', 'Queensland')).toBeNull();
  });
  it('Sydney is found by Australia or New South Wales, and never for Sydney, Nova Scotia', () => {
    for (const [city, region] of [['Sydney', ''], ['Sydney', 'Australia'], ['Sydney, Australia', ''], ['Sydney NSW', ''], ['Sydney', 'New South Wales'],
      ['Sydney', 'NSW'], ['Sydney', 'AU']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('sydney') ? 'sydney' : null);
    }
    for (const [city, region] of [['Sydney', 'NS'], ['Sydney', 'Nova Scotia'], ['Sydney, NS', ''], ['Sydney', 'Canada']]) expect(id(city, region), `${city} | ${region}`).toBeNull();
    expect(id('Newcastle', 'New South Wales')).toBeNull();
  });
  it('Perth is found by Australia or Western Australia, and never for Perth, Scotland or Perth, Ontario', () => {
    for (const [city, region] of [['Perth', ''], ['Perth', 'Australia'], ['Perth, Australia', ''], ['Perth WA', ''], ['Perth', 'Western Australia'],
      ['Perth', 'WA'], ['Perth', 'AU']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('perth') ? 'perth' : null);
    }
    for (const [city, region] of [['Perth', 'Scotland'], ['Perth', 'UK'], ['Perth, Scotland', ''], ['Perth', 'Ontario'], ['Perth, ON', ''], ['Perth', 'Canada']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Fremantle', 'Western Australia')).toBeNull();
  });
  it('the Gold Coast is found by Australia or Queensland, and never for Chicago\'s or Long Island\'s Gold Coast', () => {
    for (const [city, region] of [['Gold Coast', ''], ['Gold Coast', 'Australia'], ['Gold Coast, Australia', ''], ['Gold Coast QLD', ''], ['Gold Coast', 'Queensland'],
      ['Gold Coast', 'QLD'], ['Gold Coast', 'AU'], ['City of Gold Coast', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('gold-coast') ? 'gold-coast' : null);
    }
    for (const [city, region] of [['Gold Coast', 'Illinois'], ['Gold Coast', 'IL'], ['Gold Coast, Chicago', ''], ['Gold Coast', 'New York'], ['Gold Coast, NY', ''], ['Gold Coast', 'Ghana']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Brisbane', 'Queensland')).toBe('brisbane');
    expect(id('Tweed Heads', 'New South Wales')).toBeNull();
  });
  it('Darwin is found by Australia or the Northern Territory, and never for Darwin, Minnesota or California', () => {
    for (const [city, region] of [['Darwin', ''], ['Darwin', 'Australia'], ['Darwin, Australia', ''], ['Darwin NT', ''], ['Darwin', 'Northern Territory'],
      ['Darwin', 'NT'], ['Darwin', 'AU'], ['City of Darwin', ''], ['Darwin CBD', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('darwin') ? 'darwin' : null);
    }
    for (const [city, region] of [['Darwin', 'MN'], ['Darwin', 'Minnesota'], ['Darwin, MN', ''], ['Darwin', 'CA'], ['Darwin', 'California']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Palmerston', 'NT')).toBeNull();
    expect(id('Alice Springs', 'Northern Territory')).toBeNull();
  });
  it('Casey is found by Australia or Victoria, never by its name alone, and never for Casey, Illinois or the Canberra suburb', () => {
    for (const [city, region] of [['Casey', 'Australia'], ['Casey, Australia', ''], ['Casey VIC', ''], ['Casey', 'Victoria'], ['Casey', 'VIC'], ['Casey', 'AU'],
      ['City of Casey', 'Victoria'], ['Casey', 'Melbourne']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('casey') ? 'casey' : null);
    }
    for (const [city, region] of [['Casey', ''], ['Casey', 'IL'], ['Casey', 'Illinois'], ['Casey, IL', ''], ['Casey', 'ACT'], ['Casey', 'Australian Capital Territory']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Frankston', 'VIC')).toBeNull();
  });
  it('Melbourne is found by Australia or Victoria, and never for Melbourne, Florida', () => {
    for (const [city, region] of [['Melbourne', ''], ['Melbourne', 'Australia'], ['Melbourne, Australia', ''], ['Melbourne VIC', ''], ['Melbourne', 'Victoria'],
      ['Melbourne', 'VIC'], ['Melbourne', 'AU'], ['City of Melbourne', '']]) {
      expect(id(city, region), `${city} | ${region}`).toBe(PUBLIC.includes('melbourne') ? 'melbourne' : null);
    }
    for (const [city, region] of [['Melbourne', 'FL'], ['Melbourne', 'Florida'], ['Melbourne, FL', ''], ['Melbourne Beach', 'FL'], ['Melbourne', 'Arkansas'], ['Melbourne', 'Iowa']]) {
      expect(id(city, region), `${city} | ${region}`).toBeNull();
    }
    expect(id('Geelong', 'Victoria')).toBeNull();
    expect(id('Victoria', 'BC')).toBeNull();
  });
  it('a state or province typed a letter or two off is still the live city\'s (issue #80, "Califirnia")', () => {
    expect(id('Los angeles', 'Califirnia')).toBe('los-angeles');
    expect(id('Los angeles, Califirnia')).toBe('los-angeles');
    expect(id('Boston', 'Massachusets')).toBe('boston');
    expect(id('Paterson', 'New Jersy')).toBe('paterson');
    expect(id('Montreal', 'Quebc')).toBe('montreal');
    expect(id('Glendale', 'Arizona')).toBeNull();
    expect(id('Glendale', 'Califxyzia')).toBeNull();
    expect(id('Paterson', 'NY')).toBeNull();
  });
  it('no real state or province is close enough to pass for a live city\'s', () => {
    const fold = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
    const live = [...new Set(LIVE.map((c) => fold(c.region)))];
    for (const name of Object.values(REGIONS).map(fold)) {
      for (const r of live) if (name !== r) expect(nearRegion(name, r), `${name} ~ ${r}`).toBe(false);
    }
  });
});
