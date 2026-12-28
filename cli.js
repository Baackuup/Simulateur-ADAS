#!/usr/bin/env node
/* node cli.js [--ttc 1.6 --conf 3 --margin 0.2 --range 70 --ang 0.5 --lag 0.35 --amax 9] [--odd odd.json] [--json]
 * odd.json surcharge le domaine d'emploi, ex. {"v0":{"mu":50,"sd":5}} */
const E = require('./engine.js'), fs = require('fs'), a = process.argv.slice(2), sys = { ...E.DEFAULT_SYS }, odd = structuredClone(E.ODD); let json = false;
for (let i = 0; i < a.length; i++) {
  const k = a[i].replace(/^--/, '');
  if (k === 'json') json = true;
  else if (k === 'odd') for (const [n, v] of Object.entries(JSON.parse(fs.readFileSync(a[++i], 'utf8')))) { if (!odd[n]) { console.error('Paramètre inconnu : ' + n); process.exit(2); } Object.assign(odd[n], v); }
  else if (k in sys && Number.isFinite(+a[i + 1])) sys[k] = +a[++i];
  else { console.error('Argument invalide : ' + a[i]); process.exit(2); }
}
const out = { sys };
for (const kind of ['hit', 'ghost']) { const r = E.attack(kind, sys, odd), p = E.probability(kind, sys, odd, r.z);
  out[kind] = { beta: r.z ? r.beta : null, p: p.p, ci95: [p.lo, p.hi], scenario: r.z && E.toScenario(kind, r.z, odd) }; }
if (json) console.log(JSON.stringify(out, null, 2));
else for (const [k, n] of [['hit', 'CHOC'], ['ghost', 'FREINAGE FANTÔME']]) { const o = out[k];
  console.log(`\n${n} : ${o.beta === null ? 'aucun échec trouvé' : 'rupture à ' + o.beta.toFixed(2) + ' σ'} ; probabilité ${(o.p * 100).toFixed(2)} % [${o.ci95.map(x => (x * 100).toFixed(2)).join(' ; ')}]`);
  if (o.scenario) for (const d of E.DIMS[k]) console.log('  ' + odd[d].label.padEnd(34) + o.scenario[d].toFixed(odd[d].d) + ' ' + odd[d].unit); }
