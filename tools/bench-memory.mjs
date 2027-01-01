// How much JavaScript memory a visit takes on a page the size of a telephone, while it loads:
//   npx vite --port 5173 &  then  node tools/bench-memory.mjs [address] [seconds after landing]
// Prints seconds / MB of objects / MB of typed arrays every 2 s. The peak is what makes a telephone close the page. Needs Playwright.
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright'), [url = 'http://localhost:5173/?walk&quality=high&graphics=standard', after = 30] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ ...devices['iPhone 15 Pro'] }), page = await context.newPage(), cdp = await context.newCDPSession(page), t0 = Date.now(); let most = 0;
const timer = setInterval(async () => { try { const m = await cdp.send('Runtime.getHeapUsage'), js = m.usedSize / 1e6, raw = (m.backingStorageSize ?? 0) / 1e6; most = Math.max(most, js + raw); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s  ${js.toFixed(0)}  ${raw.toFixed(0)}`); } catch { /* busy */ } }, 2000);
await page.goto(url); await page.waitForFunction(() => window.planetarium?.where?.().onSurface, null, { timeout: 300000, polling: 500 }); await page.waitForTimeout(after * 1000);
clearInterval(timer); console.log(`most at once: ${most.toFixed(0)} MB`); await browser.close();
