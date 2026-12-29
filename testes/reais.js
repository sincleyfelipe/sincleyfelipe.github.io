// Acesso às planilhas reais em privado/ (fora do Git).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { lerPlanilha } from '../js/planilha.js';
import { XLSX } from './apoio.js';
const dir = new URL('../privado/', import.meta.url);
const arqs = existsSync(dir) ? readdirSync(dir) : [];
export const bytes = f => new Uint8Array(readFileSync(new URL(encodeURIComponent(f), dir))).buffer;
export const crua = f => lerPlanilha(XLSX, bytes(f));
export const dias = arqs.filter(f => /^\d\d-\d\d-\d{4} .*\.xlsx$/.test(f)).map(f => [f, arqs.find(r => r.startsWith('ROTA_' + f.slice(0, 10)))]).filter(x => x[1]);
