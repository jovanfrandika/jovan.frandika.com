<script lang="ts">
	import { onMount } from 'svelte';
	import { cubicIn, cubicOut } from 'svelte/easing';
	import { page } from '$app/state';
	import { pushState, replaceState } from '$app/navigation';
	import Book3D from '#lib/components/books/Book3D.svelte';
	import BookStage from '#lib/components/books/BookStage.svelte';
	import Stars from '#lib/components/books/Stars.svelte';
	import { latest, printCover, saved, shortTitle, thickness, type Book } from '#lib/books.ts';

	let library = $state.raw(saved);
	const { reading, shelves, books } = $derived(library);
	// The large book: the one being read, or a carousel of them.
	let chosen = $state<string>();
	const at = $derived(
		Math.max(
			0,
			reading.findIndex((book) => book.id === chosen)
		)
	);
	const hero = $derived(reading[at] ?? shelves[0].books[0]);
	const read = $derived(books.length - reading.length);

	// The open book is in the browser's history, so "back" puts it back.
	const open = $derived(books.find((book) => book.id === page.state.book)?.id);

	const standing = new Map<string, HTMLElement>();
	const stand = (id: string) => (element: HTMLElement) => {
		standing.set(id, element);
		return () => void standing.delete(id);
	};
	function placeOf(id: string) {
		const box = standing.get(id)?.getBoundingClientRect();
		return box && box.bottom > 0 && box.top < window.innerHeight ? box : null;
	}

	// Like a real shelf: no two books quite the same height, always the same ones.
	const size = (book: Book) => {
		const height = 172 + (Number(book.id) % 7) * 6;
		const depth = Math.round(height * thickness(book));
		const title = shortTitle(book);
		const text = Math.min(depth * 0.58, (height - 26) / (title.length * 0.4), 24);
		const width = Math.round(height * Math.min(0.8, Math.max(0.58, book.ratio)));
		return `--h: ${height}px; --w: ${width}px; --d: ${depth}px; --text: ${Math.max(8.5, text).toFixed(1)}px`;
	};
	const tone = ({ dark }: Book) => (dark > 0.58 ? 'ink' : dark > 0.36 ? 'screen' : 'paper');

	// The book leaning out under the pointer: only then is its cover printed.
	let leaning = $state<string | null>(null);
	const cover = (id: string) => (canvas: HTMLCanvasElement) => void printCover(canvas, id, 2.6);

	// The next book is only put on the page once the last one has left it, so they
	// can't meet, however slow the device.
	let direction = 1;
	let still = false;
	let turning = false;
	let wanted: number | null = null;
	let leaving = $state.raw<Book | null>(null);
	const front = $derived(leaving ?? hero);
	function show(index: number, towards = Math.sign(index - at)) {
		if (turning) {
			wanted = index; // The last tap wins, once this turn is over.
			return;
		}
		index = (index + reading.length) % reading.length;
		if (index === at) return;
		direction = towards;
		turning = true;
		leaving = hero;
		chosen = reading[index].id;
	}
	const step = (by: number) => show((wanted ?? at) + by, by);
	function arrived() {
		turning = false;
		if (wanted !== null) show(wanted);
		wanted = null;
	}

	/** Off to one side, or in from the other. No fading: opacity would flatten the book.
	 * Scaled in depth too, or a sliver of it stays. */
	const tumble = (_: Element, { out }: { out: boolean }) => {
		const side = out ? -direction : direction;
		return {
			duration: still ? 0 : out ? 260 : 420,
			easing: out ? cubicIn : cubicOut,
			css: (t: number, u: number) =>
				`transform: translateX(${side * u * 55}%) scale3d(${t}, ${t}, ${t}) rotateY(${side * u * 130}deg)`
		};
	};

	// A sideways swipe turns the carousel; it must not also open the book.
	let from: number | null = null;
	let swiped = false;
	function letGo(event: PointerEvent) {
		const moved = from === null ? 0 : event.clientX - from;
		from = null;
		swiped = reading.length > 1 && Math.abs(moved) > 40;
		if (swiped) step(-Math.sign(moved));
	}

	let main: HTMLElement | null = null;
	let heroStage: HTMLElement;
	let heroH = $state(0);
	let nudged = $state<string | null>(null);

	onMount(() => {
		latest().then((newer) => (library = newer ?? library));
		main = heroStage.closest('main');
		// Tilted, it takes about an eighth more than its height.
		const room = heroStage.firstElementChild!;
		heroH = Math.round(Math.min(room.clientWidth * 0.95, room.clientHeight * 0.86, 440));
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (still) return;

		// The large book tumbles as the page scrolls past it.
		const turn = () => heroStage.style.setProperty('--turn', String(main?.scrollTop ?? 0));
		main?.addEventListener('scroll', turn, { passive: true });

		// Now and then a book on the shelf stirs.
		const timer = setInterval(() => {
			const seen = document.hidden || open ? [] : [...standing.keys()].filter(placeOf);
			nudged = seen[Math.floor(Math.random() * seen.length)] ?? null;
		}, 2600);
		return () => {
			main?.removeEventListener('scroll', turn);
			clearInterval(timer);
		};
	});
