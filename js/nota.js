import { metrosEntre } from './navegar.js';
// Calibrada pela opinião do entregador em 28/12/2026: 126 pacotes, 78 paradas, Porto Meira = 8; com metade das paradas = 10.
const OPINIAO_INICIAL = { 'porto meira': 'facil' };
const PERDE = { facil: 0, normal: 1, dificil: 2.5 };
const PREDIO = /\b(ap|apt|apto|apartamento|bloco|bl|torre|cond|condominio|edificio|ed|sala)\b/;
const entre = (v, min, max) => Math.min(max, Math.max(min, v));
const simples = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const chaveBairro = b => simples(b ?? '').replace(/\(.*|\/.*|\d+/g, ' ').replace(/\b(jardim|jardin|jd|i|ii|iii)\b/g, ' ').replace(/\s+/g, ' ').trim();

/** Junta as grafias do mesmo bairro ("Jd Panorama", "Panorama 2"); do mais citado para o menos. */
export function bairros(pacotes) {
  const nomes = new Map();
  for (const p of pacotes) {
    const chave = chaveBairro(p.bairro), b = nomes.get(chave) ?? { chave, nome: (p.bairro ?? '').trim() || 'Sem bairro', pacotes: 0 };
    b.pacotes++;
    nomes.set(chave, b);
  }
  const lista = [];
  for (const b of [...nomes.values()].sort((a, b) => b.pacotes - a.pacotes)) {
    const maior = lista.find(x => x.chave && ` ${b.chave} `.includes(` ${x.chave} `));
    if (maior) maior.pacotes += b.pacotes; else lista.push(b);
  }
  return lista;
}

/** Nota de 1 a 10. Cada motivo diz quantos pontos tirou. */
export function avaliar(pacotes, opinioes = {}) {
  const total = pacotes.length, numeradas = new Set(pacotes.map(p => p.parada).filter(n => n !== null)).size;
  const semNumero = new Set(pacotes.filter(p => p.parada === null).map(p => simples(p.endereco))).size, paradas = numeradas + semNumero;
  const regioes = bairros(pacotes).map(b => ({ ...b, opiniao: opinioes[b.chave] ?? OPINIAO_INICIAL[b.chave] ?? 'normal' }));
  const predios = pacotes.filter(p => PREDIO.test(simples(p.endereco))).length;
  const pontos = [...new Map(pacotes.filter(p => p.lat !== null && p.lon !== null).map(p => [p.lat + '|' + p.lon, p])).values()];
  const vizinho = pontos.map(a => Math.min(...pontos.map(b => a === b ? Infinity : metrosEntre(a, b)))).sort((a, b) => a - b);
  const longe = pontos.length > 1 ? vizinho[Math.floor(vizinho.length * .9)] : 0;
  const principal = regioes[0], media = (total / paradas).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const motivos = [
    { texto: `Região: ${principal.nome}, ${{ facil: 'fácil', normal: 'normal', dificil: 'difícil' }[principal.opiniao]} de entregar`, tira: regioes.reduce((s, b) => s + PERDE[b.opiniao] * b.pacotes / total, 0) },
    { texto: `${paradas} paradas, ${media} pacotes por parada`, tira: entre((paradas - 39) / 19.5, 0, 5) },
    { texto: `${total} pacotes`, tira: entre((total - 130) / 30, 0, 2) },
    { texto: predios ? `${predios} ${predios === 1 ? 'pacote' : 'pacotes'} em prédio ou condomínio` : 'Só casas e comércio de rua', tira: 4 * predios / total },
    { texto: longe > 150 ? 'Paradas espalhadas' : 'Paradas perto umas das outras', tira: entre((longe - 150) / 150, 0, 1.5) },
  ];
  const nota = Math.round(2 * entre(10 - motivos.reduce((s, m) => s + m.tira, 0), 1, 10)) / 2;
  return { nota, motivos, regioes, paradas };
}
