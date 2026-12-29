// Tempos e distâncias pelas ruas, a partir de dados/ruas-foz.json (OpenStreetMap).
const KMH = { motorway: 80, trunk: 60, primary: 45, secondary: 40, tertiary: 35, unclassified: 30, residential: 25, living_street: 15, service: 15 };
const LIMITE_FORA_M = 300;
const M_GRAU = 111195;

/** Lista de vizinhos compacta. arestas: [de, para, metros, segundos] */
function vizinhos(n, arestas) {
  const inicio = new Int32Array(n + 1);
  for (const [a] of arestas) inicio[a + 1]++;
  for (let i = 0; i < n; i++) inicio[i + 1] += inicio[i];
  const pos = inicio.slice(), para = new Int32Array(arestas.length), m = new Float64Array(arestas.length), s = new Float64Array(arestas.length);
  for (const [a, b, d, t] of arestas) { const k = pos[a]++; para[k] = b; m[k] = d; s[k] = t; }
  return { inicio, para, m, s };
}

function alcance(viz, origem, n) {
  const visto = new Uint8Array(n), fila = [origem];
  visto[origem] = 1;
  for (let i = 0; i < fila.length; i++)
    for (let k = viz.inicio[fila[i]]; k < viz.inicio[fila[i] + 1]; k++)
      if (!visto[viz.para[k]]) { visto[viz.para[k]] = 1; fila.push(viz.para[k]); }
  return visto;
}

const idaEVolta = trechos => trechos.flatMap(({ a, b, m, s, mao }) => mao ? [[a, b, m, s]] : [[a, b, m, s], [b, a, m, s]]);

export function montarGrafo({ pts, vias, nomes = [] }) {
  const n = pts.length / 2;
  const cos = Math.cos(pts[0] / 1e6 * Math.PI / 180);
  const y = new Float64Array(n), x = new Float64Array(n);
  for (let i = 0; i < n; i++) { y[i] = pts[2 * i] / 1e6 * M_GRAU; x[i] = pts[2 * i + 1] / 1e6 * M_GRAU * cos; }
  let trechos = [];
  for (const [classe, sentido, nos, nome] of vias) for (let i = 1; i < nos.length; i++) {
    const [a, b] = sentido === -1 ? [nos[i], nos[i - 1]] : [nos[i - 1], nos[i]];
    const m = Math.hypot(y[a] - y[b], x[a] - x[b]);
    trechos.push({ a, b, m, s: m / ((KMH[classe] ?? 25) / 3.6), mao: sentido !== 0, nome: nomes[nome] ?? '' });
  }
  // Fica só a maior parte da malha em que se vai e volta de qualquer ponto.
  const arestas = idaEVolta(trechos);
  const ida = vizinhos(n, arestas), volta = vizinhos(n, arestas.map(([a, b, m, s]) => [b, a, m, s]));
  const resolvido = new Uint8Array(n);
  let nos = [];
  for (let i = 0, falta = n; i < n && falta > nos.length; i++) {
    if (resolvido[i]) continue;
    const f = alcance(ida, i, n), v = alcance(volta, i, n), parte = [];
    for (let k = 0; k < n; k++) if (f[k] && v[k]) { parte.push(k); resolvido[k] = 1; }
    falta -= parte.length;
    if (parte.length > nos.length) nos = parte;
  }
  const dentro = new Uint8Array(n);
  for (const k of nos) dentro[k] = 1;
  trechos = trechos.filter(t => dentro[t.a] && dentro[t.b]);
  const grau = new Uint8Array(n);
  for (const { a, b } of trechos) { grau[a]++; grau[b]++; }
  return { n, x, y, cos, grau, trechos, arestas: idaEVolta(trechos), nos };
}

function encaixar(g, p) {
  if (p.lat === null || p.lon === null) return null;
  const py = p.lat * M_GRAU, px = p.lon * M_GRAU * g.cos;
  let melhor = null, menor = LIMITE_FORA_M ** 2;
  for (const t of g.trechos) {
    const dx = g.x[t.b] - g.x[t.a], dy = g.y[t.b] - g.y[t.a], q = dx * dx + dy * dy;
    const f = q ? Math.max(0, Math.min(1, ((px - g.x[t.a]) * dx + (py - g.y[t.a]) * dy) / q)) : 0;
    const d = (g.x[t.a] + f * dx - px) ** 2 + (g.y[t.a] + f * dy - py) ** 2;
    if (d <= menor) { menor = d; melhor = { t, f }; }
  }
  return melhor;
}

