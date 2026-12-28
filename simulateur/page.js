/* Commandes et textes du simulateur. Expose ADAS.simu = { show(bool), state, restore }. */
{
const A = window.ADAS, T = A.trip, { fr, rr, at } = A.draw, $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion: reduce)').matches, DEMO = 26;
const S = { on: { ...T.ON }, weather: 'sec', pace: 1, seed: DEMO, speed: 2 };
let run = null, t = 0, playing = !still, on = false, W = 0, H = 0, job = 0;
const cv = $('road'), cx = cv.getContext('2d');
const opt = () => ({ on: S.on, weather: S.weather, pace: S.pace, seed: S.seed, vary: S.seed !== DEMO });
const lvl = ['ok', 'mid', 'bad'], WORD = ['Réussi', 'Imparfait', 'Raté'], SIGN = ['✓', '!', '✕'];

/* --- état conservé --- */
const state = () => ({ ...S });
function restore(d) { if (!d) return; for (const f of T.FUNCS) if (d.on && typeof d.on[f.k] === 'boolean') S.on[f.k] = d.on[f.k]; if (T.WEATHER[d.weather]) S.weather = d.weather;
  if (d.pace >= .8 && d.pace <= 1.3) S.pace = d.pace; if (Number.isInteger(d.seed) && d.seed > 0) S.seed = d.seed; if ([1, 2, 4].includes(d.speed)) S.speed = d.speed; }
const save = () => { try { localStorage.setItem('simu', JSON.stringify(S)); } catch {} };

/* --- calcul --- */
const startOf = i => { const l = run.log.find(f => f.d >= T.STAGES[i].from); return l ? l.t : 0; };
function calc(stage) { // refait le trajet et reprend au début de l'étape concernée, sinon au même endroit
  const d = run ? at(run.log, t).p.d : 0; run = T.drive({ ...opt(), log: true }); run.on = { ...S.on }; run.weather = S.weather; run.vis = T.WEATHER[S.weather].vis;
  run.ends = T.STAGES.map((_, i) => i < 5 ? startOf(i + 1) : run.tEnd);
  if (stage !== undefined) { t = startOf(stage); if (!still) play(true); } else { const l = run.log.find(f => f.d >= d); t = l ? l.t : 0; }
  sync(); draw(); save(); clearTimeout(calc.h); calc.h = setTimeout(many, 350);
}
const N = 100;
function many() { // cent trajets tirés au hasard, par petits lots pour garder la page fluide
  const id = ++job, c = T.STAGES.map(() => [0, 0, 0]), o = { ...opt(), vary: true }; let s = 0;
  const lot = () => { if (id !== job || !on) return; for (let i = 0; i < 5 && s < N; i++) { s++; T.drive({ ...o, seed: 1000 + s }).res.forEach((r, j) => c[j][r.level]++); }
    if (s < N) { $('manyTxt').textContent = `${s} trajets sur ${N}`; setTimeout(lot); return; }
    $('manyTxt').textContent = ''; $('many').innerHTML = T.STAGES.map((g, j) => `<div class="m"><span>${g.name}</span><b>${c[j][0]} réussis sur ${N}</b><div class="stack" role="img" aria-label="${c[j][0]} réussis, ${c[j][1]} imparfaits, ${c[j][2]} ratés">${c[j].map((v, q) => v ? `<i class="${lvl[q]}" style="width:${v}%"></i>` : '').join('')}</div><small>${[c[j][1] ? c[j][1] + (c[j][1] > 1 ? ' imparfaits' : ' imparfait') : '', c[j][2] ? c[j][2] + (c[j][2] > 1 ? ' ratés' : ' raté') : ''].filter(Boolean).join(', ') || 'aucun échec'}</small></div>`).join(''); };
  lot();
}

