{
const E = window.Engine, $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fr = (x, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = p => p > 0 && p < 0.0005 ? '< 0,05 %' : fr(p * 100, p < 0.1 ? 1 : 0) + ' %', unit = (x, d, u) => fr(x, d) + (u ? ' ' + u : '');
const dec = s => (String(s.step).split('.')[1] || '').length, clone = o => JSON.parse(JSON.stringify(o));
let sys = { ...E.DEFAULT_SYS }, odd = clone(E.ODD), kind = 'hit', res = {}, undo = [], pts = [], rep = null, t = 0, playing = !still, job = 0, worker = null, exploring = false;

/* --- état conservé : rechargement à chaud et navigateur --- */
const state = () => ({ sys, kind, odd: Object.fromEntries(Object.keys(odd).map(k => [k, [odd[k].mu, odd[k].sd]])) });
function restore(d) {
  if (!d || !d.sys) return;
  for (const s of E.SYSTEM) if (Number.isFinite(d.sys[s.k])) sys[s.k] = Math.min(s.max, Math.max(s.min, d.sys[s.k]));
  for (const k in odd) { const v = d.odd && d.odd[k]; if (v && Number.isFinite(v[0]) && v[1] > 0) [odd[k].mu, odd[k].sd] = v; }
  if (E.DIMS[d.kind]) kind = d.kind;
}
const save = () => { try { localStorage.setItem('rupture', JSON.stringify(state())); } catch {} };

/* --- calculs --- */
function post(type) {
  if (worker) worker.terminate();
  const id = ++job; worker = new Worker('worker.js');
  worker.onmessage = ({ data: m }) => {
    if (m.id !== job) return;
    if (m.type === 'attack') { res[m.kind] = m; if (m.kind === kind) show(); if (res.hit && res.ghost) { document.body.classList.remove('busy'); cloud(); } }
    else { pts.push(m.pt); $('prog').textContent = m.i < m.n ? m.i + ' sur ' + m.n : 'Terminé : ' + E.front(pts).length + ' compromis non dominés'; if (m.i === m.n) { exploring = false; button(); } if (m.i % 8 === 0) cloud(); }
  };
  worker.onerror = () => { document.body.classList.remove('busy'); exploring = false; button(); $('story').textContent = 'Le calcul n’a pas pu démarrer. En local, ouvre la page via un serveur (python3 -m http.server).'; };
  worker.postMessage({ id, type, sys, odd });
}
function run() { res = {}; if (exploring) { exploring = false; $('prog').textContent = 'Exploration interrompue'; } button(); document.body.classList.add('busy'); save(); post('attack'); }
let timer; const later = () => { clearTimeout(timer); timer = setTimeout(run, 250); };
const button = () => { $('explore').textContent = exploring ? 'Arrêter' : 'Explorer 160 réglages'; };

/* --- verdict et écarts --- */
function show() {
  const m = res[kind]; if (!m) return;
  const { a, p } = m, hit = kind === 'hit', none = !a.z;
  $('beta').textContent = none ? 'aucun' : fr(a.beta, 2) + ' σ';
  $('betaTxt').textContent = none ? 'échec trouvé par l’adversaire' : a.beta < 0.005 ? 'la situation moyenne échoue déjà' : 'de la situation moyenne au premier échec';
  $('prob').textContent = p.p === 0 ? '0 sur ' + fr(p.n) : pct(p.p);
  $('probTxt').textContent = (hit ? 'des traversées finissent en choc' : 'des piétons à l’arrêt déclenchent un freinage') + (p.p ? ' (IC 95 % : ' + fr(p.lo * 100, 1) + ' à ' + fr(p.hi * 100, 1) + ' %)' : '');
  const z = a.z || E.DIMS[kind].map(() => 0); rep = E.replay(kind, z, sys, odd); t = 0; if (still) t = rep.tEnd;
  const s = rep.scenario, seen = rep.tSeen === null ? null : E.HORIZON - rep.tSeen;
  $('story').textContent = none ? 'Aucun échec dans le rayon exploré. Durcis les hypothèses ou relâche le réglage.' : hit
    ? (rep.tTrig === null ? `Le piéton devient visible ${seen === null ? 'trop tard' : fr(seen, 2) + ' s avant l’impact'}, et le système ne freine jamais. Choc à ${fr(rep.impact)} km/h.`
      : `Piéton visible ${fr(seen, 2)} s avant l’impact prévu, freinage demandé ${fr(rep.tTrig - rep.tSeen, 2)} s plus tard. Choc à ${fr(rep.impact)} km/h pour une vitesse initiale de ${fr(s.v0)} km/h.`)
    : `Le piéton marche à ${fr(s.vp, 1)} m/s et s’arrête à ${fr(s.stop, 2)} m du passage de la voiture. Le système a freiné à fond pour rien, ${fr(E.HORIZON - rep.tTrig, 2)} s avant le croisement prévu.`;
  $('dev').innerHTML = E.DIMS[kind].map((k, i) => { const o = odd[k], w = Math.min(Math.abs(z[i]) / 3, 1) * 50, neg = z[i] < 0;
    return `<div class="d"><div><span>${o.label}</span><b>${unit(s[k], o.d, o.unit)}</b></div><div class="ax"><i class="${neg ? 'l' : 'r'}" style="width:${w}%;${neg ? 'right' : 'left'}:50%"></i><u></u></div><small>${neg ? '−' : '+'}${fr(Math.abs(z[i]), 2)} σ, moyenne ${unit(o.mu, o.d, o.unit)}</small></div>`; }).join('');
  draw();
}

/* --- scène vue de dessus : la route défile vers la droite --- */
const cv = $('scene'), cx = cv.getContext('2d'); let W = 0, H = 0;
function rr(x, y, w, h, r, c) { cx.fillStyle = c; cx.beginPath(); cx.roundRect(x, y, w, h, r); cx.fill(); }
function car(x, y, L, w, k, c, glass) { // nez à droite, x = pare-chocs avant, y = axe
  rr(x - L * k + 4, y - w * k / 2 + 5, L * k, w * k, 0.5 * k, 'rgba(0,0,0,.28)');
  for (const a of [.18, .78]) for (const b of [-.53, .43]) rr(x - L * k * a - .32 * k, y + w * k * b, .65 * k, .1 * w * k, 2, '#16181c');
  rr(x - L * k, y - w * k / 2, L * k, w * k, .5 * k, c); rr(x - L * k, y + w * k * .32, L * k, w * k * .18, .3 * k, 'rgba(0,0,0,.16)');
  rr(x - L * k * .84, y - w * k * .41, L * k * .56, w * k * .82, .4 * k, glass); rr(x - L * k * .7, y - w * k * .38, L * k * .29, w * k * .76, .25 * k, c);
}
function draw() {
  if (!rep || !W) return;
  const L = rep.log; let i = L.findIndex(l => l.t >= t); if (i < 0) i = L.length - 1;
  const n = L[i], o = L[Math.max(0, i - 1)], f = n.t > o.t ? Math.min(1, Math.max(0, (t - o.t) / (n.t - o.t))) : 1;
  const x = o.x + (n.x - o.x) * f, y = o.y + (n.y - o.y) * f, v = o.v + (n.v - o.v) * f, s = rep.scenario;
  const k = Math.min(H / 11.5, W / 21), px = W - Math.min(5.2, W / k / 6) * k, y0 = Math.min(H - 6.3 * k, H * .6), Y = m => y0 + m * k, X = m => px - m * k; // m = distance à la ligne de traversée
  cx.fillStyle = '#4a4f58'; cx.fillRect(0, 0, W, H);
  const curb = Y(4.6); cx.fillStyle = '#a9adb3'; cx.fillRect(0, curb, W, H); cx.fillStyle = '#d2d5d9'; cx.fillRect(0, curb, W, .22 * k);
  cx.strokeStyle = '#979ba2'; cx.lineWidth = 1; for (let m = -6; m < 60; m += 2) { cx.beginPath(); cx.moveTo(X(m), curb + .22 * k); cx.lineTo(X(m), H); cx.stroke(); }
  cx.fillStyle = '#eceef0'; for (let m = -6; m < 80; m += 4.5) cx.fillRect(X(m), Y(-2), 1.6 * k, .14 * k);
  // couloir surveillé
  const c = E.EDGE + sys.margin; cx.fillStyle = 'rgba(120,170,255,.2)'; cx.fillRect(X(x), Y(-c), px + 1.2 * k - X(x), 2 * c * k);
  // ligne de vue
  const seen = E.visible(x, y, s.gap);
  if (x > .3 && X(x) > -40 * k) { cx.beginPath(); cx.moveTo(X(x), Y(0)); if (seen) cx.lineTo(px, Y(y)); else { const e = x - s.gap; cx.lineTo(X(s.gap), Y(E.PARK_Y)); if (e > 0) cx.lineTo(px, Y(E.PARK_Y * x / e)); }
    cx.strokeStyle = seen ? '#fff' : 'rgba(255,255,255,.45)'; cx.lineWidth = seen ? 2 : 1.5; cx.setLineDash(seen ? [] : [6, 6]); cx.stroke(); cx.setLineDash([]); }
  // véhicules garés
  ['#8793a3', '#5f6b7a', '#b8bdc4', '#74808e'].forEach((q, j) => car(X(s.gap + j * 5.6), Y(E.PARK_Y + .95), 4.6, 1.9, k, q, '#262c35'));
  // piéton
  const st = Math.sin(t * 9) * (Math.abs(o.y - n.y) > 1e-4 ? .2 : 0) * k, p = [px, Y(y)];
  if (y < 9) { cx.fillStyle = 'rgba(0,0,0,.28)'; cx.beginPath(); cx.ellipse(p[0] + 4, p[1] + 5, .42 * k, .34 * k, 0, 0, 7); cx.fill();
    rr(p[0] - .24 * k, p[1] - .2 * k + st, .16 * k, .4 * k, 3, '#1b2230'); rr(p[0] + .1 * k, p[1] - .2 * k - st, .16 * k, .4 * k, 3, '#1b2230');
    cx.fillStyle = '#e8192c'; cx.beginPath(); cx.ellipse(p[0], p[1], .44 * k, .27 * k, 0, 0, 7); cx.fill(); cx.fillStyle = '#4b2e20'; cx.beginPath(); cx.arc(p[0], p[1], .19 * k, 0, 7); cx.fill(); }
  // voiture
  const br = n.a > .2; if (br) for (const b of [-.6, .6]) { cx.fillStyle = 'rgba(255,40,50,.4)'; cx.beginPath(); cx.arc(X(x) - 4.7 * k, Y(b), .55 * k, 0, 7); cx.fill(); }
  car(X(x), Y(0), 4.7, 1.8, k, '#1d63d8', '#10203d'); if (br) for (const b of [-.8, .4]) rr(X(x) - 4.7 * k, Y(b), .14 * k, .4 * k, 2, '#ff2d3a');
  // libellés
  cx.fillStyle = '#fff'; const fs = Math.max(15, Math.min(20, W / 46)); cx.font = `800 ${fs}px Overpass,Arial,sans-serif`; cx.textBaseline = 'top';
  const end = t >= rep.tEnd - 1e-6, trig = rep.tTrig !== null && t >= rep.tTrig;
  const msg = end && rep.impact ? `Choc à ${fr(rep.impact)} km/h` : end && !rep.fail ? 'Évité' : trig ? (kind === 'ghost' ? 'Freinage pour rien' : 'Freinage') : !seen ? 'Piéton masqué' : n.vis ? 'Piéton visible' : '';
  cx.fillText(`${fr(v * 3.6)} km/h, à ${fr(Math.max(0, x), 1)} m`, 16, 14); cx.textAlign = 'right';
  if (msg) { const w = cx.measureText(msg).width; if (trig) rr(W - w - 32, 8, w + 24, fs + 14, 5, '#c8102e'); cx.fillStyle = '#fff'; cx.fillText(msg, W - 20, 15); } cx.textAlign = 'left';
  $('clock').textContent = fr(t, 2) + ' s'; if (document.activeElement !== $('seek') || playing) $('seek').value = 1000 * t / rep.tEnd;
}
let last = 0, hold = 0;
function frame(now) { const d = Math.min(.05, (now - last) / 1000); last = now;
  if (playing && rep) { if (t >= rep.tEnd) { hold += d; if (hold > 1.8) { t = 0; hold = 0; } } else { const slow = t > rep.tEnd - 1.8 ? .45 : 1; t = Math.min(rep.tEnd, t + d * slow); } draw(); }
  requestAnimationFrame(frame); }

/* --- nuage --- */
function cloud() {
  const el = $('cloud'), w = el.clientWidth, h = el.clientHeight; if (!w) return;
  const l = 48, b = 50, tp = 26, r = 14, me = res.hit && res.ghost ? { sys, hit: res.hit.p.p, ghost: res.ghost.p.p } : null;
  const X = p => l + Math.sqrt(p) * (w - l - r), Y = p => h - b - Math.sqrt(p) * (h - b - tp), T = [0, .01, .05, .1, .25, .5, 1], F = E.front(pts);
  let s = T.map(p => `<line x1="${l}" x2="${w - r}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--line)"/><text x="${l - 8}" y="${Y(p) + 5}" text-anchor="end">${p * 100}</text><text x="${X(p)}" y="${h - b + 20}" text-anchor="middle">${p * 100}</text>`).join('');
  s += `<text x="${l}" y="12">Freinages fantômes (%)</text><text x="${w - r}" y="${h - 6}" text-anchor="end">Chocs (%), échelles en racine carrée</text>`;
  s += pts.filter(p => !F.includes(p)).map(p => `<circle cx="${X(p.hit)}" cy="${Y(p.ghost)}" r="4" fill="none" stroke="var(--mut)" opacity=".6"/>`).join('');
  s += F.map((p, i) => `<g class="pt" data-i="${i}" tabindex="0" role="button" aria-label="Chocs ${pct(p.hit)}, fantômes ${pct(p.ghost)}, charger ce réglage"><circle cx="${X(p.hit)}" cy="${Y(p.ghost)}" r="16" fill="transparent"/><circle cx="${X(p.hit)}" cy="${Y(p.ghost)}" r="7" fill="var(--mark)" stroke="var(--bg)" stroke-width="2"/></g>`).join('');
  if (me) { const e = X(me.hit) > w - 130; s += `<g pointer-events="none"><circle cx="${X(me.hit)}" cy="${Y(me.ghost)}" r="9" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/><text class="me" x="${X(me.hit) + (e ? -14 : 14)}" y="${Y(me.ghost) - 12}" text-anchor="${e ? 'end' : 'start'}" paint-order="stroke" stroke="var(--bg)" stroke-width="4">Ton réglage</text></g>`; }
  el.innerHTML = s; el.F = F; $('tabd').hidden = !F.length;
  $('tab').innerHTML = F.map(p => `<tr><td>${pct(p.hit)}</td><td>${pct(p.ghost)}</td><td>${fr(p.sys.ttc, 2)} s</td><td>${p.sys.conf}</td><td>${fr(p.sys.margin, 2)} m</td></tr>`).join('');
}
const pick = e => { const g = e.target.closest('.pt'); return g && $('cloud').F[+g.dataset.i]; };
function choose(p) { if (exploring) return; push(); for (const s of E.SYSTEM) if (s.soft) sys[s.k] = p.sys[s.k]; sync(); run(); }
$('cloud').addEventListener('click', e => { const p = pick(e); if (p) choose(p); });
$('cloud').addEventListener('keydown', e => { const p = pick(e); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(p); } });
$('cloud').addEventListener('pointermove', e => { const p = pick(e), q = $('tip'); q.hidden = !p; if (!p) return;
  q.textContent = `Chocs ${pct(p.hit)}, fantômes ${pct(p.ghost)}. TTC ${fr(p.sys.ttc, 2)} s, ${p.sys.conf} images, marge ${fr(p.sys.margin, 2)} m`; q.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - 250)) + 'px'; q.style.top = e.clientY + 16 + 'px'; });
