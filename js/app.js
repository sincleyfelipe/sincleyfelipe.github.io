import { agrupar, repetidos, juntar, numero } from './agrupar.js';
import { lerPlanilha, linhasRotaBote, gerarXlsx } from './planilha.js';
import { criarEstado } from './estado.js';
import { criarCorretor, destinoGoogle } from './enderecos.js';

const $ = id => document.getElementById(id);
const estado = criarEstado(localStorage);
// Sem a lista de nomes o app funciona; só corrige menos endereços.
const corrigir = criarCorretor(await fetch('dados/nomes-ruas.json').then(r => r.json()).catch(() => []));
const FOZ = [-25.54, -54.58];
let rota = estado.rota();
let nova = null;          // { pacotes, grupos } antes de otimizar
let recalculando = false;
const separados = new Set();
const escolha = { inicio: null, fim: null }; // pontos tocados no mapa
let tocando = null;       // 'inicio' ou 'fim' enquanto espera um toque
let movendo = null;       // { i, ponto, mudou } da parada cujo pino está sendo corrigido
let aberta = null;        // parada tocada no mapa; null mostra a próxima

// ---------- ajudas ----------
function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos.filter(f => f !== null));
  return e;
}
const botao = (texto, onclick, classe = '') => el('button', { type: 'button', className: 'botao ' + classe, textContent: texto, onclick });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
let relogio;
function avisar(texto, fica = false) {
  clearTimeout(relogio);
  $('aviso').textContent = texto;
  $('aviso').hidden = !texto;
  if (texto && !fica) relogio = setTimeout(() => avisar(''), 7000);
}
function mostrar(tela) {
  for (const t of ['enviar', 'conferir', 'ordem', 'destino', 'rota']) $('tela-' + t).hidden = t !== tela;
  movendo = null;
  const vaga = $('vaga-mapa-' + tela);
  if (vaga) { vaga.append($('mapa')); mapa.invalidateSize(); }
  window.scrollTo(0, 0);
}
const pontoDe = g => estado.pino(g[0].endereco) ?? { lat: g[0].lat, lon: g[0].lon };
const temPonto = p => p.lat !== null && p.lon !== null;
const ruaDe = g => corrigir(g[0].endereco) || 'Endereço vazio na planilha';
const juntos = valores => {
  const v = [...new Set(valores)];
  return String(v.length > 1 ? v.slice(0, -1).join(', ') + ' e ' + v.at(-1) : v[0]);
};
const numerosDe = g => juntos(g.map(p => numero(p.endereco) ?? 'sem número'));
const paradaShopee = g => juntos(g.map(p => p.parada ?? 'sem número'));
const nomeDe = g => `${ruaDe(g)}, ${numerosDe(g)}`;
const placa = g => el('div', { className: 'placa' },
  el('div', { className: 'rua', textContent: ruaDe(g) }),
  el('div', { className: 'numero' + (numerosDe(g).length > 11 ? ' longo' : ''), textContent: numerosDe(g) }),
  el('div', { className: 'bairro', textContent: g[0].bairro ?? '' }));
const complemento = e => e.split(',').slice(numero(e) === null ? 1 : 2).join(',').trim();

// ---------- mapa ----------
const mapa = L.map('mapa', { center: FOZ, zoom: 13 });
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
const camada = L.layerGroup().addTo(mapa);
const icone = (texto, classe) => L.divIcon({ className: 'pino ' + classe, html: String(texto), iconSize: [26, 26] }); // texto é sempre nosso, nunca da planilha
const marca = (p, texto, classe, op = {}) => L.marker([p.lat, p.lon], { icon: icone(texto, classe), ...op }).addTo(camada);
mapa.on('click', ({ latlng }) => {
  if (movendo) return moverPino({ lat: latlng.lat, lon: latlng.lng });
  if (!tocando) return;
  escolha[tocando] = { lat: latlng.lat, lon: latlng.lng };
  desenharDestino();
});

