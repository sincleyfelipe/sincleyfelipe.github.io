const M = 111195;
const plano = lat0 => ([lat, lon]) => [lon * M * Math.cos(lat0 * Math.PI / 180), lat * M];
export const metrosEntre = (a, b) => { const f = plano(a.lat), [x, y] = f([a.lat, a.lon]), [u, v] = f([b.lat, b.lon]); return Math.hypot(x - u, y - v); };

/** Onde a pessoa está no caminho. "antes" são os metros já andados na leitura anterior: numa rua percorrida duas vezes,
 *  vale o trecho mais perto do que ela já fez. */
export function acompanhar({ linha, passos }, aqui, antes = 0) {
  const f = plano(aqui.lat), [px, py] = f([aqui.lat, aqui.lon]), pts = linha.map(f);
  const ate = [0];
  for (let i = 1; i < pts.length; i++) ate.push(ate[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  let melhor = { custo: Infinity };
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, q = dx * dx + dy * dy;
    const t = q ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / q)) : 0;
    const afastado = Math.hypot(ax + t * dx - px, ay + t * dy - py), andou = ate[i - 1] + t * (ate[i] - ate[i - 1]);
    const custo = afastado + .02 * Math.abs(andou - antes);
    if (custo < melhor.custo) melhor = { custo, afastado, andou, i, ponto: [0, 1].map(k => linha[i - 1][k] + t * (linha[i][k] - linha[i - 1][k])) };
  }
  const passo = passos.find(p => ate[p.i] > melhor.andou + 5);
  return {
    afastado: melhor.afastado, andou: melhor.andou, resta: ate.at(-1) - melhor.andou,
    falta: [melhor.ponto, ...linha.slice(melhor.i)],
    passo: passo ? { ...passo, em: ate[passo.i] - melhor.andou } : null,
  };
}

/** Fim da linha só vale como chegada para quem está sobre ela: passar por outra quadra não conta. */
export const chegou = ({ resta, afastado }, reta, erro) => reta < 35 || (resta < 25 && afastado <= Math.max(40, erro));

export const distancia = m => m >= 1000 ? (m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m';
