// Scrape Pinterest board — SCOPED to [data-test-id="board-feed"] container
// (this is the actual board grid, not the "Interesses relacionados" suggestions)
// Without login Pinterest serves ~40-100 pins. With login, all of them.
//
// Usage: node scrape.js <board-url> [output-dir]
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync } = require('child_process');

// --- Auto-install playwright-core in skill dir if missing ---
const SKILL_DIR = __dirname;
const PW_PATH = path.join(SKILL_DIR, 'node_modules', 'playwright-core');
if (!fs.existsSync(PW_PATH)) {
  console.log('[pinterest-board-download] Installing playwright-core (first run)...');
  try {
    execSync('npm install playwright-core --no-audit --no-fund --silent', { cwd: SKILL_DIR, stdio: 'inherit' });
  } catch (e) {
    console.error('Failed to install playwright-core. Run manually: cd', SKILL_DIR, '&& npm install');
    process.exit(1);
  }
}
const { chromium } = require(path.join(SKILL_DIR, 'node_modules', 'playwright-core'));

const BOARD_URL = process.argv[2];
const OUT_DIR = process.argv[3] || path.join(process.cwd(), 'pinterest-pins');
const STATE_PATH = path.join(SKILL_DIR, '.pinterest-state.json');

if (!BOARD_URL || !BOARD_URL.includes('pinterest.com')) {
  console.error('Usage: node scrape.js <pinterest-board-url> [output-dir]');
  console.error('Example: node scrape.js https://br.pinterest.com/user/board/ ./refs');
  process.exit(1);
}
const USE_AUTH = fs.existsSync(STATE_PATH);

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

const MIN_BYTES = 20_000;
const BOARD_SELECTOR = '[data-test-id="board-feed"]';

function download(url, dest) {
  return new Promise((resolve) => {
    if (fs.existsSync(dest)) return resolve({ status: 'skip', size: fs.statSync(dest).size });
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        file.close();
        try { fs.unlinkSync(dest); } catch {}
        return resolve({ status: 'fail-' + res.statusCode, size: 0 });
      }
      let size = 0;
      res.on('data', (chunk) => { size += chunk.length; });
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve({ status: 'ok', size })));
    }).on('error', () => resolve({ status: 'error', size: 0 }));
  });
}
const toOriginal = (u) => u.replace(/\/(\d+x|originals)\//, '/originals/');

(async () => {
  console.log('Opening:', BOARD_URL, USE_AUTH ? '(authed)' : '(public)');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    ...(USE_AUTH ? { storageState: STATE_PATH } : {}),
  });
  const page = await ctx.newPage();
  await page.goto(BOARD_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);

  // Wait for board-feed to render
  await page.waitForSelector(BOARD_SELECTOR, { timeout: 30000 }).catch(() => {
    console.error('board-feed selector not found');
  });

  // INCREMENTAL collection (Pinterest virtualizes DOM — must collect during scroll)
  console.log('Scrolling + collecting pins incrementally...');
  const pinsMap = new Map();
  let stable = 0;
  let lastTotal = 0;
  for (let i = 0; i < 300; i++) {
    // Collect current visible pins
    const batch = await page.evaluate((sel) => {
      const root = document.querySelector(sel);
      if (!root) return [];
      const out = [];
      root.querySelectorAll('a[href*="/pin/"]').forEach((a) => {
        const m = a.href.match(/\/pin\/(\d+)/);
        if (!m) return;
        const pinId = m[1];
        const img = a.querySelector('img');
        if (!img) return;
        const candidates = [];
        if (img.src && img.src.includes('i.pinimg.com')) candidates.push(img.src);
        if (img.srcset) {
          img.srcset.split(',').forEach((s) => {
            const u = s.trim().split(' ')[0];
            if (u && u.includes('i.pinimg.com')) candidates.push(u);
          });
        }
        const sizeOf = (u) => u.includes('/originals/') ? 99999 : (u.match(/\/(\d+)x\//) ? parseInt(RegExp.$1, 10) : 0);
        candidates.sort((a, b) => sizeOf(b) - sizeOf(a));
        if (candidates[0]) out.push({ pinId, url: candidates[0], alt: img.alt || '' });
      });
      return out;
    }, BOARD_SELECTOR);

    batch.forEach((p) => { if (!pinsMap.has(p.pinId)) pinsMap.set(p.pinId, p); });
    process.stdout.write(`  scroll ${i + 1}: visible=${batch.length} total-collected=${pinsMap.size}\r`);

    if (pinsMap.size === lastTotal) {
      stable++;
      if (stable >= 10) break;
    } else { stable = 0; lastTotal = pinsMap.size; }

    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 1.2));
    await page.waitForTimeout(1200);
  }
  console.log('\nTotal unique pins collected:', pinsMap.size);

  const pins = [...pinsMap.values()];
  await browser.close();

  if (!pins.length) {
    console.error('No pins found.');
    process.exit(3);
  }

  console.log('Downloading originals...');
  let ok = 0, fail = 0, skip = 0, tooSmall = 0;
  const manifest = [];
  for (let i = 0; i < pins.length; i++) {
    const p = pins[i];
    const orig = toOriginal(p.url);
    const filename = `${p.pinId}_${path.basename(orig.split('?')[0])}`;
    const dest = path.join(OUT_DIR, filename);
    let r = await download(orig, dest);
    if (r.status !== 'ok' && r.status !== 'skip') r = await download(p.url, dest);
    if (r.status === 'ok' && r.size < MIN_BYTES) {
      fs.unlinkSync(dest);
      tooSmall++;
      manifest.push({ pinId: p.pinId, status: 'too-small', size: r.size, alt: p.alt });
    } else {
      if (r.status === 'ok') ok++;
      else if (r.status === 'skip') skip++;
      else fail++;
      manifest.push({ pinId: p.pinId, file: filename, status: r.status, size: r.size, alt: p.alt, url: orig });
    }
    process.stdout.write(`  ${i + 1}/${pins.length}  ok:${ok} skip:${skip} fail:${fail} small:${tooSmall}\r`);
  }
  console.log('\nDone. ok:', ok, 'skip:', skip, 'fail:', fail, 'too-small:', tooSmall);
  fs.writeFileSync(path.join(OUT_DIR, '_manifest.json'), JSON.stringify(manifest, null, 2));
})();
