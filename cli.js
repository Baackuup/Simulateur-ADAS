#!/usr/bin/env node
/* node cli.js <projet> [--<paramètre> valeur ...] [--odd odd.json] [--json]   ;   node cli.js pour l'aide */
const A = require('./projects'), fs = require('node:fs'), [id, ...a] = process.argv.slice(2), E = Object.hasOwn(A.models, id || '') && A.models[id];
const die = m => { console.error(m); process.exit(2); };
if (!E) { console.log('Usage : node cli.js <projet> [--paramètre valeur] [--odd fichier.json] [--json]\n');
  for (const m of Object.values(A.models)) console.log(`${m.id.padEnd(12)} ${m.name}\n${m.SYSTEM.map(s => `  --${s.k.padEnd(7)} ${s.label}${s.unit ? ' (' + s.unit + ')' : ''}, ${s.def}`).join('\n')}\n`); process.exit(id && id !== '--help' ? 2 : 0); }
const sys = { ...E.DEFAULT_SYS }, odd = structuredClone(E.ODD); let json = false;
for (let i = 0; i < a.length; i++) {
  const k = a[i].replace(/^--/, '');
  if (k === 'json') json = true;
  else if (k === 'odd') for (const [n, v] of Object.entries(JSON.parse(fs.readFileSync(a[++i], 'utf8')))) { if (!odd[n]) die('Hypothèse inconnue : ' + n); Object.assign(odd[n], v); }
  else if (Object.hasOwn(sys, k) && a[i + 1] !== undefined && Number.isFinite(+a[i + 1])) sys[k] = +a[++i];
  else die('Argument invalide : ' + a[i]);
}
const out = { projet: id, sys, resultats: {} };
for (const kind in E.KINDS) { const r = E.attack(kind, sys, odd), p = E.probability(kind, sys, odd, r.z); out.resultats[kind] = { beta: r.z ? r.beta : null, p: p.p, ci95: [p.lo, p.hi], scenario: r.z && E.toScenario(kind, r.z, odd) }; }
if (json) console.log(JSON.stringify(out, null, 2));
else for (const [k, o] of Object.entries(out.resultats)) {
  console.log(`\n${E.KINDS[k].tab} : ${o.beta === null ? 'aucun échec trouvé' : 'rupture à ' + o.beta.toFixed(2) + ' σ'} ; probabilité ${(o.p * 100).toFixed(2)} % [${o.ci95.map(x => (x * 100).toFixed(2)).join(' ; ')}]`);
  if (o.scenario) for (const d of E.DIMS[k]) console.log('  ' + odd[d].label.padEnd(38) + o.scenario[d].toFixed(odd[d].d) + ' ' + odd[d].unit);
}
