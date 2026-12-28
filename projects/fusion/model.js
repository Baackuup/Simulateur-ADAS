/* Fusion caméra + radar : chaque capteur vote à chaque image, la fusion cumule des log-vraisemblances.
 * Les ratés d'un capteur sont persistants (AR(1)) et en partie communs aux deux capteurs. */
(function (A) {
  'use strict';
  const { rng } = A;
  const DT = 0.05, START = 180, HIT = 2.2, MISS = 0.9, BRAKE = 6, REACT = 0.6;
  const system = [
    { k: 'wc', label: 'Poids de la caméra', unit: '', min: 0, max: 1.5, step: 0.05, def: 0.8, soft: true },
    { k: 'wr', label: 'Poids du radar', unit: '', min: 0, max: 1.5, step: 0.05, def: 0.6, soft: true },
    { k: 'th', label: 'Seuil de confirmation', unit: '', min: 1, max: 20, step: 0.5, def: 10, soft: true },
    { k: 'rc', label: 'Portée de la caméra', unit: 'm', min: 30, max: 160, step: 5, def: 100 },
    { k: 'rr', label: 'Portée du radar', unit: 'm', min: 40, max: 200, step: 5, def: 150 },
    { k: 'rej', label: 'Rejet des échos parasites', unit: '', min: 0, max: 0.9, step: 0.05, def: 0.5 }
  ];
  const odd = {
    v0: { label: 'Vitesse de la voiture', unit: 'km/h', mu: 90, sd: 15, lo: 30, hi: 160, d: 0 },
    vis: { label: 'Visibilité pour la caméra', unit: '', mu: 0.8, sd: 0.16, lo: 0.05, hi: 1, d: 2 },
    rcs: { label: 'Réflectivité de l’obstacle', unit: '', mu: 0.75, sd: 0.15, lo: 0.05, hi: 1, d: 2 },
    echo: { label: 'Écho d’une plaque métallique', unit: '', mu: 0.4, sd: 0.15, lo: 0, hi: 1, d: 2 },
    fool: { label: 'Ressemblance visuelle à un obstacle', unit: '', mu: 0.1, sd: 0.08, lo: 0, hi: 1, d: 2 },
    rho: { label: 'Persistance des erreurs', unit: '', mu: 0.6, sd: 0.15, lo: 0, hi: 0.98, d: 2 },
    sync: { label: 'Part d’erreur commune aux capteurs', unit: '', mu: 0.3, sd: 0.15, lo: 0, hi: 0.95, d: 2 }
  };
  const kinds = {
    miss: { tab: 'Obstacle manqué', rate: 'des obstacles réels sont confirmés trop tard', axis: 'Obstacles manqués', draws: 15, dims: ['v0', 'vis', 'rcs', 'rho', 'sync'] },
    fake: { tab: 'Fausse détection', rate: 'des plaques métalliques sont prises pour un obstacle', axis: 'Fausses détections', draws: 15, dims: ['v0', 'echo', 'fool', 'rho', 'sync'] }
  };
  const need = v => v * v / (2 * BRAKE) + v * REACT;                  // distance pour s'arrêter confortablement
  const fade = (x, r, w) => 1 / (1 + Math.exp((x - r) / w));

  function simulate(kind, s, sys, seed, trace) {
    const R = rng(seed + 1), v = s.v0 / 3.6, log = trace ? [] : null, k = Math.sqrt(1 - s.rho ** 2), a = Math.sqrt(s.sync), b = Math.sqrt(1 - s.sync), real = kind === 'miss';
    let uc = R.n(), u1 = R.n(), u2 = R.n(), ev = 0, tOk = null, xOk = null, t = 0, x = START;
    for (let i = 0; x > 0; i++, t = i * DT, x = START - v * t) {
      uc = s.rho * uc + k * R.n(); u1 = s.rho * u1 + k * R.n(); u2 = s.rho * u2 + k * R.n();
      const pc = (real ? 0.97 : s.fool) * fade(x, sys.rc * (real ? s.vis : 1), 8), pr = (real ? s.rcs : s.echo * (1 - sys.rej)) * fade(x, sys.rr, 10);
      // Détection si la variable latente tombe sous son quantile : probabilité exacte, erreurs corrélées.
      const c = A.phi(-(a * uc + b * u1)) < pc, r = A.phi(-(a * uc + b * u2)) < pr;
      if (x < sys.rc) ev += sys.wc * (c ? HIT : -MISS); if (x < sys.rr) ev += sys.wr * (r ? HIT : -MISS);
      ev = Math.min(25, Math.max(-3, ev));
      if (tOk === null && ev > sys.th) { tOk = t; xOk = x; if (!trace) break; }
      if (log) log.push({ t, x, c, r, ev, seenC: x < sys.rc, seenR: x < sys.rr });
    }
    const n = need(v);
    return { fail: real ? xOk === null || xOk < n : xOk !== null, tOk, xOk, need: n, tEnd: START / v, log };
  }
  A.register({ id: 'fusion', name: 'Fusion de capteurs', question: 'Quand la caméra et le radar se trompent-ils ensemble ?', system, odd, kinds, simulate, need, fade, HIT, MISS, START });
})(typeof module !== 'undefined' ? (module.exports = require('../../core/core.js')) : self.ADAS);
