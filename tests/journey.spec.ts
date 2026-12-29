import { test, expect, centre, openJourney, pixels } from './base';
import type { Page } from '@playwright/test';

const place = (page: Page, city: string) =>
	page.getByRole('button', { name: `Open the ${city} map` });
const pin = (page: Page, name: string) => page.locator(`.marker[aria-label="${name}"]`);
const entry = (page: Page, name: string) => page.locator('.head', { hasText: name });

async function clickCity(page: Page, city: string) {
	const at = await centre(place(page, city).locator('.dot'));
	await page.mouse.click(at.x, at.y);
}

/** Where the tip of a pin sits on the city, whatever the city's place on screen. */
const pinOnCity = (page: Page, name: string) =>
	page.evaluate((name) => {
		const tip = document
			.querySelector(`.marker[aria-label="${name}"] polygon`)!
			.getBoundingClientRect();
		const city = document.querySelector('.outline')!.getBoundingClientRect();
		return {
			x: (tip.left + tip.width / 2 - city.left) / city.width,
			y: (tip.bottom - city.top) / city.height
		};
	}, name);

test('the earth drifts, and a hovered city shows its stops', async ({ page }) => {
	await openJourney(page);
	const earth = page.locator('.world canvas');
	const before = await pixels(earth);
	await expect.poll(() => pixels(earth)).not.toBe(before);

	const at = await centre(place(page, 'Jakarta').locator('.dot'));
	await page.mouse.move(at.x, at.y, { steps: 4 });
	await expect(place(page, 'Jakarta')).toHaveClass(/active/);
	await expect(place(page, 'Jakarta').locator('.stop').first()).toHaveCSS('opacity', '1');
	await expect(place(page, 'Tokyo')).not.toHaveClass(/active/);
	await page.mouse.move(1200, 780);
	await expect(place(page, 'Jakarta')).not.toHaveClass(/active/);
});

test('flies into Tokyo and back out', async ({ page }) => {
	await openJourney(page);
	await expect(page.locator('.city-layer')).toHaveAttribute('inert', /.*/);
	await clickCity(page, 'Tokyo');
	await expect(page.locator('.world')).toHaveCount(0);
	await expect(page.locator('.city-layer')).not.toHaveAttribute('inert', /.*/);
	await expect(page.locator('.marker')).toHaveCount(1, { timeout: 30_000 });
	await expect(pin(page, 'Rakuten')).toHaveClass(/selected/);

	await page.getByRole('button', { name: 'Whole earth' }).click();
	await expect(page.locator('.world .place')).toHaveCount(2);
	await expect(page.locator('.city-layer')).toHaveAttribute('inert', /.*/);
	// And in again: the second flight starts from a fresh world map.
	await page.waitForTimeout(1500);
	await clickCity(page, 'Tokyo');
	await expect(page.locator('.world')).toHaveCount(0);
});

test('a city opens from the keyboard', async ({ page }) => {
	await openJourney(page);
	await place(page, 'Tokyo').focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('.world')).toHaveCount(0);
});

test('the pin stays on its spot when zooming and resizing', async ({ page }) => {
	await openJourney(page);
	await clickCity(page, 'Tokyo');
	await expect(pin(page, 'Rakuten')).toBeVisible({ timeout: 30_000 });
	await page.waitForTimeout(1200);
	const home = await pinOnCity(page, 'Rakuten');
	const near = async () => {
		const now = await pinOnCity(page, 'Rakuten');
		return Math.hypot(now.x - home.x, now.y - home.y);
	};

	const size = () => page.locator('.outline').evaluate((el) => el.getBoundingClientRect().width);
	const before = await size();
	await page.mouse.move(850, 300);
	await page.mouse.wheel(0, -400);
	await expect.poll(size).toBeGreaterThan(before * 1.05);
	await page.waitForTimeout(400);
	expect(await near()).toBeLessThan(0.005);

	await page.setViewportSize({ width: 900, height: 640 });
	await page.waitForTimeout(900);
	expect(await near()).toBeLessThan(0.005);
});

