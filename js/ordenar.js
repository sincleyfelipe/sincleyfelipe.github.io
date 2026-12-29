/** Ordem de menor tempo total. Começa em "inicio" e, se "fim" não for null, termina nele. */
export function ordenar(tempo, { inicio, fim, ms, sorteio = Math.random }) {
  const limite = Date.now() + ms;
  const n = tempo.length;
  const livres = new Set(tempo.keys());
  livres.delete(inicio); livres.delete(fim);
  let rota = [inicio];
  while (livres.size) {
    const u = rota.at(-1);
    let perto = -1;
    for (const v of livres) if (perto < 0 || tempo[u][v] < tempo[u][perto]) perto = v;
    rota.push(perto); livres.delete(perto);
  }
  if (fim !== null) rota.push(fim);
  const ultimo = fim === null ? n - 1 : n - 2; // última posição que pode mudar
  const custo = o => { let s = 0; for (let i = 1; i < n; i++) s += tempo[o[i - 1]][o[i]]; return s; };

  function melhorar(o) {
    for (;;) {
      // Somas de ida e de volta: com mão única, inverter um trecho muda o tempo dele.
      const ida = [0], volta = [0];
      for (let i = 1; i < n; i++) { ida[i] = ida[i - 1] + tempo[o[i - 1]][o[i]]; volta[i] = volta[i - 1] + tempo[o[i]][o[i - 1]]; }
      let ganho = -1e-6, mov = null;
      for (let i = 1; i <= ultimo; i++) for (let j = i; j <= ultimo; j++) {
        const a = o[i - 1], p = o[i], q = o[j], e = o[j + 1];
        const semFim = e === undefined;
        const inverter = tempo[a][q] - tempo[a][p] + (volta[j] - volta[i]) - (ida[j] - ida[i]) + (semFim ? 0 : tempo[p][e] - tempo[q][e]);
        if (inverter < ganho) { ganho = inverter; mov = [i, j, -1]; }
        if (j - i >= 3) continue;
        const tirar = -tempo[a][p] + (semFim ? 0 : tempo[a][e] - tempo[q][e]);
        for (let k = 0; k <= ultimo; k++) {
          if (k >= i - 1 && k <= j) continue;
          const x = o[k], y = o[k + 1];
          const d = tirar + tempo[x][p] + (y === undefined ? 0 : tempo[q][y] - tempo[x][y]);
          if (d < ganho) { ganho = d; mov = [i, j, k]; }
        }
      }
      if (!mov) return o;
      const [i, j, k] = mov, trecho = o.slice(i, j + 1);
      if (k < 0) o = [...o.slice(0, i), ...trecho.reverse(), ...o.slice(j + 1)];
      else {
        const resto = [...o.slice(0, i), ...o.slice(j + 1)];
        resto.splice(k < i ? k + 1 : k + 1 - trecho.length, 0, ...trecho);
        o = resto;
      }
    }
  }

  let melhor = melhorar(rota), menor = custo(melhor), base = melhor, parado = 0;
  while (ultimo >= 3 && Date.now() < limite) {
    // Partir só da melhor rota prende a busca: aceita bases até 3% piores e, se nada melhorar, uma bem diferente.
    const cortes = ++parado % 100 === 0 ? 5 : 1;
    let o = base;
    for (let k = 0; k < cortes; k++) {
      const [a, b, c] = [0, 0, 0].map(() => 1 + Math.floor(sorteio() * (ultimo + 1))).sort((x, y) => x - y);
      o = [...o.slice(0, a), ...o.slice(b, c), ...o.slice(a, b), ...o.slice(c)];
    }
    o = melhorar(o);
    const t = custo(o);
    if (t < menor - 1e-6) { melhor = base = o; menor = t; parado = 0; }
    else if (t <= menor * 1.03 || cortes > 1) base = o;
    else if (parado % 20 === 0) base = melhor;
  }
  return melhor;
}
