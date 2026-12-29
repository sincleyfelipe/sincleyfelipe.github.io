import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar, bairros } from '../js/nota.js';
const pacotes = (total, paradas, extra = {}) => Array.from({ length: total }, (_, i) => ({ parada: i % paradas + 1, endereco: `Rua A, ${i % paradas}`, bairro: 'Porto Meira', lat: -25.58 + (i % paradas) * .0004, lon: -54.58, ...extra }));
test('os dois exemplos do entregador: 8, e 10 com metade das paradas', () => {
  assert.equal(avaliar(pacotes(126, 78)).nota, 8);
  assert.equal(avaliar(pacotes(126, 39)).nota, 10);
});
test('a opinião sobre o bairro muda a nota', () => {
  const p = pacotes(126, 78, { bairro: 'Centro' }), n = o => avaliar(p, { centro: o }).nota;
  assert.ok(n('facil') > avaliar(p).nota && avaliar(p).nota > n('dificil'));
  assert.equal(avaliar(p).nota, n('normal'));
});
test('prédios e paradas espalhadas tiram ponto', () => {
  const base = avaliar(pacotes(100, 50)).nota;
  assert.ok(avaliar(pacotes(100, 50, { endereco: 'Rua A, 10, Apto 3' })).nota < base);
  assert.ok(avaliar(pacotes(100, 50).map(p => ({ ...p, lat: -25.58 + p.parada * .004 }))).nota < base);
});
test('nota fica entre 1 e 10 e aguenta planilha incompleta', () => {
  assert.equal(avaliar([{ parada: null, endereco: '', bairro: '', lat: null, lon: null }]).nota, 9);
  assert.equal(avaliar(pacotes(400, 400, { bairro: 'X', endereco: 'Rua A, 1, bloco 2' }), { x: 'dificil' }).nota, 1);
  assert.equal(avaliar(pacotes(2, 1).map(p => ({ ...p, bairro: null }))).regioes[0].nome, 'Sem bairro');
});
test('grafias do mesmo bairro contam juntas', () => {
  const l = ['Panorama', 'Panorama', 'Jardim Panorama II', 'Panorama (jardim fenícia)', 'jd panorama 2', 'Vila Maria regiao Porto Meira', 'Porto Meira/ Jardim Tropical', 'porto meira', 'Centro'];
  assert.deepEqual(bairros(l.map(bairro => ({ bairro }))).map(b => [b.chave, b.pacotes]), [['panorama', 5], ['porto meira', 3], ['centro', 1]]);
});
