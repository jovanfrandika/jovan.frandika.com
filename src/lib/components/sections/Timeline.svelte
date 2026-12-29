<script module lang="ts">
	export type TimelineItem = {
		id: number;
		title: string;
		period: string;
		city: 'jakarta' | 'tokyo';
		type: string;
		roles: Array<{ title: string; period: string }>;
	};
</script>

<script lang="ts">
	import { slide } from 'svelte/transition';

	type Props = {
		items: TimelineItem[];
		openId: number | null;
		ontoggle: (id: number) => void;
		onlocate: (id: number) => void;
	};
	let { items, openId, ontoggle, onlocate }: Props = $props();

	const cityName = { tokyo: 'Tokyo', jakarta: 'Jakarta' };

	function unfold(node: Element) {
		const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		return slide(node, { duration: still ? 0 : 320 });
	}
</script>

<!--
	An accordion of heavy rules: closed titles sink into the rule below them and
	rise clear of it when hovered or opened. One entry is open at a time.
-->
<ol class="timeline">
	{#each items as item, index (item.id)}
		{@const open = openId === item.id}
		<li class={['entry', { open }]}>
			<h3>
				<button
					type="button"
					class="head"
					id="entry-{item.id}"
					aria-expanded={open}
					aria-controls="entry-{item.id}-roles"
					onclick={() => ontoggle(item.id)}
				>
					<span class="number" aria-hidden="true">
						<span class={['dot', { study: item.type !== 'Work' }]}></span>
						{String(index + 1).padStart(2, '0')}
					</span>
					<span class="main">
						<span class="meta">
							<span>{item.type} · {cityName[item.city]}</span>
							<span class="period">{item.period}</span>
						</span>
						<span class="title"><span class="title-text">{item.title}</span></span>
					</span>
				</button>
			</h3>
			{#if open}
				<div
					class="body"
					id="entry-{item.id}-roles"
					role="region"
					aria-labelledby="entry-{item.id}"
					transition:unfold
				>
					<ul>
						{#each item.roles as role}
							<li>
								<span class="role">{role.title}</span>
								<span class="role-period">{role.period}</span>
							</li>
						{/each}
					</ul>
					<button
						type="button"
						class="locate"
						onclick={() => onlocate(item.id)}
						aria-label="Show {item.title} on the map"
						>Show on map
						<!-- Drawn, not typed: iOS can show ↗ as an emoji. -->
						<svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true">
							<path d="M1.5 8.5l7-7M3 1.5h5.5V7" fill="none" stroke="currentColor" />
						</svg></button
					>
				</div>
			{/if}
		</li>
	{/each}
</ol>

<style>
	ol,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	h3 {
		margin: 0;
		font: inherit;
	}

	.timeline {
		--spine: 3.1rem;
		position: relative;
		border-top: 1px solid var(--ink);
	}

	/* The dashed spine that ties the entries together. */
	.timeline::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: var(--spine);
		border-left: 1px dashed rgba(17, 17, 16, 0.35);
	}

	.entry {
		position: relative;
		border-bottom: 1px solid var(--ink);
	}

	/* A small square where the spine crosses each rule. */
	.entry::after,
	.entry:first-child::before {
		content: '';
		position: absolute;
		left: calc(var(--spine) - 2px);
		width: 5px;
		height: 5px;
		background: var(--ink);
	}

	.entry::after {
		bottom: -3px;
	}

	.entry:first-child::before {
		top: -3px;
	}

	.head {
		display: grid;
		grid-template-columns: var(--spine) 1fr;
		width: 100%;
		padding: 0.95rem 0 0;
		font: inherit;
		color: var(--ink);
		text-align: left;
		background: none;
		border: none;
		cursor: pointer;
	}

	.head:focus-visible {
		outline: 1px solid var(--ink);
		outline-offset: -4px;
	}

	.number {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		height: 1rem;
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
	}

	/* Work is a solid dot, study a hollow one. */
	.dot {
		box-sizing: border-box;
		width: 6px;
		height: 6px;
		border: 1px solid var(--ink);
		border-radius: 50%;
		background: var(--ink);
	}

	/* The open entry's dot keeps sending out a ring. */
	.open .dot {
		position: relative;
	}

	.open .dot::after {
		content: '';
		position: absolute;
		inset: -1px;
		border: 1px solid var(--ink);
		border-radius: 50%;
		animation: ping 2.4s ease-out infinite;
	}

	@keyframes ping {
		from {
			transform: scale(1);
			opacity: 0.8;
		}
		70%,
		to {
			transform: scale(2.8);
			opacity: 0;
		}
	}

	.locate svg {
		margin-left: 0.15rem;
		animation: point 2.4s ease-in-out infinite;
	}

	@keyframes point {
		0%,
		60%,
		100% {
			transform: none;
		}
		30% {
			transform: translate(2px, -2px);
		}
	}

	.dot.study {
		background: transparent;
	}

	.main {
		min-width: 0;
		padding-left: 0.9rem;
	}

	.meta {
		display: flex;
		justify-content: space-between;
		gap: 0.75rem;
		font-size: 0.75rem;
		line-height: 1rem;
		color: var(--muted);
		white-space: nowrap;
	}

	.title {
		display: block;
		margin-top: 0.55rem;
		overflow: hidden;
		font-family: var(--font-serif);
		font-size: 2rem;
		line-height: 1.2;
		letter-spacing: -0.01em;
		white-space: nowrap;
	}

	.title-text {
		display: block;
		transform: translateY(0.36em);
		transition: transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
	}

	.head:hover .title-text,
	.head:focus-visible .title-text,
	.open .title-text {
		transform: none;
	}

	.body {
		padding: 0.5rem 0 1.25rem calc(var(--spine) + 0.9rem);
	}

	ul {
		display: grid;
		gap: 0.7rem;
	}

	.role {
		display: block;
		font-size: 0.85rem;
		font-weight: 500;
		line-height: 1.35;
		color: var(--ink);
	}

	.role-period {
		font-size: 0.75rem;
		color: var(--muted);
	}

	.locate {
		margin-top: 1rem;
		padding: 0 0 2px;
		font: inherit;
		font-size: 0.8rem;
		color: var(--ink);
		background: none;
		border: none;
		border-bottom: 1px solid var(--ink);
		cursor: pointer;
	}

	.locate:hover {
		color: var(--muted);
		border-color: var(--muted);
	}

	@media (prefers-reduced-motion: reduce) {
		.title-text {
			transition: none;
		}

		.open .dot::after,
		.locate svg {
			animation: none;
		}

		.open .dot::after {
			display: none;
		}
	}
</style>
