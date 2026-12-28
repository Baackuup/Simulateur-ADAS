(function (A) {
  'use strict';
  const D = A.draw, { fr } = D, E = A.models.acc;
  A.scenes.acc = {
    limits: 'Huit voitures identiques, sur une seule voie, toutes en ACC et sans conducteur qui reprenne la main. La pente, le vent et le bruit de mesure sont ignorés. Le voisin s’insère dès que l’écart lui suffit.',
    speed: 3,
    story(kind, r, sys) { const s = r.scenario;
      if (kind === 'cut') return r.inserted ? `L’ACC laisse ${fr(r.gap0)} m, soit ${fr(r.gap0 / (s.v0 / 3.6), 2)} s. Un voisin qui se contente de ${fr(s.accept, 2)} s s’y glisse, et l’ACC freine jusqu’à ${fr(r.peak, 1)} m/s².` : 'L’écart est trop court pour le voisin : il ne s’insère pas.';
      return `Le meneur perd ${fr(s.dv)} km/h. ${r.crash ? `La voiture ${r.crash} percute celle qui la précède.` : `La huitième voiture derrière lui en perd ${fr(r.drop)}, soit ${fr(r.ratio, 2)} fois plus.`}`; },
    draw(c, W, H, t, r, sys, kind) {
      const g = D.at(r.log, t), n = r.log[0].x.length, x = i => g.of(l => l.x[i]), v = i => g.of(l => l.v[i]), wave = kind === 'wave', all = Array.from({ length: n }, (_, i) => i);
      D.ground(c, W, H); const road = H * .36, y = wave ? H * .24 : H * .25;
      const span = wave ? x(0) - x(n - 1) + 14 : Math.max(60, r.gap0 + 16), k = W / span, kc = Math.max(k, wave ? 3.2 : 6), front = wave ? x(0) + 5 : x(1) + r.gap0 + 9, X = m => W - (front - m) * k;
      c.fillStyle = '#eceef0'; const per = 13, off = front % per; for (let m = 0; m < span + per; m += per) c.fillRect(W - (off + m) * k, y - 1.9 * kc - 4, 3 * k, 2);
      const col = i => i === 0 ? '#f2f4f7' : i === n - 1 ? '#ff5a66' : '#7fb0ff';
      for (const i of all) if (wave || i || t >= 2) D.car(c, X(x(i)), y, kc, i === 0 ? '#dfe3e8' : i === n - 1 ? '#e0303f' : '#2f74e0', { brake: g.p.a[i] < -.4 });
      // vitesse de chaque voiture
      c.fillStyle = '#2f343c'; c.fillRect(0, road, W, H - road); const l = 52, rt = 20, tp = road + 22, b = H - 26, vs = r.log.flatMap(q => q.v), hi = Math.max(...vs) * 3.6 + 3, lo = Math.max(0, Math.min(...vs) * 3.6 - 4);
      const T = q => l + q / r.tEnd * (W - l - rt), V = q => b - (q * 3.6 - lo) / (hi - lo) * (b - tp), st = (hi - lo) > 45 ? 20 : 10;
      for (let q = Math.ceil(lo / st) * st; q <= hi; q += st) { D.line(c, [[l, V(q / 3.6)], [W - rt, V(q / 3.6)]], 'rgba(255,255,255,.14)', 1); D.text(c, fr(q), l - 8, V(q / 3.6), { align: 'right', size: 13 }); }
      D.text(c, 'km/h', l, road + 11, { size: 13 }); D.text(c, `${fr(r.tEnd)} s`, W - rt, H - 12, { size: 13, align: 'right' });
      const upto = r.log.slice(0, g.i + 1); for (const i of [...all].reverse()) if (wave || i || t >= 2) D.line(c, upto.filter(q => wave || i || q.t >= 2).map(q => [T(q.t), V(q.v[i])]), col(i), i === 0 || i === n - 1 ? 3 : 1.3);
      const end = t >= r.tEnd - 1e-6;
      return { left: wave ? 'Meneur en blanc, dernière voiture en rouge' : 'Voisin en blanc, ACC en rouge', red: r.fail && (end || (wave ? v(n - 1) < v(0) - .3 && t > 8 : t >= 2)), badge: wave ? `Dernière voiture : ${fr(v(n - 1) * 3.6)} km/h` : t < 2 ? `Écart : ${fr(r.gap0)} m` : `ACC : ${fr(Math.max(0, -g.p.a[1]), 1)} m/s² de freinage` };
    }
  };
})(self.ADAS);
