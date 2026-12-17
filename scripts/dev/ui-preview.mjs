// Render representative UI states with the app's real CSS and components, then
// capture them with Playwright. No database or external network services are used.
// Usage: npm run ui:preview -- 375 1280
import { createServer as createViteServer } from 'vite';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.env.UI_PREVIEW_OUT ?? '/tmp/boardgame-ui-preview';
const views = process.argv.slice(2).join(' ') || '375 1280';
let playwrightPath;
try { playwrightPath = process.env.PLAYWRIGHT_MODULE ?? createRequire(import.meta.url).resolve('playwright'); } catch { console.error('Install Playwright as a dev dependency, or set PLAYWRIGHT_MODULE to an installed playwright/index.mjs.'); process.exit(1); }
const { chromium } = await import(pathToFileURL(playwrightPath).href);
const viewports = views.split(/\s+/).map((width) => [Number(width), width === '375' ? 812 : 900]);
const chromeCandidates = [
	process.env.CHROME_BIN,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium-browser'
].filter(Boolean);

const server = await createViteServer({ server: { host: '127.0.0.1', port: 5174, strictPort: true, hmr: false }, logLevel: 'error' });

await server.listen();
const { renderFixtures } = await server.ssrLoadModule('/scripts/dev/ui-preview-render.mjs');
const pages = await renderFixtures();
const http = createServer((req, res) => {
	const match = req.url?.match(/^\/__preview\/([a-z-]+)$/);
	if (!match || !pages.has(match[1])) { res.statusCode = 404; return res.end('Not found'); }
	res.setHeader('content-type', 'text/html');
	res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="http://127.0.0.1:5174/src/app.css"></head><body><main class="min-h-dvh">${pages.get(match[1])}</main></body></html>`);
});
await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
const port = http.address().port;
const previewBase = `http://127.0.0.1:${port}`;
const chrome = chromeCandidates.find((candidate) => { try { execFileSync(candidate, ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } });
if (!chrome) throw new Error('No Chrome binary found. Set CHROME_BIN. Or install Playwright for screenshots.');
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: chrome, headless: true });
try {
	for (const [name] of pages) for (const [width, height] of viewports) {
		const page = await browser.newPage({ viewport: { width, height } });
		const file = join(outDir, `${name}-${width}.png`);
		await page.goto(`${previewBase}/__preview/${name}`, { waitUntil: 'networkidle' });
		await page.evaluate(() => document.fonts.ready);
		await page.screenshot({ path: file, fullPage: true });
		console.log(file);
		await page.close();
	}
} finally { await browser.close(); }
http.close(); await server.close();
