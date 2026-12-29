import { test, expect, openJourney } from './base';

// Before/after pictures, with all motion off. The reference pictures depend on
// the machine's fonts and browser, so they stay out of git: take them on the old
// code with `pnpm test:visual --update-snapshots`, then run without it on the new.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const same = { maxDiffPixelRatio: 0.001, animations: 'disabled' } as const;

for (const [name, path] of [
	['home', '/'],
	['projects', '/projects'],
	['book', '/book']
]) {
	test(name, async ({ page }) => {
		await page.goto(path);
		await page.waitForLoadState('load');
		await page.evaluate(() => document.fonts.ready);
		const main = page.locator('main');
		const screens = await main.evaluate((el) => {
			(el as HTMLElement).style.scrollBehavior = 'auto';
			return Math.ceil(el.scrollHeight / el.clientHeight);
		});
		for (let i = 0; i < screens; i++) {
			await main.evaluate((el, i) => (el.scrollTop = i * el.clientHeight), i);
			// Pictures load as they come into view.
			await expect
				.poll(() =>
					page.evaluate(() =>
						[...document.querySelectorAll('.frame')].every((frame) => {
							const box = frame.getBoundingClientRect();
							const seen = box.bottom > 0 && box.top < innerHeight;
							const img = frame.querySelector('img');
							return !seen || (!!img?.naturalWidth && !frame.classList.contains('loading'));
						})
					)
				)
				.toBe(true);
			await page.waitForTimeout(500);
			await expect(page).toHaveScreenshot(`${name}-${i}.png`, same);
		}
	});
}

test('journey', async ({ page, isMobile }) => {
	await openJourney(page);
	await page.waitForTimeout(800);
	await expect(page).toHaveScreenshot('journey-world.png', same);
	await page.getByRole('button', { name: 'Open the Tokyo map' }).dispatchEvent('click');
	await expect(page.locator('.marker')).toHaveCount(1, { timeout: 30_000 });
	await page.waitForTimeout(1500);
	await expect(page).toHaveScreenshot('journey-tokyo.png', same);
	if (isMobile) return;
	await page.locator('.head', { hasText: 'Tokopedia' }).click();
	await page.getByRole('button', { name: 'Show Tokopedia on the map' }).click();
	await expect(page.locator('.marker')).toHaveCount(4, { timeout: 30_000 });
	await page.waitForTimeout(1500);
	await expect(page).toHaveScreenshot('journey-jakarta.png', same);
});
