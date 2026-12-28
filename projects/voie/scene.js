(function (A) {
  'use strict';
  const D = A.draw, { fr } = D, E = A.models.voie;
  A.scenes.voie = {
    limits: 'Un modèle bicyclette à vitesse constante : ni roulis, ni transfert de charge, ni correcteur de trajectoire (ESP), ni conducteur. La courbure de la route est supposée bien lue, avec un retard.',
    speed: 1,
    story(kind, r, sys) { const s = r.scenario;
      if (kind === 'sway') return `En ligne droite à ${fr(s.v0)} km/h, des rafales de ${fr(s.gust)} N font osciller la voiture. Accélération latérale efficace : ${fr(r.rms, 2)} m/s², pour une limite fixée à 0,55. Écart maximal au centre : ${fr(r.max, 2)} m.`;
      return `Virage de ${s.curv > .05 ? fr(1000 / s.curv) + ' m de rayon' : 'rayon infini'} à ${fr(s.v0)} km/h : il demande ${fr(r.need, 1)} m/s², et la chaussée en offre ${fr(s.mu * 9.81, 1)}. ${r.tOut === null ? 'La voiture reste dans sa voie.' : `La voiture mord la ligne au bout de ${fr(r.tOut, 1)} s.`}`; },
    draw(c, W, H, t, r, sys, kind) {
      const g = D.at(r.log, t), e = g.of(l => l.e), psi = g.of(l => l.psi), d = g.of(l => l.d), K = kind === 'out' ? r.scenario.curv / 1000 : 0;
      const k = Math.max(7, W / 80), cx = Math.min(W * .32, 26 * k), cy = H * .58, curv = q => K * Math.min(1, Math.max(0, (q - E.ENTRY) / E.CLOTH));
      const path = dir => { let a = -psi, x = Math.sin(psi) * -e * -1, y = -e * Math.cos(psi), q = d; const o = [[x, y, a, q]]; for (let i = 0; i < 2 * W / k; i++) { const h = .5 * dir; a += curv(q) * h; q += h; x += Math.cos(a) * h; y += Math.sin(a) * h; o.push([x, y, a, q]); } return o; };
      const line = path(-1).reverse().concat(path(1).slice(1)), P = off => line.map(([x, y, a]) => [cx + (x - Math.sin(a) * off) * k, cy - (y + Math.cos(a) * off) * k]);
      c.fillStyle = '#7f8791'; c.fillRect(0, 0, W, H); D.line(c, P(1.75), '#4a4f58', 7.9 * k);
      D.line(c, P(5.4), '#eceef0', .13 * k); D.line(c, P(-1.75), '#eceef0', .13 * k);
      const mid = P(1.75); for (let i = 0; i < line.length - 6; i++) { const m = ((line[i][3] % 9) + 9) % 9; if (m < 3) D.line(c, [mid[i], mid[i + 1]], '#eceef0', .13 * k); }
      // trace du centre de la voiture, reportée sur la route
      const near = (q) => { const i = Math.round((q - line[0][3]) * 2); return line[i]; };
      D.line(c, r.log.slice(0, g.i + 1).map(l => { const n = near(l.d); return n && [cx + (n[0] - Math.sin(n[2]) * l.e) * k, cy - (n[1] + Math.cos(n[2]) * l.e) * k]; }).filter(Boolean), '#ffd23f', 2.5);
      D.car(c, cx + 2.2 * k, cy, k, '#1d63d8');
      const out = Math.abs(e) > E.HALF;
      return { left: `${fr(r.scenario.v0)} km/h, à ${fr(Math.abs(e), 2)} m du centre`, red: out || (kind === 'sway' && r.fail), badge: out ? 'Hors de la voie' : kind === 'sway' ? `${fr(Math.abs(g.of(l => l.ay)), 1)} m/s² latéral` : curv(d) > 0 ? `Virage : ${fr(Math.abs(g.of(l => l.ay)), 1)} m/s²` : 'Ligne droite' };
    }
  };
})(self.ADAS);
