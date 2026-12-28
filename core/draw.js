/* Primitives de dessin partagées par les scènes (canvas 2D). Angles et distances en pixels. */
(function (A) {
  'use strict';
  const fr = (x, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const draw = {
    fr,
    rr(c, x, y, w, h, r, f) { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); },
    // Voiture vue de dessus, nez vers +x ; (x, y) = milieu du pare-chocs avant.
    car(c, x, y, k, color, o = {}) {
      const L = (o.L || 4.7) * k, w = (o.w || 1.8) * k, rr = draw.rr; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); if (o.flip) c.scale(-1, 1);
      rr(c, -L + 4, -w / 2 + 5, L, w, w * .28, 'rgba(0,0,0,.28)');
      if (o.brake) for (const s of [-.33, .33]) { c.fillStyle = 'rgba(255,40,50,.4)'; c.beginPath(); c.arc(-L, w * s, w * .3, 0, 7); c.fill(); }
      for (const a of [.18, .78]) for (const b of [-.53, .43]) rr(c, -L * a - .07 * L, w * b, .14 * L, .1 * w, 2, '#16181c');
      rr(c, -L, -w / 2, L, w, w * .28, color); rr(c, -L, w * .32, L, w * .18, w * .16, 'rgba(0,0,0,.16)');
      rr(c, -L * .84, -w * .41, L * .56, w * .82, w * .2, '#162033'); rr(c, -L * .7, -w * .38, L * .29, w * .76, w * .13, color);
      if (o.brake) for (const b of [-.44, .22]) rr(c, -L, w * b, .03 * L, w * .22, 1, '#ff2d3a');
      c.restore();
    },
    ped(c, x, y, k, swing) {
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x + 4, y + 5, .42 * k, .34 * k, 0, 0, 7); c.fill();
      draw.rr(c, x - .24 * k, y - .2 * k + swing, .16 * k, .4 * k, 3, '#1b2230'); draw.rr(c, x + .1 * k, y - .2 * k - swing, .16 * k, .4 * k, 3, '#1b2230');
      c.fillStyle = '#e8192c'; c.beginPath(); c.ellipse(x, y, .44 * k, .27 * k, 0, 0, 7); c.fill(); c.fillStyle = '#4b2e20'; c.beginPath(); c.arc(x, y, .19 * k, 0, 7); c.fill();
    },
    line(c, pts, color, w = 2, dash) { if (pts.length < 2) return; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); },
    text(c, s, x, y, o = {}) { c.font = `${o.b ? 700 : 400} ${o.size || 14}px Overpass,Arial,sans-serif`; c.fillStyle = o.color || '#fff'; c.textAlign = o.align || 'left'; c.textBaseline = o.base || 'middle'; c.fillText(s, x, y); c.textAlign = 'left'; },
    ground(c, W, H) { c.fillStyle = '#4a4f58'; c.fillRect(0, 0, W, H); },
    // Dernier instant enregistré avant t, et interpolation linéaire d'un champ.
    at(log, t) { let a = 0, b = log.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (log[m].t <= t) a = m; else b = m - 1; } const p = log[a], q = log[Math.min(a + 1, log.length - 1)], f = q.t > p.t ? Math.min(1, Math.max(0, (t - p.t) / (q.t - p.t))) : 0;
      return { i: a, p, q, of: g => { const u = g(p); return u + (g(q) - u) * f; } }; }
  };
  A.draw = draw;
})(self.ADAS);
