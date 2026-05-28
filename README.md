# pinterest-board-download

Claude Code skill que **baixa todos os pins de qualquer board público do Pinterest** em alta resolução, escopado ao container correto (sem capturar a seção "Interesses Relacionados" que o Pinterest injeta na mesma página).

Funciona sem login (até ~73 pins por board) ou autenticado (board completo). Coleta incremental durante scroll porque o Pinterest virtualiza o DOM.

## Outputs

- Imagens originais em alta resolução (URL `/originals/`)
- `_manifest.json` com pinId, alt text, dimensões, URL
- `gallery.html` filtrável por aspect ratio (4:5, 9:16, 1:1, 16:9, etc.)

## Instalação

### macOS / Linux

```bash
mkdir -p ~/.claude/skills && cd ~/.claude/skills
git clone https://github.com/jonathahenrique/pinterest-board-download
cd pinterest-board-download
npm install
```

### Windows

```powershell
mkdir $env:USERPROFILE\.claude\skills -Force
cd $env:USERPROFILE\.claude\skills
git clone https://github.com/jonathahenrique/pinterest-board-download
cd pinterest-board-download
npm install
```

**Requer:** Node.js 16+, Google Chrome instalado no sistema (usa `playwright-core` com `channel: 'chrome'` — sem download de Chromium extra).

## Uso

### Sem login (público, ~73 pins)

```bash
node ~/.claude/skills/pinterest-board-download/scrape.js \
  https://br.pinterest.com/USUARIO/BOARD/ \
  ./refs/

node ~/.claude/skills/pinterest-board-download/build-gallery.js ./refs/
```

### Com login (board completo)

```bash
node ~/.claude/skills/pinterest-board-download/login.js
# Abre Chrome, você loga no Pinterest, script detecta cookie _auth=1 e salva sessão
# Próximas runs do scrape.js detectam .pinterest-state.json e usam
```

## Estrutura

```
pinterest-board-download/
├── SKILL.md             # Instruções pro Claude
├── README.md            # Esse arquivo
├── package.json         # Dep: playwright-core
├── scrape.js            # Scraping principal
├── build-gallery.js     # Gera gallery.html filtrável
└── login.js             # Setup de sessão autenticada (opcional)
```

## Por que essa skill existe (vs scrapers genéricos)

Pinterest tem 3 armadilhas:

1. **Pins fora do board contaminam a página** — sob a grade real, Pinterest renderiza "Interesses Relacionados" com `<a href="/pin/...">` idênticos. **Solução:** escopo ao `[data-test-id="board-feed"]`.

2. **DOM virtualizado** — pins saem do DOM ao sair do viewport. Coletar tudo no final não funciona. **Solução:** coleta incremental a cada scroll, dedup por `pinId`.

3. **Resolução padrão é thumbnail** (236x/474x). **Solução:** swap URL pra `/originals/` antes de baixar; fallback pro thumbnail se 404.

## Skills companion

- [`design-refs-analyzer`](https://github.com/jonathahenrique/design-refs-analyzer) — analisa os pins baixados, gera report HTML com hero/layout/mood/paleta
- [`social-design-brief`](https://github.com/jonathahenrique/social-design-brief) — empacota briefing pronto pra gerar arte no ChatGPT
- [`social-design-suite`](https://github.com/jonathahenrique/social-design-suite) — meta-repo que instala as 3 skills

## Licença

MIT.
