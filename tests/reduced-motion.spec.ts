import { test, expect, openJourney, pixels } from './base';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('nothing moves by itself', async ({ page }) => {
	const still = async (selector: string) => {
		const canvas = page.locator(selector).first();
		await canvas.scrollIntoViewIfNeeded();
		await page.waitForTimeout(700);
		const before = await pixels(canvas);
		await page.waitForTimeout(900);
		expect(await pixels(canvas), selector).toBe(before);
	};
	// Pictures still fade in once as they load, so wait for that: a loop never ends.
	const running = () =>
		page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);

	await page.goto('/');
	await still('.moon canvas');
	await expect.poll(running).toBe(0);
	await page.goto('/projects');
	await still('.list .mark canvas');
	await expect.poll(running).toBe(0);
	await openJourney(page);
	await still('.world canvas');
});