/* --- la chaîne, en phrases --- */
const MODE = { roule: ['Rouler', 'La voie est libre'], virage: ['Suivre le virage', 'Rester au centre de la voie'], suit: ['Suivre', 'Garder ses distances'], ralentit: ['Céder le passage', 'Un piéton peut traverser'], freine: ['Freiner', 'Un obstacle bloque la voie'], urgence: ['Freiner à fond', 'Le choc est proche'], evite: ['Éviter', 'Trop tard pour freiner, la place est libre'], veille: ['En attente', 'Le conducteur réarme le régulateur'], choc: ['Arrêt', 'Quelque chose a échoué'] };
function chain(f) {
  let m = MODE[f.mode]; const near = f.objs.filter(o => o.kind !== 'oncoming' && o.x >= 0 && o.x < 130).sort((a, b) => (b.id === f.why) - (a.id === f.why) || a.x - b.x)[0], ped = f.objs.filter(o => o.kind === 'ped' && o.x > -1 && o.conf).sort((a, b) => a.x - b.x)[0];
  const what = near && { car: 'Une voiture', plate: 'Une plaque au sol', ped: 'Un piéton', crate: 'Un obstacle' }[near.kind], deg = f.del * 57.3;
  if (f.mode === 'evite' && f.d - T.NOSE > T.CRATE) m = ['Se rabattre', 'L’obstacle est dépassé'];
  const see = !near ? ['Rien devant', 'La route est dégagée', 0] : near.hid ? ['Vue bouchée', 'Un piéton est caché, aucun capteur ne le voit', 0] : [`${what} à ${fr(near.x)} m`, near.conf ? (near.c && near.r ? 'Caméra et radar d’accord' : near.r ? 'Le radar surtout' : near.c ? 'La caméra surtout' : 'Confirmé') : near.kind === 'plate' ? 'Indices trop faibles, ignorée' : near.c || near.r ? 'Pas encore confirmé' : 'Pas encore détecté', Math.max(0, Math.min(1, near.ev / 8))];
  const guess = !ped ? ['Personne à surveiller', 'Aucun piéton détecté', 0] : !S.on.prediction ? ['Fonction coupée', 'On attend qu’il soit sur la voie', 0] : [ped.p > .4 ? 'Il va traverser' : 'Il va s’arrêter', `Traversée probable à ${fr(ped.p * 100)} %`, ped.p];
  const act = f.a < -.4 ? [`Frein ${fr(-f.a, 1)} m/s²`, f.a < -6 ? 'Freinage d’urgence' : 'Freinage doux', Math.min(1, -f.a / 9), f.a < -6] : Math.abs(deg) > .7 ? [`Volant à ${deg > 0 ? 'gauche' : 'droite'}`, `Roues à ${fr(Math.abs(deg), 1)}°`, Math.min(1, Math.abs(deg) / 5)] : f.a > .3 ? ['Accélère', `Vers ${fr(T.limit(f.d) * S.pace)} km/h`, f.a / 3] : f.v < .3 ? ['À l’arrêt', 'Frein maintenu', 0] : ['Allure stable', `${fr(f.v * 3.6)} km/h`, 0];
  const hot = f.mode === 'urgence' || f.mode === 'choc';
  [see, guess, [...m, 0, hot], act].forEach(([a, b, g, red], i) => { const el = $('c' + i); el.classList.toggle('red', !!red); el.classList.toggle('on', i === 2 ? !['roule'].includes(f.mode) : g > .02); el.querySelector('b').textContent = a; el.querySelector('p').textContent = b; const q = el.querySelector('u'); if (q) q.style.width = g * 100 + '%'; });
}

/* --- image --- */
function draw() {
  if (!run || !W || !on) return;
  const g = at(run.log, t), f = { ...g.p, t, d: g.of(l => l.d), e: g.of(l => l.e), psi: g.of(l => l.psi), v: g.of(l => l.v), a: g.of(l => l.a) }, u = g.q.t > g.p.t ? Math.min(1, (t - g.p.t) / (g.q.t - g.p.t)) : 0;
  if (Math.abs(g.q.e - g.p.e) > 1) { f.e = g.p.e; f.psi = g.p.psi; }
  f.objs = g.p.objs.map(o => { const n = g.q.objs.find(q => q.id === o.id) || o; return { ...o, d: o.d + (n.d - o.d) * u, l: o.l + (n.l - o.l) * u, brake: n.v < o.v - .02 }; });
  cx.save(); T.draw(cx, W, H, f, run, t); cx.restore();
  const fs = W < 600 ? 15 : 18, tag = (s, right, col) => { cx.font = `700 ${fs}px Overpass,Arial,sans-serif`; const w = cx.measureText(s).width + 24; rr(cx, right ? W - w - 8 : 8, 8, w, fs + 16, 5, col); A.draw.text(cx, s, (right ? W - w - 8 : 8) + 12, 8 + (fs + 17) / 2, { b: 1, size: fs }); };
  tag(`${fr(f.v * 3.6)} km/h`, false, 'rgba(16,24,42,.82)'); const r = run.res[f.si], late = r.t !== undefined && t >= r.t && r.level; tag(late ? r.text : MODE[f.mode][0], true, late || f.mode === 'urgence' ? '#c8102e' : 'rgba(16,24,42,.82)');
  $('seek2').value = t / run.tEnd * 1000; $('clock2').textContent = `${fr(Math.floor(t))} s`; chain(f);
  T.STAGES.forEach((_, i) => { const el = $('st' + i), done = t >= run.ends[i] - .01, q = run.res[i]; el.className = done ? lvl[q.level] : ''; if (i === f.si) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
    el.querySelector('i').textContent = done ? SIGN[q.level] : i + 1; el.querySelector('small').textContent = done ? q.text : i === f.si ? 'En cours' : 'À venir'; });
}
let last = 0;
function frame(n) { const dt = Math.min(.1, (n - last) / 1000); last = n;
  if (on && playing && run) { const m = at(run.log, t).p, slow = ['urgence', 'evite', 'choc'].includes(m.mode) || m.objs.some(o => o.kind === 'ped' && o.x > 0 && o.x < 45); t += dt * (slow ? Math.min(1, S.speed) : S.speed); if (t >= run.tEnd) { t = run.tEnd; play(false); } draw(); }
  requestAnimationFrame(frame); }
