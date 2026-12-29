// The shape of the list. The page checks what it gets from R2 with this, and
// scripts/books.mjs what it is about to write, so it has no imports.

/** Written by scripts/books.mjs. */
export type Book = {
	id: string;
	title: string;
	author: string;
	rating: number | null;
	reading: boolean;
	pages: number | null;
	/** Everyone's rating on Goodreads, and the start of its description. */
	average: number | null;
	about: string;
	/** Of the cover: width / height, and how dark it is overall (0 to 1). */
	ratio: number;
	dark: number;
};

const text = (value: unknown) => typeof value === 'string' && value.length < 1000;
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const orNull = (value: unknown) => value === null || number(value);

function isBook(value: unknown): value is Book {
	if (typeof value !== 'object' || value === null) return false;
	const book = value as Record<keyof Book, unknown>;
	return (
		text(book.id) &&
		/^\d+$/.test(book.id as string) &&
		text(book.title) &&
		text(book.author) &&
		text(book.about) &&
		typeof book.reading === 'boolean' &&
		(book.rating === null ||
			(number(book.rating) && (book.rating as number) > 0 && (book.rating as number) <= 5)) &&
		orNull(book.pages) &&
		orNull(book.average) &&
		number(book.ratio) &&
		number(book.dark)
	);
}

export function isBookList(value: unknown): value is Book[] {
	return (
		Array.isArray(value) &&
		value.length > 0 &&
		value.length <= 500 &&
		value.every(isBook) &&
		new Set(value.map(({ id }) => id)).size === value.length
	);
}
