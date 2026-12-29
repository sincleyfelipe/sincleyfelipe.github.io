import { matriz } from './ruas.js';
import { ordenar } from './ordenar.js';

/** ordem e fora são índices de "pontos"; metros e segundos vão do início até a última parada (ou o fim). */
export function calcular(grafo, { pontos, inicio, fim }, ms) {
  const n = pontos.length;
  const { tempo, dist, fora } = matriz(grafo, [...pontos, inicio, ...(fim ? [fim] : [])]);
  if (fora.includes(n)) throw new Error('O ponto de início está fora do mapa de Foz do Iguaçu.');
  if (fora.includes(n + 1)) throw new Error('O ponto final está fora do mapa de Foz do Iguaçu.');
  const usados = [...tempo.keys()].filter(i => !fora.includes(i));
  const recorte = usados.map(i => usados.map(j => tempo[i][j]));
  const rota = ordenar(recorte, { inicio: usados.indexOf(n), fim: fim ? usados.indexOf(n + 1) : null, ms }).map(i => usados[i]);
  const soma = M => rota.slice(1).reduce((s, v, i) => s + M[rota[i]][v], 0);
  return { ordem: rota.filter(i => i < n), fora, metros: soma(dist), segundos: soma(tempo) };
}
