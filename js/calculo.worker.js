import { montarGrafo, trajeto } from './ruas.js';
import { calcular } from './calculo.js';

let grafo;
onmessage = async ({ data: { id, pedido } }) => {
  try {
    if (!grafo) {
      const r = await fetch(new URL('../dados/ruas-foz.json', import.meta.url)).catch(() => null);
      if (!r?.ok) throw new Error('Não consegui carregar o mapa de ruas. Confira a internet e tente de novo.');
      grafo = montarGrafo(await r.json());
    }
    postMessage({ id, resposta: pedido.ate ? trajeto(grafo, pedido.de, pedido.ate) : calcular(grafo, pedido, 3000) });
  } catch (e) {
    postMessage({ id, erro: e.message });
  }
};
