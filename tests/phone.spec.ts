import type { Page } from '@playwright/test';
import { loaderGone, test, expect, centre, openJourney, pixels } from './base';

async function fingers(page: Page) {
	const session = await page.context().newCDPSession(page);
	return (type: 'touchStart' | 'touchMove' | 'touchEnd', ...at: [number, number][]) =>
		session.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: at.map(([x, y], id) => ({ x, y, id }))
		});
}

test('nothing is wider than the screen', async ({ page }) => {
	for (const path of ['/', '/projects', '/journey']) {
		await page.goto(path);
		await page.waitForLoadState('load');
		const extra = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(extra, path).toBe(0);
	}
});

test('a tap lights Tenebrae Lux, and it goes out by itself', async ({ page }) => {
	await page.goto('/');
	const motto = page.locator('.motto');
	await motto.scrollIntoViewIfNeeded();
	await page.waitForTimeout(800);
	const lit = () =>
		motto.evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--i') || 0));
	const at = await centre(motto);
	await page.touchscreen.tap(at.x, at.y);
	await expect.poll(lit).toBeGreaterThan(0.95);
	await expect.poll(lit).toBeLessThan(0.05);
});

test('a tap on a city opens it, and the sheet drags up', async ({ page }) => {
	await openJourney(page);
	const earth = page.locator('.world canvas');
	const before = await pixels(earth);
	await expect.poll(() => pixels(earth)).not.toBe(before);

	const at = await centre(page.getByRole('button', { name: 'Open the Tokyo map' }).locator('.dot'));
	await page.touchscreen.tap(at.x, at.y);
	await expect(page.locator('.world')).toHaveCount(0);
	await expect(page.locator('.marker')).toHaveCount(1, { timeout: 30_000 });

	const sheet = page.locator('.bottom-panel');
	const height = () => sheet.evaluate((el) => el.getBoundingClientRect().height);
	expect(await height()).toBeLessThan(80);
	const touch = await fingers(page);
	const handle = await centre(page.locator('.bottom-panel-handle'));
	const label = await centre(page.locator('.handle-text'));
	expect(label.x).toBeCloseTo(195, 0);
	await touch('touchStart', [195, handle.y]);
	for (let y = handle.y; y > 300; y -= 60) await touch('touchMove', [195, y]);
	// Stop before lifting: after a flick, Chrome can swallow the next tap.
	await page.waitForTimeout(300);
	await touch('touchMove', [195, 300]);
	await page.waitForTimeout(300);
	await touch('touchEnd');
	await expect.poll(height).toBeGreaterThan(300);
	await expect(sheet).toHaveClass(/expanded/);
	await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

	// "Show on map" puts the sheet away again.
	await page.locator('.head', { hasText: 'Tokopedia' }).tap();
	// The timeline must not slide sideways; names whatever is too wide.
	const tooWide = await page.locator('.bottom-panel-content').evaluate((el) => {
		if (el.scrollWidth <= el.clientWidth && !el.scrollLeft) return [];
		const edge = el.getBoundingClientRect().left - el.scrollLeft + el.clientWidth;
		return [
			`scrolled ${el.scrollLeft}, ${el.scrollWidth} wide in ${el.clientWidth}`,
			...[...el.querySelectorAll('*')]
				.filter((child) => child.getBoundingClientRect().right > edge)
				.map((child) => `${child.getAttribute('class')}: ${child.textContent?.trim()}`)
		];
	});
	expect(tooWide).toEqual([]);
	await page.getByRole('button', { name: 'Show Tokopedia on the map' }).tap();
	await expect.poll(height).toBeLessThan(80);
	await expect(page.locator('.marker')).toHaveCount(4, { timeout: 30_000 });
});

test('fingers drag and pinch the city map, and a tap picks a ward', async ({ page }) => {
	await openJourney(page);
	const at = await centre(page.getByRole('button', { name: 'Open the Tokyo map' }).locator('.dot'));
	await page.touchscreen.tap(at.x, at.y);
	await expect(page.locator('.marker')).toHaveCount(1, { timeout: 30_000 });
	await page.waitForTimeout(1200);
	const city = () =>
		page.locator('.outline').evaluate((el) => {
			const { left, top, width } = el.getBoundingClientRect();
			return { left, top, width };
		});
	const touch = await fingers(page);

	const start = await city();
	await touch('touchStart', [150, 300]);
	for (let i = 1; i <= 5; i++) await touch('touchMove', [150 + i * 16, 300 + i * 10]);
	await touch('touchEnd');
	const dragged = await city();
	expect(dragged.left - start.left).toBeCloseTo(80, 0);
	expect(dragged.top - start.top).toBeCloseTo(50, 0);
	// Dragging is not a tap.
	await expect(page.locator('.ward-label')).toHaveCount(0);

	await touch('touchStart', [150, 350], [240, 350]);
	for (let i = 1; i <= 5; i++) await touch('touchMove', [150 - i * 9, 350], [240 + i * 9, 350]);
	await touch('touchEnd');
	expect((await city()).width / start.width).toBeCloseTo(2, 1);

	await page.touchscreen.tap(195, 300);
	await expect(page.locator('.ward-label')).toHaveCount(1);
	await expect(page.locator('.ward-hit-target[aria-pressed=true]')).toHaveCount(1);
});

test('the scroll hint is centred, and the owl waits below the first screen', async ({ page }) => {
	await page.goto('/');
	await loaderGone(page);
	const hint = page.locator('.scroll-hint');
	await hint.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
	expect(Math.abs((await centre(hint)).x - 195)).toBeLessThan(1);
	const owl = await page.locator('.banner').boundingBox();
	expect(owl!.y).toBeGreaterThanOrEqual(843);
	expect(owl!.y).toBeLessThan(860);
});

// On iPhones 100vh is taller than what shows, which no other browser copies. Anything
// that tall outside <main> lets the whole page slide up and leave a gap at the bottom.
test('nothing around the page is sized with 100vh', async ({ page }) => {
	for (const path of ['/', '/projects', '/book', '/journey']) {
		await page.goto(path);
		const tall = await page.evaluate(() => {
			const around = [document.documentElement, document.body, document.querySelector('main')!];
			for (let el = around[2].parentElement; el && el !== document.body; el = el.parentElement)
				around.push(el);
			return [...document.styleSheets]
				.flatMap((sheet) => [...sheet.cssRules])
				.filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
				.filter(({ style }) => /\d(l?vh)/.test(style.height + style.minHeight))
				.filter((rule) => around.some((el) => el.matches(rule.selectorText)))
				.map((rule) => rule.cssText);
		});
		expect(tall, path).toEqual([]);
	}
});
