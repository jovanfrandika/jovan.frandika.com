import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { test as base, expect, type Locator, type Page, type Route } from '@playwright/test';
import { MAP_DATA_DIR } from './map-data';

/** Answers like R2, which another origin may read. */
export const answer = (route: Route, body: string) =>
	route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body });

/** Every test fails if the page logs an error, or Svelte warns about hydration. */
export const test = base.extend<{ problems: string[]; mapData: void; bookData: void }>({
	// The map files come from the copy made before the run (see map-data.ts).
	mapData: [
		async ({ context }, use) => {
			await context.route(/frandika\.com\/[\w-]+(roads|boundary|lines)\.json$/, async (route) => {
				const path = join(MAP_DATA_DIR, basename(route.request().url()));
				const headers = JSON.parse(await readFile(path.replace(/json$/, 'headers'), 'utf8'));
				await route.fulfill({ status: 200, headers, body: await readFile(path) });
			});
			await use();
			await context.unrouteAll({ behavior: 'ignoreErrors' });
		},
		{ auto: true }
	],
	// Today's books are the ones in the repository, unless a test says otherwise.
	bookData: [
		async ({ context }, use) => {
			await context.route('https://books.r2.frandika.com/*.json', async (route) => {
				const name = basename(new URL(route.request().url()).pathname);
				await answer(route, await readFile(join('src/lib/data', name), 'utf8'));
			});
			await use();
		},
		{ auto: true }
	],
	problems: [
		async ({ page }, use) => {
			const problems: string[] = [];
			page.on('pageerror', (error) => problems.push(error.message));
			page.on('console', (message) => {
				const text = message.text();
				if (message.type() === 'error' || /hydrat/i.test(text)) problems.push(text);
			});
			await use(problems);
			expect(problems, 'errors in the browser console').toEqual([]);
		},
		{ auto: true }
	]
});
export { expect };

/** Middle of an element. For things that never stop moving, which click() waits on forever. */
export async function centre(target: Locator) {
	const box = await target.boundingBox();
	if (!box) throw new Error('not on screen');
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function loaderGone(page: Page) {
	await expect(page.locator('.loading-screen')).toHaveCount(0, { timeout: 25_000 });
}

export async function openJourney(page: Page) {
	await page.goto('/journey');
	await expect(page.locator('.world .place')).toHaveCount(2, { timeout: 25_000 });
	await loaderGone(page);
}

/** A picture's frame, once its picture shows. One that loads before the page's code runs
 * never gets the `loaded` class. */
export async function pictureShown(frame: Locator) {
	await expect
		.poll(() => frame.locator('img').evaluate((el) => (el as HTMLImageElement).naturalWidth), {
			timeout: 30_000
		})
		.toBeGreaterThan(0);
	await expect(frame).not.toHaveClass(/loading/);
}

/** A canvas's current pixels, to tell whether it is moving. */
export const pixels = (canvas: Locator) =>
	canvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
