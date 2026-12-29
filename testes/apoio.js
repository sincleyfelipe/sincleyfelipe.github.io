import { createRequire } from 'node:module';
export const XLSX = createRequire(import.meta.url)('../vendor/xlsx.full.min.js');
export const p = (seq, endereco, lat = -25.58, lon = -54.58, parada = seq) =>
  ({ atId: 'AT1', seq, parada, codigo: 'X' + seq, endereco, bairro: 'Centro', cidade: 'Foz', cep: '85855-000', lat, lon });
