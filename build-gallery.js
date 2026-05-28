// Build static HTML gallery from a folder of downloaded pins
// Usage: node build-gallery.js <input-dir>
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const REF_DIR = path.resolve(process.argv[2] || path.join(process.cwd(), 'pinterest-pins'));
if (!fs.existsSync(REF_DIR)) {
  console.error('Folder not found:', REF_DIR);
  console.error('Usage: node build-gallery.js <input-dir>');
  process.exit(1);
}
const OUT = path.join(REF_DIR, 'gallery.html');

const files = fs.readdirSync(REF_DIR).filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f));

const items = files.map((f) => {
  const full = path.join(REF_DIR, f);
  let w = 0, h = 0, ratio = 'unknown';
  try {
    const info = execSync(`/usr/bin/file "${full}"`).toString();
    const m = info.match(/,\s*(\d+)\s*x\s*(\d+)/);
    if (m) {
      w = parseInt(m[1], 10);
      h = parseInt(m[2], 10);
      const r = w / h;
      if (Math.abs(r - 4/5) < 0.05) ratio = '4:5';
      else if (Math.abs(r - 1) < 0.05) ratio = '1:1';
      else if (Math.abs(r - 9/16) < 0.05) ratio = '9:16';
      else if (Math.abs(r - 16/9) < 0.05) ratio = '16:9';
      else if (Math.abs(r - 3/4) < 0.05) ratio = '3:4';
      else if (Math.abs(r - 2/3) < 0.05) ratio = '2:3';
      else if (r < 0.7) ratio = 'tall';
      else if (r > 1.3) ratio = 'wide';
      else ratio = 'near-square';
    }
  } catch (e) {}
  return { file: f, w, h, ratio };
});

// Group by ratio
const ratios = {};
items.forEach((i) => { ratios[i.ratio] = (ratios[i.ratio] || 0) + 1; });

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Pinterest Refs — jhowdsg/design-social-media</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; background: #0a0a0a; color: #e5e5e5; padding: 24px; }
  header { display:flex; align-items:center; gap:24px; margin-bottom: 24px; flex-wrap: wrap; }
  h1 { font-size: 20px; font-weight: 700; }
  .meta { color: #888; font-size: 13px; }
  .filters { display:flex; gap:8px; flex-wrap:wrap; }
  .chip { background: #1a1a1a; border: 1px solid #2a2a2a; color: #ccc; padding: 6px 12px; border-radius: 999px; font-size: 12px; cursor: pointer; user-select:none; }
  .chip.active { background: #2563EB; border-color: #2563EB; color: white; }
  .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
  .card { background: #111; border: 1px solid #1f1f1f; border-radius: 12px; overflow:hidden; transition: transform .15s; cursor: pointer; }
  .card:hover { transform: translateY(-2px); border-color: #2563EB; }
  .card img { width: 100%; display:block; }
  .card .info { padding: 8px 12px; font-size: 11px; color: #888; display:flex; justify-content:space-between; }
  .card .ratio-tag { color: #2563EB; font-weight:600; }
  .hidden { display: none; }
  /* Modal */
  .modal { position:fixed; inset:0; background: rgba(0,0,0,.92); display:none; align-items:center; justify-content:center; z-index:1000; padding: 24px; }
  .modal.open { display:flex; }
  .modal img { max-width:90vw; max-height:90vh; }
  .modal .close { position:absolute; top:24px; right:24px; background:none; border:none; color:white; font-size:32px; cursor:pointer; }
</style>
</head>
<body>
<header>
  <h1>Pinterest Refs — design-social-media</h1>
  <span class="meta">${items.length} imagens · ${(ratios['4:5']||0)} em 4:5</span>
  <div class="filters">
    <span class="chip active" data-filter="all">Todos (${items.length})</span>
    ${Object.entries(ratios).sort(([,a],[,b])=>b-a).map(([r,c]) => `<span class="chip" data-filter="${r}">${r} (${c})</span>`).join('')}
  </div>
</header>
<div class="grid">
${items.map((i) => `  <div class="card" data-ratio="${i.ratio}" data-file="${i.file}">
    <img src="${i.file}" loading="lazy" alt="">
    <div class="info"><span>${i.w}×${i.h}</span><span class="ratio-tag">${i.ratio}</span></div>
  </div>`).join('\n')}
</div>
<div class="modal" id="modal" onclick="this.classList.remove('open')">
  <button class="close" onclick="document.getElementById('modal').classList.remove('open')">×</button>
  <img id="modal-img" alt="">
</div>
<script>
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const f = chip.dataset.filter;
      document.querySelectorAll('.card').forEach(card => {
        card.classList.toggle('hidden', f !== 'all' && card.dataset.ratio !== f);
      });
    });
  });
  document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('click', () => {
      document.getElementById('modal-img').src = 'pinterest-jhowdsg/' + card.dataset.file;
      document.getElementById('modal').classList.add('open');
    });
  });
</script>
</body>
</html>`;

fs.writeFileSync(OUT, html);
console.log('Gallery written:', OUT);
console.log('Open: open', OUT);
console.log('Ratio breakdown:', JSON.stringify(ratios, null, 2));
