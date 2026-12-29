import { answer as reply, test, expect, loaderGone } from './base';
import books from '../src/lib/data/books.json' with { type: 'json' };

const read = books.filter((book) => !book.reading);

test('every finished book stands on the shelf of its rating', async ({ page }) => {
	await page.goto('/book');
	await expect(page.locator('li button')).toHaveCount(read.length);
	const best = read.filter((book) => book.rating === 5);
	const shelf = page.locator('section', { hasText: 'It was amazing' });
	await expect(shelf.locator('li button')).toHaveCount(best.length);
	await expect(shelf.getByRole('button', { name: best[0].title })).toBeVisible();
	// No book is wider than the page.
	expect(
		await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth)
	).toBeLessThanOrEqual(0);
});

test('a book comes off the shelf, turns, gives way to the next, and goes back', async ({
	page
}) => {
	await page.goto('/book');
	await loaderGone(page);
	const first = page.locator('li button').first();
	const second = page.locator('li button').nth(1);
	const label = (await first.getAttribute('aria-label'))!;
	await first.scrollIntoViewIfNeeded();
	await first.click();

	const stage = page.getByRole('dialog');
	await expect(stage).toHaveAttribute('aria-label', label);
	await expect(stage.getByRole('img', { name: '5 out of 5 stars' })).toBeVisible();
	const best = read.find((book) => book.rating === 5)!;
	await expect(stage.getByText(`by ${best.author}`)).toBeVisible();
	await expect(stage.getByText(best.about)).toBeVisible();
	await expect(stage.getByText(best.average!.toFixed(2))).toBeVisible();
	await expect(stage.getByRole('link', { name: 'Goodreads' })).toHaveAttribute(
		'href',
		/goodreads\.com\/book\/show\/\d+$/
	);
	await expect(stage.locator('.front canvas')).toHaveClass(/printed/);
	await expect(first).toBeHidden();

	// Dragging turns it: the yaw is the last angle.
	const yaw = () =>
		stage
			.locator('.holder')
			.evaluate((el) =>
				Number(/rotateY\((-?[\d.]+)deg/.exec((el as HTMLElement).style.transform)?.[1])
			);
	await expect.poll(yaw).toBeLessThan(45);
	const box = (await stage.locator('.panel').boundingBox())!;
	await page.mouse.move(box.x + 60, box.y + 60);
	await page.mouse.down();
	await page.mouse.move(box.x + 260, box.y + 60, { steps: 5 });
	await page.mouse.up();
	await expect.poll(yaw).toBeGreaterThan(110);

	await page.waitForTimeout(600);
	await stage.getByRole('button', { name: 'Next book' }).click();
	await expect(stage).toHaveAttribute('aria-label', (await second.getAttribute('aria-label'))!);

	await page.waitForTimeout(600);
	await page.keyboard.press('Escape');
	await expect(stage).toHaveCount(0);
	await expect(second).toBeVisible();
	await expect(page).toHaveURL('/book');
});

test("the browser's back button puts the book back", async ({ page }) => {
	await page.goto('/');
	await page
		.getByRole('navigation', { name: 'Primary' })
		.getByRole('link', { name: 'Books' })
		.click();
	await expect(page).toHaveURL('/book');
	await loaderGone(page);
	await page.locator('li button').first().click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.goBack();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page).toHaveURL('/book');
});

test('a cover shows that it is loading, and the title if it never comes', async ({ page }) => {
	let answer = () => {};
	const waiting = new Promise<void>((resolve) => (answer = resolve));
	let broken = true;
	await page.route('https://books.r2.frandika.com/covers.json', (route) => reply(route, '{}'));
	await page.route(/covers\.[\w-]+\.json$/, async (route) => {
		await waiting;
		if (broken) await route.fulfill({ status: 200, body: 'not the covers' });
		else await route.continue();
	});
	await page.goto('/book');
	const front = page.locator('.hero .front');
	await expect(front.locator('.loading')).toHaveCount(1);

	answer();
	await expect(front.locator('.plain')).toBeVisible();
	await expect(front.locator('.loading')).toHaveCount(0);

	broken = false;
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	await expect(front.locator('canvas')).toHaveClass(/printed/);
	await expect(front.locator('.plain')).toHaveCount(0);
});