// ---------- 1. enviar ----------
$('arquivo').onchange = async ({ target }) => {
  const arquivo = target.files[0];
  if (!arquivo) return;
  try {
    const pacotes = lerPlanilha(XLSX, await arquivo.arrayBuffer());
    const pendentes = rota ? rota.ordem.length - rota.entregues.length : 0;
    if (pendentes && !confirm(`Você ainda tem ${plural(pendentes, 'parada pendente', 'paradas pendentes')}. Substituir a rota?`)) return;
    nova = { pacotes, grupos: agrupar(pacotes) };
    separados.clear();
    recalculando = false;
    avisar('');
    abrirConferir();
  } catch (e) {
    avisar(e.message, true);
  } finally {
    target.value = '';
  }
};
$('voltar-rota').onclick = () => abrirRota();
function abrirEnviar() {
  $('voltar-rota').hidden = !rota;
  mostrar('enviar');
}

// ---------- 2. conferir ----------
const chave = indices => indices.map(i => nova.grupos[i][0].codigo).join('|');
function abrirConferir() {
  desenharConferir();
  mostrar('conferir');
}
function desenharConferir() {
  const lista = repetidos(nova.grupos).filter(r => !separados.has(chave(r)));
  $('resumo').textContent = `${plural(nova.pacotes.length, 'pacote', 'pacotes')} em ${plural(nova.grupos.length, 'parada', 'paradas')}`;
  $('texto-repetidos').textContent = lista.length
    ? 'Estes endereços se repetem em paradas diferentes. Se você não escolher, eles continuam separados.'
    : 'Nenhum endereço repetido para conferir.';
  $('repetidos').replaceChildren(...lista.map(indices => el('div', { className: 'cartao' },
    ...indices.map(i => el('div', {},
      el('div', { className: 'rua', textContent: nomeDe(nova.grupos[i]) }),
      listaPacotes(nova.grupos[i]))),
    el('div', { className: 'linha' },
      botao('Juntar', () => { nova.grupos = juntar(nova.grupos, indices); desenharConferir(); }, 'principal'),
      botao('Manter separado', () => { separados.add(chave(indices)); desenharConferir(); })))));
}
$('ir-destino').onclick = () => abrirOrdem();

// ---------- escolha da ordem: perguntada antes de toda rota ----------
function abrirOrdem() {
  const n = gruposParaCalcular().length;
  $('resumo-ordem').textContent = recalculando ? `Vale para ${plural(n, 'parada que falta', 'paradas que faltam')}.` : plural(n, 'parada', 'paradas');
  mostrar('ordem');
}
$('ordem-otimizar').onclick = () => abrirDestino();
$('ordem-shopee').onclick = () => criarRota(async () => ({ manter: true }));
$('cancelar-ordem').onclick = () => recalculando ? abrirRota() : abrirConferir();

