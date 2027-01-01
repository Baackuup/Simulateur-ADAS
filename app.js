{
const A = window.ADAS, IDS = Object.keys(A.scenes), $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { fr } = A.draw;
const pct = p => p > 0 && p < 0.0005 ? '< 0,05 %' : fr(p * 100, p < 0.1 ? 1 : 0) + ' %', unit = (x, d, u) => fr(x, d) + (u ? ' ' + u : '');
const dec = s => (String(s.step).split('.')[1] || '').length, clone = o => JSON.parse(JSON.stringify(o));
// État par projet. S est le projet affiché, E son modèle.
const all = Object.fromEntries(IDS.map(id => { const E = A.models[id]; return [id, { id, sys: { ...E.DEFAULT_SYS }, odd: clone(E.ODD), kind: E.DIMS && Object.keys(E.KINDS)[0], res: {}, undo: [], pts: [] }]; }));
let S = all.aeb, E = A.models.aeb, KS = Object.keys(E.KINDS), rep = null, t = 0, playing = !still, job = 0, worker = null, exploring = false;

/* --- état conservé : rechargement à chaud et navigateur --- */
const pack = p => ({ sys: p.sys, kind: p.kind, odd: Object.fromEntries(Object.keys(p.odd).map(k => [k, [p.odd[k].mu, p.odd[k].sd]])) });
const state = () => ({ view, lab: A.lab.state(), sim: A.simu.state(), cur: S.id, p: Object.fromEntries(IDS.map(id => [id, pack(all[id])])) });
function unpack(p, d) {
  if (!d || !d.sys) return; const M = A.models[p.id];
  for (const s of M.SYSTEM) if (Number.isFinite(d.sys[s.k])) p.sys[s.k] = Math.min(s.max, Math.max(s.min, d.sys[s.k]));
  for (const k in p.odd) { const v = d.odd && d.odd[k]; if (v && Number.isFinite(v[0]) && v[1] > 0) [p.odd[k].mu, p.odd[k].sd] = v; }
  if (M.KINDS[d.kind]) p.kind = d.kind;
}
function restore(d) { if (!d) return; if (d.sys) { unpack(all.aeb, d); return; } // format de la première version, AEB seul
  if (d.p) for (const id of IDS) unpack(all[id], d.p[id]); if (all[d.cur]) S = all[d.cur]; }
const save = () => { try { localStorage.setItem('rupture', JSON.stringify(state())); } catch {} };

/* --- calculs --- */
function post(type) {
  if (worker) worker.terminate();
  const id = ++job; worker = new Worker('worker.js');
  worker.onmessage = ({ data: m }) => {
    if (m.id !== job) return;
    if (m.type === 'attack') { S.res[m.kind] = m; if (m.kind === S.kind) show(); if (KS.every(k => S.res[k])) { document.body.classList.remove('busy'); cloud(); } }
    else { S.pts.push(m.pt); $('prog').textContent = m.i < m.n ? m.i + ' sur ' + m.n : 'Terminé : ' + A.front(S.pts).length + ' compromis non dominés'; if (m.i === m.n) { exploring = false; button(); } if (m.i % 8 === 0) cloud(); }
  };
  worker.onerror = () => { document.body.classList.remove('busy'); exploring = false; button(); $('story').textContent = 'Le calcul n’a pas pu démarrer. En local, ouvre la page via un serveur (python3 -m http.server).'; };
  worker.postMessage({ id, type, model: S.id, sys: S.sys, odd: S.odd });
}
function run() { S.res = {}; if (exploring) { exploring = false; $('prog').textContent = 'Exploration interrompue'; } button(); document.body.classList.add('busy'); save(); post('attack'); }
let timer; const later = () => { clearTimeout(timer); timer = setTimeout(run, 250); };
const button = () => { $('explore').textContent = exploring ? 'Arrêter' : 'Explorer 160 réglages'; };

/* --- verdict et écarts --- */
function show() {
  const m = S.res[S.kind]; if (!m) return;
  const { a, p } = m, K = E.KINDS[S.kind], none = !a.z;
  $('beta').textContent = none ? 'aucun' : fr(a.beta, 2) + ' σ';
  $('betaTxt').textContent = none ? 'échec trouvé par l’adversaire' : a.beta < 0.005 ? 'la situation moyenne échoue déjà' : 'de la situation moyenne au premier échec';
  $('prob').textContent = p.p === 0 ? '0 sur ' + fr(p.n) : pct(p.p);
  $('probTxt').textContent = K.rate + (p.p ? ' (IC\u00a095\u00a0%\u00a0: ' + fr(p.lo * 100, 1) + ' à ' + fr(p.hi * 100, 1) + '\u00a0%)' : '');
  const z = a.z || E.DIMS[S.kind].map(() => 0); rep = E.replay(S.kind, z, S.sys, S.odd); t = still ? rep.tEnd : 0; hold = 0;
  $('story').textContent = none ? 'Aucun échec dans le rayon exploré. Durcis les hypothèses ou relâche le réglage.' : A.scenes[S.id].story(S.kind, rep, S.sys);
  $('dev').innerHTML = E.DIMS[S.kind].map((k, i) => { const o = S.odd[k], w = Math.min(Math.abs(z[i]) / 3, 1) * 50, neg = z[i] < 0;
    return `<div class="d"><div><span>${o.label}</span><b>${unit(rep.scenario[k], o.d, o.unit)}</b></div><div class="ax"><i class="${neg ? 'l' : 'r'}" style="width:${w}%;${neg ? 'right' : 'left'}:50%"></i><u></u></div><small>${neg ? '−' : '+'}${fr(Math.abs(z[i]), 2)} σ, moyenne ${unit(o.mu, o.d, o.unit)}</small></div>`; }).join('');
  draw();
}

/* --- scène --- */
const cv = $('scene'), cx = cv.getContext('2d'); let W = 0, H = 0;
function draw() {
  if (!rep || !W) return;
  cx.save(); const l = A.scenes[S.id].draw(cx, W, H, t, rep, S.sys, S.kind); cx.restore();
  const fs = Math.max(14, Math.min(19, W / 46)); cx.font = `700 ${fs}px Overpass,Arial,sans-serif`; cx.textBaseline = 'top';
  const w = cx.measureText(l.badge).width; A.draw.rr(cx, W - w - 32, 8, w + 24, fs + 14, 5, l.red ? '#c8102e' : 'rgba(20,24,30,.72)'); cx.fillStyle = '#fff'; cx.fillText(l.badge, W - w - 20, 15);
  if (l.left && cx.measureText(l.left).width + w < W - 70) { const q = cx.measureText(l.left).width; A.draw.rr(cx, 8, 8, q + 24, fs + 14, 5, 'rgba(20,24,30,.72)'); cx.fillStyle = '#fff'; cx.fillText(l.left, 20, 15); }
  $('clock').textContent = fr(t, 2) + ' s'; if (document.activeElement !== $('seek') || playing) $('seek').value = 1000 * t / rep.tEnd;
}
let last = 0, hold = 0;
function frame(now) { const d = Math.min(.05, (now - last) / 1000); last = now;
  if (playing && rep) { if (t >= rep.tEnd) { hold += d; if (hold > 1.8) { t = 0; hold = 0; } } else { const q = A.scenes[S.id], f = (q.speed || 1) * (q.slow && t > rep.tEnd - 1.8 ? q.slow : 1); t = Math.min(rep.tEnd, t + d * f); } draw(); }
  requestAnimationFrame(frame); }

/* --- nuage --- */
function cloud() {
  const el = $('cloud'), w = el.clientWidth, h = el.clientHeight; if (!w) return;
  const l = 48, b = 50, tp = 26, r = 14, [ka, kb] = KS, pts = S.pts, me = S.res[ka] && S.res[kb] ? { a: S.res[ka].p.p, b: S.res[kb].p.p } : null;
  const X = p => l + Math.sqrt(p) * (w - l - r), Y = p => h - b - Math.sqrt(p) * (h - b - tp), T = [0, .01, .05, .1, .25, .5, 1], F = A.front(pts);
  let s = T.map(p => `<line x1="${l}" x2="${w - r}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--line)"/><text x="${l - 8}" y="${Y(p) + 5}" text-anchor="end">${p * 100}</text><text x="${X(p)}" y="${h - b + 20}" text-anchor="middle">${p * 100}</text>`).join('');
  s += `<text x="${l}" y="12">${E.KINDS[kb].axis} (%)</text><text x="${w - r}" y="${h - 6}" text-anchor="end">${E.KINDS[ka].axis} (%), échelles en racine carrée</text>`;
  s += pts.filter(p => !F.includes(p)).map(p => `<circle cx="${X(p.a)}" cy="${Y(p.b)}" r="4" fill="none" stroke="var(--mut)" opacity=".6"/>`).join('');
  s += F.map((p, i) => `<g class="pt" data-i="${i}" tabindex="0" role="button" aria-label="${E.KINDS[ka].axis} ${pct(p.a)}, ${E.KINDS[kb].axis.toLowerCase()} ${pct(p.b)}, charger ce réglage"><circle cx="${X(p.a)}" cy="${Y(p.b)}" r="16" fill="transparent"/><circle cx="${X(p.a)}" cy="${Y(p.b)}" r="7" fill="var(--mark)" stroke="var(--bg)" stroke-width="2"/></g>`).join('');
  if (me) { const e = X(me.a) > w - 130; s += `<g pointer-events="none"><circle cx="${X(me.a)}" cy="${Y(me.b)}" r="9" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/><text class="me" x="${X(me.a) + (e ? -14 : 14)}" y="${Y(me.b) - 12}" text-anchor="${e ? 'end' : 'start'}" paint-order="stroke" stroke="var(--bg)" stroke-width="4">Ton réglage</text></g>`; }
  el.innerHTML = s; el.F = F; $('tabd').hidden = !F.length;
  const soft = E.SYSTEM.filter(s => s.soft);
  $('tabh').innerHTML = `<tr><th>${E.KINDS[ka].axis}</th><th>${E.KINDS[kb].axis}</th>${soft.map(s => `<th>${s.label}</th>`).join('')}</tr>`;
  $('tab').innerHTML = F.map(p => `<tr><td>${pct(p.a)}</td><td>${pct(p.b)}</td>${soft.map(s => `<td>${unit(p.sys[s.k], dec(s), s.unit)}</td>`).join('')}</tr>`).join('');
}
const pick = e => { const g = e.target.closest('.pt'); return g && $('cloud').F[+g.dataset.i]; };
function choose(p) { if (exploring) return; push(); for (const s of E.SYSTEM) if (s.soft) S.sys[s.k] = p.sys[s.k]; sync(); run(); }
$('cloud').addEventListener('click', e => { const p = pick(e); if (p) choose(p); });
$('cloud').addEventListener('keydown', e => { const p = pick(e); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(p); } });
$('cloud').addEventListener('pointermove', e => { const p = pick(e), q = $('tip'); q.hidden = !p; if (!p) return;
  q.textContent = `${E.KINDS[KS[0]].axis} ${pct(p.a)}, ${E.KINDS[KS[1]].axis.toLowerCase()} ${pct(p.b)}. ` + E.SYSTEM.filter(s => s.soft).map(s => s.label + ' ' + unit(p.sys[s.k], dec(s), s.unit)).join(', '); q.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - 250)) + 'px'; q.style.top = e.clientY + 16 + 'px'; });
