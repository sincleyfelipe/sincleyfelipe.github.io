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

export function montarGrafo({ pts, vias }) {
  const n = pts.length / 2;
  const cos = Math.cos(pts[0] / 1e6 * Math.PI / 180);
  const y = new Float64Array(n), x = new Float64Array(n);
  for (let i = 0; i < n; i++) { y[i] = pts[2 * i] / 1e6 * M_GRAU; x[i] = pts[2 * i + 1] / 1e6 * M_GRAU * cos; }
  let trechos = [];
  for (const [classe, sentido, nos] of vias) for (let i = 1; i < nos.length; i++) {
    const [a, b] = sentido === -1 ? [nos[i], nos[i - 1]] : [nos[i - 1], nos[i]];
    const m = Math.hypot(y[a] - y[b], x[a] - x[b]);
    trechos.push({ a, b, m, s: m / ((KMH[classe] ?? 25) / 3.6), mao: sentido !== 0 });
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
  return { n, x, y, cos, trechos, arestas: idaEVolta(trechos), nos };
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
  const T = new Float64Array(n).fill(Infinity), D = new Float64Array(n).fill(Infinity), feito = new Uint8Array(n);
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
        T[v] = t; D[v] = D[u] + viz.m[k];
        hT.push(t); hN.push(v);
        for (let i = hT.length - 1; i > 0;) { const pai = (i - 1) >> 1; if (hT[pai] <= hT[i]) break; troca(i, pai); i = pai; }
      }
    }
  }
  return { T, D };
}

/** tempo em segundos e dist em metros; "fora" lista pontos sem coordenada ou a mais de 300 m de uma rua. */
export function matriz(g, pontos) {
  const encaixes = pontos.map(p => encaixar(g, p));
  const fora = encaixes.flatMap((e, i) => e ? [] : [i]);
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
  const n = g.n + pontos.length, viz = vizinhos(n, g.arestas.concat(idaEVolta(novos)));
  const alvos = encaixes.flatMap((e, i) => e ? [g.n + i] : []);
  const tempo = [], dist = [];
  encaixes.forEach((e, i) => {
    const r = e && caminhos(viz, n, g.n + i, alvos);
    tempo.push(pontos.map((_, j) => r ? r.T[g.n + j] : Infinity));
    dist.push(pontos.map((_, j) => r ? r.D[g.n + j] : Infinity));
  });
  return { tempo, dist, fora };
}
