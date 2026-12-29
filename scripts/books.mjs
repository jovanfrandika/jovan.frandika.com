// Updates the books from Goodreads. .github/workflows/books.yml runs it daily for the
// copy on R2; `pnpm books` updates the copy in the repository. Takes a folder.
//
// Goodreads has no API and dropped its RSS feeds in October 2026; what is left are
// the widgets it offers for showing a shelf on your own site. They have no reading
// dates, and at most 100 books. The average rating, the page count (for
// the spine's thickness) and the start of the description come from its search box.
// Covers are kept as small grids of darkness, not as pictures: the page prints them
// as halftone dots.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { isBookList } from '../src/lib/bookList.ts';

const USER = '188037690';
const DATA = process.argv[2]
	? pathToFileURL(resolve(process.argv[2]) + '/')
	: new URL('../src/lib/data/', import.meta.url);
const COVER = { width: 64, height: 96 };
const COVER_LENGTH = Math.ceil((COVER.width * COVER.height) / 2 / 3) * 4; // in base64

async function get(url) {
	const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
	if (!response.ok) throw new Error(`${response.status} for ${url}`);
	return response;
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (text) =>
	text
		.replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&(\w+);/g, (all, name) => entities[name] ?? all)
		.replace(/\s+/g, ' ')
		.trim();

