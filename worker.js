/* Calculs hors du fil d'affichage. Message { id, type, sys, odd } -> réponses { id, type, ... } */
importScripts('engine.js');
const E = self.Engine;
onmessage = ({ data: { id, type, sys, odd } }) => {
  if (type === 'attack') {
    for (const kind of ['hit', 'ghost']) {
      const a = E.attack(kind, sys, odd), p = E.probability(kind, sys, odd, a.z);
      postMessage({ id, type, kind, a, p, sims: a.evals });
    }
  } else if (type === 'explore') {
    const R = E.rng(42), n = 160, N = 1200;
    for (let i = 0; i < n; i++) {
      const c = E.candidate(sys, R);
      postMessage({ id, type, i: i + 1, n, pt: { sys: c, hit: E.probability('hit', c, odd, null, N).p, ghost: E.probability('ghost', c, odd, null, N).p } });
    }
  }
};
