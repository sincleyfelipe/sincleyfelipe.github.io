import test from 'node:test';
import assert from 'node:assert/strict';
import { posicionar, rotulo } from '../js/rotulos.js';

test('endereço vai à direita do pino e muda de lado quando há vizinho', () => {
  const [a, b] = posicionar([{ x: 0, y: 0, r: 13, largura: 80 }, { x: 40, y: 0, r: 13, largura: 80 }]);
  assert.ok(a.x + a.l <= -13, 'o da esquerda foge do vizinho');
  assert.equal(b.x, 57);
});
test('nenhum endereço cobre outro endereço nem outro pino, e o que não cabe some', () => {
  const pinos = Array.from({ length: 60 }, (_, i) => ({ x: (i * 37) % 300, y: (i * 53) % 300, r: 13, largura: 90 }));
  const caixas = posicionar(pinos), pino = p => ({ x: p.x - 13, y: p.y - 13, l: 26, a: 26 });
  const bate = (a, b) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.a && b.y < a.y + a.a;
  assert.ok(caixas[0] === null || caixas.some(c => c));
  assert.ok(caixas.includes(null));
  caixas.forEach((c, i) => c && (caixas.forEach((d, j) => assert.ok(!d || i === j || !bate(c, d))), pinos.forEach(p => assert.ok(!bate(c, pino(p))))));
});
test('texto curto, com número na frente', () => {
  assert.equal(rotulo('Rua das Dálias', ['636']), '636 R. das Dálias');
  assert.equal(rotulo('AVENIDA Brasil', ['10', '12']), '10 e 12 Av. Brasil');
  assert.equal(rotulo('Ruanda', [null]), 's/n Ruanda');
  assert.equal(rotulo('Rua Vereador Jacinto Palacin da Silva Neto', ['1']).length, 30);
});
