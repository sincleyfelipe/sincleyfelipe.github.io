import test from 'node:test';
import assert from 'node:assert/strict';
import { paradaAtual, alternarEntrega, atrasadas, vizinha } from '../js/percurso.js';
const r = (entregues = [], atual) => ({ ordem: [2, 0, 1, 3], entregues, atual });
test('entregue segue para a próxima pendente depois dela', () => {
  assert.equal(alternarEntrega(r([], 2), 2).atual, 0);
  assert.equal(alternarEntrega(r([1], 0), 0).atual, 3); // pula a já entregue
});
test('entregar uma lá na frente continua dali, e as de trás ficam contadas', () => {
  const x = alternarEntrega(r([2], 1), 1);
  assert.equal(x.atual, 3);
  assert.deepEqual(atrasadas(x), [0]);
});
test('no fim da rota volta para a primeira que ficou para trás', () => {
  const x = alternarEntrega(r([2, 1], 3), 3);
  assert.equal(x.atual, 0);
  assert.deepEqual(atrasadas(x), []);
  assert.equal(alternarEntrega(x, 0).atual, null);
});
test('desfazer mostra de novo a parada desfeita', () => {
  const x = alternarEntrega(r([2, 0], 1), 2);
  assert.deepEqual(x.entregues, [0]); assert.equal(x.atual, 2);
});
test('rota salva antes desta versão abre na primeira pendente', () => {
  assert.equal(paradaAtual(r([2])), 0);
  assert.equal(paradaAtual(r([2], 99)), 0);
  assert.equal(paradaAtual(r([2, 0, 1, 3])), null);
  assert.equal(paradaAtual(r([2], 2)), 2); // olhar uma já entregue é permitido
});
test('setas andam uma parada e param nas pontas', () => {
  assert.equal(vizinha(r([], 0), 1), 1); assert.equal(vizinha(r([], 0), -1), 2);
  assert.equal(vizinha(r([], 2), -1), null); assert.equal(vizinha(r([], 3), 1), null);
  assert.equal(vizinha(r([2, 0, 1, 3]), -1), 3); // rota concluída: volta para a última
  assert.equal(vizinha(r([2, 0, 1, 3]), 1), null);
});