$('cloud').addEventListener('pointerleave', () => { $('tip').hidden = true; });

/* --- réglages --- */
const ctl = s => `<label class="ctl" for="s-${s.k}"><span>${s.label}</span><b id="v-${s.k}"></b><input type="range" id="s-${s.k}" min="${s.min}" max="${s.max}" step="${s.step}"></label>`;
function sync() { for (const s of E.SYSTEM) { $('s-' + s.k).value = S.sys[s.k]; $('v-' + s.k).textContent = unit(S.sys[s.k], dec(s), s.unit); } $('undo').disabled = !S.undo.length;
  for (const k of KS) $('k-' + k).setAttribute('aria-pressed', k === S.kind); }
function push() { S.undo.push({ ...S.sys }); if (S.undo.length > 50) S.undo.shift(); }
function clearCloud() { S.pts = []; $('prog').textContent = ''; cloud(); }
const hardOf = q => E.SYSTEM.filter(s => !s.soft).map(s => q[s.k]).join();
function swap(q) { const old = hardOf(S.sys); S.sys = { ...q }; if (hardOf(S.sys) !== old) clearCloud(); sync(); run(); }
let view = '';
const VIEWS = { simulateur: { t: 'Simulateur ADAS', q: 'Règle le freinage d’urgence, le régulateur, la direction, les capteurs et le véhicule, puis mesure l’effet.' }, decouverte: { t: 'Trajet découverte', q: 'Pour tous publics : six aides à la conduite dans une voiture. Coupe-en une et regarde ce qui casse.' } };
const mark = id => document.querySelectorAll('#nav a').forEach(q => { if (q.hash === '#' + id) { q.setAttribute('aria-current', 'page'); $('nav').scrollLeft = q.offsetLeft - 40; } else q.removeAttribute('aria-current'); });
// Affiche le simulateur ou un projet : commandes, textes et calcul.
function open(id) {
  view = id; const extra = VIEWS[id]; for (const k in VIEWS) document.body.classList.toggle('v-' + k, k === id); document.body.classList.toggle('alone', !!extra);
  if (extra) { clearTimeout(timer); if (worker) worker.terminate(); job++; exploring = false; document.body.classList.remove('busy'); mark(id); $('name').textContent = extra.t; $('question').textContent = extra.q; }
  A.simu.show(id === 'decouverte'); A.lab.show(id === 'simulateur'); if (extra) return;
  clearTimeout(timer); S = all[id]; E = A.models[id]; KS = Object.keys(E.KINDS); rep = null; cx.clearRect(0, 0, W, H);
  mark(id);
  $('name').textContent = E.name; $('question').textContent = E.question; $('limits').textContent = A.scenes[id].limits; $('cn').textContent = fr(E.cloudN || 1200);
  $('kinds').innerHTML = KS.map(k => `<button id="k-${k}">${E.KINDS[k].tab}</button>`).join('');
  for (const k of KS) $('k-' + k).onclick = () => { S.kind = k; sync(); show(); save(); };
  for (const [box, soft] of [['soft', true], ['hard', false]]) $(box).innerHTML = E.SYSTEM.filter(s => !!s.soft === soft).map(ctl).join('');
  for (const s of E.SYSTEM) { const el = $('s-' + s.k); let held = false;
    el.addEventListener('input', () => { if (!held) { push(); held = true; } S.sys[s.k] = +el.value; if (!s.soft && S.pts.length) clearCloud(); sync(); later(); });
    el.addEventListener('change', () => { held = false; }); }
  $('prog').textContent = ''; for (const i of ['beta', 'prob']) $(i).textContent = '…'; $('betaTxt').textContent = 'Recherche du point de rupture'; $('probTxt').textContent = $('story').textContent = $('dev').innerHTML = '';
  oddTable(); sync(); cloud(); run();
}
$('undo').onclick = () => { if (S.undo.length) swap(S.undo.pop()); };
$('reset').onclick = () => { push(); swap(E.DEFAULT_SYS); };
$('copy').onclick = async () => { const out = { projet: S.id, systeme: S.sys, hypotheses: pack(S).odd, resultats: {} };
  for (const k of KS) if (S.res[k]) { const { a: q, p } = S.res[k]; out.resultats[k] = { beta: q.z ? q.beta : null, probabilite: p.p, ic95: [p.lo, p.hi], scenario: q.z && E.toScenario(k, q.z, S.odd) }; }
  try { await navigator.clipboard.writeText(JSON.stringify(out, null, 2)); $('copy').textContent = 'Copié'; } catch { $('copy').textContent = 'Copie refusée'; } setTimeout(() => { $('copy').textContent = 'Copier en JSON'; }, 1600); };
