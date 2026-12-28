#!/usr/bin/env node
/* Reproduit les chiffres des articles : projects/<projet>/results.json. Une expérience par processus, 4 au plus à la fois. */
const { execFile } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const A = require('../projects'), E = A.models.aeb, S = E.DEFAULT_SYS, N = 20000;
const oddWith = o => { const c = structuredClone(E.ODD); for (const k in o) Object.assign(c[k], o[k]); return c; };
const OPEN = oddWith({ gap: { mu: 200, sd: 0.1, hi: 300 } }); // véhicules garés trop loin pour masquer
const MILD = oddWith({ v0: { mu: 32, sd: 5 } });               // circulation apaisée : échecs rares
const mc = (kind, sys, odd = E.ODD, n = N) => { const r = E.probability(kind, sys, odd, null, n, 9); return { p: r.p, ci: 1.96 * r.se }; };
const range = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => +(a + i * d).toFixed(2));
const compare = (name, kind, sys, odd = E.ODD, n = N) => { const a = E.attack(kind, sys, odd), i = E.probability(kind, sys, odd, a.z);
  return { name, kind, beta: a.beta, form: A.phi(a.beta), is: { p: i.p, ci: 1.96 * i.se }, mc: mc(kind, sys, odd, n), evals: a.evals }; };
const X = {
  ttcMasked: () => range(0.8, 2.8, 0.2).map(ttc => ({ ttc, hit: mc('hit', { ...S, ttc }), ghost: mc('ghost', { ...S, ttc }) })),
  ttcOpen: () => range(0.8, 2.8, 0.2).map(ttc => ({ ttc, hit: mc('hit', { ...S, ttc }, OPEN) })),
  lag: () => range(0.1, 0.8, 0.1).map(lag => ({ lag, hit: mc('hit', { ...S, lag }), ghost: mc('ghost', { ...S, lag }) })),
  methods: () => [compare('origine', 'hit', S), compare('origine', 'ghost', S), compare('TTC 1,0 s', 'ghost', { ...S, ttc: 1 }), compare('TTC 1,8 s', 'hit', { ...S, ttc: 1.8 }), compare('TTC 1,8 s', 'ghost', { ...S, ttc: 1.8 })],
  rare: () => [compare('32 km/h', 'hit', { ...S, ttc: 1.6, lag: 0.2 }, MILD, 100000)],
  seeds: () => ['hit', 'ghost'].map(kind => ({ kind, betas: range(1, 10, 1).map(seed => E.attack(kind, S, E.ODD, { seed }).beta) })),
  point: () => ['hit', 'ghost'].map(kind => { const a = E.attack(kind, S); return { kind, z: a.z, s: E.toScenario(kind, a.z) }; })
};
// Autres projets : comparaison des méthodes au réglage d'origine, puis balayages d'un paramètre (système ou hypothèse).
const SWEEPS = {
  acc: { h: [{ k: 'h', v: range(0.6, 2.4, 0.2) }], hkv: [{ k: 'h', v: range(0.6, 2.4, 0.2), sys: { kv: 1.2 } }], delay: [{ k: 'delay', v: range(0, 0.8, 0.1) }] },
  voie: { gain: [{ k: 'gain', v: range(0.2, 2.6, 0.3) }], lat: [{ k: 'lat', v: range(0.04, 0.32, 0.04) }], mu: [{ k: 'mu', v: range(0.4, 1, 0.1), odd: true }] },
  fusion: { th: [{ k: 'th', v: range(2, 20, 2) }], sync: [{ k: 'sync', v: range(0, 0.9, 0.15), odd: true }], rho: [{ k: 'rho', v: range(0, 0.9, 0.15), odd: true }], wc: [{ k: 'wc', v: range(0, 1.5, 0.25) }] },
  prediction: { th: [{ k: 'th', v: range(0.1, 0.9, 0.1) }], sig: [{ k: 'sig', v: [0.02, 0.08, 0.14, 0.2, 0.26, 0.32] }], lat: [{ k: 'lat', v: range(0, 0.5, 0.1) }] },
  trajectoire: { gap: [{ k: 'gap', v: range(-1, 2, 0.5) }], mua: [{ k: 'mua', v: range(0.4, 1, 0.1) }], lat: [{ k: 'lat', v: range(0.1, 0.7, 0.1) }] }
};
const NS = { acc: 4000, voie: 4000, prediction: 8000 };
const rate = (M, kind, sys, odd, n) => { const r = M.probability(kind, sys, odd, null, n, 9); return { p: r.p, ci: 1.96 * r.se }; };
function task(id, name, i) {
  const M = A.models[id], kinds = Object.keys(M.KINDS), D = M.DEFAULT_SYS;
  if (name === 'methods') { const kind = kinds[i], a = M.attack(kind, D), q = M.probability(kind, D, M.ODD, a.z);
    return { kind, beta: a.beta, form: A.phi(a.beta), is: { p: q.p, ci: 1.96 * q.se }, mc: rate(M, kind, D, M.ODD, N), scenario: M.toScenario(kind, a.z), z: a.z,
      fresh: Array.from({ length: 1000 }, (_, j) => M.simulate(kind, M.toScenario(kind, a.z), D, 50000 + j).fail).filter(Boolean).length / 1000 }; } // fresh : taux d'échec au point de rupture avec un bruit neuf
  const { k, v, odd, sys } = SWEEPS[id][name][0], o = structuredClone(M.ODD), y = { ...D, ...sys }; if (odd) o[k].mu = v[i]; else y[k] = v[i];
  return { [k]: v[i], ...Object.fromEntries(kinds.map(q => [q, rate(M, q, y, o, NS[id] || 10000)])) };
}
const [, , id, name, idx] = process.argv, only = !name && id;
if (name) process.stdout.write(JSON.stringify(id === 'aeb' ? X[name]() : idx.split(',').map(i => task(id, name, +i)))); else {
  const out = {}, todo = [];
  for (const p of ['aeb', ...Object.keys(SWEEPS)]) { if (only && p !== only) continue; out[p] = {};
    if (p === 'aeb') for (const k in X) { out.aeb[k] = null; todo.push([p, k]); }
    else { out[p].methods = []; todo.push([p, 'methods', '0'], [p, 'methods', '1']); for (const k in SWEEPS[p]) { out[p][k] = []; const n = SWEEPS[p][k][0].v.length; for (let i = 0; i < n; i += 3) todo.push([p, k, range(i, Math.min(n, i + 3) - 1, 1).join()]); } } }
  const next = () => { const q = todo.shift(); return q && new Promise((ok, ko) => execFile(process.execPath, [__filename, ...q], (e, o) => { if (e) return ko(e); const r = JSON.parse(o); if (q[2] === undefined) out[q[0]][q[1]] = r; else q[2].split(',').forEach((i, j) => { out[q[0]][q[1]][i] = r[j]; }); ok(); })).then(next); };
  Promise.all([0, 1, 2, 3].map(next)).then(() => { for (const p in out) fs.writeFileSync(path.join(__dirname, `../projects/${p}/results.json`), JSON.stringify(out[p], null, 1) + '\n'); }).catch(e => { console.error(e); process.exit(1); });
}
