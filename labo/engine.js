/* Moteur du simulateur : essai en ligne droite ou en virage, pas de 10 ms (1 ms pour les roues), reproductible à graine fixe.
 * Chaîne : capteurs -> suivi (Kalman) -> AEB, ACC, maintien de voie, évitement et conducteur -> freins, moteur et direction -> véhicule.
 * Repère de route : x le long de la voie, y vers la gauche depuis son axe. */
(function (A) {
  'use strict';
  const { G, rng, phi } = A, L = A.labo, DT = 0.01, KMH = 3.6, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const AEB = ['Prêt', 'Alerte', 'Freinage partiel', 'Freinage maximal', 'Maintien à l’arrêt'], ACC = ['Coupé', 'Actif', 'Maintien à l’arrêt', 'Attend le conducteur', 'En veille'], DRV = ['Aucune action', 'Freine', 'Reprend la route'], DIR = ['Tout droit', 'Maintien de voie', 'Limite atteinte', 'Évitement', 'Retour dans la voie', 'Conducteur au volant'];
  const ROAD_R = -1.75, ROAD_L = 5.25, shape = u => u <= 0 ? 0 : u >= 1 ? 1 : u - Math.sin(2 * Math.PI * u) / (2 * Math.PI);

  // Décélération maximale permise par les freins et par l'adhérence.
  const brakeCap = (p, mu) => Math.min(p.fb * 1000 / p.m, p.eta / 100 * mu * G);
  // Suivi à deux états (position, vitesse) ; mesure de position, et de vitesse si elle existe.
  function kf(x, v, sx, sv) { return { x, v, a: sx * sx, b: 0, d: sv * sv }; }
  function predict(f, dt, q) { f.x += f.v * dt; f.a += dt * (2 * f.b + dt * f.d) + q * q * dt ** 4 / 4; f.b += dt * f.d + q * q * dt ** 3 / 2; f.d += q * q * dt * dt; }
  function update(f, z, s) { const k = f.a + s * s, g = f.a / k, h = f.b / k, r = z - f.x; f.x += g * r; f.v += h * r; f.d -= h * f.b; f.b *= 1 - g; f.a *= 1 - g; }
  function updateV(f, z, s) { const k = f.d + s * s, g = f.b / k, h = f.d / k, r = z - f.v; f.x += g * r; f.v += h * r; f.a -= g * f.b; f.b *= 1 - h; f.d *= 1 - h; }

  /* Tracé de la route : droite, raccordement progressif, arc, raccordement, droite. k : courbure, ang : angle tourné, off : écart latéral
   * d'un point de la route situé d plus loin, vu depuis la tangente en s. */
  function road(sc) {
    const K = sc.cR ? sc.cDir / sc.cR : 0, a = sc.cS, c = Math.max(1, sc.cT), e = sc.cL > 0 ? a + c + sc.cL : Infinity; if (!K) return { K, k: () => 0, ang: () => 0, off: () => 0 };
    const k = s => s <= a ? 0 : s < a + c ? K * (s - a) / c : s <= e ? K : s < e + c ? K * (1 - (s - e) / c) : 0;
    const ang = s => s <= a ? 0 : s < a + c ? K * (s - a) ** 2 / 2 / c : s <= e ? K * (c / 2 + s - a - c) : s < e + c ? K * (c / 2 + e - a - c + (s - e) - (s - e) ** 2 / 2 / c) : K * (e - a);
    const off = (s, d) => { if (d <= 0 || s + d <= a) return 0; const n = Math.min(24, Math.ceil(d / 4)), h = d / n, a0 = ang(s); let y = 0; for (let i = 0; i < n; i++) y += Math.sin(clamp(ang(s + (i + .5) * h) - a0, -1.5, 1.5)) * h; return y; };
    return { K, k, ang, off }; }
  /* Plan de la route pour l'affichage : rel(s0, s, y) donne la position et le cap d'un point (distance s, écart y) vu depuis l'axe de la voie en s0. */
  function plan(sc) { const rd = road(sc), N = rd.K ? 3600 : 0, O = 300, px = [0], py = [0]; for (let i = 0; i < N; i++) { const a = rd.ang(i - O + .5); px.push(px[i] + Math.cos(a)); py.push(py[i] + Math.sin(a)); } const at = s => { const u = clamp(s + O, 0, N - 1.001), i = u | 0, f = u - i, r = s + O - u, a = rd.ang(s); return [px[i] + (px[i + 1] - px[i]) * f + r * Math.cos(a), py[i] + (py[i + 1] - py[i]) * f + r * Math.sin(a), a]; };
    return { K: rd.K, at, ang: rd.ang, rel(s0, s, y = 0) { if (!rd.K) return [s - s0, y, 0]; const o = at(s0), q = at(s), c = Math.cos(o[2]), n = Math.sin(o[2]), X = q[0] - y * Math.sin(q[2]) - o[0], Y = q[1] + y * Math.cos(q[2]) - o[1]; return [X * c + Y * n, -X * n + Y * c, q[2] - o[2]]; } }; }

  // Position de chaque acteur, indépendante du véhicule testé.
  function actor(o, i, sc, wid) {
    const K = L.KINDS[o.kind], v0 = sc.v / KMH, x = o.du === 's' ? o.d * v0 : o.d, s = { i, kind: o.kind, vru: !!K.vru, l: o.cross ? K.w : K.l, w: o.cross ? K.l : K.w, x, y: o.y, v: (o.opp ? -1 : 1) * o.v / KMH, vy: 0, a: 0, opp: !!o.opp };
    if (o.cross) { const c = o.cross, vy = Math.max(.1, c.vy / KMH), edge = c.side * wid / 2, yi = edge - c.side * c.imp / 100 * wid, from = c.side * Math.max(c.y0, wid / 2 + .3), stopY = c.stop === null || c.stop === undefined ? null : edge + c.side * (c.stop + s.w / 2), tHit = (x + s.l / 2) / Math.max(v0, .5), t0 = Math.max(0, tHit - Math.abs(from - yi) / vy);
      s.y = from; s.step = t => { let y = from - c.side * vy * Math.max(0, t - t0), vv = t > t0 ? -c.side * vy : 0; if (stopY !== null && (y - stopY) * c.side <= 0) { y = stopY; vv = 0; } if (y * c.side < -8) { y = -8 * c.side; vv = 0; } s.y = y; s.vy = vv; }; }
    else { const ev = [...(o.ev || [])].sort((a, b) => a.t - b.t); s.step = t => { let e = null; for (const q of ev) if (t >= q.t) e = q; const sg = o.opp ? -1 : 1, goal = sg * (e ? e.v : o.v) / KMH, a = e ? Math.abs(e.a) : 0; s.a = Math.abs(goal - s.v) < a * DT + 1e-9 ? 0 : Math.sign(goal - s.v) * a; s.v = s.a ? s.v + s.a * DT : e ? goal : s.v; s.x += s.v * DT;
      if (o.lat) { const u = clamp((t - o.lat.t) / Math.max(.1, o.lat.dur), 0, 1), f = u * u * (3 - 2 * u), y = o.y + (o.lat.y - o.y) * f; s.vy = (y - s.y) / DT; s.y = y; } }; }
    return s;
  }
  // Le segment capteur -> cible coupe-t-il un autre acteur ?
  function hidden(o, all, xs) {
    const tx = o.x + o.l / 2, ty = o.yl === undefined ? o.y : o.yl; // yl : écart vu depuis le véhicule, virage et cap compris
    const loc = q => q.yl === undefined ? q.y : q.yl; for (const q of all) { if (q === o || q.vru) continue; let a = 0, b = 1; const dx = tx - xs, dy = ty, x1 = q.x, x2 = q.x + q.l, y1 = loc(q) - q.w / 2, y2 = loc(q) + q.w / 2; if (dx <= 0 || x1 > tx) continue;
      a = Math.max(a, (x1 - xs) / dx); b = Math.min(b, (x2 - xs) / dx); if (Math.abs(dy) < 1e-9) { if (y1 > 0 || y2 < 0) continue; } else { const u = y1 / dy, v = y2 / dy; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); } if (a < b) return true; }
    return false;
  }

  function run(p, sc, opt = {}) {
    const R = rng((opt.seed || 1) * 7919 + 11), V = rng((opt.seed || 1) * 104729 + 5), z = k => opt.vary ? k * clamp(V.n(), -2.5, 2.5) : 0;
    if (opt.vary) p = { ...p, ttcW: Math.max(0, p.ttcW + z(.05)), ttcP: Math.max(0, p.ttcP + z(.03)), ttcF: Math.max(0, p.ttcF + z(.03)), tr: p.tr * Math.exp(z(.25)), drvB: p.drvB * (1 + z(.12)) }; // dispersion d'un essai à l'autre
    const mu = sc.mu * (1 + z(.04)), cap = brakeCap(p, mu), wE = p.wid, slope = Math.atan((sc.slope || 0) / 100), wx = L.WX[sc.wx] || L.WX.clair, nt = sc.night ? L.NIGHT : [1, 1, 1], see = [sc.fog / 100 * wx[1] * nt[0], sc.fog / 100 * wx[2] * nt[1], wx[3] * nt[2]], res0 = v => p.crr * G + .5 * 1.2 * p.cda * v * v / p.m;
    const acts = sc.actors.map((o, i) => actor(o, i, sc, wE)), tracks = acts.map(() => null), lt = acts.map(() => [R.n(), R.n()]), seen = {}, pend = [], bq = [], wq = [], nw = Math.round(p.tacc / DT), car = L.vehicle(p, mu, sc.v / KMH), rq = [], rear = sc.rear > 0 ? { x: -p.len - 2 - sc.rear * sc.v / KMH, v: sc.v / KMH, a: 0, hit: null, h: [], xd(n) { const q = this.h[this.h.length - 1 - n]; return q ? q[0] : -p.len - 2 - sc.rear * sc.v / KMH + (this.h.length - n) * DT * sc.v / KMH; }, vd(n) { const q = this.h[this.h.length - 1 - n]; return q ? q[1] : sc.v / KMH; } } : null, nb = Math.round(p.tb / DT), cyc = Math.max(1, Math.round(p.cyc / 1000 / DT)), lat = Math.round(p.lat / 1000 / DT) * DT;
    const rd = road(sc), bank = Math.atan((sc.cB || 0) / 100), lw = 3.5, kus = car.kus, lim0 = p.dlr / 57.3, kq = [], yq = [], nl = Math.max(0, Math.round(p.lat / 1000 / DT)), LC = { on: !!rd.K, y: 0, psi: 0, del: 0, dir: rd.K ? p.lka ? 1 : 5 : 0, ref: 0, aCmd: 0, ev: null, tLim: 0, tOver: null, line: false, out: null, roll: null, tRoll: 0, man: !p.lka };
    const N2 = rng((opt.seed || 1) * 31337 + 3), swerveT = (D, ay) => Math.sqrt(2 * Math.PI * Math.abs(D) / ay);
    let t = 0, x = 0, v = sc.v / KMH, a = 0, drive = 0, aeb = 0, acc = sc.acc && p.acc ? 1 : 0, drv = 0, cmd = 0, tFree = 0, tStop = 0, tClear = 0, tMove = null, tWarn = null, tSee = null, tDrvB = null, tCalm = 0, bP = 0, helped = false, hit = null, end = Infinity, tRes = 0;
    const vset = (sc.vset || sc.v) / KMH, evs = [], ev = (s, k) => { if (!hit || k === 'bad') evs.push({ t, s, k }); }, log = [], M = { vmin: v, bmax: 0, ttcMin: Infinity, gapMin: Infinity, jmax: 0, tWarn: null, tPart: null, tFull: null, tRel: null, tStop: null, vWarn: null }; let aPrev = 0; const jf = [];
    const setAcc = s => { if (s !== acc) { acc = s; ev('ACC : ' + ACC[s].toLowerCase(), 'acc'); } };
    // Rectangles du véhicule et de l'acteur : axes séparateurs, cap compris.
    const touch = o => { if (!LC.on) return Math.abs(o.y) < (wE + o.w) / 2; const c = Math.cos(LC.psi), s = Math.sin(LC.psi), L2 = p.len / 2, W2 = wE / 2, dx = o.x + o.l / 2 - (x - L2 * c), dy = o.y - (LC.y - L2 * s), a = o.l / 2, b = o.w / 2; return Math.abs(dx) < a + L2 * Math.abs(c) + W2 * Math.abs(s) && Math.abs(dy) < b + L2 * Math.abs(s) + W2 * Math.abs(c) && Math.abs(dx * c + dy * s) < L2 + a * Math.abs(c) + b * Math.abs(s) && Math.abs(-dx * s + dy * c) < W2 + a * Math.abs(s) + b * Math.abs(c); };
    for (let i = 0; t < Math.min(sc.dur, end) + 1e-9; i++, t = i * DT) {
      /* capteurs : mesures prises maintenant, disponibles après la latence */
      if (LC.on) for (const o of acts) { const d = o.x + o.l / 2 - x; o.yl = o.y - LC.y + rd.off(x, d) * (d > 0 ? 1 : 0) - Math.sin(LC.psi) * d; }
      if (i % cyc === 0) acts.forEach((o, k) => {
        const dx = o.x - x, vis = dx > 0 && !hidden(o, acts, x - 1.5) , ang = Math.atan2(Math.abs(o.yl === undefined ? o.y : o.yl), Math.max(.01, dx + o.l / 2)) * 57.2958, r1 = R.n(), r2 = R.n(), n1 = R.n(), n2 = R.n(), n3 = R.n();
        // taux de détection : moitié à la portée annoncée, pertes corrélées d'un cycle à l'autre
        const u = lt[k], rho = Math.exp(-cyc * DT / .15), nu = Math.sqrt(1 - rho * rho); u[0] = rho * u[0] + nu * r1; u[1] = rho * u[1] + nu * r2; const fall = (x, r) => p.pd / 100 / (1 + Math.exp((x - r) / (.07 * r + 1))), still = Math.abs(o.v) < 1 && !o.vru && !(tracks[k] && tracks[k].moved) ? p.radS / 100 : 1;
        const c = !!p.cam && vis && ang < p.camF && phi(u[0]) < fall(dx, Math.max(1, o.vru ? p.camP * see[1] : p.camR * see[0])), r = !!p.rad && vis && ang < p.radF && phi(u[1]) < fall(dx, (o.vru ? p.radP : p.radR) * see[2]) * still;
        // caméra : erreur de distance en d² (géométrie), radar : erreur latérale proportionnelle à la distance (angle)
        const sc1 = Math.max(.1, p.camE / 100 * dx * dx / 50), sc2 = p.sy + .002 * Math.max(0, dx), sr1 = Math.max(.02, p.sx), sr2 = .05 + p.ang / 57.3 * Math.max(0, dx), w = 1 / (sr1 * sr1), wc = 1 / (sc1 * sc1), q = 1 / (sr2 * sr2), qc = 1 / Math.max(1e-4, sc2 * sc2), both = c && r;
        const s1 = both ? Math.sqrt(1 / (w + wc)) : r ? sr1 : sc1, s2 = both ? Math.sqrt(1 / (q + qc)) : r ? sr2 : Math.max(.01, sc2);
        pend.push({ at: t + lat, k, c, r, dx: dx + s1 * n1, y: o.y + s2 * n2, s1, s2, v: r ? o.v + p.sv * n3 : null, vis: vis && dx > 0 }); });
      while (pend.length && pend[0].at <= t + 1e-9) { const z = pend.shift(); let T = tracks[z.k];
        const cdt = cyc * DT, xo = z.dx; // distance relative au moment de la mesure
        if (T) { predict(T.lon, cdt, 4); T.lon.x -= (T.ve || 0) * cdt; predict(T.la, cdt, 3); }
        if (z.c || z.r) { if (!T) T = tracks[z.k] = { lon: kf(xo, z.v === null ? 0 : z.v, z.s1, z.v === null ? 8 : 1), la: kf(z.y, 0, z.s2, 2), n: 0, miss: 0, v0: z.v === null ? 0 : z.v, acc: 0, conf: false, moved: false, nc: 0, nr: 0 };
          else { update(T.lon, xo, z.s1); update(T.la, z.y, z.s2); }
          if (z.v !== null) updateV(T.lon, z.v, Math.max(.02, p.sv));
          T.n++; T.miss = 0; if (z.c) T.nc++; if (z.r) T.nr++; if (!T.conf && T.n >= p.nc) { T.conf = true; if (!seen[z.k]) ev(`${L.KINDS[acts[z.k].kind].n} confirmé${acts[z.k].kind === 'car' || acts[z.k].kind === 'moto' ? 'e' : ''} à ${Math.round(acts[z.k].x - x)} m`, 'sen'); } if (T.conf) { seen[z.k] = 1; if (Math.abs(T.lon.v) > 1.5) T.moved = true; } T.acc += (clamp((T.lon.v - T.v0) / cdt, -12, 12) - T.acc) * cdt / .4; T.v0 = T.lon.v; }
        else if (T && ++T.miss > (T.conf ? 6 : 1)) tracks[z.k] = null;
        if (tracks[z.k]) tracks[z.k].ve = v; }

      /* menaces et cible de suivi, à partir des pistes seulement */
      let best = null, lead = null, hold = false;
      // Trajectoire prévue : écart entre la route réelle et celle que le système suppose, à la distance d.
      const kv0 = LC.on ? car.r / Math.max(2, v) : 0, guess = d => !LC.on || d <= 0 ? 0 : p.path ? (d <= p.pathR ? 0 : rd.off(x, d) - rd.off(x, p.pathR) - Math.tan(clamp(rd.ang(x + p.pathR) - rd.ang(x), -1, 1)) * (d - p.pathR) - rd.k(x + p.pathR) * (d - p.pathR) ** 2 / 2) : rd.off(x, d) - Math.sin(LC.psi) * d - kv0 * d * d / 2, base = d => LC.ev ? LC.y + (LC.goal - LC.y) * Math.min(1, d / Math.max(1, v * LC.ev.T)) : p.path ? 0 : LC.y;
      tracks.forEach((T, k) => { if (!T || !T.conf) return; const o = acts[k], dx = T.lon.x + (T.lon.v - v) * lat, y = T.la.x + T.la.v * lat + guess(dx) - (LC.on ? base(dx) : 0), half = (wE + o.w) / 2; if (dx < -.5) return;
        if (!o.vru && Math.abs(y) < 1.3 && T.lon.v > -1 && (T.moved || p.stat) && (!lead || dx < lead.dx)) lead = { dx: Math.max(.05, dx), v: T.lon.v, a: T.n > 10 ? T.acc : 0, k };
        const rel = v - T.lon.v, al = p.etc && !o.vru && T.n > 10 && T.lon.v > 1 ? Math.min(0, T.acc + .5) : 0; if (rel < .3 && al > -1.5) return; const gap = Math.max(.01, dx);
        // cible qui freine : elle continue à ce rythme jusqu'à l'arrêt
        const vl = Math.max(0, T.lon.v), ts = al < 0 ? vl / -al : Infinity, tm = al < 0 ? (-rel + Math.sqrt(rel * rel - 2 * al * gap)) / -al : gap / rel, ttc = al < 0 && tm > ts ? (gap + vl * vl / (-2 * al)) / Math.max(.1, v) : tm, yh = Math.abs(T.la.v) > .4 ? y + T.la.v * ttc : y, inNow = Math.abs(y) < half; if (Math.abs(yh) > half + p.marg && !(inNow && dx < 1)) return; if (p.two && !(T.nc >= p.nc && T.nr >= p.nc)) return;
        const need = al < 0 ? v * v / (2 * Math.max(.1, dx - .5 + vl * vl / (-2 * al))) : rel * rel / (2 * Math.max(.1, dx - .5)); if (!best || ttc < best.ttc) best = { ttc, need, k, dx, rel, half, vy: T.la.v, y: T.la.x + T.la.v * lat }; });

      /* AEB */
      const was = aeb; if (p.aeb && !(LC.ev && LC.ev.phase === 1)) { const up = best ? Math.max(-.3, p.ttcS * (best.rel * KMH - 48) / 10) : 0, tW = p.ttcW + up, tP = p.ttcP + up, tF = p.ttcF + up;
        const on = best && best.need >= p.gate && v * KMH >= p.vMin, keep = aeb === 2 && (best && best.ttc < Math.max(tW, tP) || v < 1.5), // un freinage partiel dure tant que l'alerte dure, et va au bout à très basse vitesse
          lvl = best && best.ttc < tF && (on || keep) ? 3 : keep ? 2 : !best ? 0 : on && best.ttc < tP ? 2 : best.ttc < tW && v * KMH >= p.vMin && best.need > Math.min(p.gate, 1.5) ? 1 : 0;
        if (aeb === 4) { tFree += DT; if (tFree > p.tHold) { aeb = 0; tFree = 0; tClear = 0; } }
        else if (aeb === 3) { if (v <= .01) { aeb = 4; tFree = 0; } else if (p.rel) { tFree = lvl ? 0 : tFree + DT; if (tFree > p.tRel) { aeb = 0; tFree = 0; M.tRel = t; ev('AEB : freinage relâché, danger écarté', 'aeb'); } } }
        else if (aeb === 2) { if (lvl === 3) aeb = 3; else if (v <= .01) { aeb = 4; tFree = 0; } else if (lvl < 2) { tFree += DT; if (tFree > p.tRel) { aeb = lvl; tFree = 0; } } else tFree = 0; }
        else if (aeb === 1 && !lvl && (tFree += DT) < .6) aeb = 1; // l'alerte ne clignote pas
        else { aeb = lvl; tFree = 0; }
        if (aeb !== was) { if (aeb > was || aeb === 0 && was !== 3) ev('AEB : ' + AEB[aeb].toLowerCase(), 'aeb'); if (aeb >= 1 && M.tWarn === null) { M.tWarn = t; M.vWarn = v; } if (aeb === 2 && M.tPart === null) M.tPart = t; if (aeb === 3 && M.tFull === null) M.tFull = t; if (aeb >= 2) helped = true; }
      }
      /* évitement par la direction : seulement si le freinage ne suffit plus, et si la place est libre */
      if (p.aes && !LC.ev && best && aeb >= 1 && v > 20 / KMH && best.need > p.aesN) {
        const mv = Math.abs(best.vy) > .4 ? best.vy : 0, y1 = best.y + (p.path ? 0 : LC.y) + mv * best.ttc, y2 = y1 + mv * (p.len + 2) / v, room = (lw - wE) / 2 - .3, sides = p.aes === 1 ? [[1, room], [-1, room]] : [[1, lw]]; let pick = null;
        for (const [s, max] of sides) { const yo = s > 0 ? Math.max(y1, y2) : Math.min(y1, y2), full = s * yo + best.half + p.aesM, D = (full > max && full - max < p.aesM - .1 ? max : full) - s * LC.y, goal = LC.y + s * Math.max(0, D); if (Math.abs(goal) > max + 1e-6 || D <= .05) continue; const T = swerveT(D, p.aesA) + .12; if (best.ttc < T * (p.aes === 1 ? .85 : .9)) continue;
          // la voie visée est-elle libre ? véhicules suivis seulement : rien ne surveille l'arrière
          const back = best.dx / v + (p.len + 6) / v + swerveT(D, 3) * .7, free = tracks.every((q, k) => !q || k === best.k || q.lon.x > 120 && q.lon.v > v || Math.abs(q.la.x - goal) > (wE + acts[k].w) / 2 + .35 && Math.sign(q.la.x - LC.y) === s || Math.abs(q.la.x - goal) > (wE + acts[k].w) / 2 + .35 || (q.lon.v < v ? q.lon.x / (v - q.lon.v) > back : q.lon.x > 8)); if (!free) { hold = true; LC.no = t; continue; } if (LC.no !== undefined && t - LC.no < 1) continue; if (!pick || D < pick.D) pick = { D, T, s, goal }; }
        if (pick && (best.ttc < pick.T * 1.25 || best.need > p.aesN * 1.15)) { LC.ev = { t0: t, y0: LC.y, T: pick.T, D: pick.D * pick.s, k: best.k, phase: 1, t1: 0, s: pick.s, max: p.aes === 1 ? room : lw, half: best.half }; LC.goal = pick.goal; LC.on = true; LC.dir = 3; aeb = 1; M.tAes = t; helped = true; ev(`Évitement par la ${pick.s > 0 ? 'gauche' : 'droite'}, ${pick.D.toFixed(1).replace('.', ',')} m`, 'dir'); }
        else if (!pick && hold && !LC.said) { LC.said = true; ev('Évitement refusé : voie occupée', 'dir'); }
      }
      // Replanification : l'obstacle se précise en approchant, l'écart visé peut grandir en cours de manœuvre.
      if (LC.ev && LC.ev.phase === 1) { const E = LC.ev, T = tracks[E.k], u = (t - E.t0) / E.T; if (T && u < .75 && T.lon.x > 2) { let top = E.max; tracks.forEach((q, k) => { if (q && k !== E.k && q.lon.v < v && E.s * q.la.x > E.s * LC.goal) top = Math.min(top, E.s * q.la.x - (wE + acts[k].w) / 2 - .35); }); const g = clamp(E.s * T.la.x + E.half + p.aesM, 0, top), D = g - E.s * E.y0; if (D > E.D * E.s + .03) { E.D += E.s * Math.min(.01, D - E.D * E.s); LC.goal = E.y0 + E.D; } } }
      const inEv = LC.ev && LC.ev.phase === 1; // le freinage laisse l'adhérence à la direction
      const bA = inEv ? p.aesB : aeb === 3 || aeb === 4 ? p.aF : aeb === 2 ? p.aP : 0;

      /* conducteur : réagit après son temps de réaction, contrairement au système */
      let bD = 0; if (p.drv) { let danger = false; if (p.drv === 1) danger = aeb >= 1 && aeb <= 3 && !LC.ev; else for (const o of acts) { const rel = v - o.v, dx = o.x - x; if (dx > 0 && rel > .3 && !hidden(o, acts, x - 1.5) && dx / rel < 4 && rel * rel / (2 * Math.max(.1, dx - 1)) > 1.5 && Math.abs(o.y - LC.y + o.vy * dx / rel) < (wE + o.w) / 2 + .3) danger = true; }
        if (danger) { if (tSee === null) tSee = t; tCalm = 0; } else { tCalm += DT; if (tCalm > .5 && !(tDrvB !== null && v > .01 && p.drv === 1)) { tSee = null; if (tDrvB !== null && v > .01 || tCalm > 1.5) tDrvB = null; } }
        if (tSee !== null && t - tSee >= p.tr && tDrvB === null) { tDrvB = t; helped = true; ev('Conducteur : freine', 'drv'); } if (tDrvB !== null) bD = bP = Math.min(p.drvB, bP + p.drvB / p.tped * DT); else bP = 0; }

      /* ACC */
      if (acc && acc !== 4 && (aeb >= 2 || bD > 0 || inEv)) { setAcc(4); }
      let want = 0; let vt = vset; if (p.vc && rd.K) { for (let d = 0; d <= 140; d += 10) { const k = Math.abs(rd.k(x + d)); if (k > 1e-6) vt = Math.min(vt, Math.sqrt(p.vcA / k + 2 * 1.2 * d)); } } const free = clamp(.6 * (vt - v), p.vc && rd.K ? -2.5 : -1.5, p.accA);
      if (acc === 1) { want = clamp(free, -p.accB, p.accA); if (lead) want = Math.min(want, clamp(p.kp * (lead.dx - p.d0 - p.h * v) + p.kv * (lead.v - v), -p.accB, p.accA)); // suivi, gains mesurés sur route
        if (lead) { const cl = v - lead.v, nd = cl > 0 ? cl * cl / (2 * Math.max(1, lead.dx - p.d0)) : 0; const la = lead.v > .5 ? Math.max(0, -lead.a - .4) : 0; if (nd + la > .7) want = Math.min(want, -Math.min(p.accB, 1.1 * nd + la)); wq.push(want); want = wq.length > nw ? wq[wq.length - 1 - nw] : want; } else wq.length = 0; const stop = lead && lead.v < .5; if (stop && v < 4) want = clamp(.8 * (Math.sqrt(1.6 * Math.max(0, lead.dx - p.d0 - v * (p.tacc + .2))) - v), -p.accB, .8); // fin d'approche : vitesse décroissante jusqu'à la distance d'arrêt
      if (stop && v < .4 && lead.dx < p.d0 + 1.5) { setAcc(2); tStop = 0; } }
      if (acc === 2) { tStop += DT; want = -1; if (lead ? lead.v > .8 && lead.dx > p.d0 * .8 : tStop > .5) { if (tStop <= p.tAuto) setAcc(1); else { setAcc(3); tRes = 0; } } else if (tStop > p.tAuto) { setAcc(3); tRes = 0; } }
      if (acc === 3) { want = -1; const go = !lead || lead.v > .8; tRes = go ? tRes + DT : 0; if (p.re && tRes >= p.tr) { ev('Conducteur : presse RES', 'drv'); setAcc(1); } }

      /* reprise par le conducteur après une intervention */
      let man = 0; const clear = aeb === 0 && !bD && !acts.some(o => o.x + o.l > x && o.x - x < 30 + 2 * v && Math.abs(o.y + o.vy - LC.y * (LC.ev ? 1 : 0)) < (wE + o.w) / 2 + .8 && o.v < v + .5) && !LC.ev;
      if (helped) { tClear = clear ? tClear + DT : 0; if (p.re && tClear >= p.tRe && (acc === 4 || acc === 0)) { helped = false; drv = 2; ev(acc === 4 ? 'Conducteur : repart et réarme l’ACC' : 'Conducteur : repart', 'drv'); if (acc === 4) setAcc(1); } }
      const coast = -res0(v) - (v > 1 ? .4 : 0); // pied levé : traînée, roulement et frein moteur
      if (acc === 0 || acc === 4) man = helped ? (v < .05 ? -1 : coast) : free; const target = acc === 1 || acc === 2 || acc === 3 ? want : man;
      const jl = acc === 1 ? p.accJ : 12; cmd += clamp(target - cmd, -jl * DT, jl * DT); if (aeb >= 2 || bD) cmd = Math.min(cmd, 0);
      const drvS = bD > 0 ? 1 : drv === 2 && Math.abs(v - vset) > 1 ? 2 : 0; if (!drvS) drv = 0;

      /* freins : temps mort, puis vehicle.js ; moteur : puissance et adhérence */
      const drag = v > 0 ? res0(v) + (v > 1 ? .4 : 0) : 0; bq.push(Math.max(bA, bD, -Math.min(0, cmd + drag))); const dem = bq.length > nb ? bq[bq.length - 1 - nb] : 0;
      const up = Math.min(aeb >= 2 || bD || cmd + drag < 0 || acc === 2 || acc === 3 ? 0 : cmd + drag, Math.min(p.pw * 850 / (p.m * Math.max(v, 1)), .45 * mu * G)); drive += (up - drive) * DT / .25;
      const gx = -G * Math.sin(slope); if (!LC.on) car.step(dem, drive, drag, gx, DT);
      else {
        /* direction : position et cap lus avec la latence, courbure anticipée d'autant */
        const sg = x - car.nose, yv = v * Math.sin(car.psi) + car.vy, lead2 = v * (p.lat / 1000 + .12); yq.push([car.e + (i % 4 ? 0 : p.sl * N2.n()) * (LC.dir === 5 ? 0 : 1), yv]); const q = yq[Math.max(0, yq.length - 1 - nl)]; LC.fy = LC.fy === undefined ? q[0] : LC.fy + ((i % 4 ? LC.fy : q[0]) - LC.fy) * .5;
        const road0 = rd.k(sg + lead2 + (LC.dir === 5 ? 0 : 0)), vv = Math.max(v, 3) ** 2, E = LC.ev; let ref = 0, rv = 0, ra = 0, kp = p.lkaK, kd = 2 * .9 * Math.sqrt(p.lkaK), cap = p.lkaA, jerk = p.lkaJ;
        if (E) { const u = (t + .13 - E.t0) / E.T; if (E.phase === 1) { const w = 2 * Math.PI; ref = E.y0 + E.D * shape(u); if (u > 0 && u < 1) { rv = E.D / E.T * (1 - Math.cos(w * u)); ra = E.D / E.T ** 2 * w * Math.sin(w * u); } kp = 5; kd = 4.5; cap = Math.max(p.aesA * 1.25, 3); jerk = 80; const o = acts[E.k]; if (u > 1.1 && (x - p.len > o.x + o.l + 1 || v < .05)) { E.phase = 2; E.t0 = t; E.y0 = car.e; E.D = -car.e; E.T = Math.max(1.5, swerveT(E.D, 2)); LC.dir = 4; ev('Retour au centre de la voie', 'dir'); } }
          else if (v < .05) { LC.ev = null; } else { const w = 2 * Math.PI; ref = E.y0 + E.D * shape(u); if (u < 1) { rv = E.D / E.T * (1 - Math.cos(w * u)); ra = E.D / E.T ** 2 * w * Math.sin(w * u); } kp = 1.5; kd = 2.2; cap = 4; jerk = 15; if (u > 1.3) { LC.ev = null; LC.dir = p.lka ? 1 : 5; ev('Évitement terminé', 'dir'); } } }
        if (!LC.ev && LC.man) { kp = 1.6; kd = 2.2; cap = 7; jerk = 25; LC.dir = 5; } // conducteur au volant
        const need = road0 * v * v - G * Math.sin(bank) * Math.sign(rd.K) * (rd.K ? Math.min(1, Math.abs(rd.k(sg) / rd.K)) : 0), total = need + ra - kp * ((E ? car.e + .13 * yv : LC.fy) - ref) - kd * ((E ? yv : q[1]) - rv), ac = clamp(total, -cap, cap); LC.aCmd += clamp(ac - LC.aCmd, -jerk * DT, jerk * DT);
        if (!LC.ev && !LC.man) { if (Math.abs(total) > cap + .2 && Math.abs(need) > cap - .3) { LC.tLim += DT; if (LC.tLim > .15 && LC.dir !== 2) { LC.dir = 2; if (M.tLim === undefined) { M.tLim = t; ev('Maintien de voie : limite atteinte, alerte', 'dir'); } if (LC.tOver === null) LC.tOver = t; } } else { LC.tLim = 0; if (LC.dir === 2) LC.dir = 1; } if (LC.tOver !== null && p.drv && t - LC.tOver >= p.tr) { LC.man = true; ev('Conducteur : prend le volant', 'drv'); } }
        const gb = G * Math.sin(bank) * Math.sign(rd.K) * (rd.K ? Math.min(1, Math.abs(rd.k(sg) / rd.K)) : 0), want = clamp((LC.aCmd + gb) / vv * p.wb + kus * LC.aCmd, -.6, .6) * (v > .3 ? 1 : 0); LC.del += clamp(want - LC.del, -lim0 * (LC.man ? 1.5 : 1) * DT, lim0 * (LC.man ? 1.5 : 1) * DT);
        car.turn(dem, drive, drag, gx, DT, { del: LC.del, k: rd.k, bank }); LC.y = car.y; LC.psi = car.psi;
        const side = Math.max(Math.abs(car.e), Math.abs(car.y), Math.abs(car.y - p.len * Math.sin(car.psi))) + wE / 2; if (!LC.line && side > lw / 2 && !hit) { LC.line = true; M.tLine = t; ev(`Franchit la ligne ${car.e > 0 ? 'de gauche' : 'de droite'}`, LC.ev ? 'dir' : 'bad'); }
        if (!LC.out && !hit && (car.e - wE / 2 < ROAD_R - .9 || car.e + wE / 2 > ROAD_L + .9)) { LC.out = { t, v: v * KMH }; ev(`Sortie de route à ${(v * KMH).toFixed(0)} km/h`, 'bad'); end = Math.min(end, t + 1); }
        LC.tRoll = car.ltr > 1 ? LC.tRoll + DT : 0; if (!LC.roll && !hit && LC.tRoll > .3) { LC.roll = { t, v: v * KMH }; ev(`Renversement à ${(v * KMH).toFixed(0)} km/h`, 'bad'); end = Math.min(end, t + 1); }
      } a = car.a;
      const vn = car.v; if (vn < .01 && v >= .01 && M.tStop === null && !hit) { M.tStop = t; ev('Véhicule arrêté', 'veh'); }
      /* véhicule suiveur : conducteur qui voit l'écart et la vitesse avec 1,25 s de retard */
      if (rear) { rq.push([x, v, a]); const q = rq.length > 125 ? rq[rq.length - 126] : [(rq.length - 126) * DT * sc.v / KMH, sc.v / KMH, 0], gd = q[0] - p.len - rear.xd(125), cl = rear.vd(125) - q[1], vr = rear.vd(125), nd = q[2] < -1.5 ? vr * vr / (2 * Math.max(.5, gd - 1 + q[1] * q[1] / (-2 * q[2]))) : cl > 0 ? cl * cl / (2 * Math.max(.5, gd - 1)) : 0; let ar = clamp(.12 * (gd - 2 - sc.rear * rear.v) - .9 * cl, -3, 1.2); if (nd > 1.5) ar = -Math.min(8, .85 * mu * G, 1.3 * nd); rear.a += clamp(ar - rear.a, -25 * DT, 12 * DT); rear.v = Math.max(0, rear.v + rear.a * DT); rear.x += rear.v * DT; rear.h.push([rear.x, rear.v]);
        if (!rear.hit && rear.x >= x - p.len) { rear.hit = { t, rel: Math.max(0, rear.v - v) * KMH }; ev(`Choc arrière du véhicule suiveur, ${rear.hit.rel.toFixed(0)} km/h relatifs`, 'bad'); } if (rear.hit) { rear.x = Math.min(rear.x, x - p.len); rear.v = Math.min(rear.v, v); } }

      /* bilan et enregistrement */
      let near = null; for (const o of acts) { const dx = o.x - x, half = (wE + o.w) / 2; if (dx + o.l > 0 && Math.abs(o.y - LC.y) < half) { if (dx > -.5 && (!near || dx < near.dx)) near = { dx, o }; } }
      const main = acts[0], rel0 = main ? v - main.v : 0, gap0 = main ? main.x - x : null, tt = near && v - near.o.v > .1 && near.dx > 0 ? near.dx / (v - near.o.v) : null;
      if (!hit) { if (tt !== null) M.ttcMin = Math.min(M.ttcMin, tt); if (near && near.dx >= 0) M.gapMin = Math.min(M.gapMin, near.dx); M.bmax = Math.max(M.bmax, -a); M.vmin = Math.min(M.vmin, vn); jf.push(a); if (jf.length > 10) jf.shift(); }
      const J = jf.length > 9 ? (jf[9] - jf[0]) / .09 : 0; if (!hit && v > .5) M.jmax = Math.max(M.jmax, Math.abs(J));
      if (i % 2 === 0) log.push({ t, x, v, a, dem: -Math.max(bA, bD, -Math.min(0, cmd)) + Math.max(0, bA || bD ? 0 : cmd), j: J, aeb, acc, drv: drvS, ttc: tt, ttcE: best ? best.ttc : null, gap: gap0, vT: main ? main.v : null, need: best ? best.need : 0, y: LC.y, psi: LC.psi, ay: LC.on ? car.ay : 0, del: LC.del * 57.2958 * p.rat, wh: LC.del, roll: car.roll, ltr: car.ltr, dir: LC.dir, esc: car.esc && LC.on, k: rd.k(x), th: car.th, s: car.slip, abs: car.abs, xr: rear ? rear.x : null, vr: rear ? rear.v : null, o: acts.map((o, k) => ({ x: o.x, y: o.y, v: o.v, vy: o.vy, c: !!(tracks[k] && tracks[k].conf), n: tracks[k] ? tracks[k].n : 0, tx: tracks[k] ? x + tracks[k].lon.x : null })) });
      for (const o of acts) { if (hit) break; const dx = o.x - x; if (dx <= (LC.on ? .25 : 0) && x - p.len < o.x + o.l && touch(o)) { const front = dx > -.6 - Math.max(0, v - o.v) * DT; hit = { k: o.i, t, v: v * KMH, rel: Math.max(0, v - o.v) * KMH, front }; ev(`${front ? 'Choc' : 'Contact latéral'} avec ${L.KINDS[o.kind].n.toLowerCase()}, ${hit.rel.toFixed(0)} km/h relatifs`, 'bad'); end = t + .6; } }
      if (hit) { v = 0; a = 0; drive = 0; cmd = 0; car.v = 0; } else { x = car.x; v = vn; } for (const o of acts) if (!hit) o.step(t + DT);
      aPrev = a;
    }
    return { log, ev: evs, hit, out: LC.out, roll: LC.roll, line: LC.line, evaded: M.tAes !== undefined, M: { ...M, ayMax: log.reduce((g, l) => Math.max(g, Math.abs(l.ay)), 0), dev: log.reduce((g, l) => Math.max(g, Math.abs(l.y)), 0), stopGap: M.tStop !== null && !hit && acts[0] ? log.reduce((g, l) => l.t <= M.tStop + .02 ? l.gap : g, null) : null, lead: M.tWarn !== null && M.tFull !== null ? M.tFull - M.tWarn : null }, rear: rear && rear.hit, cap, tEnd: log[log.length - 1].t };
  }

  // Répète l'essai avec la dispersion constatée d'un passage à l'autre : seuils, adhérence, conducteur, bruit des capteurs.
  function repeat(p, sc, n = 30) { const hits = []; let front = 0, back = 0, off = 0, over = 0, line = 0; for (let s = 1; s <= n; s++) { const r = run(p, sc, { seed: s, vary: true }); if (r.hit) { front++; hits.push(r.hit.rel); } if (r.rear) back++; if (r.out) off++; if (r.roll) over++; if (r.line) line++; } hits.sort((a, b) => a - b); return { n, front, back, off, over, line, med: hits.length ? hits[hits.length >> 1] : 0, max: hits.length ? hits[hits.length - 1] : 0 }; }

  /* Balayage. AXES : grandeurs de l'essai qu'on peut balayer en plus des paramètres du système.
   * cell : n passages avec dispersion (ou un seul sans), mêmes tirages d'un point à l'autre pour que les écarts viennent du réglage. */
  const AXES = {
    'sc.v': { n: 'Vitesse initiale', u: 'km/h', min: 5, max: 160, step: 1, def: [30, 130], ok: () => true },
    'sc.mu': { n: 'Adhérence µ', u: '', min: .05, max: 1.2, step: .01, def: [.2, 1.17], ok: () => true },
    'sc.d': { n: 'Distance du premier usager', u: '', min: 0, max: 400, step: .1, ok: s => s.actors.length > 0 },
    'sc.cR': { n: 'Rayon du virage', u: 'm', min: 25, max: 3000, step: 5, def: [60, 500], ok: s => s.cR > 0 },
    'sc.fog': { n: 'Visibilité caméra', u: '%', min: 5, max: 100, step: 1, def: [20, 100], ok: () => true },
    'sc.rear': { n: 'Temps d’écart du suiveur', u: 's', min: .3, max: 5, step: .1, def: [.4, 2.8], ok: s => s.rear > 0 } };
  function setSpeed(sc, v) { const old = sc.v; if (sc.same) for (const o of sc.actors) { if (o.v === old) o.v = v; for (const e of o.ev) if (e.v === old) e.v = v; } if (sc.vset === old) sc.vset = v; sc.v = v; }
  const axisGet = (p, sc, k) => k === 'sc.d' ? sc.actors.length ? sc.actors[0].d : 0 : k.startsWith('sc.') ? sc[k.slice(3)] : p[k];
  function axisSet(p, sc, k, v) { if (k === 'sc.v') setSpeed(sc, v); else if (k === 'sc.d') { if (sc.actors.length) sc.actors[0].d = v; } else if (k.startsWith('sc.')) { sc[k.slice(3)] = v; if (k === 'sc.mu') sc.road = 'libre'; } else p[k] = v; }
  function cell(p0, sc0, axes, vals, n = 10) {
    const p = { ...p0 }, sc = JSON.parse(JSON.stringify(sc0)), hits = [], gaps = []; axes.forEach((k, i) => axisSet(p, sc, k, vals[i])); let fail = 0, brake = 0;
    for (let s = 1; s <= n; s++) { const r = run(p, sc, { seed: s, vary: n > 1 }); if (r.hit) hits.push(r.hit.rel); if (r.hit || r.rear || r.out || r.roll || r.line && !r.evaded) fail++; if (r.M.tFull !== null) brake++; const g = r.hit ? 0 : r.M.gapMin; if (Number.isFinite(g) && g !== null) gaps.push(g); }
    const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; return { n, fail, hit: hits.length, brake, med: hits.length ? mid(hits) : 0, max: hits.length ? hits[hits.length - 1] : 0, gap: gaps.length ? mid(gaps) : null }; }

  /* Confrontation aux essais AAA. Mesurés et imposés : masse, répartition, TTC d'alerte et de début de freinage.
   * Calée sur les essais à 48 km/h : la décélération demandée. Prédit : la vitesse d'impact ou l'écart final à 64 km/h. */
  function aaa() {
    return L.AAA.map(q => { const base = { ...L.defaults('suv'), m: q.m, wf: q.wf, fb: q.m * .0135, ttcP: 0, gate: 0, ttcS: 0, drv: 0, acc: 0, pd: 100, radS: 100, sx: .05, camE: .5, sv: .02, ang: .02, sy: .01 };
      const one = (r, a) => { const sc = { ...L.TESTS.ccrs, v: r.v, vset: r.v, road: 'bitume', mu: 1.17, dur: 9 }; let t = r.ttcB + .15, o; for (let i = 0; i < 6; i++) { o = run({ ...base, aF: a, ttcW: r.ttcW, ttcF: t }, sc); const l = o.log.find(x => x.a < -.15 * G && x.gap > 0); if (!l) break; const got = l.gap / l.v; if (Math.abs(got - r.ttcB) < .004) break; t += r.ttcB - got; } const f = o.log.filter(x => x.a < -.15 * G && x.v > 0); return { hit: o.hit ? o.hit.rel : 0, gap: o.hit ? 0 : o.M.gapMin, g: f.length ? (f[0].v - f[f.length - 1].v) / (f[f.length - 1].t - f[0].t) / G : 0 }; };
      let aF = 0, e = 9; for (let m = 4; m <= 12; m += .5) { const d = Math.abs(one(q.runs[0], m).g - q.runs[0].g); if (d < e) { e = d; aF = m; } }
      return { n: q.n, aF, runs: q.runs.map(r => ({ ...r, sim: one(r, aF) })) }; });
  }

  // Rejoue les essais du règlement qui s'applique au véhicule : [vitesse, limite admise, vitesse d'impact simulée].
  function regulation(p, cat) {
    const Lm = L.LIMITS[cat], q = { ...p, drv: 0, acc: 0, aeb: 1 }, base = { acc: 0, road: 'piste', mu: 1, fog: 100, slope: 0, dur: 16 }, worst = (v, actors) => { let w = 0; for (let s = 1; s <= 3; s++) { const h = run(q, { ...base, v, vset: v, actors }, { seed: s }).hit; if (h) w = Math.max(w, h.rel); } return w; };
    const car = o => ({ kind: 'car', d: 6, du: 's', y: 0, v: 0, ev: [], ...o });
    return { src: Lm.src, aMin: Lm.aMin, fixe: Lm.car.map(([v, m]) => [v, m, worst(v, [car({})])]), mobile: Lm.car.filter(r => r[0] <= 70).map(([v, m]) => [v, m, worst(v + 20, [car({ v: 20 })])]), pieton: Lm.ped && Lm.ped.map(([v, m]) => [v, m, worst(v, [car({ kind: 'adult', cross: { side: -1, vy: 5, imp: 50, y0: 5, stop: null } })])]) };
  }
  Object.assign(A.labo, { run, repeat, cell, AXES, axisGet, axisSet, setSpeed, road, plan, aaa, regulation, brakeCap, AEB, ACC, DRV, DIR, DT });
  if (typeof module !== 'undefined') module.exports = A;
})(typeof module !== 'undefined' ? require('./vehicle.js') : self.ADAS);
