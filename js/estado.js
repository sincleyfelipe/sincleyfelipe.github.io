import { rua, numero } from './agrupar.js';

const chavePino = e => numero(e) === null ? 'texto|' + rua(e.replaceAll(',', ' ')) : rua(e) + '|' + numero(e);

/** Tudo o que fica guardado no aparelho. "armazem" é o localStorage. */
export function criarEstado(armazem) {
  const ler = chave => {
    try { return JSON.parse(armazem.getItem('app-rotas.' + chave)); } catch { return null; }
  };
  const gravar = (chave, valor) => {
    try { armazem.setItem('app-rotas.' + chave, JSON.stringify(valor)); }
    catch { throw new Error('Não consegui salvar a rota neste celular.'); }
  };
  const objeto = chave => { const v = ler(chave); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  return {
    rota() {
      const r = ler('rota');
      return r && ['pacotes', 'grupos', 'ordem', 'fora', 'entregues'].every(k => Array.isArray(r[k])) ? r : null;
    },
    salvarRota: r => gravar('rota', r),
    lugares: () => objeto('lugares'),
    salvarLugar: (nome, ponto) => gravar('lugares', { ...objeto('lugares'), [nome]: ponto }),
    regioes: () => objeto('regioes'),
    salvarRegiao: (chave, opiniao) => gravar('regioes', { ...objeto('regioes'), [chave]: opiniao }),
    pino: endereco => objeto('pinos')[chavePino(endereco)] ?? null,
    salvarPino: (endereco, ponto) => gravar('pinos', { ...objeto('pinos'), [chavePino(endereco)]: ponto }),
    apagarPino: endereco => { const p = objeto('pinos'); delete p[chavePino(endereco)]; gravar('pinos', p); },
  };
}
