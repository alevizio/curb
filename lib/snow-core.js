// CURB · Montréal snow loading (Info-Neige), the pure part shared by the page (lib/snow-ui.js, a classic script), the
// refresh and the alert sender (api/_snow.js, lib/notify-core.js), which import it for its global. No clock, no network.
//
// The Ville de Montréal's Info-Neige API (https://donnees.montreal.ca/dataset/deneigement, CC BY 4.0, credit "Ville de
// Montréal") gives, for each street side it plans (streetSideId = the Géobase double's COTE_RUE_ID), a state and the window
// when parking is banned for the snow loading (startsAt, endsAt). Its documented states:
//   0 ENNEIGÉE (snow covered: an operation started, the side isn't scheduled yet), 1 DÉNEIGÉE (done), 2 PLANIFIÉE (scheduled,
//   with its window), 3 À RE-PLANIFIER and 4 RE-PLANIFIÉE (rescheduled: the documentation gives a window to one of them and
//   none to the other, and contradicts its own names, so CURB goes by whether a window is there), 5 CHARGEMENT EN COURS
//   (loading now, from the blowers' GPS), 9 EN ATTENTE D'INFORMATION, 10 AUCUN.
// A call names only the sides changed since `fromDate`; at the start of an operation every side is set back to 0.
(function (root) {
  const STATES = {
    0: { key: 'snow', en: 'Not scheduled yet', fr: 'Pas encore planifiée' },
    1: { key: 'done', en: 'Snow cleared', fr: 'Déneigée' },
    2: { key: 'planned', en: 'Snow loading planned', fr: 'Chargement planifié' },
    3: { key: 'replan', en: 'To be rescheduled', fr: 'À replanifier' },
    4: { key: 'replan', en: 'Rescheduled', fr: 'Replanifiée' },
    5: { key: 'loading', en: 'Snow loading now', fr: 'Chargement en cours' },
    9: { key: 'wait', en: 'Awaiting information', fr: 'En attente d’information' },
    10: { key: 'none', en: 'No operation', fr: 'Aucune opération' },
  };
  const MIN = 60000;
  const toMin = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? Math.round(t / MIN) : null; };

  /** A side's id from CURB's block (the Géobase's ID_TRC) and its side as the page draws it ('L' | 'R'), as the API writes it. */
  function sideIdOf(trc, lr) {
    const n = Number(trc);
    return Number.isInteger(n) && n > 0 && (lr === 'R' || lr === 'L') ? n * 10 + (lr === 'R' ? 1 : 2) : null;
  }

  /** Apply the API's items over `map` (Map id → [state, startMin|null, endMin|null]). Unknown states and ids are skipped and
   *  counted. → { map, since: the latest updatedAt seen (ISO) or the one passed in, applied, skipped }. */
  function mergeItems(map, items, since = null) {
    let applied = 0, skipped = 0, latest = Date.parse(since || '') || 0;
    for (const it of items || []) {
      const id = Number(it && it.streetSideId), st = Number(it && it.state);
      if (!Number.isInteger(id) || id <= 0 || !STATES[st]) { skipped++; continue; }
      const s = toMin(it.startsAt), e = toMin(it.endsAt);
      map.set(id, [st, s, s != null && e != null && e > s ? e : null]);
      applied++;
      const u = Date.parse(it.updatedAt || '');
      if (Number.isFinite(u) && u > latest) latest = u;
    }
    return { map, since: latest ? new Date(latest).toISOString() : since, applied, skipped };
  }

  // ---- the stored form: sides grouped by (state, window), ids ascending as base-36 steps: about 3 bytes a side ----
  /** Map → [[state, startMin|null, endMin|null, "id0,step,step,…" (base 36)], …] */
  function encodeGroups(map) {
    const groups = new Map();
    for (const [id, [st, s, e]] of map) {
      const k = st + '|' + s + '|' + e;
      if (!groups.has(k)) groups.set(k, { st, s, e, ids: [] });
      groups.get(k).ids.push(id);
    }
    const out = [];
    for (const g of groups.values()) {
      g.ids.sort((a, b) => a - b);
      let prev = 0;
      out.push([g.st, g.s, g.e, g.ids.map((id) => { const d = (id - prev).toString(36); prev = id; return d; }).join(',')]);
    }
    return out.sort((a, b) => a[0] - b[0] || (a[1] || 0) - (b[1] || 0));
  }
  /** encodeGroups' reverse → Map id → [state, startMin|null, endMin|null]. Bad groups are skipped. */
  function decodeGroups(groups) {
    const map = new Map();
    for (const g of groups || []) {
      if (!Array.isArray(g) || !STATES[g[0]] || typeof g[3] !== 'string') continue;
      let id = 0;
      for (const d of g[3] ? g[3].split(',') : []) {
        id += parseInt(d, 36);
        if (Number.isFinite(id)) map.set(id, [g[0], g[1] == null ? null : g[1], g[2] == null ? null : g[2]]);
      }
    }
    return map;
  }

  /** What a side's entry means at `now` (ms): { state, key, phase, start, end } where phase is
   *  'now' (loading, or inside its no parking window), 'soon' (a window ahead), 'past' (its window is over, not marked done
   *  yet), 'done', 'replan' (rescheduled without a window yet), 'snow' (not scheduled yet) or null (nothing to show: 9, 10).
   *  start / end are ms or null. */
  function sideStatus(entry, now) {
    if (!entry) return null;
    const [st, s, e] = entry, key = STATES[st] ? STATES[st].key : null;
    const start = s == null ? null : s * MIN, end = e == null ? null : e * MIN;
    const base = { state: st, key, start, end };
    if (st === 5) return { ...base, phase: 'now' };
    if (st === 1) return { ...base, phase: 'done' };
    if (st === 0) return { ...base, phase: 'snow' };
    if (st === 2 || st === 3 || st === 4) {
      if (start == null || end == null) return { ...base, phase: st === 2 ? 'soon' : 'replan' };
      return { ...base, phase: now < start ? 'soon' : now < end ? 'now' : 'past' };
    }
    return { ...base, phase: null };
  }

  const API = { STATES, MIN, toMin, sideIdOf, mergeItems, encodeGroups, decodeGroups, sideStatus };
  root.SNOW_CORE = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
