// Guarda só os arquivos do app. Mude VERSAO a cada publicação para o celular baixar a nova.
const VERSAO = 'app-rotas-11';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'manifest.webmanifest', 'icone.png', 'dados/ruas-foz.json', 'dados/nomes-ruas.json',
  'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/xlsx.full.min.js', 'vendor/overpass.woff2',
  ...['app', 'agrupar', 'enderecos', 'planilha', 'estado', 'percurso', 'rotulos', 'navegar', 'nota', 'ruas', 'ordenar', 'calculo', 'calculo.worker'].map(n => `js/${n}.js`)];

oninstall = e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => skipWaiting()));
onactivate = e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('app-rotas-') && n !== VERSAO).map(n => caches.delete(n)))).then(() => clients.claim()));
onfetch = e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSAO).then(c => c.match(e.request)).then(r => r ?? fetch(e.request)));
};
