import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Set E2E_URL to test something already running (the dev server, the live site);
// otherwise the production build is made and served first.
const external = process.env.E2E_URL;
// The map data's CORS rules only allow this port on localhost.
const local = 'http://localhost:5173';

// Any Chromium will do. Falls back to the one `playwright install` downloads.
const executablePath = [
	process.env.E2E_BROWSER ?? '',
	'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome' // comes with GitHub's runners
].find((path) => path && existsSync(path));

// GitHub's runners are slower and have no graphics card.
const ci = !!process.env.CI;

const desktop = {
	viewport: { width: 1280, height: 800 },
	// The site skips the map downloads for bots, and "HeadlessChrome" is one.
	userAgent:
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
};
const phone = {
	viewport: { width: 390, height: 844 },
	deviceScaleFactor: 2,
	isMobile: true,
	hasTouch: true,
	userAgent:
		'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
};

export default defineConfig({
	testDir: 'tests',
	globalSetup: './tests/map-data.ts',
	outputDir: '.shots/test-results',
	snapshotPathTemplate: '.shots/snapshots/{projectName}/{arg}{ext}',
	fullyParallel: true,
	// The maps are heavy to draw; more at once makes the timings unreliable.
	workers: ci ? 2 : 3,
	retries: ci ? 1 : 0,
	timeout: ci ? 120_000 : 60_000,
	expect: { timeout: ci ? 20_000 : 10_000 },
	reporter: ci ? [['list'], ['github']] : 'list',
	use: {
		baseURL: external ?? local,
		screenshot: 'only-on-failure',
		// Or a click that can't land waits for the whole test, and doesn't say where.
		actionTimeout: ci ? 20_000 : 10_000,
		// It would answer requests the tests mean to change. offline.spec.ts allows it.
		serviceWorkers: 'block',
		launchOptions: {
			executablePath,
			args: ['--headless=new', ci ? '--disable-gpu' : '--use-angle=metal']
		}
	},
	projects: [
		{ name: 'desktop', use: desktop, testIgnore: /(phone|visual)\.spec/ },
		{ name: 'phone', use: phone, testMatch: /(phone|navigation|projects|book)\.spec/ },
		{ name: 'visual-desktop', use: desktop, testMatch: /visual\.spec/ },
		{ name: 'visual-phone', use: phone, testMatch: /visual\.spec/ }
	],
	webServer: external
		? undefined
		: {
				command: `pnpm build && pnpm exec vite preview --port 5173 --strictPort`,
				url: local,
				timeout: 120_000
			}
});
