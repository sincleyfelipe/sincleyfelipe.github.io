// Compara com planilhas reais guardadas em privado/ (fora do Git).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { lerPlanilha, linhasRotaBote } from '../js/planilha.js';
import { agrupar } from '../js/agrupar.js';
import { XLSX } from './apoio.js';
const dir = new URL('../privado/', import.meta.url);
const arqs = existsSync(dir) ? readdirSync(dir) : [];
const bytes = f => new Uint8Array(readFileSync(new URL(encodeURIComponent(f), dir))).buffer;
export const crua = f => lerPlanilha(XLSX, bytes(f));
export const dias = arqs.filter(f => /^\d\d-\d\d-\d{4} .*\.xlsx$/.test(f)).map(f => [f, arqs.find(r => r.startsWith('ROTA_' + f.slice(0, 10)))]).filter(x => x[1]);
// O SheetJS corta para 16 bits os emojis que o RotaBote grava como &#128205;. Aplica o mesmo corte antes de comparar.
const corta = v => typeof v === 'string' ? v.replace(/[\u{10000}-\u{10ffff}]/gu, c => String.fromCharCode(c.codePointAt(0) & 0xffff)) : v;
if (!dias.length) test('planilhas reais', { skip: 'sem a pasta privado/' }, () => {});
for (const [f, r] of dias) test('igual ao RotaBote em ' + f.slice(0, 10), t => {
  const wb = XLSX.read(bytes(r), { type: 'array' });
  const real = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  const meu = linhasRotaBote(agrupar(crua(f)));
  assert.equal(meu.length, real.length);
  let n = 0;
  meu.forEach((l, i) => l.forEach((v, j) => { n++; assert.equal(corta(v), real[i][j], `linha ${i + 1} coluna ${j + 1}`); }));
  t.diagnostic(n + ' células iguais');
});
