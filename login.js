// Pinterest auto-detect login: opens Chrome, you log in, script saves session.
// Auto-saves to .pinterest-state.json in skill folder.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const SKILL_DIR = __dirname;
const PW_PATH = path.join(SKILL_DIR, 'node_modules', 'playwright-core');
if (!fs.existsSync(PW_PATH)) {
  console.log('[pinterest-board-download] Installing playwright-core...');
  execSync('npm install playwright-core --no-audit --no-fund --silent', { cwd: SKILL_DIR, stdio: 'inherit' });
}
const { chromium } = require(path.join(SKILL_DIR, 'node_modules', 'playwright-core'));

const STATE_PATH = path.join(SKILL_DIR, '.pinterest-state.json');
const MAX_WAIT_MS = 15 * 60 * 1000;

(async () => {
  console.log('Abrindo Pinterest. Faça login no browser que abrir.');
  console.log('Script detecta o login automaticamente e salva a sessão.\n');

  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('https://br.pinterest.com/login/', { waitUntil: 'domcontentloaded' });

  const t0 = Date.now();
  let saved = false;

  while (Date.now() - t0 < MAX_WAIT_MS) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const cookies = await ctx.cookies();
      const authed = cookies.some((c) => c.name === '_auth' && c.value === '1') &&
                     cookies.some((c) => c.name === '_pinterest_sess');
      if (authed) {
        console.log('Login detectado! Aguardando 3s pra estabilizar...');
        await new Promise((r) => setTimeout(r, 3000));
        await ctx.storageState({ path: STATE_PATH });
        console.log('Sessão salva em:', STATE_PATH);
        saved = true;
        break;
      }
      process.stdout.write(`  aguardando login... ${Math.round((Date.now() - t0) / 1000)}s\r`);
    } catch (e) {
      break;
    }
  }

  await browser.close().catch(() => {});
  process.exit(saved ? 0 : 1);
})();
