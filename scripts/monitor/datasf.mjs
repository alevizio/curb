// San Francisco's open data server (data.sf.gov) failing on its own, told apart from a bug of ours, for the checks a release
// goes through (verify.yml). When it fails, the map shows its saved copy and says so, so a release doesn't wait for it (owner,
// 2027-01-01): the checks report it as a warning. Only a 5xx, or an answer slower than the map waits for. A 4xx is a request of
// ours it refused, and stays a failure. The nightly check of the live site (browser.mjs without --strict) still fails on both.

const WAIT_MS = 4900; // index.html CITY_WAIT is 5 s: after that the map turns to its saved copy
const atCity = (url) => { try { return new URL(url).hostname === 'data.sf.gov'; } catch { return false; } };

/** An answer from data.sf.gov that says its server failed. */
export const cityDown = (url, status) => atCity(url) && status >= 500;

/** Chrome's own console line about such an answer. */
export const cityDownLine = (text, url) => atCity(url) && /^Failed to load resource: the server responded with a status of 5\d\d\b/.test(text);

/** The page's message when it shows the saved copy (index.html BAKED_NOTICE). */
export const SAVED_RULES = /^The city's data isn't answering, so the map shows CURB's saved rules from /;

/** Watches a puppeteer page. down() says how the city's server failed it so far, or '' when it didn't. */
export function watchCity(page) {
  const waiting = new Map();
  let seen = '';
  page.on('request', (r) => { if (atCity(r.url())) waiting.set(r, Date.now()); });
  page.on('requestfailed', (r) => waiting.delete(r)); // dropped, as when the page leaves for another city
  page.on('response', (res) => {
    const r = res.request();
    if (!waiting.has(r)) return;
    const ms = Date.now() - waiting.get(r);
    waiting.delete(r);
    if (cityDown(res.url(), res.status())) seen ||= `HTTP ${res.status()}`;
    else if (ms >= WAIT_MS) seen ||= `an answer after ${Math.round(ms / 1000)} s`;
  });
  return { down: () => seen || ([...waiting.values()].some((t) => Date.now() - t >= WAIT_MS) ? 'no answer' : '') };
}
