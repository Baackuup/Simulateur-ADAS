/* Planification : un obstacle apparaît, une voiture arrive en face. Freiner ou éviter ?
 * Le planificateur suppose une adhérence et mesure la voiture d'en face avec une erreur, qui fait partie du scénario ; la physique applique la vraie adhérence. */
(function (A) {
  'use strict';
  const { G } = A;
  const DT = 0.02, LEN = 4.6, AMAX = 9, LAT = 0.7, CLEAR = 0.7;
  // LAT : part d'adhérence utilisée en latéral. CLEAR : déport (m) au-delà duquel deux voitures de 1,8 m, sur des voies de 3,5 m, se croisent à moins de 1 m.
  const system = [
    { k: 'mua', label: 'Adhérence supposée', unit: '', min: 0.3, max: 1, step: 0.05, def: 0.7, soft: true },
    { k: 'mar', label: 'Marge sur la distance de freinage', unit: '%', min: -20, max: 60, step: 5, def: 20, soft: true },
    { k: 'gap', label: 'Marge avec la voiture d’en face', unit: 's', min: -1, max: 3, step: 0.1, def: 0, soft: true },
    { k: 'lat', label: 'Temps de réaction', unit: 's', min: 0.1, max: 0.9, step: 0.05, def: 0.3 },
    { k: 'ay', label: 'Accélération latérale maximale', unit: 'm/s²', min: 3, max: 9, step: 0.5, def: 6 },
    { k: 'err', label: 'Erreur de mesure en face (1 σ)', unit: '%', min: 1, max: 30, step: 1, def: 12 }
  ];
  const odd = {
    v0: { label: 'Vitesse de la voiture', unit: 'km/h', mu: 88, sd: 10, lo: 30, hi: 130, d: 0 },
    d: { label: 'Distance de l’obstacle', unit: 'm', mu: 57, sd: 10, lo: 8, hi: 120, d: 0 },
    w: { label: 'Écart latéral à franchir', unit: 'm', mu: 1.7, sd: 0.4, lo: 0.3, hi: 3, d: 1 },
    far: { label: 'Distance de la voiture d’en face', unit: 'm', mu: 220, sd: 70, lo: 30, hi: 600, d: 0 },
    vo: { label: 'Vitesse de la voiture d’en face', unit: 'km/h', mu: 85, sd: 10, lo: 20, hi: 130, d: 0 },
    mu: { label: 'Adhérence', unit: '', mu: 0.8, sd: 0.12, lo: 0.12, hi: 1.1, d: 2 },
    ed: { label: 'Erreur sur la distance d’en face', unit: 'σ', mu: 0, sd: 1, lo: -5, hi: 5, d: 1 },
    ev: { label: 'Erreur sur la vitesse d’en face', unit: 'σ', mu: 0, sd: 1, lo: -5, hi: 5, d: 1 }
  };
  const dims = ['v0', 'd', 'w', 'far', 'vo', 'mu', 'ed', 'ev'];
  const kinds = {
    hit: { tab: 'Choc avec l’obstacle', rate: 'des situations finissent dans l’obstacle', axis: 'Chocs avec l’obstacle', dims },
    face: { tab: 'Croisement dangereux', rate: 'des situations finissent à moins d’un mètre de la voiture d’en face', axis: 'Croisements dangereux', dims }
  };
  // Déport en S de largeur w : accélération latérale de pointe 2 pi w / T².
  const swerveT = (w, ay) => Math.sqrt(2 * Math.PI * w / ay), shape = u => u <= 0 ? 0 : u >= 1 ? 1 : u - Math.sin(2 * Math.PI * u) / (2 * Math.PI);

  function plan(s, sys, far = s.far, vo = s.vo) {
    const v = s.v0 / 3.6, stop = v * sys.lat + v * v / (2 * Math.min(AMAX, sys.mua * G)), T = swerveT(s.w, Math.min(sys.ay, LAT * sys.mua * G));
    const back = s.d / v + 2 * LEN / v + 0.6 * T;           // instant où la voie d'en face est de nouveau dégagée
    const meet = far / (v + vo / 3.6);
    const canStop = stop * (1 + sys.mar / 100) < s.d, canPass = v * (sys.lat + T) < s.d, free = meet > back + sys.gap;
    return { act: canStop || !(canPass && free) ? 'brake' : 'swerve', canStop, canPass, free, T, back, meet };
  }
  function simulate(kind, s, sys, seed, trace) {
    const v0 = s.v0 / 3.6, vo = s.vo / 3.6, P = plan(s, sys, s.far * Math.max(0.1, 1 + sys.err / 100 * s.ed), s.vo * Math.max(0.1, 1 + sys.err / 100 * s.ev)), log = trace ? [] : null;
    const b = Math.min(AMAX, s.mu * G), T = swerveT(s.w, Math.min(sys.ay, LAT * sys.mua * G, 0.9 * s.mu * G)); // sur sol glissant, le déport s'allonge
    let x = 0, y = 0, v = v0, res = null, impact = 0, t = 0; const t0 = sys.lat, t1 = Math.max(t0 + T, (s.d + 2 * LEN) / v0);
    for (let i = 0; t < 14; i++, t = i * DT) {
      const xo = s.far - vo * t;                                    // avant de la voiture d'en face
      if (P.act === 'brake') { if (t >= t0) v = Math.max(0, v - b * DT); } else y = s.w * (shape((t - t0) / T) - shape((t - t1) / T));
      x += v * DT;
      if (log) log.push({ t, x, y, v, xo });
      if (x >= s.d && x - LEN < s.d + LEN && y < s.w - 0.15) { res = 'hit'; impact = v; break; }
      if (y > CLEAR && xo <= x && xo > x - 2 * LEN - (v + vo) * DT) { res = 'face'; impact = v + vo; break; }
      if (v === 0 || (P.act === 'swerve' && t > t1 + T)) break;
    }
    return { fail: res === kind, res, act: P.act, plan: P, impact: impact * 3.6, tEnd: t, log };
  }
  A.register({ id: 'trajectoire', name: 'Freiner ou éviter', question: 'Dans quel cas ordinaire le mauvais choix mène-t-il au choc ?', system, odd, kinds, simulate, plan, swerveT, shape, CLEAR, LEN });
})(typeof module !== 'undefined' ? (module.exports = require('../../core/core.js')) : self.ADAS);
