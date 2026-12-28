/* Dessin du trajet, vu de dessus : la caméra suit la voiture et la route va vers la droite. */
(function (A) {
  'use strict';
  const D = A.draw, { fr } = D, T = A.trip, STEP = 2;
  // Ligne centrale de la voie, intégrée une fois pour toutes à partir de la courbure.
  const mid = []; for (let d = -80, x = 0, y = 0, h = 0; d < T.END + 300; d += STEP) { mid.push([x, y, h]); h += T.curv(d) * STEP; x += Math.cos(h) * STEP; y += Math.sin(h) * STEP; }
  const base = d => { const u = Math.max(0, Math.min(mid.length - 2, (d + 80) / STEP)), i = Math.floor(u), f = u - i, a = mid[i], b = mid[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  const rnd = i => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };
  const TOWN = [985, 1370], PARK = [1195, T.CROSSER - T.PARK_GAP], GREY = ['#8c939d', '#c3c7cc', '#5d6570', '#a7adb6'];
  const NAME = { car: 'Voiture', oncoming: 'Voiture en face', plate: 'Plaque métallique', ped: 'Piéton', crate: 'Obstacle' };

  T.draw = (c, W, H, f, run, t) => {
    const k = Math.max(5.2, Math.min(13, W / 88)), cd = f.d + (W * 0.5 - Math.min(W * 0.27, 300)) / k, [ox, oy, oh] = base(cd), [, , hh] = base(f.d), rot = (oh + hh) / 2, co = Math.cos(rot), si = Math.sin(rot);
    const P = (d, l) => { const [x, y, h] = base(d), wx = x - Math.sin(h) * l - ox, wy = y + Math.cos(h) * l - oy; return [W / 2 + (wx * co + wy * si) * k, H * 0.56 - (-wx * si + wy * co) * k]; };
    const ang = d => rot - base(d)[2], lo = f.d - W / k * 0.7, hi = f.d + W / k * 1.1, strip = (a, b, l1, l2, col) => { a = Math.max(a, lo); b = Math.min(b, hi); if (b <= a) return; c.fillStyle = col; c.beginPath(); for (let d = a; ; d = Math.min(b, d + 5)) { c.lineTo(...P(d, l1)); if (d === b) break; } for (let d = b; ; d = Math.max(a, d - 5)) { c.lineTo(...P(d, l2)); if (d === a) break; } c.fill(); };
    const block = (d, l, w, h, col, r = 3) => { const [x, y] = P(d, l); c.save(); c.translate(x, y); c.rotate(ang(d)); D.rr(c, 0, -h * k / 2, w * k, h * k, r, col); c.restore(); };
    // décor
    c.fillStyle = '#6f8a63'; c.fillRect(0, 0, W, H);
    for (let i = Math.floor(lo / 11); i < hi / 11; i++) { const d = i * 11 + rnd(i) * 7; if (d > TOWN[0] - 12 && d < TOWN[1] + 12) continue;
      for (const s of [-1, 1]) { const q = rnd(i * 3 + s), l = s > 0 ? 11 + q * 16 : -8 - q * 14; if (d > T.EXIT - 20 && d < T.EXIT + 90 && s < 0) continue; const [x, y] = P(d, l), r = (1.5 + q * 1.4) * k; c.fillStyle = 'rgba(20,40,20,.25)'; c.beginPath(); c.arc(x + 5, y + 6, r, 0, 7); c.fill(); c.fillStyle = q > .5 ? '#46683f' : '#527548'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
    strip(TOWN[0], TOWN[1], -40, 40, '#a9aeb5');
    for (let i = Math.floor(TOWN[0] / 24); i * 24 < TOWN[1] - 24; i++) if (i * 24 > TOWN[0] && i * 24 < hi && i * 24 + 20 > lo) for (const l of [16, -18]) { block(i * 24 + 1, l - .6, 20, 11, 'rgba(0,0,0,.2)'); block(i * 24, l, 20, 11, ['#b86f52', '#8d5b4c', '#c49a6c'][Math.floor(rnd(i + l) * 3)]); block(i * 24, l, 20, 1.2, 'rgba(255,255,255,.22)', 0); }
    strip(T.EXIT, T.EXIT + 70, -2, -5.4, '#5a606a'); for (const e of [0]) { strip(T.EXIT + 30, T.EXIT + 105, -5, -13, '#5a606a'); }
    strip(PARK[0] - 6, PARK[1] + 2, -1.8, -4.9, '#5a606a');
    strip(-80, T.END + 280, -1.95, 5.45, '#4a4f58');
    strip(-80, T.END + 280, 5.1, 5.25, '#e9ebee'); strip(-80, T.EXIT, -1.7, -1.85, '#e9ebee'); strip(T.EXIT + 70, T.END + 280, -1.7, -1.85, '#e9ebee');
    for (let d = Math.floor(lo / 9) * 9; d < hi; d += 9) strip(d, d + 3.2, 1.68, 1.82, '#e9ebee');
    for (let i = 0, d = PARK[1]; d > PARK[0]; i++, d -= 6.2) if (d > lo && d - 5 < hi) { const [x, y] = P(d, -3.15); D.car(c, x, y, k, GREY[i % 4], { rot: ang(d) }); }
    // portée de la caméra et du radar
    const [ex, ey] = P(f.d, f.e), h0 = ang(f.d) - f.psi, nose = [ex + Math.cos(h0) * T.NOSE * k, ey + Math.sin(h0) * T.NOSE * k], fan = (r, a, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(...nose); c.arc(nose[0], nose[1], r * k, h0 - a, h0 + a); c.fill(); };
    if (run.on.fusion) fan(150, .1, 'rgba(255,170,60,.16)'); fan(100 * run.vis, .3, 'rgba(120,180,255,.17)');
    // trajectoire prévue
    if (f.plan && f.plan.act === 'swerve' && f.mode === 'evite') { const pts = run.log.filter(l => l.t >= f.t && l.d < T.CRATE + 60).map(l => P(l.d + T.NOSE, l.e)); D.line(c, pts, '#ffd23f', 3, [9, 7]); }
    // objets
    const lab = [];
    for (const o of f.objs) { const [x, y] = P(o.d, o.l), a = ang(o.d); if (x < -90 || x > W + 90) continue; let r = 1.5;
      if (o.kind === 'car') D.car(c, x, y, k, '#f0f2f4', { rot: a, brake: o.brake }); else if (o.kind === 'oncoming') D.car(c, x, y, k, '#e3b23c', { rot: a + Math.PI });
      else if (o.kind === 'plate') { block(o.d - .6, o.l, 1.3, 1.3, '#a3a9b1'); block(o.d - .4, o.l, .9, .9, '#8a9099'); r = 1.2; }
      else if (o.kind === 'crate') { block(o.d + .15, o.l - .15, T.WLEN, 1.7, 'rgba(0,0,0,.3)'); block(o.d, o.l, T.WLEN, 1.7, '#a8642c'); for (const q of [.4, 1.85, 3.3]) block(o.d + q, o.l, .9, 1.4, '#cf8a4a', 1); }
      else { D.ped(c, x, y, Math.max(k * 1.5, 15), o.v > .1 ? Math.sin(t * 9) * 2.5 : 0); r = 1.3; }
      const len = o.kind === 'car' ? 4.7 : o.kind === 'crate' ? T.WLEN : 0, mx = o.kind === 'crate' ? 1 : -1, cxo = x + Math.cos(a) * mx * len / 2 * k, cyo = y + Math.sin(a) * mx * len / 2 * k, R = (r + len * .32) * k + 6;
      if (o.x >= 0 && (o.conf || o.c || o.r) && o.kind !== 'oncoming') { c.strokeStyle = o.conf ? '#ffd23f' : 'rgba(255,255,255,.75)'; c.lineWidth = o.conf ? 3 : 2; c.setLineDash(o.conf ? [] : [4, 5]); c.beginPath(); c.arc(cxo, cyo, R, 0, 7); c.stroke(); c.setLineDash([]); }
      let s = NAME[o.kind]; if (o.kind === 'ped') s = o.hid && o.x > 0 ? 'Piéton caché' : o.conf ? run.on.prediction ? `Va traverser : ${fr(o.p * 100)} %` : 'Piéton' : 'Piéton'; else if (o.kind === 'plate' && o.x > 0) s = o.conf ? 'Prise pour un obstacle' : 'Plaque métallique';
      if (o.x > -2 || o.kind === 'oncoming') lab.push([s, cxo, cyo - R - 12]); }
    D.car(c, nose[0], nose[1], k, '#1d63d8', { rot: h0, brake: f.a < -.4 });
    // météo
    if (run.weather === 'pluie') { c.fillStyle = 'rgba(30,50,80,.18)'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(215,230,255,.4)'; c.lineWidth = 1.3; c.beginPath(); for (let i = 0; i < 130; i++) { const x = (rnd(i) * (W + 90) + t * 60) % (W + 90) - 40, y = (rnd(i + 500) * H + t * 420) % H; c.moveTo(x, y); c.lineTo(x + 3, y + 15); } c.stroke(); }
    if (run.weather === 'brouillard') { const g = c.createRadialGradient(nose[0], nose[1], 14 * k, nose[0], nose[1], 46 * k); g.addColorStop(0, 'rgba(214,220,226,.12)'); g.addColorStop(1, 'rgba(214,220,226,.84)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    for (const [s, x, y] of lab) { c.font = '700 14px Overpass,Arial,sans-serif'; const w = c.measureText(s).width + 16, px = Math.max(6, Math.min(W - w - 6, x - w / 2)), py = Math.max(50, y - 14); D.rr(c, px, py, w, 24, 5, 'rgba(16,24,42,.82)'); D.text(c, s, px + 8, py + 13, { b: 1 }); }
  };
})(self.ADAS);