test("today's books replace the built-in ones, with their covers", async ({ page }) => {
	const id = '999999999';
	const added = { ...read[0], id, title: 'A Brand New Book', rating: 5 };
	const covers = { [id]: Buffer.alloc((64 * 96) / 2, 0x7f).toString('base64') };
	await page.route('https://books.r2.frandika.com/books.json', (route) =>
		reply(route, JSON.stringify([added, ...books]))
	);
	await page.route('https://books.r2.frandika.com/covers.json', (route) =>
		reply(route, JSON.stringify(covers))
	);
	await page.goto('/book');
	await loaderGone(page);
	await expect(page.locator('li button')).toHaveCount(read.length + 1);
	await page.getByRole('button', { name: 'A Brand New Book' }).click();
	await expect(page.getByRole('dialog').locator('.front canvas')).toHaveClass(/printed/);
});

for (const [what, body] of Object.entries({
	'not JSON': '<html>',
	'an empty list': '[]',
	'a harmful id': JSON.stringify([{ ...read[0], id: 'javascript:alert(1)' }]),
	'a broken book': JSON.stringify([{ ...read[0], title: { a: 1 } }])
}))
	test(`the built-in books stay when the bucket has ${what}`, async ({ page }) => {
		await page.route('https://books.r2.frandika.com/books.json', (route) => reply(route, body));
		const asked = page.waitForResponse('https://books.r2.frandika.com/books.json');
		await page.goto('/book');
		await (await asked).finished();
		await page.waitForTimeout(300);
		await expect(page.locator('li button')).toHaveCount(read.length);
	});

test('several books on the go take turns at the top', async ({ page }) => {
	const three = books.map((book, i) => ({ ...book, reading: i < 3 }));
	await page.route('https://books.r2.frandika.com/books.json', (route) =>
		reply(route, JSON.stringify(three))
	);
	await page.goto('/book');
	await loaderGone(page);
	const caption = page.locator('.hero .caption');
	const carousel = page.getByRole('group', { name: "Books I'm reading" });
	// The caption changes at once. The book comes in after the last one has left.
	const arrives = async ({ title }: { title: string }) => {
		await expect(caption).toContainText(title);
		const book = page.locator('.turning').getByRole('button', { name: title });
		await expect(book).toHaveCount(1);
		// At rest and full size. Just after it is put on the page it has no animation yet.
		await expect
			.poll(() =>
				book.evaluate(
					(el) =>
						!el.getAnimations().length &&
						el.querySelector('.front')!.getBoundingClientRect().width > 150
				)
			)
			.toBe(true);
	};
	await expect(caption).toContainText(three[0].title);
	await expect(page.locator('li button')).toHaveCount(three.length - 3);
	// The tilted book stays clear of its caption.
	await expect(page.locator('.hero .front')).toBeVisible();
	const overlap = await page.evaluate(() => {
		const faces = [...document.querySelectorAll('.hero .face')];
		const bottom = Math.max(...faces.map((face) => face.getBoundingClientRect().bottom));
		return bottom - document.querySelector('.hero .caption')!.getBoundingClientRect().top;
	});
	expect(overlap).toBeLessThan(8); // it floats 7px down

	await carousel.getByRole('button', { name: 'Next book' }).click();
	await arrives(three[1]);
	await expect(page.locator('.hero .front canvas')).toHaveClass(/printed/);
	await carousel.getByRole('button', { name: three[0].title }).click();
	await arrives(three[0]);
	// Around the corner to the last one.
	await carousel.getByRole('button', { name: 'Previous book' }).click();
	await arrives(three[2]);

	// A swipe turns it without opening the book; a click opens it.
	const box = (await page.locator('.turning').boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width / 2 + 60, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 - 60, y, { steps: 5 });
	await page.mouse.up();
	await arrives(three[0]);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.mouse.click(box.x + box.width / 2, y);
	await expect(page.getByRole('dialog')).toHaveAttribute(
		'aria-label',
		`${three[0].title} by ${three[0].author}`
	);
});

