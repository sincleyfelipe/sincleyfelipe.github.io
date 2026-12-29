import test from 'node:test';
import assert from 'node:assert/strict';
import { acompanhar, distancia, metrosEntre } from '../js/navegar.js';
const G = 1 / 111195, lon = m => m * G / Math.cos(-25.5 * Math.PI / 180);
const em = (norte, leste) => ({ lat: -25.5 + norte * G, lon: -54.5 + lon(leste) }), p = (n, l) => { const e = em(n, l); return [e.lat, e.lon]; };
const caminho = { linha: [p(0, 0), p(0, 100), p(-100, 100)], passos: [{ i: 1, tipo: 'direita', rua: 'Rua Sul' }] };
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1.5, `${a} != ${b}`);
test('mostra o que falta e a próxima curva', () => {
  const a = acompanhar(caminho, em(3, 40));
  perto(a.afastado, 3); perto(a.resta, 160); perto(a.passo.em, 60); assert.equal(a.passo.tipo, 'direita'); assert.equal(a.falta.length, 3);
  const b = acompanhar(caminho, em(-50, 100), a.andou);
  perto(b.resta, 50); assert.equal(b.passo, null); assert.equal(b.falta.length, 2);
});
test('percebe que saiu do caminho', () => perto(acompanhar(caminho, em(80, 50)).afastado, 80));
test('rua percorrida ida e volta: não pula para o fim', () => {
  const vai = { linha: [p(0, 0), p(0, 200), p(0, 0)], passos: [] };
  perto(acompanhar(vai, em(0, 50), 40).resta, 350);
  perto(acompanhar(vai, em(0, 50), 345).resta, 50);
});
test('distância legível', () => {
  assert.deepEqual([4, 123, 999, 1240].map(distancia), ['10 m', '120 m', '1000 m', '1,2 km']);
  perto(metrosEntre(em(0, 0), em(30, 40)), 50);
});

test('fim da linha longe da linha não é chegada', async () => {
  const { chegou } = await import('../js/navegar.js');
  assert.equal(chegou({ resta: 0, afastado: 600 }, 658, 8), false);
  assert.equal(chegou({ resta: 10, afastado: 5 }, 90, 8), true, 'casa longe da rua: chegou no fim do caminho');
  assert.equal(chegou({ resta: 300, afastado: 5 }, 20, 8), true);
});
