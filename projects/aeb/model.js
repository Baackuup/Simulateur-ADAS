/* Freinage d'urgence face à un piéton masqué.
 * Repère : x = distance pare-chocs -> ligne de traversée (m), y = position latérale du piéton (m, >0 = trottoir). */
(function (A) {
  'use strict';
  const { G, rng, kf } = A;
  const HALF = 0.9, PED = 0.25, EDGE = HALF + PED;           // demi-largeur voiture + rayon piéton
  const DT = 0.025, SENSE = 2, HORIZON = 5, PARK_Y = 2.2;    // capteur à 20 Hz ; flanc des véhicules garés

  const system = [
    { k: 'ttc', label: 'Seuil de déclenchement (TTC)', unit: 's', min: 0.6, max: 3, step: 0.05, def: 1.4, soft: true },
    { k: 'conf', label: 'Images de confirmation', unit: '', min: 1, max: 12, step: 1, def: 4, soft: true },
    { k: 'margin', label: 'Marge latérale du couloir', unit: 'm', min: 0, max: 1.5, step: 0.05, def: 0.3, soft: true },
    { k: 'range', label: 'Portée du capteur', unit: 'm', min: 20, max: 120, step: 5, def: 70 },
    { k: 'ang', label: 'Bruit angulaire (1 σ)', unit: '°', min: 0.1, max: 2, step: 0.1, def: 0.5 },
    { k: 'lag', label: 'Montée en pression des freins', unit: 's', min: 0.1, max: 0.8, step: 0.05, def: 0.35 },
    { k: 'amax', label: 'Décélération maximale', unit: 'm/s²', min: 4, max: 10, step: 0.5, def: 9 }
  ];

  // Domaine d'emploi : lois normales écrêtées. Valeurs ILLUSTRATIVES, à remplacer par des données réelles.
  const odd = {
    v0:   { label: 'Vitesse de la voiture', unit: 'km/h', mu: 42, sd: 8, lo: 15, hi: 90, d: 0 },
    vp:   { label: 'Vitesse du piéton', unit: 'm/s', mu: 1.4, sd: 0.4, lo: 0.4, hi: 4, d: 1 },
    hit:  { label: 'Décalage du point d’impact', unit: 'm', mu: 0, sd: 0.4, lo: -1, hi: 1, d: 2 },
    stop: { label: 'Arrêt du piéton : écart au flanc', unit: 'm', mu: 1.9, sd: 0.5, lo: 0.15, hi: 5, d: 2 },
    gap:  { label: 'Recul du véhicule garé', unit: 'm', mu: 8, sd: 3, lo: 0.5, hi: 30, d: 1 },
    mu:   { label: 'Adhérence', unit: '', mu: 0.8, sd: 0.12, lo: 0.15, hi: 1.1, d: 2 },
    q:    { label: 'Qualité de perception', unit: '', mu: 0.85, sd: 0.12, lo: 0.15, hi: 1, d: 2 }
  };

  const kinds = {
    hit: { tab: 'Choc', rate: 'des traversées finissent en choc', axis: 'Chocs', draws: 15, dims: ['v0', 'vp', 'hit', 'gap', 'mu', 'q'] },
    ghost: { tab: 'Freinage fantôme', rate: 'des piétons à l’arrêt déclenchent un freinage', axis: 'Freinages fantômes', draws: 15, dims: ['v0', 'vp', 'stop', 'gap', 'q'], fixed: ['mu'] }
  };

  // Position du piéton. 'hit' : traverse. 'ghost' : ralentit (3 m/s²) et s'arrête hors du couloir.
  function pedY(kind, s, t) {
    if (kind === 'hit') return s.hit + s.vp * (HORIZON - t);
    const yStop = EDGE + s.stop, dec = 3, brake = s.vp * s.vp / (2 * dec);
    const y = s.vp * (HORIZON - t);
    if (y >= yStop + brake) return y;
    const tb = HORIZON - (yStop + brake) / s.vp, dt = Math.min(Math.max(t - tb, 0), s.vp / dec);
    return yStop + brake - s.vp * dt + 0.5 * dec * dt * dt;
  }

  // Le véhicule garé masque-t-il le piéton ? Son coin est à (gap, PARK_Y) devant la ligne de traversée.
  const visible = (x, y, gap) => y < PARK_Y || x <= gap || y * (x - gap) / x < PARK_Y;

  function simulate(kind, s, sys, seed, trace) {
    const R = rng(seed + 1), dt = DT, v0 = s.v0 / 3.6, h = dt * SENSE;
    let x = v0 * HORIZON, v = v0, a = 0, hits = 0, miss = 0, vote = 0, tTrig = null, tSeen = null, out = null;
    const lat = kf(), log = trace ? [] : null, pk = Math.min(sys.amax, s.mu * G);
    for (let i = 0, t = 0; t < 15; i++, t = i * dt) {
      const y = pedY(kind, s, t);
      let vis = visible(x, y, s.gap), det = false;
      if (vis && tSeen === null) tSeen = t;
      if (i % SENSE === 0 && tTrig === null) {
        const u = R.u(), n1 = R.n(), n2 = R.n(); // toujours tirés : mêmes aléas d'un réglage à l'autre
        const pd = s.q / (1 + Math.exp((x - sys.range * s.q) / 4));
        det = vis && u < pd;
        const sy = Math.hypot(0.08, x * sys.ang * Math.PI / 180);
        const mx = x + 0.25 * n1, my = y + sy * n2;
        if (lat.on) lat.predict(h, 9);
        if (det) { miss = 0; hits++; if (!lat.on) lat.init(my, sy * sy, 0, 4); else lat.update(my, sy * sy); }
        else if (++miss > 6) hits = 0; // piste perdue
        // vitesse d'approche : odométrie, distance : mesure radar du cycle
        const ttc = Math.max(det ? mx : x, 0.01) / v;
        const inPath = lat.on && Math.abs(lat.p + lat.v * ttc) < EDGE + sys.margin;
        vote = hits >= sys.conf && ttc < sys.ttc && inPath ? vote + 1 : 0;
        if (vote >= 2) tTrig = t;
      }
      if (log) log.push({ t, x, v, y, vis, det, est: lat.on ? lat.p : null, a });
      if (kind === 'ghost' && tTrig !== null && !trace) { out = { fail: true, tTrig, tSeen, impact: 0 }; break; }
      a = tTrig === null ? 0 : pk * Math.min(1, Math.max(0, (t - tTrig - 0.1) / sys.lag)); // 100 ms de temps mort
      const nv = Math.max(0, v - a * dt), nx = x - (v + nv) / 2 * dt;
      if (nx <= 0 && x > 0) {
        const f = x / (x - nx), yc = pedY(kind, s, t + f * dt), vi = v + (nv - v) * f;
        const col = Math.abs(yc) < EDGE && vi > 0.05;
        if (log) log.push({ t: t + f * dt, x: 0, v: vi, y: yc, vis: true, det: false, est: lat.on ? lat.p : null, a });
        out = { fail: kind === 'hit' ? col : tTrig !== null, impact: col ? vi * 3.6 : 0, tTrig, tSeen, tEnd: t + f * dt }; break;
      }
      x = nx; v = nv;
      if (v === 0) { out = { fail: kind === 'ghost', impact: 0, tTrig, tSeen, tEnd: t, left: x }; break; }
    }
    if (!out) out = { fail: false, impact: 0, tTrig, tSeen, tEnd: 15 };
    if (log) out.log = log;
    return out;
  }

  A.register({ id: 'aeb', name: 'Freinage d’urgence', question: 'Quelle situation banale met en échec un freinage d’urgence face à un piéton masqué ?',
    system, odd, kinds, simulate, pedY, visible, EDGE, PARK_Y, HALF, HORIZON });
})(typeof module !== 'undefined' ? (module.exports = require('../../core/core.js')) : self.ADAS);
