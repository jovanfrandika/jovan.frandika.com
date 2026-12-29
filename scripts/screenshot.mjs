// Screenshots the running site so design changes can actually be looked at
// rather than reasoned about. Writes PNGs to .shots/ and reports any console
// or CSP errors the pages produced.
//
//   pnpm dev                       # then:
//   node scripts/screenshot.mjs
//   node scripts/screenshot.mjs http://localhost:8787   # a wrangler dev build
//
// Playwright has no browser downloaded by default (`pnpm exec playwright
// install chromium` fixes that, ~150MB). Until it does, fall back to any
// Chromium-based browser already on the machine — they all speak CDP.
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const BASE = process.argv[2] ?? 'http://localhost:5173';
const OUT = '.shots';

const FALLBACKS = [
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
	'/Applications/Chromium.app/Contents/MacOS/Chromium',
	'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
];

// [name, path, width, height, scrollY?] — the layout scrolls inside <main>,
// not the document, so a fullPage capture can't see below the fold; views
// that need it scroll that container instead.
const VIEWS = [
	['home', '/', 1280, 950],
	['home-article', '/', 1280, 1100, 900],
	['home-mobile-article', '/', 390, 844, 760],
	['home-mobile', '/', 390, 844],
	['projects', '/projects', 1280, 1500],
	['projects-mobile', '/projects', 390, 1600],
	['journey', '/journey', 1280, 950]
];

async function launch() {
	try {
		return await chromium.launch();
	} catch {
		const found = FALLBACKS.find((p) => existsSync(p));
		if (!found) {
			throw new Error('No browser available. Run: pnpm exec playwright install chromium');
		}
		console.log(`using ${found.split('/').pop()}`);
		return chromium.launch({ executablePath: found });
	}
}

await mkdir(OUT, { recursive: true });
const browser = await launch();
const problems = [];

for (const [name, path, width, height, scrollY = 0] of VIEWS) {
	const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
	page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
	page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
	await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
	if (scrollY) {
		await page.evaluate((y) => document.querySelector('main')?.scrollTo(0, y), scrollY);
	}
	// long enough for halftone images to finish developing in
	await page.waitForTimeout(2200);
	await page.screenshot({ path: `${OUT}/${name}.png` });
	await page.close();
	console.log(`  ${OUT}/${name}.png`);
}

await browser.close();
console.log(
	problems.length ? `\nconsole/CSP errors:\n${problems.join('\n')}` : '\nno console or CSP errors'
);
