const ALTURA = 16, FOLGA = 4;
const bate = (a, b) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.a && b.y < a.y + a.a;

/**
 * Escolhe onde escrever o endereço de cada pino sem cobrir outro pino nem outro endereço.
 * @param {{x:number, y:number, r:number, largura:number}[]} pinos na ordem de prioridade
 * @returns {({x:number, y:number, l:number, a:number}|null)[]} caixa de cada texto, ou null se não couber
 */
export function posicionar(pinos) {
  const ocupado = pinos.map(({ x, y, r }) => ({ x: x - r, y: y - r, l: 2 * r, a: 2 * r }));
  return pinos.map(({ x, y, r, largura: l }) => {
    const lados = [[x + r + FOLGA, y - ALTURA / 2], [x - r - FOLGA - l, y - ALTURA / 2], [x - l / 2, y + r + 2], [x - l / 2, y - r - 2 - ALTURA]];
    const caixa = lados.map(([cx, cy]) => ({ x: cx, y: cy, l, a: ALTURA })).find(c => !ocupado.some(o => bate(c, o))) ?? null;
    if (caixa) ocupado.push(caixa);
    return caixa;
  });
}

const CURTOS = { Rua: 'R.', Avenida: 'Av.', Travessa: 'Tv.', Alameda: 'Al.' };
/** "636 R. das Dálias": o número vem antes, como no Spoke, para não se perder se o nome for cortado. */
export function rotulo(rua, numeros) {
  const texto = `${numeros.map(n => n ?? 's/n').join(' e ')} ${rua.replace(/^(Rua|Avenida|Travessa|Alameda)(?= )/i, t => CURTOS[t[0].toUpperCase() + t.slice(1).toLowerCase()])}`;
  return texto.length > 30 ? texto.slice(0, 29).trimEnd() + '…' : texto;
}
