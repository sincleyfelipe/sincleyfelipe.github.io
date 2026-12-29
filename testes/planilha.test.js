import test from 'node:test';
import assert from 'node:assert/strict';
import { lerPlanilha, linhasRotaBote, gerarXlsx } from '../js/planilha.js';
import { agrupar } from '../js/agrupar.js';
import { XLSX, p } from './apoio.js';
const CAB = ['AT ID', 'Sequence', 'Stop', 'SPX TN', 'Destination Address', 'Bairro', 'City', 'Zipcode/Postal code', 'Latitude', 'Longitude'];
const N = ' ' + '\u00a0'.repeat(78), E = ' '.repeat(66);
const ler = linhas => lerPlanilha(XLSX, gerarXlsx(XLSX, linhas));

test('lê colunas pelo nome e converte valores', () => {
  const [a, b] = ler([CAB.map(x => x.toLowerCase()), ['AT1', '-', '-', 'X1', 'Rua A, 1', 'B', 'C', '1', '-25,58', -54.5], [], ['AT1', '7', 3, 'X2', 'Rua A, 2', 'B', 'C', '1', '', '']]);
  assert.deepEqual([a.seq, a.parada, a.lat, a.lon, a.codigo], [null, null, -25.58, -54.5, 'X1']);
  assert.deepEqual([b.seq, b.parada, b.lat, b.lon], [7, 3, null, null]);
});
test('lê CSV com acento e CEP intacto', () => {
  const csv = CAB.join(',') + '\nAT1,1,1,X1,"Rua Água, 10",Centro,Foz do Iguaçu,85855-147,-25.58,-54.58\n';
  const [a] = lerPlanilha(XLSX, new TextEncoder().encode(csv).buffer);
  assert.deepEqual([a.endereco, a.cidade, a.cep, a.lat], ['Rua Água, 10', 'Foz do Iguaçu', '85855-147', -25.58]);
});
test('erros claros', () => {
  const l = ['AT1', '📍 1 [X1]', 1, 'X1', 'Rua A, 1', 'B', 'C', '1', -25.5, -54.5];
  assert.throws(() => ler([CAB, l]), { message: 'Esta planilha já passou pelo RotaBote. Envie a original da Shopee.' });
  assert.throws(() => ler([CAB]), { message: 'A planilha está vazia.' });
  assert.throws(() => ler([]), { message: 'A planilha está vazia.' });
  assert.throws(() => ler([CAB.filter(c => c !== 'Destination Address'), l]), { message: 'Não achei a coluna "Destination Address". Confira se é a planilha da Shopee.' });
  assert.throws(() => lerPlanilha(XLSX, new Uint8Array([80, 75, 3, 4, 1, 2]).buffer), { message: 'Não consegui abrir este arquivo. Envie a planilha .xlsx ou .csv da Shopee.' });
});
test('pacote sem sequência', () => {
  const l = linhasRotaBote([[p(null, 'Rua A,  160')]])[1];
  assert.equal(l[1], `🔴 B 1${N}[Xnull]`); assert.equal(l[2], l[1]); assert.equal(l[4], '160 RUA A, 160');
});
test('grupo que atravessa paradas', () => {
  const l = linhasRotaBote([[p(70, 'Rua A, 785, Loja', 0, 0, 35), p(71, 'Rua A, 805', 0, 0, 35), p(73, 'Rua A, 785', 0, 0, 36)]])[1];
  assert.equal(l[1], `📍 70 ao 71 ⚡ 73${E}Total = 3${N}[X70] [X71] [X73]`);
  assert.equal(l[2], `📍 35 / 3 PCT ⚡ 36\n\n📦 RESUMO DA PARADA:\n📍 35: = 2 PCT\n📍 36: = 1 PCT\nTotal: 3 PCT\n\n${N}[X70] [X71] [X73]`);
  assert.equal(l[3], 'X70 (+2 PCT)'); assert.equal(l[4], '785 🔥 805 RUA A, 785, LOJA ');
});
test('um pacote só e cabeçalho', () => {
  const [c, l] = linhasRotaBote([[p(11, 'Rua A, 5', 0, 0, 5)]]);
  assert.deepEqual(c, CAB.map(x => x.toUpperCase()));
  assert.deepEqual(l.slice(1, 4), [`📍 11${E}Total = 1${N}[X11]`, `📍 5${N}[X11]`, 'X11']);
});
test('número da planilha repete os erros do RotaBote', () => {
  const n = e => linhasRotaBote([[p(1, e)]])[1][4].split(' ')[0];
  assert.deepEqual([n('Rua Cara 1 Centro, 110'), n('Rua A, 84958'), n('Rua A, 653-B'), n('Rua A, 470B')], ['1', 'S/N', '653', '470B']);
});
test('nenhum pacote some ao gerar', () => {
  const ps = [p(1, 'Rua A, 1'), p(2, 'Rua A, 3'), p(null, 'Rua A, 1')];
  assert.equal(agrupar(ps).flat().length, 3);
});
