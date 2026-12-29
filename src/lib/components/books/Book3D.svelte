<script lang="ts">
	import { printCover, shortTitle, thickness, type Book } from '#lib/books.ts';

	/** A whole book, turned by the `transform` its parent sets on it. */
	let { book, height }: { book: Book; height: number } = $props();

	const width = $derived(height * Math.min(0.8, Math.max(0.58, book.ratio)));
	const depth = $derived(height * thickness(book));
	let cover = $state<'loading' | 'printed' | 'missing'>('loading');

	const print = (canvas: HTMLCanvasElement) => {
		let current = true;
		let printed = false;
		const start = async () => {
			if (printed) return;
			cover = 'loading';
			printed = await printCover(canvas, book.id, Math.max(2.6, height / 110));
			if (current) cover = printed ? 'printed' : 'missing';
		};
		start();
		// Without a connection the first time, the cover comes when it is back.
		window.addEventListener('online', start);
		return () => {
			current = false;
			window.removeEventListener('online', start);
		};
	};
</script>

<div
	class={['book', { dark: book.dark > 0.5 }]}
	style:--w="{width}px"
	style:--h="{height}px"
	style:--d="{depth}px"
>
	<div class="face back"></div>
	<div class="face pages top"></div>
	<div class="face pages bottom"></div>
	<div class="face pages edge"></div>
	<div class="face spine">
		<span class="spine-title">{shortTitle(book)}</span>
		<span class="spine-author">{book.author}</span>
	</div>
	<div class="face front">
		{#if cover === 'loading'}<span class="loading"></span>{/if}
		{#if cover === 'missing'}<span class="plain">{shortTitle(book)}</span>{/if}
		{#key `${book.id} ${height}`}
			<canvas class={{ printed: cover === 'printed' }} aria-hidden="true" {@attach print}></canvas>
		{/key}
	</div>
</div>

<style>
	.book {
		--board: #e9e7e0;
		--on-board: var(--ink);
		position: relative;
		width: var(--w);
		height: var(--h);
		transform-style: preserve-3d;
	}

	.dark {
		--board: #1b1b19;
		--on-board: var(--paper);
	}

	.face {
		position: absolute;
		left: 50%;
		top: 50%;
		box-sizing: border-box;
		backface-visibility: hidden;
		background: var(--board);
		color: var(--on-board);
	}

	.front,
	.back {
		width: var(--w);
		height: var(--h);
		margin: calc(var(--h) / -2) 0 0 calc(var(--w) / -2);
		outline: 1px solid rgba(17, 17, 16, 0.5);
		outline-offset: -1px;
	}

	.front {
		overflow: hidden;
		background: #f8f7f3;
		transform: translateZ(calc(var(--d) / 2));
	}

	/* The groove beside the spine, and light falling across the board. */
	.front::after {
		content: '';
		position: absolute;
		inset: 0;
		background:
			linear-gradient(
				to right,
				rgba(17, 17, 16, 0.3) 0,
				rgba(255, 255, 255, 0.3) 2%,
				rgba(17, 17, 16, 0.32) 4.5%,
				rgba(255, 255, 255, 0.14) 6.5%,
				transparent 9%
			),
			linear-gradient(115deg, rgba(255, 255, 255, 0.16), transparent 45%, rgba(17, 17, 16, 0.16));
	}

	.back {
		transform: rotateY(180deg) translateZ(calc(var(--d) / 2));
	}

	.spine {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1em;
		width: var(--d);
		height: var(--h);
		margin: calc(var(--h) / -2) 0 0 calc(var(--d) / -2);
		padding: calc(var(--h) * 0.05) 0;
		writing-mode: vertical-rl;
		font-family: var(--font-serif);
		font-size: min(calc(var(--d) * 0.5), calc(var(--h) * 0.06));
		line-height: 1;
		white-space: nowrap;
		outline: 1px solid rgba(17, 17, 16, 0.5);
		outline-offset: -1px;
		background-image: linear-gradient(
			to right,
			rgba(17, 17, 16, 0.24),
			rgba(255, 255, 255, 0.12) 45%,
			rgba(17, 17, 16, 0.16)
		);
		transform: rotateY(-90deg) translateZ(calc(var(--w) / 2));
	}

	.spine-title {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.spine-author {
		flex-shrink: 0;
		font-size: 0.68em;
		opacity: 0.75;
	}

	/* The paper block, set in a little from the boards. */
	.pages {
		--inset: calc(var(--h) * 0.012);
		background: repeating-linear-gradient(to right, #fbfaf6 0 1px, #cfcdc5 1px 2.5px);
	}

	.edge {
		width: calc(var(--d) - 4px);
		height: calc(var(--h) - var(--inset) * 2);
		margin: calc(var(--h) / -2 + var(--inset)) 0 0 calc(var(--d) / -2 + 2px);
		transform: rotateY(90deg) translateZ(calc(var(--w) / 2 - var(--inset)));
	}

	.top,
	.bottom {
		width: calc(var(--w) - var(--inset));
		height: calc(var(--d) - 4px);
		margin: calc(var(--d) / -2 + 2px) 0 0 calc(var(--w) / -2);
		background: repeating-linear-gradient(to bottom, #fbfaf6 0 1px, #cfcdc5 1px 2.5px);
	}

	.top {
		transform: rotateX(90deg) translateZ(calc(var(--h) / 2 - var(--inset)));
	}

	.bottom {
		transform: rotateX(-90deg) translateZ(calc(var(--h) / 2 - var(--inset)));
	}

	/* An empty halftone screen, breathing. Not shown at all for a quick load. */
	.loading {
		position: absolute;
		inset: 0;
		background:
			radial-gradient(circle, var(--ink) 1.3px, transparent 1.7px) 0 0 / 8px 8px,
			radial-gradient(circle, var(--ink) 1.3px, transparent 1.7px) 4px 4px / 8px 8px;
		opacity: 0;
		animation: breathe 1.6s ease-in-out 0.15s infinite alternate;
	}

	@keyframes breathe {
		from {
			opacity: 0.12;
		}
		to {
			opacity: 0.5;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.loading {
			opacity: 0.3;
			animation: none;
		}
	}

	.plain {
		position: absolute;
		inset: 12% 10% auto 14%;
		font-family: var(--font-serif);
		font-size: calc(var(--w) * 0.13);
		line-height: 1;
		color: var(--ink);
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		color: var(--ink);
		opacity: 0;
		transition: opacity 0.4s ease;
	}

	canvas.printed {
		opacity: 1;
	}
</style>
