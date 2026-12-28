(function (A) {
  'use strict';
  const D = A.draw, { fr } = D, E = A.models.prediction;
  A.scenes.prediction = {
    limits: 'Un seul piéton, qui se déplace perpendiculairement à la chaussée. Seule sa position est observée : ni regard, ni posture, ni passage piéton, ni feu, alors que ces indices comptent dans la réalité.',
    slow: .6,
    story(kind, r, sys) { const s = r.scenario;
      if (kind === 'alarm') return `Le piéton arrive à ${fr(s.vp, 1)} m/s et s’arrête à ${fr(s.stop, 2)} m du bord. ${r.tAlert === null ? 'Aucune alerte.' : `L’alerte part ${r.log.length ? 'quand il est encore à ' + fr(Math.max(0, D.at(r.log, r.tAlert).p.y), 2) + ' m' : ''}, pour rien.`}`;
      return `Le piéton ralentit de ${fr(s.hes)} % à ${fr(s.at, 2)} m du bord, puis traverse. ${r.warn > 0 ? `L’alerte ne le précède que de ${fr(r.warn, 2)} s` : 'Aucune alerte ne tient jusqu’à son entrée'} : il en faudrait 0,6.`; },
    draw(c, W, H, t, r, sys, kind) {
      const g = D.at(r.log, t), y = g.of(l => l.y), split = Math.round(W * (W < 600 ? .4 : .42)), k = (H - 40) / 7.6, edge = H - 1.5 * k, Y = m => edge - m * k, px = split / 2;
      c.fillStyle = '#a9adb3'; c.fillRect(0, 0, split, H); c.strokeStyle = '#979ba2'; c.lineWidth = 1; for (let m = 1; m < 8; m++) { c.beginPath(); c.moveTo(0, Y(m)); c.lineTo(split, Y(m)); c.stroke(); }
      c.fillStyle = '#4a4f58'; c.fillRect(0, edge, split, H); c.fillStyle = '#d2d5d9'; c.fillRect(0, edge - .16 * k, split, .16 * k);
      D.line(c, [[0, Y(sys.from)], [split, Y(sys.from)]], '#1d63d8', 2, [6, 5]); if (W >= 600) D.text(c, 'Début du suivi', 12, Y(sys.from) + 14, { color: '#10182a', size: 14 });
      const m = r.log[g.i]; if (y < sys.from) { const reach = y + m.v * -sys.hor; c.strokeStyle = 'rgba(200,16,46,.75)'; D.line(c, [[px, Y(y)], [px, Y(Math.max(-1.3, reach))]], 'rgba(200,16,46,.8)', 3); }
      D.ped(c, px, Y(y), k * 1.1, m.v > .05 ? Math.sin(t * 9) * .2 * k : 0);
      c.fillStyle = '#2f343c'; c.fillRect(split, 0, W, H); const l = split + 46, rt = 16, tp = 74, b = H - 30, T = q => l + q / r.tEnd * (W - l - rt), V = q => b - q * (b - tp);
      for (const q of [0, .5, 1]) { D.line(c, [[l, V(q)], [W - rt, V(q)]], 'rgba(255,255,255,.14)', 1); D.text(c, `${q * 100} %`, l - 6, V(q), { size: 13, align: 'right' }); }
      D.text(c, W < 600 ? 'P(traversée)' : 'Probabilité de traversée estimée', l, tp - 16, { size: 13 });
      D.line(c, [[l, V(sys.th)], [W - rt, V(sys.th)]], '#fff', 1.5, [6, 5]); D.text(c, 'Seuil', W - rt, V(sys.th) - 9, { size: 13, align: 'right' });
      D.line(c, r.log.slice(0, g.i + 1).map(q => [T(q.t), V(q.p)]), '#ffd23f', 3);
      const al = r.tAlert !== null && t >= r.tAlert; if (al) D.line(c, [[T(r.tAlert), tp], [T(r.tAlert), b]], '#ff5a66', 2);
      const inn = t >= r.tEnd - 1e-6 && r.tIn !== null;
      return { left: '', red: al || inn, badge: inn && r.fail ? 'Alerte trop tardive' : al ? (kind === 'alarm' ? 'Alerte pour rien' : 'Alerte') : `${fr(Math.max(0, y), 1)} m du bord` };
    }
  };
})(self.ADAS);
