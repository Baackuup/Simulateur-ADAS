#!/usr/bin/env node
/* Reproduit les chiffres et les figures de docs/article.md.
 * Écrit docs/results.json. Une expérience par processus, 4 au plus à la fois. */
const { execFile } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const E = require('../engine.js'), S = E.DEFAULT_SYS, N = 20000;
const oddWith = o => { const c = structuredClone(E.ODD); for (const k in o) Object.assign(c[k], o[k]); return c; };
const OPEN = oddWith({ gap: { mu: 200, sd: 0.1, hi: 300 } }); // véhicules garés trop loin pour masquer
const MILD = oddWith({ v0: { mu: 32, sd: 5 } });               // circulation apaisée : échecs rares
const mc = (kind, sys, odd = E.ODD, n = N) => { const r = E.probability(kind, sys, odd, null, n, 9); return { p: r.p, ci: 1.96 * r.se }; };
const range = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => +(a + i * d).toFixed(2));
const compare = (name, kind, sys, odd = E.ODD, n = N) => { const a = E.attack(kind, sys, odd), i = E.probability(kind, sys, odd, a.z);
  return { name, kind, beta: a.beta, form: E.phi(a.beta), is: { p: i.p, ci: 1.96 * i.se }, mc: mc(kind, sys, odd, n), evals: a.evals }; };
const X = {
  ttcMasked: () => range(0.8, 2.8, 0.2).map(ttc => ({ ttc, hit: mc('hit', { ...S, ttc }), ghost: mc('ghost', { ...S, ttc }) })),
  ttcOpen: () => range(0.8, 2.8, 0.2).map(ttc => ({ ttc, hit: mc('hit', { ...S, ttc }, OPEN) })),
  lag: () => range(0.1, 0.8, 0.1).map(lag => ({ lag, hit: mc('hit', { ...S, lag }), ghost: mc('ghost', { ...S, lag }) })),
  methods: () => [compare('origine', 'hit', S), compare('origine', 'ghost', S), compare('TTC 1,0 s', 'ghost', { ...S, ttc: 1 }), compare('TTC 1,8 s', 'hit', { ...S, ttc: 1.8 }), compare('TTC 1,8 s', 'ghost', { ...S, ttc: 1.8 })],
  rare: () => [compare('32 km/h', 'hit', { ...S, ttc: 1.6, lag: 0.2 }, MILD, 100000)],
  seeds: () => ['hit', 'ghost'].map(kind => ({ kind, betas: range(1, 10, 1).map(seed => E.attack(kind, S, E.ODD, { seed }).beta) })),
  point: () => ['hit', 'ghost'].map(kind => { const a = E.attack(kind, S); return { kind, z: a.z, s: E.toScenario(kind, a.z) }; })
};
if (process.argv[2]) { process.stdout.write(JSON.stringify(X[process.argv[2]]())); } else {
  const todo = Object.keys(X), out = {};
  const next = () => { const k = todo.shift(); return k && new Promise((ok, ko) => execFile(process.execPath, [__filename, k], (e, o) => e ? ko(e) : (out[k] = JSON.parse(o), ok()))).then(next); };
  Promise.all([0, 1, 2, 3].map(next)).then(() => fs.writeFileSync(path.join(__dirname, '../docs/results.json'), JSON.stringify(Object.fromEntries(Object.keys(X).map(k => [k, out[k]])), null, 1) + '\n')).catch(e => { console.error(e); process.exit(1); });
}
