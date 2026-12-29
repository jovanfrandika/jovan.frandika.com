import { test, expect, centre, pictureShown, pixels } from './base';

test.beforeEach(async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('load');
});

const lit = (node: Element) => Number(getComputedStyle(node).getPropertyValue('--i') || 0);

test('the moon and the name keep moving', async ({ page }) => {
	const moon = page.locator('.moon canvas');
	await expect(moon).toBeVisible();
	const before = await pixels(moon);
	await expect.poll(() => pixels(moon)).not.toBe(before);

	const letters = page.locator('h1 .letter');
	await expect(letters).toHaveCount(13);
	const seen = new Set<string>();
	await expect
		.poll(async () => {
			seen.add(await letters.nth(3).evaluate((el) => getComputedStyle(el).transform));
			return seen.size;
		})
		.toBeGreaterThan(2);
});

test('Heaven lights up under the pointer and goes out after', async ({ page }) => {
	// The magnify action keeps a second copy for screen readers.
	const heaven = page.locator('.quote [aria-hidden=true] .heaven');
	await page.waitForTimeout(1500); // the hero is still rising into place
	const at = await centre(heaven);
	await page.mouse.move(at.x, at.y, { steps: 4 });
	await expect.poll(() => heaven.evaluate(lit)).toBeGreaterThan(0.95);
	await page.mouse.move(5, 500);
	await expect.poll(() => heaven.evaluate(lit)).toBeLessThan(0.05);
});

test('Tenebrae Lux answers the pointer', async ({ page }) => {
	const motto = page.locator('.motto');
	await motto.scrollIntoViewIfNeeded();
	await page.waitForTimeout(500);
	const at = await centre(motto);
	await page.mouse.move(at.x, at.y, { steps: 4 });
	await expect.poll(() => motto.evaluate(lit)).toBeGreaterThan(0.95);
	await page.mouse.move(5, 300);
	await expect.poll(() => motto.evaluate(lit)).toBeLessThan(0.05);
});

test('letters stray from the pointer and come back', async ({ page }) => {
	const bar = page.locator('.bar');
	await bar.scrollIntoViewIfNeeded();
	await page.waitForTimeout(500);
	await expect(bar.locator('.sr-only')).toHaveText('Not all those who wander are lost');
	const strayed = () =>
		bar.evaluate(
			(el) =>
				[...el.querySelectorAll<HTMLElement>('.stray')].filter((l) => l.style.translate).length
		);
	const at = await centre(bar);
	await page.mouse.move(at.x, at.y, { steps: 4 });
	await expect.poll(strayed).toBeGreaterThan(5);
	await page.mouse.move(5, 300);
	await expect.poll(strayed).toBe(0);
});

test('halftone pictures load, and invert on hover', async ({ page }) => {
	for (const name of ['snowy owl', 'Alexander the Great']) {
		const frame = page.locator('.frame', { has: page.getByAltText(name) });
		await frame.scrollIntoViewIfNeeded();
		await pictureShown(frame);
	}
	const sweep = page.locator('.frame .sweep').last();
	const progress = () =>
		sweep.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--p')) || 0);
	const rest = await progress();
	await page.locator('.frame').last().hover();
	await expect.poll(progress).not.toBe(rest);
});