/** The widgets are scripts that write HTML: undo the string escapes. */
async function widget(path) {
	const script = await (await get(`https://www.goodreads.com/review/${path}`)).text();
	return script.replace(/\\n/g, '\n').replace(/\\(["'/])/g, '$1');
}

/** Adds up the five stars as drawn, because half ones have no words with them. */
function stars(html) {
	let sum = 0;
	for (const [, kind] of html.matchAll(/red_star_(\w+)\.png/g))
		sum += kind === 'active' ? 1 : (parseInt(kind) || 0) / 100; // "50pct", "inactive"
	return sum || null;
}

/** Books in a widget's HTML, in its order. The id is in the cover's address. */
function parse(html) {
	return [...html.matchAll(/<img alt="([^"]*)"[^>]*src="(https:\/\/i\.[^"]+)"/g)].map(
		(match, i, all) => {
			const rest = html.slice(match.index, all[i + 1]?.index);
			return {
				id: match[2].match(/\/(\d+)\.[^/]*$/)?.[1],
				title: decode(match[1]).replace(/\s*\([^)]*#[^)]*\)$/, ''),
				author: decode(rest.match(/\/author\/show\/[^>]*>([^<]+)/)?.[1] ?? ''),
				rating: stars(rest),
				// Without the size in its name, it is the full picture.
				image: match[2].replace(/\._[^/]*_(?=\.\w+$)/, '')
			};
		}
	);
}

// Where Goodreads' text starts with notes about editions and never gets to the book.
const ABOUT = {
	41733839:
		'Jay Gatsby gives the most lavish parties on Long Island, all in the hope that Daisy Buchanan, the woman he lost, will one day walk in.',
	141270:
		'Arsène Lupin, the gentleman thief of Belle Époque Paris, robs the rich, slips out of prison and runs rings around the police.'
};

/** Goodreads' description, which it cuts at about 170 letters, as plain text. */
function plain(html) {
	const text = html
		// A note to librarians is a paragraph of its own.
		.replace(/^\s*<i>[^]*?<\/i>\s*(<br\s*\/?>\s*)+/i, (note) =>
			/librarian|alternat|cover edition/i.test(note) ? '' : note
		)
		.replace(/<br\s*\/?>/gi, ' ')
		.replace(/<[^>]*>/g, '');
	return decode(text).replace(/^[.\s]+/, '');
}

/** What the search box on Goodreads answers for this very edition. */
async function details({ id, title, author }) {
	const short = title.split(/[:(]/)[0].trim();
	for (const q of [`${short} ${author}`, short]) {
		const query = new URLSearchParams({ format: 'json', q });
		const found = await (await get(`https://www.goodreads.com/book/auto_complete?${query}`)).json();
		const match = found.find((book) => book.bookId === id);
		if (match)
			return {
				author: decode(match.author.name),
				pages: match.numPages || null,
				average: Number(match.avgRating) || null,
				about: ABOUT[id] ?? plain(match.description?.html ?? '')
			};
	}
	throw new Error('not in the search results');
}

/** Darkness from 0 to 15 per cell, two cells to a byte. */
async function cover(url) {
	const image = Buffer.from(await (await get(url)).arrayBuffer());
	const { width, height } = await sharp(image).metadata();
	const grey = await sharp(image)
		.flatten({ background: '#fff' })
		.resize(COVER.width, COVER.height, { fit: 'fill' })
		.greyscale()
		.normalise()
		.raw()
		.toBuffer();
	const cells = Buffer.alloc(grey.length / 2);
	let sum = 0;
	grey.forEach((value, i) => {
		const dark = Math.round((1 - value / 255) * 15);
		sum += dark;
		cells[i >> 1] |= i % 2 ? dark : dark << 4;
	});
	return {
		dots: cells.toString('base64'),
		ratio: Math.round((width / height) * 1000) / 1000,
		dark: Math.round((sum / grey.length / 15) * 100) / 100
	};
}

const read = async (name, fallback) => {
	try {
		return JSON.parse(await readFile(new URL(name, DATA), 'utf8'));
	} catch {
		return fallback;
	}
};
const write = (name, value) =>
	writeFile(new URL(name, DATA), JSON.stringify(value, null, '\t') + '\n');

const before = await read('books.json', []);
const old = isBookList(before) ? before : [];
const oldCovers = (await read('covers.json', {})) ?? {};
const known = new Map(old.map((book) => [book.id, book]));

const now = parse(await widget(`grid_widget/${USER}.x?num_books=20&shelf=currently-reading`));
const done = parse(
	await widget(
		`custom_widget/${USER}.x?num_books=100&shelf=read&show_title=1&show_author=1&show_rating=1&show_cover=1`
	)
);
const found = [...now.map((b) => ({ ...b, reading: true })), ...done].filter(
	(book, i, all) => book.id && all.findIndex(({ id }) => id === book.id) === i
);
// A changed or broken widget must not empty the shelf.
if (!done.length || found.length < old.length * 0.8)
	throw new Error(`Goodreads listed ${found.length} books, ${old.length} before. Kept those.`);

async function complete({ image, ...book }) {
	const before = known.get(book.id);
	let more = before ?? {};
	try {
		more = await details(book);
		// Averages move a little every day: not worth an update each time.
		if (before && Math.abs(before.average - more.average) < 0.02) more.average = before.average;
	} catch (error) {
		console.warn(`No details for ${book.title}: ${error.message}`);
	}
	const dots = oldCovers[book.id];
	let drawn = before && dots?.length === COVER_LENGTH ? { ...before, dots } : null;
	try {
		drawn ??= await cover(image);
	} catch (error) {
		console.warn(`No cover for ${book.title}: ${error.message}`);
	}
	if (!before) console.log(`+ ${book.title}`);
	return {
		id: book.id,
		title: book.title,
		author: book.author || more.author || '',
		rating: book.rating,
		reading: !!book.reading,
		pages: more.pages ?? null,
		average: more.average ?? null,
		about: more.about ?? '',
		ratio: drawn?.ratio ?? 0.66,
		dark: drawn?.dark ?? 0.5,
		dots: drawn?.dots
	};
}

const books = [];
const covers = {};
// A few at a time: quick, without leaning on Goodreads.
for (let i = 0; i < found.length; i += 4) {
	for (const { dots, ...book } of await Promise.all(found.slice(i, i + 4).map(complete))) {
		books.push(book);
		if (dots) covers[book.id] = dots;
	}
}
// The page would refuse a malformed list. Stop here, so that the last good one stays.
if (!isBookList(books)) throw new Error('The new list is malformed. Kept the old one.');
for (const [id, dots] of Object.entries(covers))
	if (dots.length !== COVER_LENGTH) throw new Error(`The cover of ${id} is malformed.`);
await write('books.json', books);
await write('covers.json', covers);
console.log(`${books.length} books`);
