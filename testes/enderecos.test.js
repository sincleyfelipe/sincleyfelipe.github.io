import test from 'node:test';
import assert from 'node:assert/strict';
import { criarCorretor } from '../js/enderecos.js';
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
