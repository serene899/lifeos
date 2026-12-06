import { chromium, devices } from 'playwright';
import { mkdirSync } from 'fs';
import { join } from 'path';

const out = '/workspace/lifeos-ui-20261207/comparisons/raw';
mkdirSync(out, { recursive: true });

const iphone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: devices['iPhone 13'].userAgent,
};

const apps = [
  { key: 'lifeos', title: '人生K线图', oldV: '0.4.10', newV: '0.4.11', old: 5401, neu: 5501 },
  { key: 'money-where', title: '钱在哪', oldV: '0.13.4', newV: '0.13.5', old: 5403, neu: 5503 },
  { key: 'shengxi', title: '生息', oldV: '0.9.3', newV: '0.9.4', old: 5404, neu: 5504 },
  { key: 'yueji', title: '阅迹', oldV: '0.5.6', newV: '0.5.7', old: 5405, neu: 5505 },
  { key: 'ai-trading-sim', title: 'AI交易', oldV: '2.1.4', newV: '2.1.5', old: 5406, neu: 5506 },
];

async function shot(page, url, path) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  });
  await page.waitForTimeout(900);
  // dismiss any alert if present
  page.on('dialog', async d => { try { await d.dismiss(); } catch {} });
  await page.screenshot({ path, fullPage: false });
}

async function trySheet(page, key) {
  // best-effort open a sheet/dialog for glass overlay comparison
  try {
    if (key === 'yueji') {
      const btn = page.getByRole('button', { name: /添加|新建|＋|\+/ }).first();
      if (await btn.count()) { await btn.click({ timeout: 2000 }); await page.waitForTimeout(500); return true; }
    }
    if (key === 'shengxi') {
      const btn = page.getByText(/饮食|添加|记录/).first();
      if (await btn.count()) { await btn.click({ timeout: 2000 }); await page.waitForTimeout(500); return true; }
    }
    if (key === 'money-where') {
      const btn = page.getByRole('button', { name: /添加|新建|＋|\+/ }).first();
      if (await btn.count()) { await btn.click({ timeout: 2000 }); await page.waitForTimeout(500); return true; }
    }
  } catch {}
  return false;
}

const browser = await chromium.launch({ headless: true });
const results = [];

for (const app of apps) {
  for (const kind of ['old', 'neu']) {
    const port = kind === 'old' ? app.old : app.neu;
    const ver = kind === 'old' ? app.oldV : app.newV;
    const context = await browser.newContext({ ...iphone });
    const page = await context.newPage();
    const file = join(out, `${app.key}-${kind}-home.png`);
    try {
      await shot(page, `http://127.0.0.1:${port}/`, file);
      results.push({ app: app.key, kind, ver, file, ok: true, type: 'home' });
      console.log('OK', file);
      // optional sheet on new only for one extra
      if (kind === 'neu') {
        const opened = await trySheet(page, app.key);
        if (opened) {
          const sf = join(out, `${app.key}-neu-sheet.png`);
          await page.screenshot({ path: sf, fullPage: false });
          results.push({ app: app.key, kind, ver, file: sf, ok: true, type: 'sheet' });
          console.log('OK sheet', sf);
          // also open old and try same for sheet compare
        }
      }
    } catch (e) {
      results.push({ app: app.key, kind, ver, file, ok: false, err: String(e) });
      console.error('FAIL', file, e);
    }
    await context.close();
  }
  // try old sheet too if new had sheet
  const hadSheet = results.some(r => r.app === app.key && r.type === 'sheet' && r.ok);
  if (hadSheet) {
    const context = await browser.newContext({ ...iphone });
    const page = await context.newPage();
    try {
      await shot(page, `http://127.0.0.1:${app.old}/`, join(out, `_tmp.png`));
      const opened = await trySheet(page, app.key);
      if (opened) {
        const sf = join(out, `${app.key}-old-sheet.png`);
        await page.screenshot({ path: sf, fullPage: false });
        results.push({ app: app.key, kind: 'old', ver: app.oldV, file: sf, ok: true, type: 'sheet' });
        console.log('OK old sheet', sf);
      }
    } catch (e) {
      console.error('old sheet fail', e);
    }
    await context.close();
  }
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
