/* Point de rupture : moteur (aucune dépendance ; navigateur, worker et Node).
 * Repère : x = distance pare-chocs -> ligne de traversée (m), y = position latérale du piéton (m, >0 = trottoir).
 * Un scénario est un vecteur z de normales centrées réduites ; |z| mesure à quel point il est inhabituel. */
(function (root) {
  'use strict';
  const G = 9.81, HALF = 0.9, PED = 0.25, EDGE = HALF + PED; // demi-largeur voiture + rayon piéton
  const DT = 0.025, SENSE = 2, HORIZON = 5, PARK_Y = 2.2;    // capteur à 20 Hz ; flanc des véhicules garés

  const SYSTEM = [
    { k: 'ttc', label: 'Seuil de déclenchement (TTC)', unit: 's', min: 0.6, max: 3, step: 0.05, def: 1.4, soft: true },
    { k: 'conf', label: 'Images de confirmation', unit: '', min: 1, max: 12, step: 1, def: 4, soft: true },
    { k: 'margin', label: 'Marge latérale du couloir', unit: 'm', min: 0, max: 1.5, step: 0.05, def: 0.3, soft: true },
    { k: 'range', label: 'Portée du capteur', unit: 'm', min: 20, max: 120, step: 5, def: 70 },
    { k: 'ang', label: 'Bruit angulaire (1 σ)', unit: '°', min: 0.1, max: 2, step: 0.1, def: 0.5 },
    { k: 'lag', label: 'Montée en pression des freins', unit: 's', min: 0.1, max: 0.8, step: 0.05, def: 0.35 },
    { k: 'amax', label: 'Décélération maximale', unit: 'm/s²', min: 4, max: 10, step: 0.5, def: 9 }
  ];
  const DEFAULT_SYS = Object.fromEntries(SYSTEM.map(s => [s.k, s.def]));

  // Domaine d'emploi : lois normales écrêtées. Valeurs ILLUSTRATIVES, à remplacer par des données réelles.
  const ODD = {
    v0:   { label: 'Vitesse de la voiture', unit: 'km/h', mu: 42, sd: 8, lo: 15, hi: 90, d: 0 },
    vp:   { label: 'Vitesse du piéton', unit: 'm/s', mu: 1.4, sd: 0.4, lo: 0.4, hi: 4, d: 1 },
    hit:  { label: 'Décalage du point d’impact', unit: 'm', mu: 0, sd: 0.4, lo: -1, hi: 1, d: 2 },
    stop: { label: 'Arrêt du piéton : écart au flanc', unit: 'm', mu: 1.9, sd: 0.5, lo: 0.15, hi: 5, d: 2 },
    gap:  { label: 'Recul du véhicule garé', unit: 'm', mu: 8, sd: 3, lo: 0.5, hi: 30, d: 1 },
    mu:   { label: 'Adhérence', unit: '', mu: 0.8, sd: 0.12, lo: 0.15, hi: 1.1, d: 2 },
    q:    { label: 'Qualité de perception', unit: '', mu: 0.85, sd: 0.12, lo: 0.15, hi: 1, d: 2 }
  };
  const DIMS = { hit: ['v0', 'vp', 'hit', 'gap', 'mu', 'q'], ghost: ['v0', 'vp', 'stop', 'gap', 'q'] };

  // sfc32 amorcé par splitmix32. Un état de 128 bits par graine évite les flux corrélés entre graines voisines.
  function rng(seed) {
    let s = seed | 0, spare = null;
    const mix = () => { s = (s + 0x9E3779B9) | 0; let t = Math.imul(s ^ (s >>> 16), 0x21F0AAAD); t = Math.imul(t ^ (t >>> 15), 0x735A2D97); return t ^ (t >>> 15); };
    let a = mix(), b = mix(), c = mix(), d = 1;
    const u = () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11); c = (c + t) | 0; return (t >>> 0) / 4294967296; };
    for (let i = 0; i < 12; i++) u();
    const n = () => { if (spare !== null) { const s = spare; spare = null; return s; }
      const r = Math.sqrt(-2 * Math.log(1 - u())), th = 2 * Math.PI * u(); spare = r * Math.sin(th); return r * Math.cos(th); };
    return { u, n };
  }

  function toScenario(kind, z, odd = ODD) {
    const s = {};
    DIMS[kind].forEach((k, i) => { const o = odd[k]; s[k] = Math.min(o.hi, Math.max(o.lo, o.mu + o.sd * z[i])); });
    if (kind === 'ghost') s.mu = odd.mu.mu;
    return s;
  }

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

  // Filtre de Kalman position/vitesse, accélération blanche.
  function kf() {
    let p, v, a, b, c, on = false;
    return {
      init(m, r, vel, rv) { p = m; v = vel; a = r; b = 0; c = rv; on = true; },
      predict(dt, qa) { p += v * dt; a += dt * (2 * b + dt * c) + qa * dt ** 4 / 4; b += dt * c + qa * dt ** 3 / 2; c += qa * dt * dt; },
      update(m, r) { const S = a + r, k = a / S, l = b / S, e = m - p; p += k * e; v += l * e; c -= l * b; b *= 1 - k; a *= 1 - k; },
      get p() { return p; }, get v() { return v; }, get on() { return on; }
    };
  }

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

  const norm = z => Math.sqrt(z.reduce((s, c) => s + c * c, 0));
  const NS = 15; // tirages de bruit par scénario : échec = majorité
  function fails(kind, z, sys, odd) {
    const s = toScenario(kind, z, odd); let f = 0;
    for (let i = 0; i < NS; i++) { if (simulate(kind, s, sys, i).fail) f++; if (f > NS / 2) return true; if (f + NS - 1 - i <= NS / 2) return false; }
    return false;
  }

  /* L'adversaire : min |z| sous contrainte d'échec (le « point de conception » de Hasofer-Lind).
   * Sondage large, puis marche aléatoire qui n'accepte que des échecs plus banals. */
  function attack(kind, sys, odd = ODD, opt = {}) {
    const n = DIMS[kind].length, R = rng(opt.seed || 7), zero = Array(n).fill(0);
    const path = [], bad = opt.fail || (z => fails(kind, z, sys, odd)); let evals = 1, best = null;
    if (bad(zero)) return { z: zero, beta: 0, evals, path: [{ evals, beta: 0 }] };
    const pool = [];
    for (let i = 0; i < 700; i++) {
      const sg = 1 + 2 * (i % 5) / 4, z = zero.map(() => sg * R.n()); if (norm(z) > 5.5) continue;
      evals++; if (bad(z)) pool.push(z);
    }
    pool.sort((a, b) => norm(a) - norm(b));
    const starts = pool.filter((z, i) => i < 1 || i === (pool.length >> 3) || i === (pool.length >> 1)).slice(0, 3);
    for (const s0 of starts) {
      let z = s0, r = norm(z), sg = 0.5;
      for (let i = 0; i < 450 && sg > 0.004; i++) {
        let c = z.map(q => q * (1 - 0.35 * sg * R.u()) + sg * R.n() * r / Math.sqrt(n));
        const rc = norm(c);
        if (rc >= r) { const k = r * (1 - 0.15 * sg * R.u()) / rc; c = c.map(q => q * k); }
        evals++;
        if (bad(c)) { z = c; r = norm(c); sg = Math.min(0.8, sg * 1.35); if (!best || r < norm(best)) { best = z; path.push({ evals, beta: r }); } }
        else sg *= 0.955;
      }
      if (!best || r < norm(best)) best = z;
    }
    return best ? { z: best, beta: norm(best), evals, path } : { z: null, beta: Infinity, evals, path };
  }

  /* Probabilité d'échec par échantillonnage d'importance : moitié loi nominale, moitié recentrée
   * sur le point de rupture. Poids bornés par 2, donc variance maîtrisée. */
  function probability(kind, sys, odd = ODD, center = null, N = 4000, seed = 101) {
    const n = DIMS[kind].length, R = rng(seed), c2 = center ? norm(center) ** 2 : 0; let s1 = 0, s2 = 0;
    const mix = center && c2 > 0;
    for (let i = 0; i < N; i++) {
      const sh = mix && i % 2, z = Array.from({ length: n }, (_, j) => R.n() + (sh ? center[j] : 0));
      if (!simulate(kind, toScenario(kind, z, odd), sys, Math.imul(seed, 1000003) + i).fail) continue;
      const w = mix ? 1 / (0.5 + 0.5 * Math.exp(z.reduce((s, q, j) => s + q * center[j], 0) - c2 / 2)) : 1;
      s1 += w; s2 += w * w;
    }
    const p = s1 / N, se = Math.sqrt(Math.max(0, s2 / N - p * p) / N);
    return { p, lo: Math.max(0, p - 1.96 * se), hi: p + 1.96 * se, se, n: N };
  }

  // Un tirage qui échoue, pour la relecture (ou le premier si rien n'échoue).
  function replay(kind, z, sys, odd = ODD) {
    const s = toScenario(kind, z, odd); let k = 0;
    for (let i = 0; i < 200; i++) if (simulate(kind, s, sys, i).fail) { k = i; break; }
    return { scenario: s, seed: k, ...simulate(kind, s, sys, k, true) };
  }

  // Autres réglages logiciels à matériel constant.
  function candidate(sys, R) { const c = { ...sys };
    for (const s of SYSTEM) if (s.soft) c[s.k] = +(s.min + Math.round(R.u() * (s.max - s.min) / s.step) * s.step).toFixed(2);
    return c; }
  function front(pts) { return pts.filter(a => !pts.some(b => b !== a && b.hit <= a.hit && b.ghost <= a.ghost && (b.hit < a.hit || b.ghost < a.ghost))).sort((a, b) => a.hit - b.hit); }
  function phi(x) { // P(N(0,1) < -x) ; Abramowitz-Stegun 26.2.17
    if (x < 0) return 1 - phi(-x); const t = 1 / (1 + 0.2316419 * x);
    return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); }

  const api = { G, EDGE, PARK_Y, HALF, HORIZON, SYSTEM, DEFAULT_SYS, ODD, DIMS, rng, toScenario, pedY, visible, kf, simulate, fails, attack, probability, replay, candidate, front, phi, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