test('wards show their name on hover and can be dragged around', async ({ page }) => {
	await openJourney(page);
	await clickCity(page, 'Tokyo');
	await expect(pin(page, 'Rakuten')).toBeVisible({ timeout: 30_000 });
	await page.waitForTimeout(1200);
	await page.mouse.move(850, 250, { steps: 3 });
	const label = page.locator('.ward-label');
	await expect(label).toBeVisible();
	await expect(page.locator('.veil')).toHaveClass(/on/);

	const left = () => page.locator('.outline').evaluate((el) => el.getBoundingClientRect().left);
	const before = await left();
	await page.mouse.down();
	await page.mouse.move(950, 300, { steps: 5 });
	await page.mouse.up();
	// Letting go is not a click on the ward underneath, which would move the map to it.
	await page.waitForTimeout(1500);
	expect(Math.round((await left()) - before)).toBe(100);
	await expect(page.locator('.ward-hit-target[aria-pressed=true]')).toHaveCount(0);

	// A plain click is.
	await page.mouse.down();
	await page.mouse.up();
	await expect(page.locator('.ward-hit-target[aria-pressed=true]')).toHaveCount(1);
});

test('the timeline opens one entry at a time', async ({ page }) => {
	await openJourney(page);
	await expect(entry(page, 'Rakuten')).toHaveAttribute('aria-expanded', 'true');
	await entry(page, 'Makmur').click();
	await expect(entry(page, 'Makmur')).toHaveAttribute('aria-expanded', 'true');
	await expect(entry(page, 'Rakuten')).toHaveAttribute('aria-expanded', 'false');
	await expect(page.locator('.timeline .body')).toHaveCount(1);
	await expect(page.locator('.timeline .role')).toHaveCount(2);
	await entry(page, 'Makmur').click();
	await expect(page.locator('.timeline .body')).toHaveCount(0);
});

test('"Show on map" flies to the right city, and pins open their entry', async ({ page }) => {
	await openJourney(page);
	await entry(page, 'Tokopedia').click();
	await page.getByRole('button', { name: 'Show Tokopedia on the map' }).click();
	await expect(page.locator('.world')).toHaveCount(0);
	await expect(page.locator('.marker')).toHaveCount(4, { timeout: 30_000 });
	await expect(pin(page, 'Tokopedia')).toHaveClass(/selected/);
	await expect(pin(page, 'Tokopedia')).toBeInViewport();

	await pin(page, 'Makmur').dispatchEvent('click');
	await expect(pin(page, 'Makmur')).toHaveClass(/selected/);
	await expect(entry(page, 'Makmur')).toHaveAttribute('aria-expanded', 'true');

	// From one city to the other without going back to the earth.
	await entry(page, 'Rakuten').click();
	await page.getByRole('button', { name: 'Show Rakuten on the map' }).click();
	await expect(pin(page, 'Rakuten')).toHaveClass(/selected/, { timeout: 30_000 });
	await expect(page.locator('.marker')).toHaveCount(1);
});

test('the side panel folds away and comes back', async ({ page }) => {
	await openJourney(page);
	const toggle = page.getByRole('button', { name: 'Toggle panel' });
	await toggle.click();
	await expect(page.locator('.side-panel')).toHaveClass(/collapsed/);
	await expect(page.locator('.timeline')).toHaveCount(0);
	await toggle.click();
	await expect(page.locator('.timeline')).toBeVisible();
});

test('leaving mid-load and coming back still opens the map', async ({ page }) => {
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'Primary' });
	await nav.getByRole('link', { name: 'Journey' }).click();
	await expect(page).toHaveURL('/journey');
	await nav.getByRole('link', { name: 'About' }).click({ force: true });
	await expect(page.getByRole('heading', { name: 'Jovan Frandika' })).toBeVisible();
	await nav.getByRole('link', { name: 'Journey' }).click({ force: true });
	await expect(page.locator('.world .place')).toHaveCount(2, { timeout: 25_000 });
	await expect(page.locator('.loading-screen')).toHaveCount(0, { timeout: 25_000 });
});

test('the loader is centred, and the city roads wait until the world map is up', async ({
	page
}) => {
	const roads: string[] = [];
	page.on('request', (request) => {
		if (/roads\.json$/.test(request.url())) roads.push(request.url());
	});
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route(/world-lines\.json$/, async (route) => {
		await held;
		await route.fallback();
	});
	await page.goto('/journey');
	const { width, height } = page.viewportSize()!;
	const at = await centre(page.locator('.loading-screen canvas'));
	expect(Math.abs(at.x - width / 2)).toBeLessThan(1);
	expect(Math.abs(at.y - height / 2)).toBeLessThan(1);
	await page.waitForTimeout(1500);
	expect(roads).toEqual([]);
	release();
	await expect.poll(() => roads.length, { timeout: 30_000 }).toBe(2);
});
