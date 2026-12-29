# Minhas rotas

App pessoal: lê a planilha da Shopee, agrupa as paradas, dá uma nota de 1 a 10 para a rota, pergunta se você quer otimizar a ordem ou manter a da Shopee e navega até cada parada no próprio mapa, em Foz do Iguaçu. Tudo roda no aparelho.

- **Testar:** `npm test` (Node 26). Para comparar com planilhas reais, coloque os pares em `privado/`, que fica fora do Git.
- **Abrir no computador:** `python -m http.server 8123 --bind 127.0.0.1` nesta pasta e acesse `http://localhost:8123`.
- **Atualizar as ruas e os nomes delas:** `node ferramentas/gerar-ruas.mjs`.
- **Publicar:** aumente `VERSAO` em `sw.js`. Nunca publique `privado/`.
- **APK:** abre o site publicado em tela cheia. Gere com `gh workflow run apk.yml` e baixe com `gh run download`. A chave de assinatura fica fora do repositório; sem ela, uma versão nova não instala por cima da antiga.

Dados de ruas: © colaboradores do OpenStreetMap, licença ODbL. Bibliotecas: SheetJS 0.20.3 (Apache 2.0) e Leaflet 1.9.4 (BSD 2). Fonte: Overpass (SIL OFL 1.1).
