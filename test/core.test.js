// Vérifications communes à tous les projets.
const test = require('node:test'), assert = require('node:assert'), A = require('../projects');
const only = process.env.PROJET, models = Object.values(A.models).filter(m => !only || m.id === only);
for (const E of models) for (const kind of Object.keys(E.KINDS)) test(`${E.id} / ${kind}`, () => {
  const S = E.DEFAULT_SYS;
  for (const s of E.SYSTEM) assert.ok(s.def >= s.min && s.def <= s.max, s.k);
  for (const k of E.DIMS[kind]) assert.ok(E.ODD[k].lo < E.ODD[k].mu && E.ODD[k].mu < E.ODD[k].hi, k);
  const s0 = E.toScenario(kind, E.DIMS[kind].map(() => 0));
  assert.deepEqual(E.simulate(kind, s0, S, 5), E.simulate(kind, s0, S, 5), 'même graine, même résultat');
  const a = E.attack(kind, S); assert.ok(a.z, 'un échec est trouvé'); assert.ok(E.replay(kind, a.z, S).fail, 'la relecture échoue');
  assert.equal(E.replay(kind, a.z, S).fail, E.simulate(kind, E.toScenario(kind, a.z), S, E.replay(kind, a.z, S).seed).fail, 'tracer ne change pas le résultat');
  if (E.KINDS[kind].draws) { let f = 0; for (let j = 0; j < 600; j++) f += E.simulate(kind, E.toScenario(kind, a.z), S, 70000 + j).fail; assert.ok(f / 600 > 0.33, `échec au point de rupture avec un bruit neuf : ${f / 600}`); }
  const i = E.probability(kind, S, E.ODD, a.z, 4000), m = E.probability(kind, S, E.ODD, null, 8000, 9);
  assert.ok(Math.abs(i.p - m.p) <= 3.5 * Math.hypot(i.se, m.se), `importance ${i.p} / direct ${m.p}`);
});
if (!only) {
  test('adversaire : retrouve le point exact d’un problème linéaire connu', () => {
    const E = A.models.aeb, u = [0.6, 0, -0.8, 0, 0, 0], a = E.attack('hit', E.DEFAULT_SYS, E.ODD, { fail: z => z.reduce((s, c, i) => s + c * u[i], 0) >= 2.5 });
    assert.ok(Math.abs(a.beta - 2.5) < 0.06); assert.ok(Math.abs(a.z[0] - 1.5) < 0.25 && Math.abs(a.z[2] + 2) < 0.25);
  });
  test('Φ(−x) aux valeurs tabulées', () => { for (const [x, p] of [[0, 0.5], [1, 0.158655], [1.96, 0.024998], [-1, 0.841345]]) assert.ok(Math.abs(A.phi(x) - p) < 1e-5); });
  test('Kalman : la vitesse converge', () => { const k = A.kf(), R = A.rng(3); k.init(7, 0.01, 0, 4);
    for (let i = 1; i < 60; i++) { k.predict(0.05, 0.5); k.update(7 - 1.4 * i * 0.05 + 0.1 * R.n(), 0.01); } assert.ok(Math.abs(k.v + 1.4) < 0.25); });
  test('front de Pareto', () => assert.equal(A.front([{ a: 1, b: 3 }, { a: 2, b: 2 }, { a: 3, b: 2.5 }]).length, 2));
  test('les intervalles de confiance ont la bonne largeur', () => {
    const E = A.models.aeb, r = Array.from({ length: 150 }, (_, s) => E.probability('ghost', E.DEFAULT_SYS, E.ODD, null, 600, 300 + s)), m = r.reduce((a, b) => a + b.p, 0) / r.length;
    const sd = Math.sqrt(r.reduce((a, b) => a + (b.p - m) ** 2, 0) / (r.length - 1)), se = r.reduce((a, b) => a + b.se, 0) / r.length; assert.ok(Math.abs(sd / se - 1) < 0.2, sd / se);
  });
}
