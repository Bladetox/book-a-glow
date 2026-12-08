// Screenshot the real Analytics components for the ad (see harness.tsx).
//   node capture.mjs <checkout of main> <output dir>
// Copies the harness into the checkout (removed again afterwards), starts Vite on it, captures at 3× for crisp print on the 3D phone.
import { spawn } from 'node:child_process';
import { copyFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');   // the machine's global Playwright

const HERE = dirname(fileURLToPath(import.meta.url));
const [MAIN, OUT] = process.argv.slice(2);
if (!MAIN || !OUT) { console.error('usage: node capture.mjs <main checkout> <out dir>'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const tsx = join(MAIN, 'src/__ad_harness.tsx'), html = join(MAIN, 'ad-harness.html');
copyFileSync(join(HERE, 'harness.tsx'), tsx); copyFileSync(join(HERE, 'harness.html'), html);
const PORT = 5199;
const vite = spawn('bunx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: MAIN, env: { ...process.env, VITE_SUPABASE_URL: 'https://placeholder.supabase.co', VITE_SUPABASE_ANON_KEY: 'placeholder', BROWSER: 'none' }, stdio: ['ignore', 'pipe', 'pipe'] });
const cleanup = () => { try { vite.kill('SIGTERM'); } catch {} rmSync(tsx, { force: true }); rmSync(html, { force: true }); };
process.on('exit', cleanup);
try {
  await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('vite did not start')), 60000); vite.stdout.on('data', d => { if (String(d).includes('Local')) { clearTimeout(t); ok(); } }); vite.stderr.on('data', d => process.stderr.write(d)); });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/ad-harness.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('#ad-nexty'); await page.waitForTimeout(3000);   // recharts draws in
  if (errors.length) console.error('page errors:', errors);
  for (const id of ['ad-header', 'ad-content', 'ad-nav']) await page.locator('#' + id).screenshot({ path: join(OUT, id.replace('ad-', 'analytics-') + '.png') });
  // where the three stops sit inside the content, in CSS px
  const boxes = await page.evaluate(() => {
    const c = document.getElementById('ad-content').getBoundingClientRect();
    const rel = el => { const r = el.getBoundingClientRect(); return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height }; };
    const q = s => [...document.querySelectorAll('#ad-content *')].find(e => e.textContent === s && e.children.length === 0);
    const card = el => { let n = el; while (n && !(n.className && String(n.className).includes('rounded-2xl'))) n = n.parentElement; return n; };
    return {
      width: c.width, height: c.height,
      header: document.getElementById('ad-header').getBoundingClientRect().height,
      nav: document.getElementById('ad-nav').getBoundingClientRect().height,
      kpis: rel(document.getElementById('ad-kpis')),
      nexty: rel(document.getElementById('ad-nexty')),
      busy: rel(card(q('When are you busiest?'))),
      fillChart: rel(card(q('How full is your diary?'))),
      quietCell: rel([...document.querySelectorAll('#ad-content td')].find(td => td.title.startsWith('Tue 14–16'))),
    };
  });
  writeFileSync(join(OUT, 'analytics-layout.json'), JSON.stringify(boxes, null, 1));
  console.log(JSON.stringify(boxes));
  await browser.close();
} finally { cleanup(); }
process.exit(0);
