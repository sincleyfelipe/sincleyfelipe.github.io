import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenar } from '../js/ordenar.js';
import { calcular } from '../js/calculo.js';
import { montarGrafo } from '../js/ruas.js';
const semente = (s = 7) => () => (s = s * 16807 % 2147483647) / 2147483647;
const linha = x => x.map(a => x.map(b => Math.abs(a - b)));
const custo = (o, T) => o.slice(1).reduce((s, v, i) => s + T[o[i]][v], 0);

test('fim livre: segue a linha', () => assert.deepEqual(ordenar(linha([0, 3, 1, 4, 2]), { inicio: 0, fim: null, ms: 50 }), [0, 2, 4, 1, 3]));
test('fim escolhido fica por último e nada some', () => {
  const o = ordenar(linha([0, 3, 1, 4, 2]), { inicio: 0, fim: 4, ms: 50 });
  assert.equal(o[0], 0); assert.equal(o.at(-1), 4); assert.deepEqual([...o].sort(), [0, 1, 2, 3, 4]);
});
test('igual à força bruta com mão única', () => {
  const r = semente();
  for (const fim of [null, 7]) for (let k = 0; k < 20; k++) { // muitos casos: a primeira versão ficava presa em cerca de 1 a cada 40
    const T = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => i === j ? 0 : 1 + r() * 100));
    let melhor = Infinity;
    const busca = (o, livres) => { if (!livres.length) melhor = Math.min(melhor, custo(fim === null ? o : [...o, fim], T)); livres.forEach(v => busca([...o, v], livres.filter(x => x !== v))); };
    busca([0], [1, 2, 3, 4, 5, 6, 7].filter(x => x !== fim));
    const o = ordenar(T, { inicio: 0, fim, ms: 60, sorteio: r });
    assert.ok(Math.abs(custo(o, T) - melhor) < 1e-6, `${custo(o, T)} x ${melhor}`);
  }
});
test('casos pequenos e tempos zerados não travam', () => {
  assert.deepEqual(ordenar([[0]], { inicio: 0, fim: null, ms: 50 }), [0]);
  assert.deepEqual(ordenar(linha([0, 5]), { inicio: 0, fim: null, ms: 50 }), [0, 1]);
  assert.deepEqual(ordenar(linha([0, 5]), { inicio: 0, fim: 1, ms: 50 }), [0, 1]);
  const t0 = Date.now();
  assert.equal(ordenar(linha(Array(100).fill(0)), { inicio: 0, fim: null, ms: 200 }).length, 100);
  assert.ok(Date.now() - t0 < 700);
});
test('calcular separa o que está fora do mapa e recusa início fora', () => {
  const pts = [-25.58, -54.58, -25.58, -54.57].map(x => Math.round(x * 1e6));
  const grafo = montarGrafo({ pts, vias: [['residential', 0, [0, 1]]] });
  const P = lon => ({ lat: -25.58, lon }), longe = { lat: -20, lon: -50 };
  const r = calcular(grafo, { pontos: [P(-54.572), longe, P(-54.576)], inicio: P(-54.58), fim: null }, 50);
  assert.deepEqual(r.ordem, [2, 0]); assert.deepEqual(r.fora, [1]);
  assert.ok(Math.abs(r.metros - 802) < 5, r.metros); assert.ok(r.segundos > 0);
  assert.throws(() => calcular(grafo, { pontos: [P(-54.572)], inicio: longe, fim: null }, 50), /início está fora/);
  assert.throws(() => calcular(grafo, { pontos: [P(-54.572)], inicio: P(-54.58), fim: longe }, 50), /final está fora/);
  assert.deepEqual(calcular(grafo, { pontos: [longe], inicio: P(-54.58), fim: null }, 50).ordem, []);
});
test('manter a ordem da Shopee: só mede, sem pedir início', () => {
  const grafo = montarGrafo({ pts: [-25.58, -54.58, -25.58, -54.57].map(x => Math.round(x * 1e6)), vias: [['residential', 0, [0, 1]]] });
  const P = lon => ({ lat: -25.58, lon }), longe = { lat: -20, lon: -50 };
  const r = calcular(grafo, { pontos: [P(-54.576), longe, P(-54.572), P(-54.574)], manter: true }, 50);
  assert.deepEqual(r.ordem, [0, 2, 3]);
  assert.deepEqual(r.fora, [1]);
  assert.ok(r.metros > 500 && r.metros < 700, String(r.metros));
  assert.deepEqual(calcular(grafo, { pontos: [longe], manter: true }, 50), { ordem: [], fora: [0], metros: 0, segundos: 0 });
});
