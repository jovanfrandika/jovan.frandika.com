import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { centre, loaderGone, pictureShown } from './base';

test.use({ serviceWorkers: 'allow' });

/** Opens the landing page and waits until everything for offline visits is saved. */
async function visit(page: Page) {
	await page.goto('/');
	await expect
		.poll(
			() =>
				page.evaluate(async () => {
					const media = (await caches.has('media-v1')) ? await caches.open('media-v1') : null;
					return !!navigator.serviceWorker.controller && (await media?.keys())?.length;
				}),
			{ timeout: 40_000 }
		)
		.toBe(5);
}

/** Playwright's own switch doesn't reach the worker, which would stay online. */
async function setOffline(context: BrowserContext, offline: boolean) {
	await context.setOffline(offline);
	const [worker] = context.serviceWorkers();
	await worker.evaluate((offline) => {
		const scope = self as unknown as { online?: typeof fetch; fetch: typeof fetch };
		scope.online ??= scope.fetch;
		scope.fetch = offline ? () => Promise.reject(new TypeError('offline')) : scope.online;
	}, offline);
}

/** A worker that restarted in between would be online again. */
const stillOffline = (context: BrowserContext) =>
	context.serviceWorkers()[0].evaluate(() =>
		fetch('/robots.txt').then(
			() => false,
			() => true
		)
	);

test('every page opens offline after one visit to the landing page', async ({ page, context }) => {
	await visit(page);
	await setOffline(context, true);

	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jovan Frandika');
	await pictureShown(page.locator('.banner .frame'));
	// The scripts run too, not just the server's HTML.
	await expect(page.locator('.bar .stray').first()).toBeAttached();

	await page.goto('/projects');
	await pictureShown(page.locator('.plate .frame'));
	await page.getByRole('button', { name: 'Rust', exact: true }).click();
	await expect(page.locator('.list h2')).toHaveText(['irie', 'lugh']);

	await page.goto('/journey');
	await expect(page.locator('.world .place')).toHaveCount(2);
	await loaderGone(page);

	// The city roads were never downloaded. It says so, and gets them once back online.
	const at = await centre(page.getByRole('button', { name: 'Open the Tokyo map' }).locator('.dot'));
	await page.mouse.click(at.x, at.y);
	const note = page.getByText('This map needs a connection the first time.');
	await expect(note).toBeVisible();
	expect(await stillOffline(context)).toBe(true);
	await setOffline(context, false);
	await expect(note).toBeHidden();
	await expect(page.locator('.marker')).toHaveCount(1, { timeout: 40_000 });
});

test('online, the network wins over the saved copy', async ({ page, context }) => {
	await visit(page);
	await page.evaluate(async () => {
		const name = (await caches.keys()).find((key) => key.startsWith('site-'))!;
		const headers = { 'content-type': 'text/html' };
		await (await caches.open(name)).put('/', new Response('<h1>Old copy</h1>', { headers }));
	});
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jovan Frandika');
	await setOffline(context, true);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Old copy');
});
