import { isBookList, type Book } from '#lib/bookList.ts';
import data from '#lib/data/books.json';
// Vite only reads `?url` on a relative path.
import coversUrl from './data/covers.json?url';

// The daily copy (.github/workflows/books.yml). The one in the repository is in the
// server's HTML, and stays when this one can't be had.
const LIVE = 'https://books.r2.frandika.com';

const SHELVES: [number | null, string][] = [
	[5, 'It was amazing'],
	[4, 'Really liked it'],
	[3, 'Liked it'],
	[2, 'It was ok'],
	[1, 'Did not like it'],
	[null, 'Not rated']
];

export type { Book };

function arrange(all: Book[]) {
	const reading = all.filter((book) => book.reading);
	const shelves = SHELVES.map(([rating, name]) => ({
		rating,
		name,
		// A 4.5 stands on the 4-star shelf, before the plain 4s, and a 0.5 on the last one.
		books: all
			.filter(
				(book) => !book.reading && (book.rating && Math.max(1, Math.floor(book.rating))) === rating
			)
			.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
	})).filter(({ books }) => books.length);
	/** In the order they stand on the page. */
	const books = [...reading, ...shelves.flatMap((shelf) => shelf.books)];
	return { reading, shelves, books };
}

export const saved = arrange(data);

/** Today's books, or null if they are the saved ones or can't be had. */
export async function latest() {
	try {
		const response = await fetch(`${LIVE}/books.json`, { signal: AbortSignal.timeout(5000) });
		const all: unknown = response.ok ? await response.json() : null;
		if (!isBookList(all)) return null;
		return JSON.stringify(all) === JSON.stringify(data) ? null : arrange(all);
	} catch {
		return null;
	}
}

export const shortTitle = ({ title }: Book) => title.split(/: | \(/)[0];
export const bookUrl = ({ id }: Book) => `https://www.goodreads.com/book/show/${id}`;
/** Thickness as a share of the book's height. */
export const thickness = ({ pages }: Book) =>
	Math.min(0.3, Math.max(0.085, (pages ?? 250) / 3600 + 0.035));

// The covers: 4 bits of darkness per cell, printed as halftone dots.
const GRID = { width: 64, height: 96 };
const LENGTH = (GRID.width * GRID.height) / 2;
const loading = new Map<string, Promise<Record<string, unknown>>>();

function loadCovers(url: string) {
	const started =
		loading.get(url) ??
		fetch(url, { signal: AbortSignal.timeout(20_000) })
			.then((response) => {
				if (!response.ok) throw new Error(String(response.status));
				return response.json();
			})
			.then((covers) => covers ?? {})
			.catch(() => {
				loading.delete(url); // The next book tries again.
				return {};
			});
	loading.set(url, started);
	return started;
}

/** The site's own covers have nearly every book; R2's also have the newest. */
async function coverOf(id: string) {
	for (const url of [coversUrl, `${LIVE}/covers.json`]) {
		const dots = (await loadCovers(url))[id];
		if (typeof dots !== 'string') continue;
		try {
			const bytes = Uint8Array.from(atob(dots), (char) => char.charCodeAt(0));
			if (bytes.length === LENGTH) return bytes;
		} catch {
			// Not base64.
		}
	}
	return null;
}

/** Prints a book's cover over the whole canvas. `pitch` is the dots' spacing in px. */
export async function printCover(canvas: HTMLCanvasElement, id: string, pitch: number) {
	const bytes = await coverOf(id);
	const { clientWidth: width, clientHeight: height } = canvas;
	const ctx = canvas.getContext('2d');
	if (!bytes || !ctx || !width || !height) return false;

	const cell = (x: number, y: number) => {
		const i =
			Math.min(GRID.height - 1, Math.max(0, y)) * GRID.width +
			Math.min(GRID.width - 1, Math.max(0, x));
		return i % 2 ? bytes[i >> 1] & 15 : bytes[i >> 1] >> 4;
	};
	// Fills the canvas like object-fit: cover.
	const scale = Math.max(width / GRID.width, height / GRID.height);
	const left = (GRID.width - width / scale) / 2;
	const top = (GRID.height - height / scale) / 2;
	const darkness = (px: number, py: number) => {
		const x = px / scale + left - 0.5;
		const y = py / scale + top - 0.5;
		const x0 = Math.floor(x);
		const y0 = Math.floor(y);
		const fx = x - x0;
		const fy = y - y0;
		return (
			((cell(x0, y0) * (1 - fx) + cell(x0 + 1, y0) * fx) * (1 - fy) +
				(cell(x0, y0 + 1) * (1 - fx) + cell(x0 + 1, y0 + 1) * fx) * fy) /
			15
		);
	};

	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	canvas.width = Math.round(width * dpr);
	canvas.height = Math.round(height * dpr);
	ctx.scale(dpr, dpr);
	ctx.fillStyle = getComputedStyle(canvas).color;
	ctx.beginPath();
	// A 45° screen, dot area in proportion to darkness.
	const step = pitch * Math.SQRT1_2;
	for (let row = 0; row * step < height + pitch; row++) {
		for (let x = row % 2 ? step : 0; x < width + pitch; x += step * 2) {
			const y = row * step;
			const dark = darkness(x, y);
			if (dark < 0.04) continue;
			const r = pitch * Math.sqrt(dark / Math.PI) * 1.12;
			ctx.moveTo(x + r, y);
			ctx.arc(x, y, r, 0, Math.PI * 2);
		}
	}
	ctx.fill();
	return true;
}
