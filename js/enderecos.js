import { palavras, numero } from './agrupar.js';

const TIPOS = { r: 'rua', av: 'avenida', tv: 'travessa', al: 'alameda' }; // só valem na primeira palavra
const TITULOS = { mal: 'marechal', gen: 'general', cel: 'coronel', alm: 'almirante', mns: 'monsenhor', dr: 'doutor', prof: 'professor' };
const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const acentos = s => s.replace(/[\x00-\x7f]/g, '').length;
const maiuscula = p => p.charAt(0).toUpperCase() + p.slice(1);

/** Devolve a função que arruma o nome da rua para mostrar. "nomes" são os nomes oficiais do mapa.
 *  Só troca por um nome oficial quando não há dúvida; o agrupamento continua usando o texto da Shopee. */
export function criarCorretor(nomes) {
  const oficiais = new Map(nomes.map(n => [palavras(n).join(' '), n]));
  const partidos = [...oficiais].map(([k, n]) => [k.split(' '), n]);
  return endereco => {
    const limpo = endereco.split(',')[0].replace(/^[\s\-.]+|[\s\-.]+$/g, '');
    const texto = (limpo === limpo.toUpperCase() ? limpo.toLowerCase() : limpo).split(/\s+/).filter(Boolean).map((p, i) => {
      const k = palavras(p).join('');
      const extenso = (i === 0 && TIPOS[k]) || TITULOS[k];
      return extenso ? maiuscula(extenso) : MINUSCULAS.has(k) && i > 0 ? k : maiuscula(p);
    }).join(' ');
    const chave = palavras(texto).join(' ');
    const oficial = oficiais.get(chave);
    if (oficial) return acentos(oficial) > acentos(texto) ? oficial : texto;
    const t = chave.split(' ');
    if (!t.some(p => /^[a-z]$/.test(p))) return texto;
    const possiveis = partidos.filter(([o]) => o.length === t.length && o.every((p, i) => p === t[i] || (t[i].length === 1 && p.startsWith(t[i]))));
    return possiveis.length === 1 ? possiveis[0][1] : texto;
  };
}

/** Destino para o Google Maps. Pelo endereço ele acha a casa; o ponto da Shopee costuma cair no meio da rua.
 *  O ponto só vai quando a pessoa corrigiu o pino ou quando falta o número da casa. */
export function destinoGoogle(p, pinoCorrigido, corrigir) {
  const n = numero(p.endereco), ponto = pinoCorrigido ?? (n === null && p.lat !== null && p.lon !== null ? p : null);
  if (ponto) return `${ponto.lat},${ponto.lon}`;
  const inicio = [[corrigir(p.endereco), n].filter(Boolean).join(', '), p.bairro].filter(Boolean).join(' - ');
  return [inicio, `${p.cidade || 'Foz do Iguaçu'} - PR`, p.cep].filter(Boolean).join(', ');
}