$('explore').onclick = () => { if (exploring) { worker.terminate(); job++; exploring = false; button(); $('prog').textContent = S.pts.length + ' réglages testés'; cloud(); return; }
  if (!KS.every(k => S.res[k])) return; clearCloud(); exploring = true; button(); post('explore'); };
function oddTable() { $('odd').innerHTML = Object.entries(S.odd).map(([k, o]) => `<tr><td>${o.label}${o.unit ? ' (' + o.unit + ')' : ''}</td>${['mu', 'sd'].map(f => `<td><input type="number" step="any" id="o-${k}-${f}" value="${o[f]}" aria-label="${o.label}, ${f === 'mu' ? 'moyenne' : 'écart-type'}"></td>`).join('')}</tr>`).join(''); }
$('odd').addEventListener('change', e => { const [, k, f] = e.target.id.split('-'), v = parseFloat(e.target.value), o = S.odd[k];
  if (!Number.isFinite(v) || (f === 'sd' ? v <= 0 : v < o.lo || v > o.hi)) { e.target.value = o[f]; return; } o[f] = v; clearCloud(); run(); });
$('oddreset').onclick = () => { S.odd = clone(E.ODD); oddTable(); clearCloud(); run(); };
$('play').onclick = () => { playing = !playing; if (playing && rep && t >= rep.tEnd) t = 0; $('play').textContent = playing ? 'Pause' : 'Lecture'; };
$('seek').oninput = e => { playing = false; $('play').textContent = 'Lecture'; if (rep) { t = rep.tEnd * e.target.value / 1000; draw(); } };

const sizer = new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); draw(); cloud(); });
const fromHash = () => { const h = location.hash.slice(1); return (all[h] || VIEWS[h]) && h; };
function start(d) { let old = null; try { old = JSON.parse(localStorage.getItem('rupture')); } catch {} restore(d && (d.p || d.sys) ? d : old); A.simu.restore(d && d.sim); A.lab.restore(d && d.lab);
  $('nav').innerHTML = '<a href="#simulateur">Simulateur</a>' + IDS.map(id => `<a href="#${id}">${A.models[id].name}</a>`).join('') + '<a href="#decouverte">Trajet découverte</a>';
  $('nav').onclick = e => { const q = e.target.closest('a'); if (q && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (q.hash === '#' + view) return; try { history.replaceState(null, '', q.hash); } catch {} open(q.hash.slice(1)); } };
  addEventListener('hashchange', () => { const id = fromHash(); if (id && id !== view) open(id); });
  $('play').textContent = playing ? 'Pause' : 'Lecture'; open(fromHash() || (d && d.view) || 'simulateur'); sizer.observe(cv); sizer.observe($('cloud')); requestAnimationFrame(frame); }
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(state);
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
