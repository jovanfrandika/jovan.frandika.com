import { expect, test, type Page } from '@playwright/test';

// Every page in the sitemap must stay open to Google, also when its scripts fail:
// Google runs them too, and the error page that used to take over says "noindex".
// The pages come from the sitemap, so a new one is covered as soon as it's listed.

async function sitemapPaths(page: Page) {
	const xml = await (await page.request.get('/sitemap.xml')).text();
	const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname);
	expect(paths).toEqual(expect.arrayContaining(['/', '/projects']));
	return paths;
}

/** What Google reads once the scripts have run. */
const seen = (page: Page) =>
	page.evaluate(() => ({
		robots: [...document.querySelectorAll('meta[name=robots], meta[name=googlebot]')].map((tag) =>
			tag.getAttribute('content')
		),
		title: document.title,
		heading: document.querySelector('h1')?.textContent?.trim(),
		canonical: [...document.querySelectorAll('link[rel=canonical]')].map((tag) =>
			tag.getAttribute('href')
		),
		descriptions: document.querySelectorAll('meta[name=description]').length
	}));

const failures: Record<string, (page: Page) => Promise<unknown>> = {
	'nothing fails': async () => {},
	'a script throws': (page) =>
		page.addInitScript(() => {
			for (const name of ['IntersectionObserver', 'ResizeObserver', 'matchMedia'])
				Object.defineProperty(window, name, { value: undefined });
		}),
	'no script loads': (page) => page.route(/_app\/immutable\/.*\.js$/, (route) => route.abort())
};

for (const [failure, cause] of Object.entries(failures)) {
	test(`Google can index every page in the sitemap when ${failure}`, async ({ page }) => {
		const paths = await sitemapPaths(page);
		await cause(page);
		for (const path of paths) {
			const response = await page.goto(path);
			expect(response!.status(), path).toBe(200);
			expect(response!.headers()['x-robots-tag'] ?? '', path).not.toMatch(/noindex|none/);
			const html = await response!.text();
			await page.waitForTimeout(1500);
			const now = await seen(page);
			expect(now.robots, path).toEqual([]);
			expect(now.canonical, path).toEqual([`https://jovan.frandika.com${path}`]);
			expect(now.descriptions, path).toBe(1);
			expect(html, path).toContain(`<title>${now.title}</title>`);
			expect(now.heading, path).not.toMatch(/^\d{3}$|error/i);
		}
	});
}

// One lost file out of several is what broke the page, so try losing each in turn.
test('Google can index every page in the sitemap when any one script is lost', async ({ page }) => {
	for (const path of await sitemapPaths(page)) {
		const scripts = new Set<string>();
		const note = (request: { url(): string }) => {
			if (/_app\/immutable\/.*\.js$/.test(request.url())) scripts.add(request.url());
		};
		page.on('request', note);
		await page.goto(path);
		await page.waitForTimeout(1000);
		page.off('request', note);
		expect(scripts.size).toBeGreaterThan(0);
		for (const script of scripts) {
			await page.route(script, (route) => route.abort());
			await page.goto(path);
			await page.waitForTimeout(1000);
			expect((await seen(page)).robots, `${path} without ${script}`).toEqual([]);
			await page.unroute(script);
		}
	}
});

test('a page that does not exist still says noindex', async ({ page }) => {
	await page.goto('/nope');
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
});
