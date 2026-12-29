const COLUNAS = ['AT ID', 'Sequence', 'Stop', 'SPX TN', 'Destination Address', 'Bairro', 'City', 'Zipcode/Postal code', 'Latitude', 'Longitude'];
const CAMPOS = ['atId', 'seq', 'parada', 'codigo', 'endereco', 'bairro', 'cidade', 'cep', 'lat', 'lon'];
const OPCIONAIS = new Set(['AT ID', 'Bairro', 'City', 'Zipcode/Postal code']);

const numeroOuNulo = v => {
  const s = String(v ?? '').trim().replace(',', '.');
  return s !== '' && Number.isFinite(Number(s)) ? Number(s) : null;
};

export function lerPlanilha(XLSX, bytes) {
  let linhas;
  try {
    // codepage 65001: CSV sem marca de UTF-8 perderia os acentos
    const wb = XLSX.read(bytes, { type: 'array', raw: true, codepage: 65001 });
    linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '', blankrows: false });
  } catch {
    throw new Error('Não consegui abrir este arquivo. Envie a planilha .xlsx ou .csv da Shopee.');
  }
  if (!linhas.length) throw new Error('A planilha está vazia.');
  const cab = linhas[0].map(c => String(c).trim().toLowerCase());
  const onde = COLUNAS.map(c => cab.indexOf(c.toLowerCase()));
  COLUNAS.forEach((c, i) => {
    if (onde[i] < 0 && !OPCIONAIS.has(c)) throw new Error(`Não achei a coluna "${c}". Confira se é a planilha da Shopee.`);
  });
  const dados = linhas.slice(1).filter(l => l.some(v => String(v).trim() !== ''));
  if (!dados.length) throw new Error('A planilha está vazia.');
  if (dados.some(l => String(l[onde[1]]).includes('['))) throw new Error('Esta planilha já passou pelo RotaBote. Envie a original da Shopee.');
  return dados.map((l, i) => {
    const p = Object.fromEntries(CAMPOS.map((c, j) => [c, onde[j] < 0 ? '' : l[onde[j]] ?? '']));
    for (const c of ['seq', 'parada', 'lat', 'lon']) p[c] = numeroOuNulo(p[c]);
    for (const c of ['atId', 'codigo', 'endereco', 'bairro', 'cidade', 'cep']) p[c] = String(p[c]);
    p.codigo = p.codigo.trim() || `SEM CODIGO ${i + 2}`;
    return p;
  });
}

const N = ' ' + '\u00a0'.repeat(78);
const E = ' '.repeat(66);

// Repete de propósito a leitura do RotaBote, inclusive onde ela erra.
const numeroRotaBote = e => e.match(/(?<![\p{L}\p{N}_])\d{1,4}[A-Za-z]?(?![\p{L}\p{N}_])/u)?.[0] ?? 'S/N';
const unicos = l => [...new Set(l)];

function faixas(seqs) {
  const f = [];
  for (const s of seqs) {
    if (f.length && s === f.at(-1)[1] + 1) f.at(-1)[1] = s; else f.push([s, s]);
  }
  return f.map(([a, b]) => a === b ? `${a}` : `${a} ao ${b}`).join(' ⚡ ');
}

/** Espera os grupos de agrupar(), sem as junções feitas na conferência. */
export function linhasRotaBote(grupos) {
  let k = 0;
  return [COLUNAS.map(c => c.toUpperCase()), ...grupos.map(g => {
    const p = g[0], q = g.length;
    const ids = g.map(x => `[${x.codigo}]`).join(' ');
    const texto = p.endereco.replace(/\s+/g, ' ').trim().toUpperCase();
    const resto = [p.bairro, p.cidade, p.cep, p.lat ?? '', p.lon ?? ''];
    if (p.seq === null) {
      const s = `🔴 B ${++k}${N}${ids}`;
      return [p.atId, s, s, p.codigo, `${numeroRotaBote(p.endereco)} ${texto}`, ...resto];
    }
    const paradas = unicos(g.map(x => x.parada ?? '-'));
    let stop = `📍 ${paradas[0]}` + (q > 1 ? ` / ${q} PCT` : '');
    if (paradas.length > 1) {
      stop += ` ⚡ ${paradas.slice(1).join(' ')}\n\n📦 RESUMO DA PARADA:\n`
        + paradas.map(s => `📍 ${s}: = ${g.filter(x => (x.parada ?? '-') === s).length} PCT\n`).join('')
        + `Total: ${q} PCT\n\n`;
    }
    return [p.atId, `📍 ${faixas(g.map(x => x.seq))}${E}Total = ${q}${N}${ids}`, stop + N + ids,
      p.codigo + (q > 1 ? ` (+${q - 1} PCT)` : ''),
      `${unicos(g.map(x => numeroRotaBote(x.endereco))).join(' 🔥 ')} ${texto} `, ...resto];
  })];
}

export function gerarXlsx(XLSX, linhas) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(linhas), 'Sheet1');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}