</script>

<svelte:head>
	<title>Jovan Frandika — Books</title>
	<meta
		name="description"
		content="The books Jovan Frandika has read, on a shelf, with a star rating for each: from Kafka and Dostoevsky to Designing Data-Intensive Applications."
	/>
	<link rel="canonical" href="https://jovan.frandika.com/book" />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://jovan.frandika.com/book" />
	<meta property="og:title" content="Jovan Frandika — Books" />
	<meta property="og:description" content="The books Jovan Frandika has read, on a shelf." />
	<meta property="og:site_name" content="Jovan Frandika" />
	<meta property="og:image" content="https://jovan.frandika.com/og.png" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<div class="books-page">
	<header>
		<div class="words">
			<p class="colophon">{read} read{reading.length ? `, ${reading.length} on the go` : ''}</p>
			<h1 class="display">Books</h1>
			<p class="intro">
				Everything I've finished, best first. Take one off the shelf and turn it around.
			</p>
		</div>
		<div class={['hero', { several: reading.length > 1 }]} bind:this={heroStage}>
			<!-- Swiping is a shortcut for the buttons below. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="turning"
				onpointerdown={(event) => (from = event.clientX)}
				onpointerup={letGo}
				onpointercancel={() => (from = null)}
			>
				{#if !leaving}
					<button
						class={{ away: open === front.id }}
						aria-label="{front.title} by {front.author}{front.reading ? ', reading now' : ''}"
						onclick={() => {
							if (!swiped) pushState('', { book: front.id });
							swiped = false;
						}}
						in:tumble={{ out: false }}
						out:tumble={{ out: true }}
						onoutroend={() => (leaving = null)}
						onintroend={arrived}
					>
						<span class="tumble"
							>{#if heroH}<Book3D book={front} height={heroH} />{/if}</span
						>
					</button>
				{/if}
			</div>
			<div class="caption" aria-live="polite">
				<span class="colophon">{hero.reading ? 'Reading now' : 'A favourite'}</span>
				{hero.title}, {hero.author}
			</div>
			{#if reading.length > 1}
				<div class="carousel" role="group" aria-label="Books I'm reading">
					<button class="arrow" aria-label="Previous book" onclick={() => step(-1)}>←</button>
					{#each reading as book, i (book.id)}
						<button
							class="dot"
							aria-label={book.title}
							aria-current={i === at ? 'true' : undefined}
							onclick={() => show(i)}
						></button>
					{/each}
					<button class="arrow" aria-label="Next book" onclick={() => step(1)}>→</button>
				</div>
			{/if}
		</div>
	</header>

	<div class="shelves">
		{#each shelves as shelf (shelf.name)}
			<section>
				<div class="label">
					<h2>{shelf.name}</h2>
					{#if shelf.rating}<Stars rating={shelf.rating} />{/if}
				</div>
				<ul>
					{#each shelf.books as book (book.id)}
						<li>
							<button
								class={[tone(book), { away: open === book.id, nudged: nudged === book.id }]}
								style={size(book)}
								aria-label="{book.title} by {book.author}"
								onclick={() => pushState('', { book: book.id })}
								onpointerenter={() => (leaning = book.id)}
								onfocus={() => (leaning = book.id)}
								{@attach stand(book.id)}
							>
								<span class="mini">
									<span class="top"></span>
									<span class="side"
										>{#if leaning === book.id}<canvas {@attach cover(book.id)}></canvas>{/if}</span
									>
									<span class="spine"><span>{shortTitle(book)}</span></span>
								</span>
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
</div>

{#if open}
	<BookStage
		id={open}
		{books}
		{placeOf}
		onchange={(id) => {
			replaceState('', { book: id });
			if (reading.some((book) => book.id === id)) chosen = id;
		}}
		onclose={() => history.back()}
	/>
{/if}

<style>
	.books-page {
		--row: 15.5rem;
		box-sizing: border-box;
		max-width: 1080px;
		margin: 0 auto;
		padding: 0 1.25rem 5rem;
		overflow: hidden;
	}

	header {
		display: grid;
		align-items: center;
		min-height: calc(100svh - var(--nav-h) - 5rem);
	}

	.words {
		padding-top: 2.5rem;
	}

	h1 {
		margin-top: 0.4rem;
		font-size: clamp(4.4rem, 15vw, 10rem);
	}

	.words .colophon,
	.caption .colophon {
		margin: 0;
	}

	.intro {
		max-width: 34ch;
		margin: 1.2rem 0 0;
		line-height: 1.6;
		color: var(--muted);
	}

	.hero {
		--turn: 0;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto auto;
		justify-items: center;
		height: clamp(22rem, 62svh, 38rem);
		perspective: 1500px;
	}

	.turning {
		display: grid;
		width: 100%;
		min-height: 0;
		transform-style: preserve-3d;
	}

	/* Room for the arrows, so that the book keeps its size. */
	.several {
		height: calc(clamp(22rem, 62svh, 38rem) + 3rem);
	}

	.several .turning {
		touch-action: pan-y;
		user-select: none;
		-webkit-user-select: none;
	}

	.turning button {
		grid-area: 1 / 1;
		display: grid;
		place-items: center;
		width: 100%;
		padding: 0;
		background: none;
		border: none;
		transform-style: preserve-3d;
		cursor: pointer;
	}

	.tumble {
		display: block;
		transform-style: preserve-3d;
		transform: rotateZ(calc(-9deg - var(--turn) * 0.05deg))
			rotateX(calc(14deg + var(--turn) * 0.1deg)) rotateY(calc(32deg + var(--turn) * 0.04deg));
		animation: float 7s ease-in-out infinite;
	}

	@keyframes float {
		0%,
		100% {
			translate: 0 -5px;
		}
		50% {
			translate: 0 7px;
		}
	}

	.caption {
		margin: 0;
		font-size: 0.88rem;
		line-height: 1.5;
		text-align: center;
		/* Two lines of title, or the book would jump from one to the next. */
		min-height: 4.6em;
	}

	.caption .colophon {
		display: block;
	}

	.carousel {
		display: flex;
		align-items: center;
		justify-content: center;
		margin-top: 0.25rem;
	}

	.carousel button {
		display: grid;
		place-items: center;
		width: 28px;
		height: 44px;
		padding: 0;
		font-size: 1.1rem;
		color: var(--ink);
		background: none;
		border: none;
		cursor: pointer;
	}

	.carousel .arrow {
		width: 44px;
	}

	/* Halftone dots: the current one is printed larger. */
	.dot::before {
		content: '';
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--ink);
		transform: scale(0.4);
		transition: transform 0.3s ease;
	}

	.dot[aria-current]::before {
		transform: none;
	}

	section {
		margin-top: 3.5rem;
	}

	.label {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
	}

	h2 {
		margin: 0;
		font-family: var(--font-serif);
		font-size: 1.9rem;
		font-weight: 400;
		line-height: 1;
		color: var(--ink);
	}

	/* One background draws the boards under however many rows the books take: a
	   thin edge, then the front of the plank as a halftone. */
	ul {
		display: flex;
		flex-wrap: wrap;
		margin: 0;
		padding: 0 0.4rem;
		list-style: none;
		background:
			repeating-linear-gradient(
				to bottom,
				transparent 0 calc(var(--row) - 13px),
				var(--ink) calc(var(--row) - 13px) calc(var(--row) - 12px),
				transparent calc(var(--row) - 12px) calc(var(--row) - 1px),
				var(--ink) calc(var(--row) - 1px) var(--row)
			),
			repeating-linear-gradient(
				to bottom,
				var(--paper) 0 calc(var(--row) - 12px),
				transparent calc(var(--row) - 12px) var(--row)
			),
			radial-gradient(circle, var(--ink) 1px, transparent 1.25px) 0 0 / 4px 4px;
	}

	li {
		display: flex;
		align-items: flex-end;
		height: var(--row);
		padding-bottom: 13px;
		box-sizing: border-box;
		perspective: 620px;
		perspective-origin: 50% -30%;
	}

	li button {
		--board: #f8f7f3;
		--on-board: var(--ink);
		display: block;
		width: var(--d);
		height: var(--h);
		padding: 0;
		background: none;
		border: none;
		transform-style: preserve-3d;
		cursor: pointer;
	}

	.ink {
		--board: #1b1b19 !important;
		--on-board: var(--paper) !important;
	}

	.away {
		visibility: hidden;
	}

	.mini {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
		transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.mini > span {
		position: absolute;
		box-sizing: border-box;
		background-color: var(--board);
		border: 1px solid rgba(17, 17, 16, 0.75);
	}

	.spine {
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		font-family: var(--font-serif);
		font-size: var(--text);
		line-height: 1;
		color: var(--on-board);
		writing-mode: vertical-rl;
		white-space: nowrap;
		background-image: linear-gradient(
			to right,
			rgba(17, 17, 16, 0.2),
			rgba(255, 255, 255, 0.14) 40%,
			rgba(17, 17, 16, 0.14)
		);
	}

	.spine > span {
		max-height: calc(100% - 16px);
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Middling covers get a dot screen, with the title on a clear label. */
	.screen .spine {
		background-image: radial-gradient(circle, var(--ink) 0.95px, transparent 1.2px);
		background-size: 4px 4px;
	}

	.screen .spine > span {
		padding: 6px 2px;
		background: var(--board);
	}

	/* The top edge of the pages, and the cover once the book leans out. */
	.top {
		left: 0;
		bottom: 100%;
		width: 100%;
		height: var(--w);
		background: repeating-linear-gradient(to right, #fbfaf6 0 1px, #cfcdc5 1px 2.5px) !important;
		transform: rotateX(90deg);
		transform-origin: bottom;
	}

	.side {
		left: 100%;
		top: 0;
		width: var(--w);
		height: 100%;
		transform: rotateY(90deg);
		transform-origin: left;
	}

	.side canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		color: var(--ink);
		background: #f8f7f3;
	}

	.nudged .mini {
		transform: translateZ(26px) rotateX(-5deg);
	}

	li button:focus-visible .mini {
		transform: translateZ(60px) rotateY(-22deg);
	}

	@media (hover: hover) {
		li button:hover .mini {
			transform: translateZ(60px) rotateY(-22deg);
		}

		li:hover {
			z-index: 1;
		}
	}

	@media (min-width: 800px) {
		header {
			grid-template-columns: 1fr 1.1fr;
			gap: 2rem;
		}

		.words {
			padding: 0;
		}

		.shelves {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
			column-gap: 3rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tumble {
			animation: none;
		}

		.mini {
			transition: none;
		}
	}
</style>