// ---------- 3. início e fim ----------
function abrirDestino() {
  escolha.inicio = escolha.fim = tocando = null;
  $('salvar-lugar').hidden = true;
  const lugares = Object.keys(estado.lugares());
  const opcoes = (...l) => l.map(([value, textContent]) => el('option', { value, textContent }));
  const salvos = lugares.map(n => ['lugar:' + n, n]);
  $('inicio').replaceChildren(...opcoes(['gps', 'Minha localização agora'], ...salvos, ['mapa', 'Tocar no mapa']));
  $('fim').replaceChildren(...opcoes(['livre', 'Tanto faz'], ...salvos, ['mapa', 'Tocar no mapa']));
  mostrar('destino');
  desenharDestino();
  const pontos = gruposParaCalcular().map(i => pontoDe(gruposAtuais()[i])).filter(temPonto);
  if (pontos.length) mapa.fitBounds(pontos.map(p => [p.lat, p.lon]), { padding: [20, 20], animate: false });
}
const gruposAtuais = () => recalculando ? rota.grupos : nova.grupos;
const gruposParaCalcular = () => recalculando ? rota.ordem.filter(i => !rota.entregues.includes(i)) : nova.grupos.map((_, i) => i);
function pontoEscolhido(qual) {
  const v = $(qual).value;
  return v === 'mapa' ? escolha[qual] : v.startsWith('lugar:') ? estado.lugares()[v.slice(6)] ?? null : null;
}
function desenharDestino() {
  camada.clearLayers();
  for (const i of gruposParaCalcular()) {
    const p = pontoDe(gruposAtuais()[i]);
    if (temPonto(p)) L.circleMarker([p.lat, p.lon], { radius: 4, color: '#0b3d91', interactive: false }).addTo(camada);
  }
  const ini = pontoEscolhido('inicio'), fim = pontoEscolhido('fim');
  if (ini) marca(ini, 'I', 'lugar', { interactive: false });
  if (fim) marca(fim, 'F', 'atual', { interactive: false });
  $('dica-mapa').hidden = !tocando;
  $('dica-mapa').textContent = tocando === 'inicio' ? 'Toque no mapa onde você começa.' : 'Toque no mapa onde você termina.';
  $('salvar-lugar').hidden = !(tocando && escolha[tocando]);
}
for (const qual of ['inicio', 'fim']) $(qual).onchange = () => {
  tocando = $(qual).value === 'mapa' ? qual : null;
  desenharDestino();
};
$('guardar-lugar').onclick = () => {
  const nome = $('nome-lugar').value.trim();
  if (!nome) return avisar('Escreva um nome para o lugar.');
  const ponto = escolha[tocando], qual = tocando;
  try { estado.salvarLugar(nome, ponto); } catch (e) { return avisar(e.message, true); }
  for (const s of ['inicio', 'fim']) if (![...$(s).options].some(o => o.value === 'lugar:' + nome)) $(s).lastElementChild.before(el('option', { value: 'lugar:' + nome, textContent: nome }));
  $(qual).value = 'lugar:' + nome;
  $('nome-lugar').value = '';
  tocando = null;
  desenharDestino();
  avisar(`Lugar "${nome}" salvo.`);
};
$('cancelar-destino').onclick = () => abrirOrdem();

