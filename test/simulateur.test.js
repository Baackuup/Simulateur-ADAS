// Le trajet complet : chaîne, limites physiques et trajet de démonstration.
const test = require('node:test'), assert = require('node:assert'), A = require('../simulateur/engine.js'), T = A.trip;
const levels = o => T.drive({ seed: 199, ...o }).res.map(r => r.level), many = (o, n = 120) => { const c = T.STAGES.map(() => 0); for (let s = 1; s <= n; s++) T.drive({ ...o, vary: true, seed: s }).res.forEach((r, i) => c[i] += r.ok); return c.map(x => x / n); };

test('démonstration : tout réussit, et chaque fonction coupée fait échouer son étape seule', () => {
  assert.deepEqual(levels({}), [0, 0, 0, 0, 0, 0]);
  const aim = { acc: 0, voie: 1, fusion: 2, prediction: 4, aeb: 4, evite: 5 };
  for (const f of T.FUNCS) assert.deepEqual(levels({ on: { [f.k]: false } }).map((l, i) => l > 0 ? i : -1).filter(i => i >= 0), [aim[f.k]], f.k);
});
test('même graine, même trajet', () => assert.deepEqual(T.drive({ seed: 7, vary: true, log: true }), T.drive({ seed: 7, vary: true, log: true })));
test('tous les trajets arrivent au bout', () => { for (const weather of Object.keys(T.WEATHER)) for (const pace of [0.8, 1, 1.3]) for (let s = 1; s <= 25; s++) assert.ok(T.drive({ weather, pace, seed: s, vary: true }).done, `${weather} ${pace} ${s}`); });
test('freinage et accélération latérale restent sous l’adhérence', () => { for (const weather of ['sec', 'pluie']) for (let s = 1; s <= 15; s++) { const r = T.drive({ weather, seed: s, vary: true, log: true }), top = r.world.mu * A.G;
  for (const f of r.log) { assert.ok(f.a >= -top - 1e-9, `frein ${f.a}`); assert.ok(Math.abs(f.ay) <= top + 0.8, `latéral ${f.ay}`); } } }); // 0,8 m/s² : part du vent
test('un objet caché n’est jamais détecté', () => { let n = 0; for (let s = 1; s <= 30; s++) for (const f of T.drive({ seed: s, vary: true, log: true }).log) for (const o of f.objs) if (o.hid) { n++; assert.ok(!o.c && !o.r); } assert.ok(n > 100); });
test('coupures et météo vont dans le sens attendu', () => { const ref = many({}); assert.ok(many({ on: { aeb: false } })[4] < ref[4] - 0.3); assert.ok(many({ on: { prediction: false } })[4] < ref[4] - 0.3); assert.ok(many({ on: { evite: false } })[5] < ref[5] - 0.2); assert.ok(many({ weather: 'pluie' })[4] < ref[4] - 0.2); });
