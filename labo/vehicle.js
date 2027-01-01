/* Véhicule à deux essieux : glissement des pneus (Burckhardt), ABS, transfert de charge et tangage. Forces par unité de masse, sous-pas de 1 ms.
 * En virage ou pendant un évitement : dérive des pneus combinée au freinage, lacet, roulis, ESC et position par rapport à la route. */
(function (A) {
  'use strict';
  const { G } = A, L = A.labo, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), DT = 0.001, J = 0.015; // J : inertie des roues d'un essieu rapportée à la masse du véhicule
  // mu(s) = c1 (1 - exp(-c2 s)) - c3 s, ramenée à un maximum de 1. s0 : glissement optimal.
  const SURF = Object.fromEntries(Object.entries({ sec: [1.2801, 23.99, 0.52], mouille: [0.857, 33.822, 0.347], neige: [0.1946, 94.129, 0.0646], glace: [0.05, 306.39, 0.001] }).map(([k, [a, b, c]]) => { const s0 = Math.log(a * b / c) / b, m = a * (1 - Math.exp(-b * s0)) - c * s0; return [k, { a: a / m, b, c: c / m, s0, peak: m }]; }));
  const surface = mu => mu >= 0.7 ? SURF.sec : mu >= 0.35 ? SURF.mouille : mu > 0.12 ? SURF.neige : SURF.glace;

  function vehicle(p, mu, v0) {
    const S = surface(mu), top = p.eta / 100 * mu * G, h = p.hcg / p.wb, wf = p.wf / 100, share = clamp(wf + h * 0.8, 0.3, 0.85), pmax = p.fb * 1000 / p.m, w = 2 * Math.PI * p.fp, up = 10 / p.tm;
    const o = { x: 0, v: v0, a: 0, P: 0, th: 0, dth: 0, slip: 0, abs: false }, ax = [{ u: v0, k: 1, s: 0 }, { u: v0, k: 1, s: 0 }];
    // dem : décélération demandée aux freins ; drive : accélération du moteur ; res : traînée et roulement ; gx : pesanteur le long de la pente
    o.step = (dem, drive, res, gx, dt) => {
      const x0 = o.v; o.abs = false; let smax = 0;
      for (let i = Math.round(dt / DT); i--;) {
        const goal = Math.min(dem, pmax); o.P = goal > o.P ? Math.min(goal, o.P + up * DT) : Math.max(goal, o.P - 2 * up * DT);
        const tr = h * o.th * G; let F = 0; // o.th : tangage normalisé, égal à la décélération en g une fois établi
        for (let j = 0; j < 2; j++) { const q = ax[j], N = Math.max(0.05, j ? 1 - wf - tr / G : wf + tr / G), vv = Math.max(o.v, 0.3), e = Math.exp(-S.b * q.s), f = top * N * (q.s > 0 ? S.a * (1 - e) - S.c * q.s : 0), k = Math.max(0, top * N * (S.a * S.b * e - S.c)) / vv, fb = o.P * (j ? 1 - share : share) * q.k;
          q.u = clamp(q.u + DT * (f - fb) / (J + DT * k), 0, o.v); q.s = o.v > 0.05 ? (o.v - q.u) / vv : 0; F += f;
          if (o.v > 2 && o.P > 0.5) { if (q.s > S.s0 * 1.5) { q.k = Math.max(0.05, q.k - 12 * DT); o.abs = true; } else if (q.s < S.s0 * 0.9) q.k = Math.min(1, q.k + 3 * DT); if (q.k < 0.98) o.abs = true; } else q.k = Math.min(1, q.k + 5 * DT);
          if (o.v > 1) smax = Math.max(smax, q.s); }
        let a = drive - F - res + gx; if (o.v <= 0.02 && o.P >= Math.abs(gx) && drive < o.P) { a = 0; o.v = 0; }
        if (o.v <= 0 && a < 0) a = 0; const v1 = Math.max(0, o.v + a * DT); o.x += (o.v + v1) / 2 * DT; o.v = v1;
        o.dth += (w * w * (-a / G - o.th) - 2 * 0.35 * w * o.dth) * DT; o.th += o.dth * DT;
      }
      o.a = (o.v - x0) / dt; o.slip = smax; return o;
    };
    /* --- direction --- x : avant du véhicule le long de la route ; y : écart de l'avant à l'axe de la voie (gauche +) ; psi : cap par rapport à la route --- */
    const lf = p.wb * (1 - wf), lr = p.wb * wf, nose = lf + 0.19 * p.len, iz = lf * lr, tp = Math.tan(10 / 57.3) * Math.sqrt(Math.min(1, top / (1.1 * G))), kus = (p.dF - p.dR) / 57.3 / G, ky = p.ky / 100;
    // Dérive ramenée au glissement : souplesse mesurée en degrés par g à l'origine, maximum d'adhérence vers 10° sur sec.
    const soft = [p.dF, p.dR].map(d => { const k = 57.3 / d / ((S.a * S.b - S.c) * top / G * ky); return [k, Math.max(0, S.s0 - k * tp) / tp ** 3]; });
    Object.assign(o, { y: 0, psi: 0, vy: 0, r: 0, ay: 0, roll: 0, dr: 0, ltr: 0, esc: false, e: 0, kus, lf, lr, nose });
    // st : { del braquage des roues (rad), k(s) courbure de la route (1/m, gauche +), bank dévers }
    o.turn = (dem, drive, res, gx, dt, st) => {
      const x0 = o.v, pv = 2 * Math.PI * p.fp; o.abs = false; o.esc = false; let smax = 0, say = 0, n = Math.round(dt / DT); const cd = Math.cos(st.del), sd = Math.sin(st.del);
      for (let i = n; i--;) {
        const goal = Math.min(dem, pmax); o.P = goal > o.P ? Math.min(goal, o.P + up * DT) : Math.max(goal, o.P - 2 * up * DT);
        const tr = h * o.th * G, vv = Math.max(o.v, 0.3), va = Math.max(o.v, 1.5), slow = o.v < 2, kr = st.k(o.x - nose); let F = 0; const Fy = [0, 0];
        for (let j = 0; j < 2; j++) { const q = ax[j], N = Math.max(0.05, j ? 1 - wf - tr / G : wf + tr / G), al = (j ? 0 : st.del) - Math.atan((o.vy + (j ? -lr : lf) * o.r) / va), t = Math.min(2, Math.abs(Math.tan(al))), sy = slow ? 0 : soft[j][0] * t + soft[j][1] * t ** 3, s = Math.hypot(q.s, sy), m = s > 1e-9 ? Math.max(0.3, S.a * (1 - Math.exp(-S.b * s)) - S.c * s) * Math.min(1, s / 0.02) : 0, mm = s > 0.02 ? m : S.a * (1 - Math.exp(-S.b * s)) - S.c * s;
          const g = s > 1e-9 ? mm / s : S.a * S.b - S.c, f = top * N * g * q.s, k = top * N * g / vv, fb = o.P * (j ? 1 - share : share) * q.k, so = S.s0 * Math.max(0.3, 1 - 0.7 * Math.min(1, sy / S.s0));
          q.u = clamp(q.u + DT * (f - fb) / (J + DT * k), 0, o.v); q.s = o.v > 0.05 ? (o.v - q.u) / vv : 0; F += f; Fy[j] = Math.sign(al) * ky * top * N * g * sy;
          if (o.v > 2 && o.P > 0.5) { if (q.s > so * 1.5) { q.k = Math.max(0.05, q.k - 12 * DT); o.abs = true; } else if (q.s < so * 0.9) q.k = Math.min(1, q.k + 3 * DT); if (q.k < 0.98) o.abs = true; } else q.k = Math.min(1, q.k + 5 * DT);
          if (o.v > 1) smax = Math.max(smax, q.s); }
        /* ESC : freine une roue quand le lacet s'écarte de ce que demande le volant */
        let mz = 0, drag = 0; if (p.esc && o.v > 5) { const lim = 0.9 * ky * top / o.v, want = clamp(o.v * st.del / (p.wb + kus * o.v * o.v), -lim, lim), er = o.r - want; if (Math.abs(er) > 0.06) { mz = -clamp(25 * (er - Math.sign(er) * 0.06), -1, 1) * 0.22 * top * p.tw / 2; drag = Math.abs(mz) / (p.tw / 2) * Math.max(0, 1 - F / (0.8 * top)); o.esc = true; } }
        const ay = Fy[0] * cd + Fy[1], gb = G * st.bank * Math.sign(kr || 0);
        let a = drive - F - drag - Fy[0] * sd - res + gx + o.r * o.vy; if (o.v <= 0.02 && o.P >= Math.abs(gx) && drive < o.P) { a = 0; o.v = 0; } if (o.v <= 0 && a < 0) a = 0; const v1 = Math.max(0, o.v + a * DT);
        if (slow) { const rk = o.v * Math.tan(st.del) / p.wb; o.r += (rk - o.r) * DT / 0.05; o.vy += (rk * lr - o.vy) * DT / 0.05; } else { o.vy += (ay + gb - o.v * o.r) * DT; o.r += (lf * Fy[0] * cd - lr * Fy[1] + mz) / iz * DT; }
        const ds = (o.v * Math.cos(o.psi) - o.vy * Math.sin(o.psi)) / Math.max(0.2, 1 - kr * o.e); o.e += (o.v * Math.sin(o.psi) + o.vy * Math.cos(o.psi)) * DT; o.psi += (o.r - kr * ds) * DT; o.x += ds * DT; o.v = v1;
        const af = slow ? o.v * o.r : ay; say += af; o.dth += (w * w * (-a / G - o.th) - 2 * 0.35 * w * o.dth) * DT; o.th += o.dth * DT; o.dr += (pv * pv * (af / G - o.roll) - 2 * 0.35 * pv * o.dr) * DT; o.roll += o.dr * DT;
      }
      o.y = o.e + nose * Math.sin(o.psi); o.ay = say / n; o.ltr = Math.abs(o.roll) * p.hcg / (p.tw / 2); o.a = (o.v - x0) / dt; o.slip = smax; return o;
    };
    return o;
  }
  // Freinage d'urgence, freins au maximum. d : depuis l'appui. dv : depuis le passage à la vitesse voulue, freins déjà serrés (mesure usuelle au GPS).
  function stopping(p, mu, kmh) {
    const go = (v0, mark) => { const c = vehicle(p, mu, v0), D = c.x; let t = 0, x0 = mark ? null : 0; while (c.v > 0 && t < 90) { c.step(t < p.tb ? 0 : 20, 0, 0.5 * 1.2 * p.cda * c.v * c.v / p.m + p.crr * G, 0, 0.01); t += 0.01; if (x0 === null && c.v <= kmh / 3.6) x0 = c.x; } return c.x - x0; };
    return { d: go(kmh / 3.6), dv: go(kmh / 3.6 + 8, true) }; }
  // Accélération latérale maximale (g) : 72 km/h tenus, volant braqué lentement, sans ESC.
  function skidpad(p, mu = 1.17) { const car = vehicle({ ...p, esc: 0 }, mu, 20), k = () => 0; let best = 0, f = 0; for (let t = 0; t < 14; t += 0.01) { car.turn(0, clamp(4 * (20 - car.v), 0, 8), 0, 0, 0.01, { del: 1.3 * t / 57.3, k, bank: 0 }); f += (car.ay - f) * 0.03; if (t > 1) best = Math.max(best, f / G); } return best; }

  /* Test d'évitement d'obstacle ISO 3888-2, dit « de l'élan » : 12 m, 13,5 m, 11 m décalés de 1 m, 12,5 m, 12 m. Pied levé à l'entrée.
   * b : largeur des portes selon celle du véhicule. Le conducteur suit un tracé en deux S ; on garde la vitesse la plus haute qui passe pour au moins un tracé. */
  function elk(p, v0, d, mu = 1.17, log) {
    d = Object.fromEntries(ELK.map(([k], i) => [k, d[i]])); const b1 = 1.1 * p.wid + 0.25, b2 = p.wid + 1, b3 = Math.max(3, 1.3 * p.wid + 0.25), y2 = b1 / 2 + 1 + b2 / 2, y3 = b3 / 2 - b1 / 2, car = vehicle(p, mu, v0 / 3.6), k0 = () => 0; car.e = car.y = d.o; const gate = x => x < 0 || x > 61 ? null : x <= 12 ? [-b1 / 2, b1 / 2] : x < 25.5 ? null : x <= 36.5 ? [y2 - b2 / 2, y2 + b2 / 2] : x < 49 ? null : [y3 - b3 / 2, y3 + b3 / 2];
    const ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u - Math.sin(2 * Math.PI * u) / (2 * Math.PI), yr = x => d.o * (1 - ss((x - d.a) / d.l)) + d.g * ss((x - d.a) / d.l) - (d.g - d.z) * ss((x - d.b) / d.m); let bad = 0, del = 0, rate = Math.max(p.dlr, 45) / 57.3;
    for (let t = 0; t < 8 && car.x < 61 + p.len; t += 0.01) { const X = car.x - car.nose + car.v * d.p, h = 0.5, y0 = yr(X), ys = (yr(X + h) - yr(X - h)) / (2 * h), yc = (yr(X + h) - 2 * y0 + yr(X - h)) / (h * h), ay = car.v * car.v * yc, ef = y0 - (car.e + car.v * d.p * (car.psi + car.vy / Math.max(3, car.v))), want = p.wb * yc + car.kus * ay + d.k * ef + 2 * d.k * (ys - car.psi - car.vy / Math.max(3, car.v));
      del += clamp(clamp(want, -0.5, 0.5) - del, -rate * 0.01, rate * 0.01); car.turn(0, 0, 0.5 * 1.2 * p.cda * car.v * car.v / p.m + p.crr * G + 0.6, 0, 0.01, { del, k: k0, bank: 0 });
      if (log) log.push({ t, x: car.x, y: car.y, v: car.v, ay: car.ay, del, psi: car.psi, esc: car.esc }); if (Math.abs(car.psi) > 0.8 || car.ltr > 1.05 || car.v < 3) return { bad: bad + 3 + (61 - car.x) / 20 };
      for (const back of [0, p.wb + 0.19 * p.len, p.len]) { const g = gate(car.x - back); if (g) { const y = car.y - back * Math.sin(car.psi); bad = Math.max(bad, g[0] - y + p.wid / 2, y + p.wid / 2 - g[1]); } } if (bad > 0.8) return { bad: bad + (61 - car.x) / 20 }; }
    return { bad, out: car.v * 3.6 }; }
  // Tracé cherché : début et longueur des deux déports, positions visées, anticipation et fermeté du conducteur. [clé, départ, pas]
  const ELK = [['a', 8, 1.5], ['l', 17, 2], ['b', 30, 1.5], ['m', 17, 2], ['g', 3.2, 0.2], ['z', 0.5, 0.25], ['o', -0.1, 0.1], ['p', 0.12, 0.05], ['k', 0.12, 0.05]];
  // Vitesse d'entrée maximale : à chaque palier, recherche aléatoire reproductible autour du meilleur tracé connu.
  function moose(p, mu = 1.17, tries = 160) { const R = A.rng(5); let best = ELK.map(q => q[1]), ok = 0, out = 0, line = null; for (let v = 50; v <= 110; v += v < 64 ? 7 : 1) { let b = elk(p, v, best, mu).bad, sg = 1; const go = b <= 0; for (let i = 0; i < (v < 72 ? 2 * tries : tries) && b > 0; i++) { const d = best.map((x, k) => x + R.n() * ELK[k][2] * sg); d[1] = Math.max(8, d[1]); d[3] = Math.max(8, d[3]); d[7] = clamp(d[7], 0, 0.4); d[8] = clamp(d[8], 0.02, 0.4); const e = elk(p, v, d, mu).bad; if (e < b) { b = e; best = d; sg = Math.min(1.5, sg * 1.3); } else sg = Math.max(0.1, sg * 0.97); } if (b > 0) { if (v < 64) continue; break; } ok = v; line = best; out = elk(p, v, best, mu).out; } return { v: ok, out, line }; }
  Object.assign(L, { vehicle, stopping, skidpad, elk, moose, SURF });
  if (typeof module !== 'undefined') module.exports = A;
})(typeof module !== 'undefined' ? require('./data.js') : self.ADAS);