$('cloud').addEventListener('pointerleave', () => { $('tip').hidden = true; });

/* --- réglages --- */
const ctl = s => `<label class="ctl" for="s-${s.k}"><span>${s.label}</span><b id="v-${s.k}"></b><input type="range" id="s-${s.k}" min="${s.min}" max="${s.max}" step="${s.step}"></label>`;
$('soft').innerHTML = E.SYSTEM.filter(s => s.soft).map(ctl).join(''); $('hard').innerHTML = E.SYSTEM.filter(s => !s.soft).map(ctl).join('');
function sync() { for (const s of E.SYSTEM) { $('s-' + s.k).value = sys[s.k]; $('v-' + s.k).textContent = unit(sys[s.k], dec(s), s.unit); } $('undo').disabled = !undo.length;
  for (const k of ['hit', 'ghost']) $('k-' + k).setAttribute('aria-pressed', k === kind); }
function push() { undo.push({ ...sys }); if (undo.length > 50) undo.shift(); }
function clearCloud() { pts = []; $('prog').textContent = ''; cloud(); }
const hardOf = q => E.SYSTEM.filter(s => !s.soft).map(s => q[s.k]).join();
function swap(q) { const old = hardOf(sys); sys = { ...q }; if (hardOf(sys) !== old) clearCloud(); sync(); run(); }
for (const s of E.SYSTEM) { const el = $('s-' + s.k); let open = false;
  el.addEventListener('input', () => { if (!open) { push(); open = true; } sys[s.k] = +el.value; if (!s.soft && pts.length) clearCloud(); sync(); later(); });
  el.addEventListener('change', () => { open = false; }); }
