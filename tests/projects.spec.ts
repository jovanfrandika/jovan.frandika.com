import { test, expect, pictureShown, pixels } from './base';

test('filters by status and stack', async ({ page }) => {
	await page.goto('/projects');
	const names = page.locator('.list h2');
	const status = page.getByRole('group', { name: 'Filter by status' });
	const stack = page.getByRole('group', { name: 'Filter by tech stack' });
	const pick = (group: typeof status, name: string) =>
		group.getByRole('button', { name, exact: true });
	await expect(names).toHaveText(['Seal', 'Mahora', 'irie', 'lugh', 'Pandora']);

	await pick(status, 'Released').click();
	await expect(names).toHaveText(['irie', 'lugh', 'Pandora']);
	await expect(pick(status, 'Released')).toHaveAttribute('aria-pressed', 'true');
	await expect(pick(status, 'All')).toHaveAttribute('aria-pressed', 'false');
	await expect(pick(stack, 'ShazamKit')).toBeDisabled();

	await pick(stack, 'Rust').click();
	await expect(names).toHaveText(['irie', 'lugh']);
	await expect(page.locator('[aria-live=polite]')).toHaveText('2 of 5 projects shown');

	// Nothing being built uses Rust, so that choice is dropped rather than showing nothing.
	await pick(status, 'Building').click();
	await expect(names).toHaveText(['Seal', 'Mahora']);
	await expect(pick(stack, 'All')).toHaveAttribute('aria-pressed', 'true');
	await expect(pick(stack, 'Rust')).toBeDisabled();

	await pick(stack, 'ShazamKit').click();
	await expect(names).toHaveText(['Mahora']);

	// Pressing a chosen filter again clears it.
	await pick(stack, 'ShazamKit').click();
	await pick(status, 'Building').click();
	await expect(names).toHaveText(['Seal', 'Mahora', 'irie', 'lugh', 'Pandora']);
});

test('every project has a sculpture that moves', async ({ page }) => {
	await page.goto('/projects');
	const marks = page.locator('.list .mark canvas');
	await expect(marks).toHaveCount(5);
	for (let i = 0; i < 5; i++) {
		await marks.nth(i).evaluate((el) => el.scrollIntoView({ block: 'center' }));
		const before = await pixels(marks.nth(i));
		await expect.poll(() => pixels(marks.nth(i))).not.toBe(before);
	}
});

test('the opening picture shrinks to a strip and the title stays', async ({ page }) => {
	await page.goto('/projects');
	await pictureShown(page.locator('.plate .frame'));
	const screen = page.viewportSize()!.height;
	const bottom = () => page.locator('.opening').evaluate((el) => el.getBoundingClientRect().bottom);
	expect(await bottom()).toBeGreaterThan(screen - 5);
	await page.locator('.list .project').nth(3).scrollIntoViewIfNeeded();
	await expect.poll(bottom).toBeLessThan(screen * 0.35);
	await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
});

test('the filters shrink to a button on the way down and come back on the way up', async ({
	page
}) => {
	await page.goto('/projects');
	const main = page.locator('main');
	const filters = page.locator('#filters');
	const button = page.getByRole('button', { name: /^Filters/ });
	const scroll = (by: number) =>
		main.evaluate((el, top) => el.scrollBy({ top, behavior: 'instant' }), by);
	const listTop = () =>
		page
			.locator('.list')
			.evaluate((el) => el.getBoundingClientRect().top + el.closest('main')!.scrollTop);
	await expect(button).toBeHidden();

	await page
		.locator('.list .project')
		.nth(1)
		.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
	await expect(button).toBeVisible();
	await expect(filters).toBeHidden();
	await expect(page.locator('.intro')).not.toBeInViewport({ ratio: 1 });
	const before = await listTop();

	await scroll(-60);
	await expect(filters).toBeVisible();
	await scroll(60);
	await expect(filters).toBeHidden();

	await button.click();
	await expect(filters).toBeVisible();
	await expect(button).toHaveAttribute('aria-expanded', 'true');
	expect(await listTop()).toBeCloseTo(before, 0);

	// A choice shows its results from the first one, and the button names it.
	await filters.getByRole('button', { name: 'Rust', exact: true }).click();
	await expect(page.locator('.list h2')).toHaveText(['irie', 'lugh']);
	await expect(page.locator('.list h2').first()).toBeInViewport();
	await expect(filters).toBeVisible();
	await page.waitForTimeout(700);
	await scroll(150);
	await expect(filters).toBeHidden();
	await expect(button).toHaveText('Rust');
});
