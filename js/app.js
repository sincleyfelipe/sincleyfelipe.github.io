import { posicionar, rotulo } from './rotulos.js';
import { agrupar, repetidos, juntar, numero } from './agrupar.js';
import { lerPlanilha, linhasRotaBote, gerarXlsx } from './planilha.js';
import { criarEstado } from './estado.js';
import { paradaAtual, alternarEntrega, atrasadas, vizinha } from './percurso.js';
import { criarCorretor } from './enderecos.js';
import { acompanhar, distancia, metrosEntre, chegou } from './navegar.js';
import { avaliar } from './nota.js';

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

// ---------- ajudas ----------
function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos.filter(f => f !== null));
  return e;
}
const botao = (texto, onclick, classe = '') => el('button', { type: 'button', className: 'botao ' + classe, textContent: texto, onclick });
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
let relogio;
function avisar(texto, fica = false, acao = null) {
  clearTimeout(relogio);
  $('aviso').replaceChildren(el('span', { textContent: texto }), ...(acao ? [acao] : []));
  $('aviso').hidden = !texto;
  if (texto && !fica) relogio = setTimeout(() => avisar(''), 7000);
}
function mostrar(tela) {
  for (const t of ['enviar', 'conferir', 'ordem', 'destino', 'rota']) $('tela-' + t).hidden = t !== tela;
  movendo = null;
  const vaga = $('vaga-mapa-' + tela);
  if (vaga) { vaga.append($('mapa')); mapa.invalidateSize(); }
  manterAcesa();
  ligarGps();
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
// O número da parada é sempre o da planilha da Shopee; quando ela não manda, o app diz que não tem.
const paradasDe = g => [...new Set(g.map(p => p.parada).filter(n => n !== null))];
const curta = g => paradasDe(g).join('/') || '?';
function paradaDe(g) {
  const n = paradasDe(g);
  if (!n.length) return 'Parada sem número';
  if (n.length > 1) return 'Paradas ' + juntos(n);
  const iguais = rota.ordem.filter(i => paradasDe(rota.grupos[i]).includes(n[0]));
  return `Parada ${n[0]}` + (iguais.length > 1 ? `, endereço ${iguais.findIndex(i => rota.grupos[i] === g) + 1} de ${iguais.length}` : '');
}
const nomeDe = g => `${ruaDe(g)}, ${numerosDe(g)}`;
const complemento = e => e.split(',').slice(numero(e) === null ? 1 : 2).join(',').trim();

// ---------- mapa ----------
const mapa = L.map('mapa', { center: FOZ, zoom: 13 });
const fundo = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
const camada = L.layerGroup().addTo(mapa);
new ResizeObserver(() => requestAnimationFrame(() => mapa.invalidateSize())).observe($('mapa')); // girar o celular ou dividir a tela muda o tamanho
const icone = (texto, classe) => { const lado = texto.length > 2 ? 34 : 28; return L.divIcon({ className: 'pino ' + classe, html: el('span', { textContent: texto }), iconSize: [lado, lado] }); };
const marca = (p, texto, classe, op = {}) => L.marker([p.lat, p.lon], { icon: icone(texto, classe), ...op }).addTo(camada);
// Os pinos das paradas vão todos em um só canvas: um elemento por pino derrubava os FPS do celular pela metade.
mapa.createPane('pinos').style.zIndex = 450;
/** Desenha os pinos e, de perto, o endereço ao lado de cada um. */
const TelaPinos = L.Canvas.extend({
  // Sempre a tela inteira: apagar só um pedaço cortaria os endereços ao meio.
  _redraw() { this._redrawBounds = null; L.Canvas.prototype._redraw.call(this); },
  _draw() {
    L.Canvas.prototype._draw.call(this);
    const c = this._ctx, todos = Object.values(this._layers), perto = mapa.getZoom() >= 17; // mais longe que isso vira um amontoado de texto
    for (const p of todos) p._caixa = null;
    if (!perto) return;
    c.save();
    c.font = '700 13px Overpass, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = '#fff';
    const vez = { atual: 0, '': 1, pronto: 2 };
    todos.sort((a, b) => vez[a.options.classe] - vez[b.options.classe]);
    const caixas = posicionar(todos.map(p => ({ x: p._point.x, y: p._point.y, r: p._radius, largura: c.measureText(p.options.endereco).width })));
    todos.forEach((p, i) => {
      const k = p._caixa = caixas[i];
      if (!k || !this._bounds.intersects([[k.x, k.y], [k.x + k.l, k.y + k.a]])) return;
      c.fillStyle = p.options.classe === 'pronto' ? '#5c6f8c' : '#0a2145';
      c.strokeText(p.options.endereco, k.x, k.y + k.a / 2 + 1);
      c.fillText(p.options.endereco, k.x, k.y + k.a / 2 + 1);
    });
    c.restore();
  },
});
const telaPinos = new TelaPinos({ pane: 'pinos', padding: .3, tolerance: 8 });
const CORES = { '': ['#0b3d91', '#fff', '#fff'], pronto: ['#7487a3', '#fff', '#fff'], atual: ['#ffc20e', '#0a2145', '#0a2145'] };
// Os nomes com _ são internos do Leaflet 1.9.4, que fica fixo em vendor/.
const Pino = L.CircleMarker.extend({
  _updatePath() {
    const { _ctx: c, _drawing } = this._renderer, { x, y } = this._point, r = this._radius, [cor, borda, letra] = CORES[this.options.classe];
    if (!_drawing || this._empty()) return;
    c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = cor; c.fill();
    c.lineWidth = 2; c.strokeStyle = borda; c.stroke();
    c.fillStyle = letra; c.font = '800 13px Overpass, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(this.options.texto, x, y + 1);
  },
  // Tocar no endereço vale como tocar no pino.
  _containsPoint(p) {
    const k = this._caixa;
    return L.CircleMarker.prototype._containsPoint.call(this, p) || !!k && p.x >= k.x && p.x <= k.x + k.l && p.y >= k.y && p.y <= k.y + k.a;
  },
});
const pinos = L.layerGroup().addTo(mapa);
Promise.all(['800', '700'].map(peso => document.fonts.load(peso + ' 13px Overpass'))).then(() => pinos.eachLayer(p => p.redraw())).catch(() => {});
// Sem internet o fundo do mapa não carrega: desenha as ruas que já vêm no app.
mapa.createPane('ruas').style.zIndex = 150;
fundo.once('tileerror', async () => {
  try {
    const { pts, vias } = await fetch('dados/ruas-foz.json').then(r => r.json());
    const ponto = n => [pts[2 * n] / 1e6, pts[2 * n + 1] / 1e6];
    L.polyline(vias.map(([, , nos]) => nos.map(ponto)), { pane: 'ruas', renderer: L.canvas({ pane: 'ruas' }), color: '#fff', weight: 6, interactive: false }).addTo(mapa);
  } catch { /* fica o fundo cinza */ }
});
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
    if (pendentes && !confirm(`Você ainda tem ${plural(pendentes, 'endereço pendente', 'endereços pendentes')}. Substituir a rota?`)) return;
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
  $('resumo').textContent = `${plural(nova.pacotes.length, 'pacote', 'pacotes')} em ${plural(nova.grupos.length, 'endereço', 'endereços')}`;
  mostrarNota('nota-conferir', nova.pacotes);
  $('texto-repetidos').textContent = lista.length
    ? 'Estes endereços aparecem mais de uma vez. Se você não escolher, eles continuam separados.'
    : 'Nenhum endereço repetido para conferir.';
  $('repetidos').replaceChildren(...lista.map(indices => el('div', { className: 'cartao' },
    ...indices.map(i => el('div', {},
      el('div', { className: 'rua', textContent: nomeDe(nova.grupos[i]) }),
      listaPacotes(nova.grupos[i]))),
    el('div', { className: 'linha' },
      botao('Juntar', () => { nova.grupos = juntar(nova.grupos, indices); desenharConferir(); }, 'principal'),
      botao('Manter separado', () => { separados.add(chave(indices)); desenharConferir(); })))));
}
/** A opinião sobre o bairro fica guardada e vale para as próximas rotas. */
function mostrarNota(id, pacotes) {
  const { nota, motivos, regioes } = avaliar(pacotes, estado.regioes());
  const perda = m => m.tira < .05 ? 'ok' : '-' + m.tira.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  $(id).replaceChildren(
    el('div', { className: 'nota' }, el('strong', { textContent: nota.toLocaleString('pt-BR') }), el('span', { textContent: 'de 10, nota desta rota' })),
    el('ul', { className: 'motivos' }, ...motivos.map(m => el('li', {}, el('span', { textContent: m.texto }), el('span', { className: 'perda', textContent: perda(m) })))),
    ...regioes.filter(b => b.chave && b.pacotes >= pacotes.length * .05).map(b => {
      const s = el('select', {}, ...[['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([value, textContent]) => el('option', { value, textContent, selected: value === b.opiniao })));
      s.onchange = () => { try { estado.salvarRegiao(b.chave, s.value); mostrarNota(id, pacotes); } catch (e) { avisar(e.message, true); } };
      return el('label', { className: 'regiao' }, `Entregar em ${b.nome} é`, s);
    }));
}
$('ir-destino').onclick = () => abrirOrdem();

// ---------- escolha da ordem: perguntada antes de toda rota ----------
function abrirOrdem() {
  const n = gruposParaCalcular().length;
  $('resumo-ordem').textContent = recalculando ? `Vale para ${plural(n, 'endereço que falta', 'endereços que faltam')}.` : plural(n, 'endereço', 'endereços');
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
let worker, ultimoPedido = 0;
const esperando = new Map(); // o caminho até a parada e a ordem da rota podem ser pedidos ao mesmo tempo
const calcular = pedido => new Promise((ok, erro) => {
  if (!worker) {
    worker = new Worker(new URL('./calculo.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = esperando.get(data.id);
      esperando.delete(data.id);
      if (data.erro) p.erro(new Error(data.erro)); else p.ok(data.resposta);
    };
    worker.onerror = () => {
      worker = null;
      for (const p of esperando.values()) p.erro(new Error('O cálculo falhou neste celular. Feche o app e abra de novo.'));
      esperando.clear();
    };
  }
  esperando.set(++ultimoPedido, { ok, erro });
  worker.postMessage({ id: ultimoPedido, pedido });
});
/** "escolher" devolve o início e o fim, ou { manter: true } para ficar na ordem da Shopee. */
async function criarRota(escolher) {
  const travar = sim => ['otimizar', 'cancelar-destino', 'inicio', 'fim', 'ordem-otimizar', 'ordem-shopee', 'cancelar-ordem'].forEach(i => $(i).disabled = sim);
  travar(true);
  try {
    const { inicio = null, fim = null, manter = false } = await escolher();
    avisar(manter ? 'Montando a rota...' : 'Calculando a melhor ordem...', true);
    const grupos = gruposAtuais(), indices = gruposParaCalcular();
    // Os grupos já nascem na ordem da planilha; os que a Shopee mandou sem número de parada vão para o fim.
    if (manter) indices.sort((a, b) => !paradasDe(grupos[a]).length - !paradasDe(grupos[b]).length || a - b);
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
  tocando = null;
  mostrar('rota');
  abrirFolha(false);
  mostrarNota('nota-rota', rota.pacotes);
  desenharRota();
  enquadrar(true);
  navegar();
}
/** Depois de entregar, segue a pessoa; quando ela escolhe uma parada, mostra a parada. */
function enquadrar(seguir) {
  const i = paradaAtual(rota), p = i === null ? null : pontoDe(rota.grupos[i]), alvo = p && temPonto(p) ? p : null;
  seguindo = aproximar = seguir;
  tocouMapa = Date.now();
  const perto = aqui && alvo && metrosEntre(aqui, alvo) < 1500;
  const pontos = i === null ? rota.grupos.map(pontoDe).filter(temPonto) : perto ? [aqui, alvo] : seguir && aqui ? [aqui] : alvo ? [alvo] : [];
  if (pontos.length) mapa.fitBounds(pontos.map(x => [x.lat, x.lon]), { padding: [60, 60], maxZoom: 17, animate: false });
  $('centralizar').hidden = seguindo || !aqui;
}

// ---------- navegação ----------
const linhas = [['#fff', 11], ['#1a73e8', 7]].map(([color, weight]) => L.polyline([], { color, weight, interactive: false }).addTo(mapa)), camadaGps = L.layerGroup().addTo(mapa);
let aqui = null, vigia = null, seguindo = true, aproximar = true, tocouMapa = 0;
let caminho = null;  // { i, destino, de, linha, passos, metros, segundos }; sem "linha" quando não há rua por perto
let pedindo = false, desvios = 0;
let bolinha, precisao;
function ligarGps() {
  const quer = !$('tela-rota').hidden && !document.hidden;
  if (!quer) { if (vigia !== null) navigator.geolocation.clearWatch(vigia); vigia = null; return; }
  if (vigia !== null) return;
  if (!navigator.geolocation) return guiar(null, 'Este aparelho não tem GPS.');
  if (!aqui) guiar(null, 'Buscando sua localização...');
  vigia = navigator.geolocation.watchPosition(({ coords }) => aoMover(coords), e => {
    if (e.code === 1) guiar(null, 'Ative a localização para ver você no mapa.');
    else if (!aqui) guiar(null, 'Buscando sua localização...');
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
}
function aoMover({ latitude: lat, longitude: lon, accuracy: erro, heading, speed }) {
  const primeira = !aqui, andando = speed > 2;
  aqui = { lat, lon, erro };
  if (!bolinha) {
    precisao = L.circle([lat, lon], { radius: erro, stroke: false, fillColor: '#1a73e8', fillOpacity: .15, interactive: false }).addTo(camadaGps);
    bolinha = L.marker([lat, lon], { icon: L.divIcon({ className: 'bolinha', html: el('div'), iconSize: [26, 26] }), interactive: false, zIndexOffset: 2000 }).addTo(camadaGps);
  }
  bolinha.setLatLng([lat, lon]);
  precisao.setLatLng([lat, lon]).setRadius(erro);
  const seta = bolinha.getElement()?.firstElementChild;
  if (seta && andando && Number.isFinite(heading)) { seta.className = 'rumo'; seta.style.transform = `rotate(${heading}deg)`; }
  if (movendo) return;
  if (primeira) enquadrar(true);
  // Quem mexeu no mapa e voltou a andar quer se ver de novo.
  else if (!seguindo && andando && Date.now() - tocouMapa > 10000) centralizar();
  else if (seguindo) {
    // Aproxima uma vez quando começa a andar; depois vale o zoom que a pessoa escolher.
    if (andando && aproximar && mapa.getZoom() < 17) mapa.setView([lat, lon], 17, { animate: false });
    else mapa.panTo([lat, lon]);
    if (andando) aproximar = false;
  }
  navegar();
}
function centralizar() {
  seguindo = true;
  $('centralizar').hidden = true;
  if (aqui) mapa.setView([aqui.lat, aqui.lon], 17, { animate: false });
}
mapa.on('dragstart', () => { seguindo = false; tocouMapa = Date.now(); $('centralizar').hidden = !aqui; });
const SETAS = { esquerda: 'M20 27V13H6m6-7-7 7 7 7', direita: 'M8 27V13h14m-6-7 7 7-7 7', retorno: 'M22 27V12a6 6 0 0 0-12 0v12m-6-6 6 7 6-7', reto: 'M14 27V5M7 12l7-7 7 7', chegou: 'M5 15l6 7L23 7' };
function guiar(seta, texto, resto = '') {
  $('seta').toggleAttribute('hidden', !seta); // SVG não tem a propriedade hidden
  if (seta) $('seta').firstElementChild.setAttribute('d', SETAS[seta]);
  $('manobra').textContent = texto;
  $('resto').textContent = resto;
  $('guia').hidden = !texto;
}
const tracar = pontos => linhas.forEach(l => l.setLatLngs(pontos));
/** Atualiza linha e instruções. Roda a cada leitura do GPS: não redesenha os pinos nem a lista. */
function navegar() {
  if (!aqui || movendo || !rota || $('tela-rota').hidden) return;
  const i = paradaAtual(rota), destino = i === null ? null : pontoDe(rota.grupos[i]);
  if (i === null || rota.entregues.includes(i)) { tracar([]); return guiar(null, ''); }
  if (!temPonto(destino)) { tracar([]); return guiar(null, 'A Shopee não mandou o ponto deste endereço. Toque em Corrigir pino.'); }
  const reta = metrosEntre(aqui, destino);
  const mesmo = caminho?.i === i && caminho.destino.lat === destino.lat && caminho.destino.lon === destino.lon;
  if (!mesmo || (!caminho.linha && metrosEntre(aqui, caminho.de) > 200)) { pedirCaminho(i, destino); if (!mesmo) { tracar([]); return guiar('reto', 'Calculando o caminho...', distancia(reta)); } }
  if (!caminho.linha) { tracar([]); return guiar(null, 'Sem caminho pelas ruas daqui', distancia(reta) + ' em linha reta'); }
  const a = acompanhar(caminho, aqui, caminho.andou);
  caminho.andou = a.andou;
  // Longe demais da linha: ela não serve mais, não espera confirmar o desvio.
  if (a.afastado > 200 && metrosEntre(aqui, caminho.de) > 200) { desvios = 0; tracar([]); guiar('reto', 'Calculando o caminho...', distancia(reta)); return pedirCaminho(i, destino); }
  desvios = a.afastado > Math.max(40, aqui.erro) ? desvios + 1 : 0;
  if (desvios >= 3) { desvios = 0; pedirCaminho(i, destino); }
  tracar(a.falta);
  if (chegou(a, reta, aqui.erro)) return guiar('chegou', 'Você chegou', nomeDe(rota.grupos[i]));
  const resto = `${distancia(a.resta)}, ${Math.max(1, Math.round(caminho.segundos * a.resta / Math.max(1, caminho.metros) / 60))} min`;
  if (!a.passo) return guiar('reto', 'Siga em frente', resto);
  const { tipo, rua, em } = a.passo;
  guiar(tipo, `${em < 25 ? 'Agora' : 'Em ' + distancia(em)}, ${tipo === 'retorno' ? 'faça o retorno' : 'vire à ' + tipo}${rua ? ' na ' + rua : ''}`, resto);
}
async function pedirCaminho(i, destino) {
  if (pedindo) return;
  pedindo = true;
  const de = aqui;
  let r = null;
  try { r = await calcular({ de, ate: destino }); } catch { /* sem o caminho, continua mostrando a distância */ }
  pedindo = false;
  caminho = { i, destino, de, andou: 0, ...r };
  navegar(); // se a parada mudou enquanto calculava, este caminho não serve e outro é pedido
}
$('centralizar').onclick = centralizar;

// ---------- painel que sobe e desce ----------
const deitado = matchMedia('(min-aspect-ratio: 4/3)');
let folhaAberta = false;
const alturaMaxima = () => Math.max(120, $('painel').clientHeight - $('puxar').offsetHeight - $('acoes').offsetHeight - 90);
function abrirFolha(sim) {
  folhaAberta = sim;
  $('detalhes').style.height = sim ? alturaMaxima() + 'px' : '0px';
  $('detalhes').inert = !sim && !deitado.matches;
  $('puxar').setAttribute('aria-expanded', sim);
  if (!sim) $('detalhes').scrollTop = 0;
}
deitado.onchange = () => abrirFolha(false);
{
  let inicio = null;
  $('puxar').onpointerdown = e => { inicio = { y: e.clientY, h: $('detalhes').offsetHeight, mexeu: false }; $('puxar').setPointerCapture(e.pointerId); };
  $('puxar').onpointermove = e => {
    if (!inicio || deitado.matches) return;
    const sobe = inicio.y - e.clientY;
    if (Math.abs(sobe) > 6) inicio.mexeu = true;
    if (!inicio.mexeu) return;
    $('folha').classList.add('arrastando');
    $('detalhes').style.height = Math.min(alturaMaxima(), Math.max(0, inicio.h + sobe)) + 'px';
  };
  const soltar = e => {
    if (!inicio) return;
    const { y, mexeu } = inicio, sobe = y - e.clientY;
    inicio = null;
    $('folha').classList.remove('arrastando');
    if (mexeu) { abrirFolha(Math.abs(sobe) > 40 ? sobe > 0 : folhaAberta); arrastou = Date.now(); }
  };
  let arrastou = 0;
  $('puxar').onpointerup = $('puxar').onpointercancel = soltar;
  $('puxar').onclick = () => { if (Date.now() - arrastou > 300) abrirFolha(!folhaAberta); };
  // Com o conteúdo no topo, puxar para baixo também fecha.
  let toque = null;
  $('detalhes').addEventListener('touchstart', e => { toque = $('detalhes').scrollTop <= 0 && e.target.tagName !== 'SELECT' ? e.touches[0].clientY : null; }, { passive: true });
  $('detalhes').addEventListener('touchend', e => { if (toque !== null && folhaAberta && e.changedTouches[0].clientY - toque > 70 && $('detalhes').scrollTop <= 0) abrirFolha(false); toque = null; }, { passive: true });
}
// O mapa termina onde o painel fechado começa, para a bolinha ficar sempre no meio da parte visível.
const medirFolha = new ResizeObserver(() => requestAnimationFrame(() => $('painel').style.setProperty('--folha', $('puxar').offsetHeight + $('acoes').offsetHeight + 'px')));
medirFolha.observe($('puxar'));
medirFolha.observe($('acoes'));

// A tela não apaga enquanto a rota está aberta. O navegador solta a trava ao trocar de app, por isso pede de novo na volta.
let trava = null, avisouTela = false;
async function manterAcesa() {
  if ($('tela-rota').hidden) { trava?.release(); trava = null; return; }
  if (document.hidden || !navigator.wakeLock || (trava && !trava.released)) return;
  try { trava = await navigator.wakeLock.request('screen'); } catch {
    if (!avisouTela && !document.hidden) avisar('Este celular não deixou manter a tela acesa. Desligue a economia de bateria.');
    avisouTela = true;
  }
}
document.addEventListener('visibilitychange', () => { manterAcesa(); ligarGps(); });
function listaPacotes(g) {
  const variosNumeros = new Set(g.map(p => numero(p.endereco))).size > 1;
  return el('ul', { className: 'pacotes' }, ...g.map(p => el('li', {},
    [variosNumeros ? 'nº ' + (numero(p.endereco) ?? 'sem número') : '', complemento(p.endereco)].filter(Boolean).join(', ') || null,
    el('div', { className: 'codigo', textContent: `${p.seq === null ? 'Sem sequência' : 'Pacote ' + p.seq}, ${p.codigo}` }))));
}
const situacao = i => el('div', { className: 'situacao' }, el('span', { textContent: plural(rota.grupos[i].length, 'pacote', 'pacotes') }),
  el('span', { textContent: rota.entregues.includes(i) ? 'Entregue' : rota.fora.includes(i) ? 'Fora do mapa' : estado.pino(rota.grupos[i][0].endereco) ? 'Pino corrigido' : '' }));
/** Detalhes de uma linha da lista. */
const cartao = i => el('div', { className: 'cartao' },
  el('strong', { textContent: paradaDe(rota.grupos[i]) }), situacao(i), listaPacotes(rota.grupos[i]),
  botao('Ir para esta parada', () => irPara(i), 'principal'));
/** Parte sempre visível: parada pequena e endereço completo. */
function cabecalho(i) {
  const g = rota.grupos[i], extra = g.length === 1 ? complemento(g[0].endereco) : '';
  return [el('span', { className: 'parada', textContent: `${paradaDe(g)}${rota.entregues.includes(i) ? ', entregue' : g.length > 1 ? `, ${g.length} pacotes` : ''}` }),
    el('strong', { className: 'rua', textContent: nomeDe(g) }),
    el('span', { className: 'bairro', textContent: [extra, g[0].bairro].filter(Boolean).join(', ') })];
}
function pacotesDa(i) {
  const entregue = rota.entregues.includes(i), depois = entregue ? null : alternarEntrega(rota, i).atual;
  return [situacao(i), listaPacotes(rota.grupos[i]), depois === null ? null : el('p', { className: 'depois', textContent: `Depois: ${paradaDe(rota.grupos[depois])}, ${nomeDe(rota.grupos[depois])}` })].filter(Boolean);
}
// Correção do pino: nada é gravado até tocar em Salvar.
function corrigirPino(i) {
  const p = pontoDe(rota.grupos[i]), c = mapa.getCenter();
  movendo = { i, ponto: temPonto(p) ? p : { lat: c.lat, lon: c.lng }, mudou: false };
  avisar('');
  abrirFolha(false);
  tracar([]);
  guiar(null, 'Toque no lugar certo do mapa ou arraste o pino rosa.');
  desenharRota();
  if (temPonto(p)) mapa.setView([p.lat, p.lon], 18, { animate: false });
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
    guiar(null, '');
    irPara(i);
    avisar(texto);
  } catch (e) { avisar(e.message, true); }
}
function painelPino() {
  const salvar = botao('Salvar pino', () => terminarPino(e => estado.salvarPino(e, movendo.ponto), 'Pino salvo. Vale também nas próximas rotas. Para refazer a ordem, toque em Mudar a ordem.'), 'principal');
  salvar.disabled = !movendo.mudou;
  return [botao('Estou na porta', pinoNoGps), salvar,
    estado.pino(rota.grupos[movendo.i][0].endereco) ? botao('Voltar ao ponto da Shopee', () => terminarPino(estado.apagarPino, 'Correção apagada.')) : null,
    botao('Cancelar', () => terminarPino(null, ''), 'discreto')].filter(Boolean);
}
function irPara(i) {
  rota = { ...rota, atual: i };
  try { estado.salvarRota(rota); } catch { /* só a posição; as entregas já estão guardadas */ }
  abrirFolha(false);
  desenharRota();
  enquadrar(false);
  navegar();
}
let ultimoToque = 0;
/** Devolve true se gravou. */
function marcar(i) {
  // O botão da próxima parada aparece no mesmo lugar: um toque duplo entregaria duas.
  if (Date.now() - ultimoToque < 800) return false;
  const antes = rota, nome = `${paradaDe(rota.grupos[i])}, ${nomeDe(rota.grupos[i])}`;
  try {
    const depois = alternarEntrega(rota, i);
    estado.salvarRota(depois);
    rota = depois;
    ultimoToque = Date.now();
  } catch (e) { avisar(e.message, true); return false; }
  abrirFolha(false);
  desenharRota();
  enquadrar(true);
  navegar();
  if (antes.entregues.includes(i)) avisar('');
  else avisar(`Entregue: ${nome}`, false, botao('Desfazer', () => { ultimoToque = 0; marcar(i); }));
  return true;
}
function desenharRota() {
  const total = rota.ordem.length, feitas = rota.entregues.length, pacotes = l => l.reduce((s, i) => s + rota.grupos[i].length, 0);
  const atual = paradaAtual(rota), atras = atrasadas(rota), i = movendo ? movendo.i : atual;
  $('progresso').textContent = `${pacotes(rota.entregues)} de ${plural(pacotes(rota.ordem), 'pacote entregue', 'pacotes entregues')}`;
  $('barra').firstElementChild.style.width = 100 * feitas / total + '%';
  $('totais').textContent = `${rota.manter ? 'Ordem da Shopee' : 'Ordem otimizada'}: ${plural(total, 'endereço', 'endereços')}, ${(rota.metros / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km, uns ${Math.max(1, Math.round(rota.segundos / 60))} min`;
  $('endereco').replaceChildren(...(i === null ? [el('strong', { className: 'rua', textContent: 'Rota concluída' }), el('span', { className: 'bairro', textContent: 'Todos os pacotes foram entregues.' })] : cabecalho(i)));
  $('acoes').replaceChildren(...(movendo ? painelPino() : atual === null ? [] : [botao(rota.entregues.includes(atual) ? 'Desfazer entrega' : 'Entregue', () => marcar(atual), 'entregar ' + (rota.entregues.includes(atual) ? '' : 'principal'))]));
  $('pacotes').replaceChildren(...(atual === null ? [] : pacotesDa(atual)));
  $('anterior').disabled = vizinha(rota, -1) === null;
  $('seguinte').disabled = vizinha(rota, 1) === null;
  $('atras').hidden = !atras.length;
  if (atras.length) $('atras').textContent = `Voltar para a que ficou para trás: ${paradaDe(rota.grupos[atras[0]])}` + (atras.length > 1 ? ` (faltam ${atras.length})` : '');
  $('corrigir').hidden = atual === null;
  $('recalcular').disabled = feitas === total;

  camada.clearLayers();
  pinos.clearLayers();
  // Só o pino em correção fica no mapa, para os vizinhos não atrapalharem o toque.
  if (movendo) marca(movendo.ponto, curta(rota.grupos[movendo.i]), 'movel', { draggable: true }).on('dragend', ({ target }) => {
    const { lat, lng } = target.getLatLng();
    moverPino({ lat, lon: lng });
  });
  else {
    // A parada atual é desenhada por último, por cima das outras.
    for (const k of [...rota.ordem.filter(k => k !== atual), ...(atual === null ? [] : [atual])]) {
      const p = pontoDe(rota.grupos[k]), texto = curta(rota.grupos[k]);
      if (temPonto(p)) new Pino([p.lat, p.lon], { renderer: telaPinos, radius: texto.length > 2 ? 16 : 13, texto, endereco: rotulo(ruaDe(rota.grupos[k]), [...new Set(rota.grupos[k].map(p => numero(p.endereco)))]), classe: k === atual ? 'atual' : rota.entregues.includes(k) ? 'pronto' : '' })
        .on('click', () => irPara(k)).addTo(pinos);
    }
    if (rota.fim) marca(rota.fim, 'F', 'lugar', { interactive: false });
  }
  if (!$('lista').hidden) desenharLista();
}
/** Só é montada enquanto está aberta. */
function desenharLista() {
  $('lista').replaceChildren(...rota.ordem.map(i => {
    const g = rota.grupos[i];
    const det = el('details', {},
      el('summary', {},
        el('span', { className: 'ordem', textContent: curta(g) }),
        el('span', { className: 'nome', textContent: nomeDe(g) }),
        el('span', { className: 'dica', textContent: rota.fora.includes(i) ? 'Fora do mapa' : g.length > 1 ? g.length + ' pct' : '' })));
    det.ontoggle = () => { if (det.open && det.childElementCount === 1) det.append(cartao(i)); };
    return el('li', { className: rota.entregues.includes(i) ? 'entregue' : '' }, det);
  }));
}
function mostrarLista(sim) {
  $('lista').hidden = !sim;
  if (sim) desenharLista(); else $('lista').replaceChildren();
  $('ver-lista').textContent = sim ? 'Esconder a lista' : 'Ver todas as paradas';
  $('ver-lista').setAttribute('aria-expanded', sim);
}
$('ver-lista').onclick = () => mostrarLista($('lista').hidden);
$('anterior').onclick = () => irPara(vizinha(rota, -1));
$('seguinte').onclick = () => irPara(vizinha(rota, 1));
$('atras').onclick = () => irPara(atrasadas(rota)[0]);
$('corrigir').onclick = () => corrigirPino(paradaAtual(rota));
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
