import test from 'node:test';
import assert from 'node:assert/strict';
import { criarCorretor, destinoGoogle } from '../js/enderecos.js';
const corrigir = criarCorretor(['Rua Cedro', 'Rua Água Clara', 'Rua João Maria Nunes', 'Rua Ana Lima', 'Rua Ana Lopes', 'Travessa Bagre', 'Avenida Marechal Flores', 'Rua José B Reis']);
test('nome de rua corrigido', () => {
  const casos = {
    '- rua cedro, 177': 'Rua Cedro', 'Rua Cédro, 1': 'Rua Cédro', // o mapa às vezes não tem acento
    'R Agua Clara, 1': 'Rua Água Clara', 'RUA CEDRO.': 'Rua Cedro', 'R João M Nunes, 5': 'Rua João Maria Nunes',
    'Tv Bagre, 1': 'Travessa Bagre', 'Av Mal Flores, 3': 'Avenida Marechal Flores', 'R José Bento Reis, 3': 'Rua José Bento Reis',
    'R Ana L, 2': 'Rua Ana L', // duas ruas possíveis: não adivinha
    'RUA NOVA DO SUL, 2': 'Rua Nova do Sul', 'Rua Dr Silva, 1': 'Rua Doutor Silva', ', 10': '', '': '',
  };
  for (const [e, s] of Object.entries(casos)) assert.equal(corrigir(e), s, e);
});
const p = { endereco: 'R Cedro, 12-B, casa 2', bairro: 'Centro', cidade: 'Foz do Iguaçu', cep: '85850-000', lat: -25.5, lon: -54.5 };
test('Google recebe o endereço, sem o complemento', () => assert.equal(destinoGoogle(p, null, corrigir), 'Rua Cedro, 12-B - Centro, Foz do Iguaçu - PR, 85850-000'));
test('Google recebe o ponto quando o pino foi corrigido ou não há número', () => {
  assert.equal(destinoGoogle(p, { lat: -25.1, lon: -54.1 }, corrigir), '-25.1,-54.1');
  assert.equal(destinoGoogle({ ...p, endereco: 'Rua Cedro, S/N' }, null, corrigir), '-25.5,-54.5');
  assert.equal(destinoGoogle({ ...p, endereco: 'Rua Cedro', bairro: '', cep: '', lat: null, lon: null }, null, corrigir), 'Rua Cedro, Foz do Iguaçu - PR');
});