$('undo').onclick = () => { if (undo.length) swap(undo.pop()); };
$('reset').onclick = () => { push(); swap(E.DEFAULT_SYS); };
$('copy').onclick = async () => { const out = { systeme: sys, hypotheses: state().odd };
  for (const k of ['hit', 'ghost']) if (res[k]) out[k === 'hit' ? 'choc' : 'fantome'] = { beta: res[k].a.z ? res[k].a.beta : null, probabilite: res[k].p.p, ic95: [res[k].p.lo, res[k].p.hi], scenario: res[k].a.z && E.toScenario(k, res[k].a.z, odd) };
  try { await navigator.clipboard.writeText(JSON.stringify(out, null, 2)); $('copy').textContent = 'Copié'; } catch { $('copy').textContent = 'Copie refusée'; } setTimeout(() => { $('copy').textContent = 'Copier en JSON'; }, 1600); };
for (const k of ['hit', 'ghost']) $('k-' + k).onclick = () => { kind = k; sync(); show(); save(); };
$('explore').onclick = () => { if (exploring) { worker.terminate(); job++; exploring = false; button(); $('prog').textContent = pts.length + ' réglages testés'; cloud(); return; }
  if (!res.hit || !res.ghost) return; clearCloud(); exploring = true; button(); post('explore'); };
