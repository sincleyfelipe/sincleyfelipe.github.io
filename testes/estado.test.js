import test from 'node:test';
import assert from 'node:assert/strict';
import { criarEstado } from '../js/estado.js';
const armazem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const rota = { pacotes: [], grupos: [[{ seq: 1 }], [{ seq: 2 }], [{ seq: null }]], ordem: [2, 0, 1], fora: [], entregues: [2, 0], fim: null, metros: 10, segundos: 5 };

test('a rota sobrevive a fechar o app', () => {
  const a = armazem(); criarEstado(a).salvarRota(rota);
  assert.deepEqual(criarEstado(a).rota(), rota);
});
test('conteúdo corrompido não derruba o app', () => {
  const a = armazem();
  assert.equal(criarEstado(a).rota(), null);
  for (const v of ['{quebrado', '{}', 'null', '[]']) { for (const k of ['rota', 'lugares', 'pinos']) a.setItem('app-rotas.' + k, v); const e = criarEstado(a); assert.equal(e.rota(), null); assert.deepEqual(e.lugares(), {}); assert.equal(e.pino('Rua A, 1'), null); }
});
test('pino corrigido vale para a mesma rua e número', () => {
  const a = armazem(), x = { lat: -25, lon: -54 }; criarEstado(a).salvarPino('R A, 10, casa', x);
  assert.deepEqual(criarEstado(a).pino('Rua A, 10'), x);
  assert.equal(criarEstado(a).pino('Rua A, 11'), null);
  criarEstado(a).salvarPino('Rua B, S/N', x);
  assert.equal(criarEstado(a).pino('Rua B'), null);
  assert.deepEqual(criarEstado(a).pino('Rua B, s/n'), x);
});
test('lugares salvos', () => {
  const a = armazem(), x = { lat: -25, lon: -54 }; criarEstado(a).salvarLugar('Casa', x);
  assert.deepEqual(criarEstado(a).lugares(), { Casa: x });
});
test('celular sem espaço avisa', () => {
  const e = criarEstado({ getItem: () => null, setItem() { throw new Error('QuotaExceeded'); } });
  assert.throws(() => e.salvarRota(rota), { message: 'Não consegui salvar a rota neste celular.' });
});
test('apagar o pino volta ao ponto da Shopee e não mexe nos outros', () => {
  const a = armazem(), x = { lat: -25, lon: -54 }, e = criarEstado(a);
  e.salvarPino('Rua A, 10', x); e.salvarPino('Rua A, 12', x);
  e.apagarPino('R A, 10, casa');
  assert.equal(criarEstado(a).pino('Rua A, 10'), null);
  assert.deepEqual(criarEstado(a).pino('Rua A, 12'), x);
});
