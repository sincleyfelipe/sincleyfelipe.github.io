import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montarGrafo, matriz } from '../js/ruas.js';
// Quarteirão de ~100 m: A(0) B(1) C(2) D(3); A->B é mão única. E-F(4,5) é um trecho solto ao norte.
const g6 = 1e6, lat = -25.58, lon = -54.58, d = 0.0009, dl = 0.000997;
const pts = [[lat, lon], [lat, lon + dl], [lat - d, lon + dl], [lat - d, lon], [lat + .0002, lon], [lat + .0002, lon + dl]].flat().map(x => Math.round(x * g6));
const grafo = montarGrafo({ pts, vias: [['residential', 1, [0, 1]], ['residential', 0, [1, 2, 3, 0]], ['residential', 0, [4, 5]]] });
const P = (dy, dx) => ({ lat: lat + dy, lon: lon + dx });

test('mão única obriga a dar a volta', () => {
  const { tempo, dist } = matriz(grafo, [P(0, dl * .25), P(0, dl * .75)]);
  assert.ok(Math.abs(dist[0][1] - 50) < 3, dist[0][1]);
  assert.ok(Math.abs(dist[1][0] - 350) < 10, dist[1][0]);
  assert.ok(tempo[0][1] < tempo[1][0]);
});
test('dois pontos no meio da mesma rua de mão dupla', () => {
  const { dist } = matriz(grafo, [P(-d, dl * .25), P(-d, dl * .75), P(-d, dl * .25)]);
  for (const v of [dist[0][1], dist[1][0]]) assert.ok(v > 45 && v < 55, v);
  assert.equal(dist[0][2], 0);
});
test('trecho solto é ignorado: encaixa na rua ligada', () => {
  const r = matriz(grafo, [P(.0002, dl / 2), P(-d, dl / 2)]);
  assert.deepEqual(r.fora, []);
  assert.ok(Number.isFinite(r.tempo[0][1]) && Number.isFinite(r.tempo[1][0]));
});
test('fora do mapa', () => {
  const r = matriz(grafo, [P(0, 0), P(.0036, 0), { lat: null, lon: null }]);
  assert.deepEqual(r.fora, [1, 2]);
  assert.equal(r.tempo[0][1], Infinity); assert.equal(r.tempo[2][0], Infinity);
});
test('mapa real: tudo alcança tudo', t => {
  const dados = JSON.parse(readFileSync(new URL('../dados/ruas-foz.json', import.meta.url)));
  const real = montarGrafo(dados);
  const pontos = Array.from({ length: 95 }, (_, i) => { const k = real.nos[Math.floor(real.nos.length * i / 95)]; return { lat: dados.pts[2 * k] / g6, lon: dados.pts[2 * k + 1] / g6 }; });
  const t0 = Date.now(), r = matriz(real, pontos);
  assert.deepEqual(r.fora, []);
  assert.ok(r.tempo.flat().every(Number.isFinite));
  t.diagnostic(`matriz em ${Date.now() - t0} ms`);
});