const localizar = (idade = 60000) => new Promise((ok, erro) => {
  const falha = () => erro(new Error('Não consegui sua localização. Escolha um lugar salvo ou toque no mapa.'));
  if (!navigator.geolocation) return falha();
  navigator.geolocation.getCurrentPosition(({ coords }) => ok({ lat: coords.latitude, lon: coords.longitude, erro: coords.accuracy }), falha, { enableHighAccuracy: true, timeout: 30000, maximumAge: idade });
});
let worker;
const calcular = pedido => new Promise((ok, erro) => {
  worker ??= new Worker(new URL('./calculo.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => data.erro ? erro(new Error(data.erro)) : ok(data);
  worker.onerror = () => { worker = null; erro(new Error('O cálculo falhou neste celular. Feche o app e abra de novo.')); };
  worker.postMessage(pedido);
});
/** "escolher" devolve o início e o fim, ou { manter: true } para ficar na ordem da Shopee. */
async function criarRota(escolher) {
  const travar = sim => ['otimizar', 'cancelar-destino', 'inicio', 'fim', 'ordem-otimizar', 'ordem-shopee', 'cancelar-ordem'].forEach(i => $(i).disabled = sim);
  travar(true);
  try {
    const { inicio = null, fim = null, manter = false } = await escolher();
    avisar(manter ? 'Montando a rota...' : 'Calculando a melhor ordem...', true);
    const grupos = gruposAtuais(), indices = gruposParaCalcular();
    if (manter) indices.sort((a, b) => a - b); // os grupos já nascem na ordem da planilha
    const r = await calcular({ pontos: indices.map(i => pontoDe(grupos[i])), inicio, fim, manter });
    const entregues = recalculando ? rota.entregues : [];
    const fora = r.fora.map(k => indices[k]);
    const candidata = {
      pacotes: recalculando ? rota.pacotes : nova.pacotes, grupos, entregues, fora, fim, manter,
      ordem: [...entregues, ...(manter ? indices : [...r.ordem.map(k => indices[k]), ...fora])], metros: r.metros, segundos: r.segundos,
    };
    if (new Set(candidata.ordem).size !== grupos.length || grupos.flat().length !== candidata.pacotes.length) throw new Error('A conta de pacotes não fechou. A rota não foi trocada.');
    estado.salvarRota(candidata);
    rota = candidata;
    nova = null;
    recalculando = false;
    avisar('');
    abrirRota();
  } catch (e) {
    avisar(e.message, true);
  } finally {
    travar(false);
  }
}
$('otimizar').onclick = () => criarRota(async () => {
  if ($('fim').value !== 'livre' && !pontoEscolhido('fim')) throw new Error('Toque no mapa para escolher onde termina.');
  if ($('inicio').value === 'mapa' && !escolha.inicio) throw new Error('Toque no mapa para escolher onde começa.');
  if ($('inicio').value === 'gps') avisar('Buscando sua localização...', true);
  return { inicio: $('inicio').value === 'gps' ? await localizar() : pontoEscolhido('inicio'), fim: pontoEscolhido('fim') };
});

// ---------- 4. rota ----------
function abrirRota() {
  recalculando = false;
  tocando = aberta = null;
  mostrar('rota');
  desenharRota();
  enquadrar();
}
/** Mostra as próximas 8 paradas; a rota inteira de uma vez fica ilegível no celular. */
function enquadrar() {
  const pendentes = rota.ordem.filter(i => !rota.entregues.includes(i));
  const pontos = (pendentes.length ? pendentes.slice(0, 8) : rota.ordem).map(i => pontoDe(rota.grupos[i])).filter(temPonto);
  if (pontos.length) mapa.fitBounds(pontos.map(p => [p.lat, p.lon]), { padding: [24, 24], maxZoom: 17, animate: false });
}
function listaPacotes(g) {
  const variosNumeros = new Set(g.map(p => numero(p.endereco))).size > 1;
  return el('ul', { className: 'pacotes' }, ...g.map(p => el('li', {},
    [variosNumeros ? 'nº ' + (numero(p.endereco) ?? 'sem número') : '', complemento(p.endereco)].filter(Boolean).join(', ') || null,
    el('div', { className: 'codigo', textContent: `${p.seq === null ? 'Sem sequência' : 'Pacote ' + p.seq}, ${p.codigo}` }))));
}
function linkMaps(g) {
  const destino = encodeURIComponent(destinoGoogle(g[0], estado.pino(g[0].endereco), corrigir));
  return el('a', { className: 'botao navegar', textContent: 'Abrir no Google Maps', href: `https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving`, target: '_blank', rel: 'noopener' });
}
/** Na lista o endereço já está na linha tocada, então a placa só aparece no painel. */
function cartao(i, comPlaca) {
  const g = rota.grupos[i], entregue = rota.entregues.includes(i);
  const situacao = entregue ? 'Entregue' : rota.fora.includes(i) ? 'Fora do mapa' : estado.pino(g[0].endereco) ? 'Pino corrigido' : '';
  return el('div', { className: 'cartao' },
    comPlaca ? placa(g) : null,
    el('div', { className: 'parada-shopee' }, 'Parada da Shopee: ', el('strong', { textContent: paradaShopee(g) })),
    el('div', { className: 'situacao' }, el('span', { textContent: plural(g.length, 'pacote', 'pacotes') }), el('span', { textContent: situacao })),
    listaPacotes(g),
    linkMaps(g),
    botao(entregue ? 'Desfazer entrega' : 'Entregue', () => marcar(i), entregue ? '' : 'principal'),
    botao('Corrigir pino', () => corrigirPino(i), 'discreto'));
}
// Correção do pino: nada é gravado até tocar em Salvar.
function corrigirPino(i) {
  const p = pontoDe(rota.grupos[i]), c = mapa.getCenter();
  movendo = { i, ponto: temPonto(p) ? p : { lat: c.lat, lon: c.lng }, mudou: false };
  avisar('');
  desenharRota();
  if (temPonto(p)) mapa.setView([p.lat, p.lon], 18, { animate: false });
  $('mapa').scrollIntoView({ block: 'start' });
}
function moverPino({ lat, lon }) {
  movendo = { i: movendo.i, ponto: { lat, lon }, mudou: true }; // objeto novo: descarta um GPS ainda em espera
  avisar('');
  desenharRota();
}
async function pinoNoGps() {
  const pedido = movendo;
  avisar('Buscando sua localização...', true);
  try {
    const p = await localizar(0);
    if (movendo !== pedido) return;
    moverPino(p);
    mapa.setView([p.lat, p.lon], 18, { animate: false });
    avisar(p.erro > 30 ? `O GPS está impreciso: erro de até ${Math.round(p.erro)} m. Confira no mapa antes de salvar.` : 'Pino na sua localização. Confira e toque em Salvar.', true);
  } catch {
    if (movendo === pedido) avisar('Não consegui sua localização. Toque no lugar certo do mapa.', true);
  }
}
function terminarPino(gravar, texto) {
  const { i } = movendo;
  try {
    gravar?.(rota.grupos[i][0].endereco);
    movendo = null;
    aberta = i === proxima() ? null : i;
    desenharRota();
    const p = pontoDe(rota.grupos[i]);
    if (temPonto(p)) mapa.setView([p.lat, p.lon], 17, { animate: false }); else enquadrar();
    avisar(texto);
  } catch (e) { avisar(e.message, true); }
}
function painelPino() {
  const g = rota.grupos[movendo.i];
  const salvar = botao('Salvar pino', () => terminarPino(e => estado.salvarPino(e, movendo.ponto), 'Pino salvo. O Google Maps vai usar este ponto, também nas próximas rotas. Para refazer a ordem, toque em Mudar a ordem.'), 'principal');
  salvar.disabled = !movendo.mudou;
  return el('div', { className: 'cartao' },
    placa(g),
    el('p', { textContent: 'Toque no lugar certo do mapa ou arraste o pino rosa. Se você já está na porta, use o GPS.' }),
    botao('Estou na porta', pinoNoGps),
    salvar,
    estado.pino(g[0].endereco) ? botao('Voltar ao ponto da Shopee', () => terminarPino(estado.apagarPino, 'Correção apagada.')) : null,
    botao('Cancelar', () => terminarPino(null, ''), 'discreto'));
}
const proxima = () => rota.ordem.find(i => !rota.entregues.includes(i));
/** Mostra os detalhes logo abaixo do mapa, sem levar a pessoa até a lista. */
function abrirParada(i) {
  aberta = i === proxima() ? null : i;
  desenharRota();
  $('proxima').scrollIntoView({ block: 'nearest' });
}
function marcar(i) {
  const entregues = rota.entregues.includes(i) ? rota.entregues.filter(x => x !== i) : [...rota.entregues, i];
  const eraProxima = i === proxima();
  try {
    estado.salvarRota({ ...rota, entregues });
    rota = { ...rota, entregues };
    aberta = null;
    desenharRota();
    if (eraProxima) enquadrar();
  } catch (e) { avisar(e.message, true); }
}
function desenharRota() {
  const total = rota.ordem.length, feitas = rota.entregues.length;
  const atual = proxima(), mostrada = aberta ?? atual;
  $('progresso').textContent = `${feitas} de ${plural(total, 'parada entregue', 'paradas entregues')}`;
  $('totais').textContent = `${rota.manter ? 'Ordem da Shopee' : 'Ordem otimizada'}: ${(rota.metros / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km, uns ${Math.max(1, Math.round(rota.segundos / 60))} min`;
  $('barra').firstElementChild.style.width = 100 * feitas / total + '%';
  $('titulo-parada').textContent = movendo ? 'Corrigir o pino' : mostrada === undefined ? 'Rota concluída' : `${aberta === null ? 'Próxima parada:' : 'Parada'} ${rota.ordem.indexOf(mostrada) + 1} de ${total}`;
  $('fechar-parada').hidden = aberta === null || movendo !== null;
  $('proxima').replaceChildren(movendo ? painelPino() : mostrada === undefined ? el('p', { className: 'cartao', textContent: 'Todas as paradas foram entregues.' }) : cartao(mostrada, true));
  $('recalcular').disabled = atual === undefined;

  camada.clearLayers();
  const linhas = rota.ordem.map((i, k) => {
    const g = rota.grupos[i], entregue = rota.entregues.includes(i);
    const det = el('details', {},
      el('summary', {},
        el('span', { className: 'ordem', textContent: k + 1 }),
        el('span', { className: 'nome', textContent: nomeDe(g) }),
        el('span', { className: 'dica', textContent: rota.fora.includes(i) ? 'Fora do mapa' : g.length > 1 ? g.length + ' pct' : '' })));
    det.ontoggle = () => { if (det.open && det.childElementCount === 1) det.append(cartao(i, false)); };
    const p = pontoDe(g);
    if (!movendo && temPonto(p)) {
      const m = marca(p, k + 1, (i === atual ? 'atual' : entregue ? 'pronto' : '') + (i === aberta ? ' aberto' : ''), { zIndexOffset: i === aberta ? 1500 : i === atual ? 1000 : 0, title: 'Parada ' + (k + 1) });
      m.on('click', () => abrirParada(i));
    }
    return el('li', { className: entregue ? 'entregue' : '' }, det);
  });
  // Só o pino em correção fica no mapa, para os vizinhos não atrapalharem o toque.
  if (movendo) marca(movendo.ponto, rota.ordem.indexOf(movendo.i) + 1, 'movel', { draggable: true }).on('dragend', ({ target }) => {
    const { lat, lng } = target.getLatLng();
    moverPino({ lat, lon: lng });
  });
  else if (rota.fim) marca(rota.fim, 'F', 'lugar', { interactive: false });
  $('lista').replaceChildren(...linhas);
}
function mostrarLista(sim) {
  $('lista').hidden = !sim;
  $('ver-lista').textContent = sim ? 'Esconder a lista' : 'Ver todas as paradas';
  $('ver-lista').setAttribute('aria-expanded', sim);
}
$('ver-lista').onclick = () => mostrarLista($('lista').hidden);
$('fechar-parada').onclick = () => { aberta = null; desenharRota(); };
$('recalcular').onclick = () => { recalculando = true; abrirOrdem(); };
$('nova').onclick = () => abrirEnviar();
$('baixar').onclick = () => {
  const d = new Date(), z = n => String(n).padStart(2, '0');
  const nome = `ROTA_${z(d.getDate())}-${z(d.getMonth() + 1)}-${d.getFullYear()}_${z(d.getHours())}h${z(d.getMinutes())}m${z(d.getSeconds())}.xlsx`;
  // Sempre a partir dos pacotes originais: sai igual à do RotaBote, sem as junções da conferência.
  const href = URL.createObjectURL(new Blob([gerarXlsx(XLSX, linhasRotaBote(agrupar(rota.pacotes)))]));
  el('a', { href, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
};

if (rota) abrirRota(); else abrirEnviar();

navigator.serviceWorker?.register('sw.js').catch(() => {}); // sem ele o app funciona, só não abre sem internet
