// Regra de agrupamento do RotaBote, deduzida de 4 dias de planilhas.
const DIF_NUMERO = 20;
const DISTANCIA_M = 80;
const ABREVIACOES = { r: 'rua', av: 'avenida', mal: 'marechal', gen: 'general' };

const simples = s => s.normalize('NFD').replace(/[^\x00-\x7f]/g, '').toLowerCase();
export const palavras = s => simples(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);

export const rua = endereco => palavras(endereco.split(',')[0]).map(w => ABREVIACOES[w] ?? w).join(' ');

export function numero(endereco) {
  const m = (endereco.split(',')[1] ?? '').trim().match(/^\d+(?:\s*-?\s*[A-Za-z](?![A-Za-zÀ-ÿ]))?/);
  return m ? m[0].replace(/\s/g, '').toUpperCase() : null;
}

export const ehPredio = endereco => /\b(ap|apt|apto|apartamento|bloco|andar|sala \d+)\b/.test(simples(endereco));

export const metros = (a, b) =>
  Math.hypot((a.lat - b.lat) * 111195, (a.lon - b.lon) * 111195 * Math.cos(a.lat * Math.PI / 180));

const textoIgual = (a, b) => {
  const t = palavras(a.endereco).join(' ');
  return t !== '' && t === palavras(b.endereco).join(' ');
};

function combinam(a, b) {
  if (rua(a.endereco) !== rua(b.endereco)) return false;
  if ([a.lat, a.lon, b.lat, b.lon].includes(null)) return textoIgual(a, b);
  if (metros(a, b) > DISTANCIA_M) return false;
  const na = numero(a.endereco), nb = numero(b.endereco);
  if (na === null || nb === null) return textoIgual(a, b);
  if (na === nb) return true;
  return Math.abs(parseInt(na) - parseInt(nb)) <= DIF_NUMERO && !ehPredio(a.endereco) && !ehPredio(b.endereco);
}

export function agrupar(pacotes) {
  const grupos = [];
  for (const p of pacotes) {
    const g = p.seq === null ? null : grupos.find(g => g[0].seq !== null && combinam(g[0], p));
    if (g) g.push(p); else grupos.push([p]);
  }
  return grupos;
}

/** Índices de grupos separados que têm a mesma rua e o mesmo número. */
export function repetidos(grupos) {
  const porEndereco = new Map();
  grupos.forEach((g, i) => g.forEach(p => {
    const n = numero(p.endereco);
    if (n === null) return;
    const chave = rua(p.endereco) + '|' + n;
    porEndereco.set(chave, (porEndereco.get(chave) ?? new Set()).add(i));
  }));
  const vistos = new Set();
  return [...porEndereco.values()].filter(s => s.size > 1).map(s => [...s])
    .filter(l => !vistos.has(l.join()) && vistos.add(l.join()));
}

export function juntar(grupos, indices) {
  const alvo = Math.min(...indices);
  const junto = indices.flatMap(i => grupos[i]).sort((a, b) => (a.seq ?? Infinity) - (b.seq ?? Infinity) || 0);
  return grupos.flatMap((g, i) => i === alvo ? [junto] : indices.includes(i) ? [] : [g]);
}
