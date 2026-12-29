import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const raiz = new URL('../', import.meta.url);
test('o modo sem internet guarda todos os arquivos do app', () => {
  const sw = readFileSync(new URL('sw.js', raiz), 'utf8');
  const lista = new Function(sw.slice(sw.indexOf('const ARQUIVOS'), sw.indexOf('oninstall')) + 'return ARQUIVOS')();
  for (const a of lista) assert.ok(existsSync(new URL(a, raiz)), a);
  for (const f of readdirSync(new URL('js/', raiz))) assert.ok(lista.includes('js/' + f), f);
});
