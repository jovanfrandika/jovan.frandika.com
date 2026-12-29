<script lang="ts">
	import { onMount } from 'svelte';
	import { bookUrl, printCover, shortTitle, type Book } from '#lib/books.ts';
	import Book3D from './Book3D.svelte';
	import Stars from './Stars.svelte';

	/**
	 * One book off the shelf, large and turned by hand, after press.stripe.com.
	 * It flies in from its place, tumbles away for the next one, and flies back.
	 */
	type Props = {
		id: string;
		books: Book[];
		/** Where a book stands on the page, if it can be seen. */
		placeOf: (id: string) => DOMRect | null;
		onchange: (id: string) => void;
		onclose: () => void;
	};
	let { id, books, placeOf, onchange, onclose }: Props = $props();

	const index = $derived(books.findIndex((book) => book.id === id));
	const book = $derived(books[index]);
	const before = $derived(books[index - 1]);
	const after = $derived(books[index + 1]);

	let dialog: HTMLDialogElement;
	let panel: HTMLDivElement;
	let holder: HTMLDivElement;
	let panelW = $state(0);
	let panelH = $state(0);
	const height = $derived(Math.round(Math.min(panelH * 0.74, panelW * 1.02, 620)));
	let shown = $state(false);

	// Position, size and the three turns, each on its own spring.
	type Pose = { x: number; y: number; s: number; rx: number; ry: number; rz: number };
	const REST: Pose = { x: 0, y: 0, s: 1, rx: 14, ry: 32, rz: -9 };
	const KEYS = ['x', 'y', 's', 'rx', 'ry', 'rz'] as const;
	const now: Pose = { ...REST };
	const speed: Pose = { x: 0, y: 0, s: 0, rx: 0, ry: 0, rz: 0 };
	let goal: Pose = { ...REST };
	const lean = { x: 0, y: 0 }; // towards the pointer
	let stiffness = 60;
	let still = false;
	let busy = false;
	let frame = 0;
	let last = 0;

	function place(t: number) {
		const float = still ? 0 : now.s;
		const rx = now.rx + lean.y * 6 + Math.sin(t / 1700) * 1.6 * float;
		const ry = now.ry + lean.x * 12 + Math.sin(t / 2300) * 2.4 * float;
		const y = now.y + Math.sin(t / 1400) * 5 * float;
		holder.style.transform = `translate(${now.x}px, ${y}px) scale(${now.s}) rotateZ(${now.rz}deg) rotateX(${rx}deg) rotateY(${ry}deg)`;
	}

	function tick(t: number) {
		// Small fixed steps: a slow frame must not throw the spring off.
		let left = Math.min(0.05, (t - (last || t)) / 1000);
		last = t;
		const friction = 2 * Math.sqrt(stiffness) * 0.86;
		while (left > 0) {
			const dt = Math.min(left, 1 / 120);
			for (const key of KEYS) {
				speed[key] += ((goal[key] - now[key]) * stiffness - speed[key] * friction) * dt;
				now[key] += speed[key] * dt;
			}
			left -= dt;
		}
		place(t);
		frame = requestAnimationFrame(tick);
	}

	const jump = (pose: Pose) => {
		Object.assign(now, pose);
		for (const key of KEYS) speed[key] = 0;
	};
	const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, still ? 0 : ms));

	/** Spine to the front, exactly over the book on the shelf. */
	function onShelf(): Pose {
		const from = placeOf(id);
		const to = panel.getBoundingClientRect();
		if (!from) return { ...REST, y: to.height, s: 0.6, rx: 60 };
		return {
			x: from.left + from.width / 2 - to.left - to.width / 2,
			y: from.top + from.height / 2 - to.top - to.height / 2,
			s: from.height / height,
			rx: 0,
			ry: 90,
			rz: 0
		};
	}

	async function close() {
		if (busy) return;
		busy = true;
		shown = false;
		stiffness = 150;
		goal = onShelf();
		await wait(430);
		onclose();
	}

	async function go(step: number) {
		const next = books[index + step];
		if (busy || !next) return;
		busy = true;
		const far = panelH * 1.15;
		stiffness = 90;
		goal = { ...REST, y: -step * far, rx: REST.rx + step * 70, rz: REST.rz - step * 45 };
		await wait(260);
		onchange(next.id);
		jump({ ...REST, y: step * far, rx: REST.rx - step * 80, rz: REST.rz + step * 50 });
		goal = { ...REST };
		stiffness = 60;
		if (still) jump(REST);
		await wait(240);
		busy = false;
	}

	onMount(() => {
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		dialog.showModal();
		dialog.focus(); // Not its first button.
		// The dialog has its size only from here on.
		panelW = panel.clientWidth;
		panelH = panel.clientHeight;
		const start = requestAnimationFrame(() => {
			if (!still) jump(onShelf());
			shown = true;
			if (still) place(0);
			else frame = requestAnimationFrame(tick);
		});
		return () => {
			cancelAnimationFrame(start);
			cancelAnimationFrame(frame);
			dialog.close();
		};
	});

	// Turned by hand. Without the loop (reduced motion) each move draws itself.
	let held: { x: number; y: number } | null = null;
	function onpointerdown(event: PointerEvent) {
		if (busy || event.button !== 0) return;
		held = { x: event.clientX, y: event.clientY };
		panel.setPointerCapture(event.pointerId);
	}
	function onpointermove(event: PointerEvent) {
		if (held) {
			stiffness = 140;
			goal.ry += (event.clientX - held.x) * 0.55;
			goal.rx = Math.max(-70, Math.min(70, goal.rx - (event.clientY - held.y) * 0.4));
			held = { x: event.clientX, y: event.clientY };
			if (still) {
				jump(goal);
				place(0);
			}
		} else if (event.pointerType === 'mouse' && !still) {
			lean.x = (event.clientX / window.innerWidth - 0.5) * 2;
			lean.y = (event.clientY / window.innerHeight - 0.5) * -2;
		}
	}
	const letGo = () => (held = null);

	let wheeled = 0;
	function onwheel(event: WheelEvent) {
		event.preventDefault();
		// One book per flick, however long the trackpad keeps coasting.
		if (event.timeStamp - wheeled < 700 || Math.abs(event.deltaY) < 12) return;
		wheeled = event.timeStamp;
		go(Math.sign(event.deltaY));
	}

	function onkeydown(event: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		go(step);
	}

	// Behind the book: its own cover, blown up until only the dots are left.
	const landscape = (canvas: HTMLCanvasElement) => {
		printCover(canvas, id, Math.max(9, panelW / 60));
	};
