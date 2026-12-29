import { test, expect } from './base';

test.describe('server responses', () => {
	for (const [path, status, location] of [
		['/', 200],
		['/projects', 200],
		['/journey', 200],
		['/robots.txt', 200],
		['/sitemap.xml', 200],
		['/nope', 404],
		['/about', 308, '/'],
		['/resume', 308, '/journey'],
		['/music', 308, '/']
	] as const) {
		test(`${path} answers ${status}`, async ({ request }) => {
			const response = await request.get(path, { maxRedirects: 0 });
			expect(response.status()).toBe(status);
			if (location) expect(response.headers().location).toBe(location);
			expect(response.headers()['x-frame-options']).toBe('DENY');
		});
	}

	test('robots.txt allows everything and names the sitemap', async ({ request }) => {
		const robots = await (await request.get('/robots.txt')).text();
		expect(robots).toContain('Allow: /');
		expect(robots).not.toContain('Disallow');
		expect(robots).toContain('Sitemap: https://jovan.frandika.com/sitemap.xml');
	});

	test('pages are complete without JavaScript', async ({ request }) => {
		const home = await (await request.get('/')).text();
		expect(home).toMatch(/<h1[^>]*aria-label="Jovan Frandika"/);
		expect(home).toContain('Site Reliability Engineer at Rakuten in Tokyo');
		expect(home).toContain('href="https://spelvia.com"');
		expect(home).toContain('alexander-halftone.png');
		expect(home).toContain('Not all those who wander are lost');

		const projects = await (await request.get('/projects')).text();
		for (const name of ['Seal', 'Mahora', 'irie', 'lugh', 'Pandora']) {
			expect(projects).toMatch(new RegExp(`<h2[^>]*>${name}</h2>`));
		}

		const journey = await (await request.get('/journey')).text();
		expect(journey).toContain('name="robots" content="noindex, follow"');
		expect(journey).toContain('application/ld+json');
		expect(journey).toContain('Tokopedia');
		expect(journey).toContain('loading-screen');
	});
});
