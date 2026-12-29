import { test, expect, loaderGone } from './base';

test('the loader turns from asterisk to circle on every page change', async ({ page }) => {
	// 0 = asterisk, 1 = circle: how far out the ink reaches between the asterisk's arms.
	await page.addInitScript(() => {
		const w = window as unknown as { roundest: number };
		w.roundest = 0;
		const watch = () => {
			const canvas = document.querySelector<HTMLCanvasElement>('.loading-screen canvas');
			if (canvas?.width) {
				const size = canvas.width;
				const ink = canvas.getContext('2d')!.getImageData(0, 0, size, size).data;
				let reach = 0;
				for (let r = 17; r < 50; r += 0.5) {
					for (let arm = 0; arm < 8; arm++) {
						const a = ((arm + 0.5) * Math.PI) / 4;
						const x = Math.round(((56 + r * Math.cos(a)) * size) / 112);
						const y = Math.round(((56 + r * Math.sin(a)) * size) / 112);
						if (ink[(y * size + x) * 4 + 3] > 128) reach = r;
					}
				}
				w.roundest = Math.max(w.roundest, (reach - 17) / 31);
			}
			requestAnimationFrame(watch);
		};
		watch();
	});
	await page.goto('/');
	// The letters are split up once the page is running. A click before that is a
	// plain page load, without the loader.
	await expect(page.locator('.bar .stray').first()).toBeAttached();

	const nav = page.getByRole('navigation', { name: 'Primary' });
	for (const [link, path] of [
		['Projects', '/projects'],
		['About', '/'],
		['Projects', '/projects'],
		['About', '/']
	]) {
		await page.evaluate(() => ((window as unknown as { roundest: number }).roundest = 0));
		await nav.getByRole('link', { name: link }).click();
		await expect(page).toHaveURL(path);
		await expect(nav.locator('[aria-current=page]')).toHaveText(link);
		await expect
			.poll(() => page.evaluate(() => (window as unknown as { roundest: number }).roundest), {
				message: `loader on the way to ${link}`
			})
			// Not 1: a slow machine draws few frames, and can miss the full circle.
			.toBeGreaterThan(0.6);
		await loaderGone(page);
	}
});

test('the loader stays up for a click right after the last page change', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('.bar .stray').first()).toBeAttached();
	await page.waitForTimeout(700);
	// 350 ms after a page change its loader has just begun to fade.
	const shownFor = await page.evaluate(async () => {
		const until = async (ready: () => boolean) => {
			while (!ready()) await new Promise(requestAnimationFrame);
		};
		const go = (path: string) =>
			document.querySelector<HTMLElement>(`nav a[href="${path}"]`)?.click();
		go('/projects');
		await until(() => document.querySelector('.projects-page') !== null);
		await new Promise((resolve) => setTimeout(resolve, 350));
		const clicked = performance.now();
		go('/');
		await until(() => document.querySelector('.loading-screen') === null);
		return performance.now() - clicked;
	});
	// 300 ms up, then the fade.
	expect(shownFor).toBeGreaterThan(500);
	await expect(page).toHaveURL('/');
});

test('back and forward show the right page', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: "What I'm building" }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Projects');
	await page.goBack();
	await expect(page.getByRole('heading', { name: 'Jovan Frandika' })).toBeVisible();
	await expect(page.locator('.projects-page')).toHaveCount(0);
	await page.goForward();
	await expect(page).toHaveTitle('Jovan Frandika — Projects');
	await loaderGone(page);
});

test('refresh shows the loader, then the same page', async ({ page }) => {
	await page.goto('/projects');
	await loaderGone(page);
	await page.getByRole('button', { name: 'Refresh page' }).click();
	await expect(page.locator('.loading-screen')).toBeVisible();
	await loaderGone(page);
	await expect(page.locator('.list h2')).toHaveCount(5);
});

test('an unknown page says so', async ({ page, problems }) => {
	await page.goto('/nope');
	await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
	await page.locator('.links').getByRole('link', { name: 'About' }).click();
	await expect(page.getByRole('heading', { name: 'Jovan Frandika' })).toBeVisible();
	// The browser logs the 404 itself.
	problems.splice(0, problems.length, ...problems.filter((text) => !text.includes('404')));
});