</script>

<dialog
	bind:this={dialog}
	class={{ shown }}
	tabindex="-1"
	aria-label="{book.title} by {book.author}"
	oncancel={(event) => {
		event.preventDefault();
		close();
	}}
	{onwheel}
	{onkeydown}
>
	<div class="strip">
		<button class="near" disabled={!before} onclick={() => go(-1)} aria-label="Previous book">
			{before ? shortTitle(before) : ''}
		</button>
		<h2 class="display">{shortTitle(book)}</h2>
		<button class="near" disabled={!after} onclick={() => go(1)} aria-label="Next book">
			{after ? shortTitle(after) : ''}
		</button>
	</div>
	<!-- Turning the book is a bonus: everything it shows is written below. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="panel"
		bind:this={panel}
		bind:clientWidth={panelW}
		bind:clientHeight={panelH}
		{onpointerdown}
		{onpointermove}
		onpointerup={letGo}
		onpointercancel={letGo}
	>
		{#if panelW}
			{#key `${id} ${panelW} ${panelH}`}
				<canvas class="landscape" aria-hidden="true" {@attach landscape}></canvas>
			{/key}
		{/if}
		<div class="holder" bind:this={holder} aria-hidden="true">
			{#if height > 0}<Book3D {book} {height} />{/if}
		</div>
	</div>
	<div class="foot">
		<p class="full">{book.title}</p>
		<p class="by">by {book.author}</p>
		{#if book.about}
			<p class="about" lang={/[぀-ヿ]/.test(book.about) ? 'ja' : undefined}>{book.about}</p>
		{/if}
		<dl>
			<div>
				<dt>My rating</dt>
				<dd>
					{#if book.reading}Reading now{:else if book.rating}<Stars
							rating={book.rating}
						/>{:else}Not rated{/if}
				</dd>
			</div>
			{#if book.average}
				<div>
					<dt>Goodreads average</dt>
					<dd>{book.average.toFixed(2)} <span aria-hidden="true">★</span></dd>
				</div>
			{/if}
		</dl>
		<div class="links">
			<a href={bookUrl(book)} target="_blank" rel="noreferrer noopener">More on Goodreads</a>
			<button onclick={close}>Put back</button>
		</div>
	</div>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		box-sizing: border-box;
		width: 100%;
		max-width: none;
		height: 100%;
		max-height: none;
		margin: 0;
		padding: 0.9rem 1rem calc(0.9rem + env(safe-area-inset-bottom));
		overflow: hidden;
		color: var(--ink);
		background: transparent;
		border: none;
		outline: none;
	}

	dialog[open] {
		display: grid;
		grid-template-rows: auto minmax(11rem, 1fr) auto;
		gap: 0.9rem;
	}

	dialog::backdrop {
		background: transparent;
	}

	/* Everything but the book fades: the book itself flies. */
	dialog::before {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--paper);
	}

	dialog::before,
	.strip,
	.landscape,
	.foot {
		opacity: 0;
		transition: opacity 0.35s ease;
	}

	.shown::before,
	.shown .strip,
	.shown .foot {
		opacity: 1;
	}

	.shown .landscape {
		opacity: 0.2;
	}

	.strip {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: baseline;
		gap: 1.5rem;
		white-space: nowrap;
	}

	h2 {
		max-width: 62vw;
		overflow: hidden;
		text-overflow: ellipsis;
		font-size: clamp(1.7rem, 4vw, 2.8rem);
		line-height: 1.15;
	}

	.near {
		overflow: hidden;
		padding: 0;
		font-family: var(--font-serif);
		font-size: clamp(1.7rem, 4vw, 2.8rem);
		line-height: 1.15;
		letter-spacing: -0.02em;
		color: var(--ink);
		background: none;
		border: none;
		opacity: 0.3;
		cursor: pointer;
		transition: opacity 0.2s ease;
	}

	.near:first-child {
		direction: rtl;
		text-align: right;
		mask-image: linear-gradient(to right, transparent, #000 60%);
	}

	.near:last-child {
		text-align: left;
		mask-image: linear-gradient(to left, transparent, #000 60%);
	}

	.near:hover:enabled,
	.near:focus-visible {
		opacity: 0.8;
	}

	.near:disabled {
		cursor: default;
	}

	.panel {
		position: relative;
		perspective: 1500px;
		cursor: grab;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}

	.panel:active {
		cursor: grabbing;
	}

	.landscape {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: 10px;
	}

	.holder {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		transform-style: preserve-3d;
		will-change: transform;
		/* Turned, this layer reaches over the titles; the panel takes the drags. */
		pointer-events: none;
	}

	.foot {
		position: relative;
		min-height: 0;
		overflow-y: auto;
		font-size: 0.88rem;
		line-height: 1.5;
	}

	.foot p,
	dl,
	dd {
		margin: 0;
	}

	.full {
		font-weight: 500;
		line-height: 1.35;
	}

	.by {
		font-family: var(--font-serif);
		font-size: 1.35rem;
		line-height: 1.25;
	}

	.foot .about {
		margin-top: 0.5rem;
		color: var(--muted);
	}

	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 2rem;
		margin-top: 0.7rem;
	}

	dt {
		font-size: 0.78rem;
		color: var(--muted);
	}

	.links {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1.1rem;
		margin-top: 0.9rem;
	}

	.links a,
	.links a:hover {
		font-weight: 400;
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 5px;
	}

	.links button {
		padding: 0.55rem 1rem;
		font: inherit;
		color: var(--paper);
		background: var(--ink);
		border: none;
		border-radius: 999px;
		cursor: pointer;
	}

	/* Beside the book when there is room. */
	@media (min-width: 700px) {
		dialog[open] {
			grid-template-columns: minmax(0, 1fr) clamp(17rem, 28vw, 24rem);
			grid-template-rows: auto minmax(0, 1fr);
			column-gap: 2rem;
		}

		.strip {
			grid-column: 1 / -1;
		}

		.foot {
			align-self: center;
			max-height: 100%;
		}

		.full {
			font-size: 1.05rem;
		}

		.by {
			font-size: 1.7rem;
		}

		.foot .about {
			margin-top: 1rem;
			line-height: 1.6;
		}

		dl,
		.links {
			margin-top: 1.3rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		dialog::before,
		.strip,
		.landscape,
		.foot {
			transition: none;
		}
	}
</style>
