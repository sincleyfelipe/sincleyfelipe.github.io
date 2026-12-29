// Nos dias reais, a ordem calculada não pode ser pior que a da Shopee (mesmo início, fim livre, sem os "B").
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agrupar } from '../js/agrupar.js';
import { montarGrafo, matriz } from '../js/ruas.js';
import { calcular } from '../js/calculo.js';
import { crua, dias } from './reais.js';
if (!dias.length) test('rotas reais', { skip: 'sem a pasta privado/' }, () => {});
const grafo = dias.length && montarGrafo(JSON.parse(readFileSync(new URL('../dados/ruas-foz.json', import.meta.url))));
for (const [f] of dias) test('rota de ' + f.slice(0, 10), t => {
  const pontos = agrupar(crua(f)).filter(g => g[0].seq !== null).map(g => ({ lat: g[0].lat, lon: g[0].lon }));
  const t0 = Date.now(), { tempo, dist, fora } = matriz(grafo, pontos), t1 = Date.now();
  const soma = M => pontos.slice(1).reduce((s, _, i) => s + M[i][i + 1], 0);
  assert.deepEqual(fora, []);
  const r = calcular(grafo, { pontos: pontos.slice(1), inicio: pontos[0], fim: null }, 1500);
  assert.equal(new Set(r.ordem).size, pontos.length - 1);
  assert.ok(r.segundos <= soma(tempo) + 1e-6);
  t.diagnostic(`Shopee ${(soma(dist) / 1000).toFixed(1)} km, calculada ${(r.metros / 1000).toFixed(1)} km; matriz ${t1 - t0} ms`);
});