function caminhos(viz, n, origem, alvos) {
  const T = new Float64Array(n).fill(Infinity), D = new Float64Array(n).fill(Infinity), feito = new Uint8Array(n), veio = new Int32Array(n).fill(-1);
  const hT = [0], hN = [origem];
  const troca = (i, j) => { [hT[i], hT[j]] = [hT[j], hT[i]]; [hN[i], hN[j]] = [hN[j], hN[i]]; };
  T[origem] = D[origem] = 0;
  const faltam = new Set(alvos);
  while (hT.length) {
    const u = hN[0];
    troca(0, hT.length - 1); hT.pop(); hN.pop();
    for (let i = 0; ;) {
      let c = 2 * i + 1;
      if (c >= hT.length) break;
      if (c + 1 < hT.length && hT[c + 1] < hT[c]) c++;
      if (hT[i] <= hT[c]) break;
      troca(i, c); i = c;
    }
    if (feito[u]) continue;
    feito[u] = 1;
    if (faltam.delete(u) && !faltam.size) break;
    for (let k = viz.inicio[u]; k < viz.inicio[u + 1]; k++) {
      const v = viz.para[k], t = T[u] + viz.s[k];
      if (t < T[v]) {
        T[v] = t; D[v] = D[u] + viz.m[k]; veio[v] = u;
        hT.push(t); hN.push(v);
        for (let i = hT.length - 1; i > 0;) { const pai = (i - 1) >> 1; if (hT[pai] <= hT[i]) break; troca(i, pai); i = pai; }
      }
    }
  }
  return { T, D, veio };
}

/** Liga os pontos à malha: cada ponto vira o nó g.n + i, no meio do trecho mais perto. */
function ligar(g, pontos) {
  const encaixes = pontos.map(p => encaixar(g, p));
  const porTrecho = new Map();
  encaixes.forEach((e, i) => { if (e) porTrecho.set(e.t, [...(porTrecho.get(e.t) ?? []), { f: e.f, no: g.n + i }]); });
  const novos = [];
  for (const [t, l] of porTrecho) {
    const fila = [{ f: 0, no: t.a }, ...l.sort((a, b) => a.f - b.f), { f: 1, no: t.b }];
    for (let i = 1; i < fila.length; i++) {
      const parte = fila[i].f - fila[i - 1].f;
      const pedaco = { a: fila[i - 1].no, b: fila[i].no, m: t.m * parte, s: t.s * parte };
      // no mesmo ponto não há "contramão"
      novos.push({ ...pedaco, mao: t.mao && pedaco.m > 0 });
    }
  }
  const n = g.n + pontos.length;
  return { encaixes, n, viz: vizinhos(n, g.arestas.concat(idaEVolta(novos))) };
}

/** tempo em segundos e dist em metros; "fora" lista pontos sem coordenada ou a mais de 300 m de uma rua. */
export function matriz(g, pontos) {
  const { encaixes, n, viz } = ligar(g, pontos);
  const fora = encaixes.flatMap((e, i) => e ? [] : [i]);
  const alvos = encaixes.flatMap((e, i) => e ? [g.n + i] : []);
  const tempo = [], dist = [];
  encaixes.forEach((e, i) => {
    const r = e && caminhos(viz, n, g.n + i, alvos);
    tempo.push(pontos.map((_, j) => r ? r.T[g.n + j] : Infinity));
    dist.push(pontos.map((_, j) => r ? r.D[g.n + j] : Infinity));
  });
  return { tempo, dist, fora };
}

/** Caminho desenhável de um ponto a outro, com as curvas; null se um dos dois está longe de qualquer rua.
 *  shortcut: não conhece conversões proibidas nem o sentido do carro; trocar a base de ruas se isso atrapalhar. */
export function trajeto(g, de, ate) {
  const { encaixes, n, viz } = ligar(g, [de, ate]);
  if (encaixes.includes(null)) return null;
  const origem = g.n, alvo = g.n + 1, { T, D, veio } = caminhos(viz, n, origem, [alvo]);
  if (!Number.isFinite(T[alvo])) return null;
  const nos = [alvo];
  while (nos[0] !== origem) nos.unshift(veio[nos[0]]);
  const xy = nos.map(k => {
    if (k < g.n) return [g.x[k], g.y[k]];
    const { t, f } = encaixes[k - g.n];
    return [g.x[t.a] + f * (g.x[t.b] - g.x[t.a]), g.y[t.a] + f * (g.y[t.b] - g.y[t.a])];
  });
  const par = new Map();
  for (let i = 1; i < nos.length; i++) par.set(Math.min(nos[i - 1], nos[i]) + '|' + Math.max(nos[i - 1], nos[i]), '');
  for (const t of g.trechos) { const c = Math.min(t.a, t.b) + '|' + Math.max(t.a, t.b); if (par.has(c)) par.set(c, t.nome); }
  const nomeDe = i => nos[i] >= g.n ? encaixes[nos[i] - g.n].t.nome : nos[i + 1] >= g.n ? encaixes[nos[i + 1] - g.n].t.nome : par.get(Math.min(nos[i], nos[i + 1]) + '|' + Math.max(nos[i], nos[i + 1]));
  const passos = [];
  for (let i = 1; i < nos.length - 1; i++) {
    if (nos[i] >= g.n || g.grau[nos[i]] < 3) continue; // curva da própria rua não é conversão
    const [ax, ay] = [xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]], [bx, by] = [xy[i + 1][0] - xy[i][0], xy[i + 1][1] - xy[i][1]];
    const giro = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 180 / Math.PI;
    if (Math.abs(giro) >= 35) passos.push({ i, tipo: Math.abs(giro) > 150 ? 'retorno' : giro > 0 ? 'esquerda' : 'direita', rua: nomeDe(i) ?? '' });
  }
  return { linha: xy.map(([x, y]) => [y / M_GRAU, x / M_GRAU / g.cos]), passos, metros: D[alvo], segundos: T[alvo] };
}
