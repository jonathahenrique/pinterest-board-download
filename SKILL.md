---
name: pinterest-board-download
description: Baixa TODOS os pins de qualquer board do Pinterest em alta resolução (originals/), respeitando o escopo correto do board (sem capturar a seção "Interesses relacionados"). Funciona sem login (até ~73 pins) ou autenticado (board completo). Coleta incremental durante scroll porque o Pinterest virtualiza o DOM. Outputs imagens originais + manifest.json + galeria HTML filtrável por aspect ratio. USE THIS SKILL quando o usuário compartilhar URL de board do Pinterest (`pinterest.com/<user>/<board>/` ou `br.pinterest.com/...`) com intenção de baixar/scrape/extrair/mirror as imagens, ou disser "baixa as imagens desse board", "scrape esse board do pinterest", "preciso das refs desse painel", "puxa as imagens do meu Pinterest", "rip this pinterest board", "download pinterest board <URL>", "extrai pins de <URL>", ou qualquer URL pinterest.com pareada com verbos extract/download/baixar/scrape/rip/grab. NOT for: pin individual (usar download direto), Pinterest do feed pessoal (usar export oficial do Pinterest), busca de imagens por palavra-chave (usar Google Images), ou extração de assets de site comum (usar asset-extraction).
license: MIT
version: 1.0.0
---

# pinterest-board-download — Pinterest board URL → todas imagens em alta res + galeria

Baixa pins reais de qualquer board público do Pinterest, **escopado ao container correto** (`[data-test-id="board-feed"]`) pra evitar contaminação com a seção "Interesses relacionados" / "Mais para explorar" que o Pinterest injeta na mesma página.

## Quando invocar

- Usuário compartilha URL de board do Pinterest e quer as imagens locais
- Usuário tá montando banco de refs / moodboard / inspiração visual e precisa dos pins offline
- Usuário pediu pra "scrape", "baixar", "extrair", "rip", "puxar", "grab" um board do Pinterest

## Quando NÃO invocar

- URL de **pin individual** (`/pin/<id>`) — usar download direto da imagem
- Feed pessoal do Pinterest (home feed) — usar export oficial do Pinterest
- Busca de imagens por keyword — usar Google Images
- Extrair imagens de site qualquer — usar `asset-extraction`

## Características técnicas (POR QUE essa skill existe)

Pinterest tem 3 armadilhas que quebram scrapers ingênuos:

1. **Pins fora do board contaminam a página** — sob a grade do board, Pinterest renderiza "Interesses relacionados" com `<a href="/pin/...">`, indistinguíveis dos pins reais via seletor genérico. **Solução:** escopo ao `[data-test-id="board-feed"]`.

2. **DOM virtualizado** — pins saem do DOM quando saem do viewport durante o scroll. Coletar tudo "no final" não funciona. **Solução:** coleta incremental a cada scroll, dedup por `pinId`.

3. **Resolução por padrão é thumbnail** (236x/474x). **Solução:** swap URL pra `/originals/` antes de baixar; fallback pro thumbnail se 404.

Sem login Pinterest serve ~40-80 pins por board (varia). Pra board completo, usa `login.js` uma vez (auto-detecta cookie `_auth=1`) e salva `.pinterest-state.json`.

## Quick run

```bash
# 1) Scrape público (rápido, pega ~73 pins em média)
node ~/.claude/skills/pinterest-board-download/scrape.js \
  https://br.pinterest.com/USUARIO/BOARD/ \
  ./refs/

# 2) Construir galeria HTML filtrável por aspect ratio
node ~/.claude/skills/pinterest-board-download/build-gallery.js ./refs/

# 3) (opcional) Login pra acessar boards completos
node ~/.claude/skills/pinterest-board-download/login.js
# Abre Chrome, você loga, script detecta cookie e salva sessão.
# Próximas runs do scrape.js detectam .pinterest-state.json e usam.
```

## Outputs

```
<output-dir>/
  <pinId>_<hash>.jpg/png    # imagem em alta res (originals/)
  ...
  _manifest.json            # array com pinId, file, status, size, alt, url
  gallery.html              # se build-gallery.js rodado
```

Cada pin é nomeado `<pinId>_<hash>.<ext>` pra deduplicar e permitir rastrear de volta pro pin original.

## Galeria HTML

`build-gallery.js` lê a pasta e gera `gallery.html` com:
- Grid responsivo (mínimo 220px)
- Filtros por aspect ratio (4:5, 9:16, 1:1, 16:9, 3:4 etc.) — auto-detecta de cada imagem via `file`
- Click pra abrir em modal full size
- Dark mode

Tema visual coerente com workflow de design (preto + electric blue #2563EB).

## Aspect ratios reconhecidos

| Ratio | Tolerância | Uso típico |
|---|---|---|
| 4:5 | ±5% | Feed Instagram (estático/carrossel/ad) |
| 9:16 | ±5% | Story / Reels / TikTok |
| 1:1 | ±5% | Feed quadrado legado |
| 16:9 | ±5% | Thumbnail YouTube / banner |
| 3:4, 2:3 | ±5% | Outros formatos verticais |
| tall / wide / near-square | resto | fallback |

## Limitações conhecidas

- **Sem login:** Pinterest entrega 40-100 pins (varia por board e algoritmo). Pra board completo, precisa autenticar.
- **Boards privados:** só funciona logado e com permissão.
- **Imagens via watermark:** Pinterest não aplica watermark, mas alguns pins têm watermark do criador original (não removível por scrape).
- **Vídeos do Pinterest:** não baixa vídeos, só thumbnails. Pra vídeo precisa extração via API/yt-dlp.

## Instalação (auto)

A primeira execução roda `install.sh` automaticamente se `node_modules/playwright-core` não existir na skill. Usa Chrome do sistema (`channel: 'chrome'`), sem baixar Chromium adicional.

## Dependências

- `playwright-core` (sem Chromium — usa Chrome instalado)
- macOS com Chrome em `/Applications/Google Chrome.app`

## Output do scrape (manifest.json)

```json
[
  {
    "pinId": "367747125844168356",
    "file": "367747125844168356_0291dd...jpg",
    "status": "ok",
    "size": 369235,
    "alt": "Esses foram os designs que aqueceram meu coraçãozinho de designer esse mês.",
    "url": "https://i.pinimg.com/originals/02/91/dd/0291dd...jpg"
  }
]
```

## Workflow recomendado pós-download

1. Scrape o board → pasta local
2. `build-gallery.js` pra visualizar tudo filtrado por ratio
3. Selecionar 5-10 favoritas como refs ativas
4. Usar refs como input pra `higgsfield-generate` (image-to-image / reference-based) ou `higgsfield-product-photoshoot`
