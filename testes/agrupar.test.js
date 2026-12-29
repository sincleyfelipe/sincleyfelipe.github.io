import test from 'node:test';
import assert from 'node:assert/strict';
import { rua, numero, ehPredio, agrupar, repetidos, juntar } from '../js/agrupar.js';
import { p } from './apoio.js';
const seqs = pacotes => agrupar(pacotes).map(g => g.map(x => x.seq));

test('rua ignora acento, maiúscula e abreviação', () => {
  assert.equal(rua('R Mal Flores, 10'), 'rua marechal flores');
  assert.equal(rua('Rua Marechal Flôres, 99'), 'rua marechal flores');
});
test('numero vem depois da primeira vírgula', () => {
  assert.equal(numero('Rua A, 470B, fundos'), '470B');
  assert.equal(numero('Rua A, 84958'), '84958');
  assert.equal(numero('Rua A, 653-B'), '653-B');
  assert.equal(numero('Rua A, 120 casa 2'), '120');
  assert.equal(numero('Rua A, S/N'), null);
  assert.equal(numero('Rua A'), null);
});
test('prédio', () => {
  for (const c of ['Apto. 3', 'SALA 66', '8 andar', '8º andar', 'Bloco 2']) assert.ok(ehPredio('Rua A, 1, ' + c), c);
  for (const c of ['Sala comercial', 'Salão', 'Casa']) assert.ok(!ehPredio('Rua A, 1, ' + c), c);
});
test('agrupa mesmo não seguidos e respeita o limite de 20', () => {
  assert.deepEqual(seqs([p(1, 'Rua A, 100'), p(2, 'Rua B, 5'), p(3, 'R A, 120')]), [[1, 3], [2]]);
  assert.deepEqual(seqs([p(1, 'Rua A, 100'), p(2, 'Rua A, 121')]), [[1], [2]]);
  assert.deepEqual(seqs([p(1, 'Rua A, 100'), p(2, 'Rua A, 120'), p(3, 'Rua A, 81')]), [[1, 2, 3]]);
});
test('prédio só junta com o mesmo número', () => {
  assert.deepEqual(seqs([p(1, 'Rua A, 100, Apto 1'), p(2, 'Rua A, 102')]), [[1], [2]]);
  assert.deepEqual(seqs([p(1, 'Rua A, 100, Apto 1'), p(2, 'Rua A, 100, Apto 9')]), [[1, 2]]);
});
test('longe demais não junta', () => assert.deepEqual(seqs([p(1, 'Rua A, 100'), p(2, 'Rua A, 100', -25.581)]), [[1], [2]]));
test('sem sequência fica separado e aparece como repetido', () => {
  const g = agrupar([p(null, 'Rua A, 100'), p(1, 'Rua A, 100')]);
  assert.equal(g.length, 2);
  assert.deepEqual(repetidos(g), [[0, 1]]);
});
test('sem número só junta com texto idêntico; vazio nunca junta', () => {
  assert.deepEqual(seqs([p(1, 'Rua A, S/N'), p(2, 'Rua A, 5'), p(3, 'Rua A, S/N')]), [[1, 3], [2]]);
  assert.deepEqual(seqs([p(1, 'Rua A'), p(2, 'Rua A, 5')]), [[1], [2]]);
  assert.deepEqual(seqs([p(1, ''), p(2, '')]), [[1], [2]]);
});
test('sem coordenada só junta com texto idêntico', () =>
  assert.deepEqual(seqs([p(1, 'Rua A, 5'), p(2, 'Rua A, 7', null, null), p(3, 'Rua A, 5', null, null)]), [[1, 3], [2]]));
test('juntar mantém todos os pacotes e põe o numerado na frente', () => {
  const g = juntar(agrupar([p(null, 'Rua A, 100'), p(1, 'Rua B, 1'), p(2, 'Rua A, 100')]), [0, 2]);
  assert.deepEqual(g.map(x => x.map(y => y.seq)), [[2, null], [1]]);
});