function play(v) { playing = v; $('play2').textContent = v ? 'Pause' : 'Lecture'; }
function sync() {
  for (const f of T.FUNCS) $('f-' + f.k).checked = S.on[f.k];
  for (const [k, v] of [['weather', S.weather], ['speed', String(S.speed)]]) for (const b of $(k).children) b.setAttribute('aria-pressed', b.dataset.v === v);
  $('pace').value = S.pace * 100; $('paceTxt').textContent = S.pace === 1 ? 'Vitesse limite' : `${S.pace > 1 ? '+' : '−'}${fr(Math.abs(S.pace - 1) * 100)} %`;
  $('seedTxt').textContent = S.seed === DEMO ? 'Trajet de démonstration' : `Trajet au hasard n° ${S.seed}`;
}

const see = () => { if (cv.getBoundingClientRect().top < 0) cv.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); };
$('stages').innerHTML = T.STAGES.map((s, i) => `<button id="st${i}"><i>${i + 1}</i><b>${s.name}</b><small></small></button>`).join('');
$('funcs').innerHTML = T.FUNCS.map(f => `<label class="fn" for="f-${f.k}"><input type="checkbox" role="switch" id="f-${f.k}"><span><b>${f.name}</b><small>Sans cela : ${f.off.charAt(0).toLowerCase() + f.off.slice(1)}</small></span></label>`).join('');
$('weather').innerHTML = Object.entries(T.WEATHER).map(([k, w]) => `<button data-v="${k}">${w.name}</button>`).join('');
T.STAGES.forEach((_, i) => { $('st' + i).onclick = () => { t = startOf(i); play(!still); draw(); see(); }; });
for (const f of T.FUNCS) $('f-' + f.k).onchange = e => { S.on[f.k] = e.target.checked; calc(T.STAGES.findIndex(s => s.f === f.k)); see(); };
$('weather').onclick = e => { const v = e.target.dataset.v; if (v) { S.weather = v; calc(); } };
$('speed').onclick = e => { const v = +e.target.dataset.v; if (v) { S.speed = v; sync(); save(); } };
$('pace').oninput = e => { S.pace = e.target.value / 100; sync(); clearTimeout(calc.p); calc.p = setTimeout(() => calc(), 200); };
$('other').onclick = () => { S.seed = 1 + Math.floor(Math.random() * 9998); if (S.seed === DEMO) S.seed++; t = 0; run = null; calc(0); see(); };
$('demo').onclick = () => { S.on = { ...T.ON }; S.weather = 'sec'; S.pace = 1; S.seed = DEMO; run = null; t = 0; calc(0); see(); };
$('play2').onclick = () => { if (!playing && t >= run.tEnd) t = 0; play(!playing); };
$('seek2').oninput = e => { play(false); t = run.tEnd * e.target.value / 1000; draw(); };
new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); draw(); }).observe(cv);
A.simu = { state, restore(d) { let o = null; try { o = JSON.parse(localStorage.getItem('simu')); } catch {} restore(d || o); }, show(v) { on = v; if (!v) { job++; return; } if (!run) { play(playing); calc(); } else { sync(); draw(); many(); } } };
requestAnimationFrame(frame);
}