test('one book on the go needs no carousel', async ({ page }) => {
	const one = books.map((book, i) => ({ ...book, reading: i === 0 }));
	await page.route('https://books.r2.frandika.com/books.json', (route) =>
		reply(route, JSON.stringify(one))
	);
	await page.goto('/book');
	await expect(page.locator('.hero .caption')).toContainText(one[0].title);
	await expect(page.locator('.carousel')).toHaveCount(0);
});

test('a rating between two stars goes on the lower shelf, first', async ({ page }) => {
	const target = read.filter((book) => book.rating === 4).at(-1)!;
	const worst = read.find((book) => book !== target)!;
	const list = books.map((book) => ({
		...book,
		rating:
			book === target
				? 4.5
				: book === worst
					? 0.5
					: book.rating && Math.max(1, Math.floor(book.rating))
	}));
	await page.route('https://books.r2.frandika.com/books.json', (route) =>
		reply(route, JSON.stringify(list))
	);
	await page.goto('/book');
	await loaderGone(page);
	const first = page
		.locator('section', { hasText: 'Really liked it' })
		.locator('li button')
		.first();
	await expect(first).toHaveAttribute('aria-label', `${target.title} by ${target.author}`);
	const last = page.locator('section', { hasText: 'Did not like it' }).locator('li button').last();
	await expect(last).toHaveAttribute('aria-label', `${worst.title} by ${worst.author}`);
	await expect(page.locator('li button')).toHaveCount(read.length);
	await first.click();
	const stars = page.getByRole('dialog').getByRole('img', { name: '4.5 out of 5 stars' });
	await expect(stars).toContainText('4.5');
	const share = await stars.evaluate(
		(el) =>
			el.querySelector('.full')!.getBoundingClientRect().width /
			el.querySelector('.stars')!.getBoundingClientRect().width
	);
	expect(share).toBeCloseTo(0.9, 2);
});

test('books in the carousel never touch as they change, even with quick taps', async ({ page }) => {
	const four = books.map((book, i) => ({ ...book, reading: i < 4 }));
	await page.route('https://books.r2.frandika.com/books.json', (route) =>
		reply(route, JSON.stringify(four))
	);
	await page.goto('/book');
	await loaderGone(page);
	await expect(page.locator('.hero .front canvas')).toHaveClass(/printed/);
	const seen = await page.evaluate(async () => {
		const next = document.querySelector<HTMLElement>('.carousel [aria-label="Next book"]')!;
		const taps = [0, 80, 160].map((ms) => setTimeout(() => next.click(), ms));
		const result = { most: 0, moving: 0 };
		const start = performance.now();
		while (performance.now() - start < 1800) {
			await new Promise(requestAnimationFrame);
			const widths = [...document.querySelectorAll('.turning button')].map((book) =>
				Math.max(...[...book.querySelectorAll('.face')].map((f) => f.getBoundingClientRect().width))
			);
			if (document.querySelector('.turning button')?.getAnimations().length) result.moving++;
			result.most = Math.max(result.most, widths.filter((width) => width > 2).length);
		}
		taps.forEach(clearTimeout);
		return result;
	});
	expect(seen.moving, 'frames in which a book was moving').toBeGreaterThan(3);
	expect(seen.most, 'books visible at once').toBe(1);
	// Three taps, three books further.
	await expect(page.locator('.hero .caption')).toContainText(four[3].title);
});
