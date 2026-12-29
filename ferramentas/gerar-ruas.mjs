// Baixa as ruas de Foz do Iguaçu do OpenStreetMap e grava dados/ruas-foz.json e dados/nomes-ruas.json. Uso: node ferramentas/gerar-ruas.mjs
import { writeFileSync } from 'node:fs';
const CAIXA = '-25.70,-54.62,-25.38,-54.44';
const CLASSES = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|(motorway|trunk|primary|secondary|tertiary)_link';
const consulta = `[out:json][timeout:50];way["highway"~"^(${CLASSES})$"](${CAIXA});out body;>;out skel qt;`;
const r = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: consulta }),
  headers: { 'User-Agent': 'gerador-de-mapa-de-ruas' }, signal: AbortSignal.timeout(60000),
});
if (!r.ok) throw new Error('O serviço de mapas respondeu ' + r.status);
const { elements } = await r.json();
const indice = new Map(), pts = [];
for (const e of elements) if (e.type === 'node') {
  indice.set(e.id, pts.length / 2);
  pts.push(Math.round(e.lat * 1e6), Math.round(e.lon * 1e6));
}
const proibido = v => v === 'private' || v === 'no';
const nomes = [...new Set(elements.map(e => e.tags?.name).filter(Boolean))].sort();
const vias = elements.filter(e => e.type === 'way' && !proibido(e.tags.access)).map(({ tags, nodes }) => [
  tags.highway.replace('_link', ''),
  tags.oneway === '-1' ? -1 : tags.oneway === 'yes' || tags.junction === 'roundabout' || (tags.highway === 'motorway' && tags.oneway !== 'no') ? 1 : 0,
  nodes.map(n => indice.get(n)),
  nomes.indexOf(tags.name), // -1: rua sem nome
]);
if (vias.length < 5000) throw new Error(`Vieram só ${vias.length} vias; o arquivo atual foi mantido.`);
writeFileSync(new URL('../dados/ruas-foz.json', import.meta.url), JSON.stringify({ geradoEm: new Date().toISOString().slice(0, 10), pts, vias, nomes }));
writeFileSync(new URL('../dados/nomes-ruas.json', import.meta.url), JSON.stringify(nomes));
console.log(`${nomes.length} nomes, ${vias.length} vias, ${pts.length / 2} pontos`);
