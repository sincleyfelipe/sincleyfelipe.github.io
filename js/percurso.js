// Em que parada o motorista está. "atual" é o índice do grupo mostrado no painel; null quando tudo foi entregue.
const pendentes = r => r.ordem.filter(i => !r.entregues.includes(i));

export const paradaAtual = r => r.ordem.includes(r.atual) ? r.atual : pendentes(r)[0] ?? null;

/** Pendentes que ficaram para trás da parada atual. */
export function atrasadas(r) {
  const aqui = r.ordem.indexOf(paradaAtual(r));
  return pendentes(r).filter(i => r.ordem.indexOf(i) < aqui);
}

/** Entregar segue em frente a partir da parada entregue; no fim, volta para o que ficou para trás. */
export function alternarEntrega(r, i) {
  if (r.entregues.includes(i)) return { ...r, entregues: r.entregues.filter(x => x !== i), atual: i };
  const depois = { ...r, entregues: [...r.entregues, i] }, faltam = pendentes(depois), aqui = r.ordem.indexOf(i);
  return { ...depois, atual: faltam.find(x => r.ordem.indexOf(x) > aqui) ?? faltam[0] ?? null };
}

export function vizinha(r, passo) {
  const aqui = paradaAtual(r);
  return r.ordem[(aqui === null ? r.ordem.length : r.ordem.indexOf(aqui)) + passo] ?? null;
}