function oddTable() { $('odd').innerHTML = Object.entries(odd).map(([k, o]) => `<tr><td>${o.label}${o.unit ? ' (' + o.unit + ')' : ''}</td>${['mu', 'sd'].map(f => `<td><input type="number" step="any" id="o-${k}-${f}" value="${o[f]}" aria-label="${o.label}, ${f === 'mu' ? 'moyenne' : 'écart-type'}"></td>`).join('')}</tr>`).join(''); }
$('odd').addEventListener('change', e => { const [, k, f] = e.target.id.split('-'), v = parseFloat(e.target.value), o = odd[k];
  if (!Number.isFinite(v) || (f === 'sd' ? v <= 0 : v < o.lo || v > o.hi)) { e.target.value = o[f]; return; } o[f] = v; clearCloud(); run(); });
$('oddreset').onclick = () => { odd = clone(E.ODD); oddTable(); clearCloud(); run(); };
$('play').onclick = () => { playing = !playing; if (playing && rep && t >= rep.tEnd) t = 0; $('play').textContent = playing ? 'Pause' : 'Lecture'; };
$('seek').oninput = e => { playing = false; $('play').textContent = 'Lecture'; if (rep) { t = rep.tEnd * e.target.value / 1000; draw(); } };

const sizer = new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); draw(); cloud(); });
function start(d) { let old = null; try { old = JSON.parse(localStorage.getItem('rupture')); } catch {} restore(d && d.sys ? d : old);
  $('play').textContent = playing ? 'Pause' : 'Lecture'; oddTable(); sync(); sizer.observe(cv); sizer.observe($('cloud')); run(); requestAnimationFrame(frame); }
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(state);
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
