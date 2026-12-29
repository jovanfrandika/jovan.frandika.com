<script module lang="ts">
	// Each line is a flat [lon, lat, lon, lat, ...] list in tenths of a degree.
	type WorldLines = { coast: number[][]; contours: number[][] };
	// Kept between visits to the world view, so coming back from a city is instant.
	let loaded: WorldLines | null = null;
</script>

<script lang="ts">
	import { onMount, tick as settled } from 'svelte';
	import { PUBLIC_R2_URL } from '$app/env/public';
	import { geoMercator, geoPath, geoInterpolate } from 'd3-geo';

	type City = 'jakarta' | 'tokyo';

	type Props = {
		places: Array<{
			city: City;
			name: string;
			note: string;
			/** Shown when the city is hovered or focused. */
			stops: string[];
			coords: [number, number]; // [lat, lon]
		}>;
		/** Space covered by the side panel (left) or the bottom sheet (bottom), px. */
		insetLeft?: number;
		insetBottom?: number;
		/** Set when coming back from a city map: the world zooms out from there. */
		from?: City | null;
		onselect: (city: City) => void;
		/** The lines are loaded and painted. */
		onready: () => void;
	};
	let { places, insetLeft = 0, insetBottom = 0, from = null, onselect, onready }: Props = $props();

	// Raw: tens of thousands of numbers, only ever replaced as a whole.
	let lines = $state.raw<WorldLines | null>(loaded);

	let root: HTMLDivElement | undefined;
	let width = $state(0);
	let height = $state(0);

	// Mercator, like the city maps. Fits the tip of Greenland down to Cape Horn;
	// Antarctica is left out.
	const NORTH = 83.7;
	const SOUTH = -56;

	const compact = $derived(width > 0 && width < 768);
	const areaW = $derived(Math.max(1, width - insetLeft));
	const areaH = $derived(Math.max(1, height - insetBottom));
	const pad = $derived(compact ? 12 : 48);
	const projection = $derived(makeProjection(areaW, areaH, pad, insetLeft));

	function makeProjection(w: number, h: number, padding: number, left: number) {
		return geoMercator().fitExtent(
			[
				[left + padding, padding],
				[left + Math.max(padding + 1, w - padding), Math.max(padding + 1, h - padding)]
			],
			{
				type: 'MultiPoint',
				coordinates: [
					[-179.9, NORTH],
					[179.9, SOUTH]
				]
			}
		);
	}

	type Projection = ReturnType<typeof makeProjection>;

	// Contours and coastlines are drawn on a canvas, not as SVG paths, so the
	// lines around the cursor can bend on every frame.
	let canvas: HTMLCanvasElement | undefined;

	function project(list: number[][] | undefined, p: Projection): Float32Array[] {
		return (list ?? []).map((line) => {
			const out = new Float32Array(line.length);
			for (let i = 0; i < line.length; i += 2) {
				const pt = p([line[i] / 10, line[i + 1] / 10]) ?? [0, 0];
				out[i] = pt[0];
				out[i + 1] = pt[1];
			}
			return out;
		});
	}

	const coastPts = $derived(project(lines?.coast, projection));
	const contourPts = $derived(project(lines?.contours, projection));
	$effect(() => {
		if (canvas && width && height && coastPts && contourPts) {
			sizeCanvas(canvas, width, height);
			wake();
		}
	});

	function sizeCanvas(el: HTMLCanvasElement, w: number, h: number) {
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		el.width = Math.round(w * dpr);
		el.height = Math.round(h * dpr);
		el.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
	}

	// The lens: lines within radius of the cursor swell outwards and darken, with
	// a falloff that reaches zero at the rim so there is no visible edge. SWELL
	// must stay under 1.5 or neighbouring lines would fold over each other.
	const radius = $derived(compact ? 95 : 150);
	const SWELL = 0.6;
	const SHADES = 6;
	let reduced = false;
	const lens = { x: 0, y: 0, on: 0, dim: 0 };
	const pointer = { x: 0, y: 0, inside: false };
	let hovered = $state<City | null>(null);
	let readout = $state('');
	let raf = 0;

	// The camera: the map slowly drifts and zooms in and out by itself, leans
	// away from the cursor, and moves in on a hovered city. The canvas is redrawn
	// with it (so lines stay sharp) and the SVG on top gets the same transform.
	const camera = { s: 1, x: 0, y: 0 };
	let svg = $state<SVGSVGElement>();
	let anchor = { x: 0, y: 0 };
	let scaleLine = $state<SVGPathElement>();

	function moveCamera(now: number) {
		if (reduced) return;
		let s: number, x: number, y: number;
		const spot = hovered && spots.find((c) => c.city === hovered);
		if (spot) {
			// Zoom about the city itself, so it stays put under the cursor.
			s = 1.09;
			x = anchor.x - spot.x * s;
			y = anchor.y - spot.y * s;
		} else {
			const t = (now / 1000) * Math.PI * 2;
			const reach = compact ? 0.5 : 1;
			const cx = (insetLeft + width) / 2;
			const cy = areaH / 2;
			s = 1.02 - 0.02 * Math.cos(t / 11);
			x = cx * (1 - s) + Math.sin(t / 17) * 10 * reach;
			y = cy * (1 - s) + Math.sin(t / 13) * 7 * reach;
			if (pointer.inside) {
				x -= (pointer.x - cx) * 0.014;
				y -= (pointer.y - cy) * 0.014;
			}
		}
		camera.s += (s - camera.s) * 0.06;
		camera.x += (x - camera.x) * 0.06;
		camera.y += (y - camera.y) * 0.06;
		// The scale bar stretches with the zoom, so 5,000 km stays 5,000 km.
		if (scaleLine) scaleLine.style.transform = `scaleX(${camera.s})`;
		if (svg) svg.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.s})`;
	}

	const onScreen = (x: number, y: number) => ({
		x: x * camera.s + camera.x,
		y: y * camera.s + camera.y
	});

	function wake() {
		if (!raf && typeof window !== 'undefined') raf = requestAnimationFrame(tick);
	}

	function tick(now: number) {
		raf = 0;
		if (flying) return; // CSS takes over for the flight
		moveCamera(now);
		const on = pointer.inside && !hovered ? 1 : 0;
		const dim = hovered ? 1 : 0;
		const ease = reduced ? 1 : 0.16;
		lens.x += (pointer.x - lens.x) * (reduced ? 1 : 0.25);
		lens.y += (pointer.y - lens.y) * (reduced ? 1 : 0.25);
		lens.on += (on - lens.on) * ease;
		lens.dim += (dim - lens.dim) * ease;
		const moving =
			Math.abs(on - lens.on) > 0.004 ||
			Math.abs(dim - lens.dim) > 0.004 ||
			(on === 1 && Math.hypot(pointer.x - lens.x, pointer.y - lens.y) > 0.2);
		if (!moving) {
			lens.on = on;
			lens.dim = dim;
		}
		draw();
		// Always moving, unless the visitor asked for less motion.
		if (moving || !reduced) wake();
	}

	function draw() {
		const ctx = canvas?.getContext('2d');
		if (!ctx) return;
		ctx.clearRect(0, 0, width, height);
		ctx.lineJoin = 'round';
		const fade = 1 - lens.dim * 0.55;
		strokeLines(ctx, contourPts, 0.24 * fade, 0.6);
		strokeLines(ctx, coastPts, 0.6 * fade, 0.8);
	}

	function strokeLines(
		ctx: CanvasRenderingContext2D,
		list: Float32Array[],
		alpha: number,
		weight: number
	) {
		const plain = new Path2D();
		const shades = Array.from({ length: SHADES }, () => new Path2D());
		const swell = reduced ? 0 : SWELL * lens.on;
		const reach = radius; // read once: the loop below runs for every point
		for (const pts of list) {
			let px = 0;
			let py = 0;
			let pt = 0;
			let last = -2; // shade of the previous segment, to continue its path
			for (let i = 0; i < pts.length; i += 2) {
				let x = pts[i] * camera.s + camera.x;
				let y = pts[i + 1] * camera.s + camera.y;
				const dx = x - lens.x;
				const dy = y - lens.y;
				const d = Math.hypot(dx, dy);
				const t = lens.on > 0 && d < reach ? (1 - d / reach) ** 2 : 0;
				x += dx * swell * t;
				y += dy * swell * t;
				if (i) {
					const near = Math.max(t, pt) * lens.on;
					const shade = near < 0.02 ? -1 : Math.min(SHADES - 1, Math.floor(near * SHADES));
					const path = shade < 0 ? plain : shades[shade];
					if (shade !== last) path.moveTo(px, py);
					path.lineTo(x, y);
					last = shade;
				}
				px = x;
				py = y;
				pt = t;
			}
		}
		const stroke = (path: Path2D, a: number, w: number) => {
			ctx.strokeStyle = `rgba(17, 17, 16, ${a})`;
			ctx.lineWidth = w;
			ctx.stroke(path);
		};
		stroke(plain, alpha, weight);
		shades.forEach((path, i) => {
			const k = (i + 0.5) / SHADES;
			stroke(path, alpha + (0.9 - alpha) * k, weight + 0.5 * k);
		});
	}

	function onPointerMove(e: PointerEvent) {
		if (!root || flying) return;
		const touch = e.pointerType !== 'mouse';
		clearTimeout(lingerTimer);
		const box = root.getBoundingClientRect();
		pointer.x = e.clientX - box.left;
		pointer.y = e.clientY - box.top;
		if (!pointer.inside && lens.on < 0.02) {
			lens.x = pointer.x;
			lens.y = pointer.y;
		}
		pointer.inside = true;
		if (touch) {
			// A finger never 'enters' a city it slides onto, so look for one nearby.
			const near = spots.find((spot) => {
				const at = onScreen(spot.x, spot.y);
				return Math.hypot(at.x - pointer.x, at.y - pointer.y) < TOUCH_REACH;
			});
			if ((near?.city ?? null) !== hovered) hover(near?.city ?? null);
		}
		readout = describe(
			projection.invert?.([(pointer.x - camera.x) / camera.s, (pointer.y - camera.y) / camera.s])
		);
		wake();
	}

	// Phones have no hover: a finger on the map does the same job, and the effect
	// lingers a moment after it lifts so that a quick tap shows something too.
	const TOUCH_REACH = 26;
	const LINGER_MS = 700;
	let lingerTimer: ReturnType<typeof setTimeout> | undefined;

	function onPointerLeave(e: PointerEvent) {
		clearTimeout(lingerTimer);
		if (e.pointerType === 'mouse') release();
		else lingerTimer = setTimeout(release, LINGER_MS);
	}

	function release() {
		hovered = null;
		pointer.inside = false;
		readout = '';
		wake();
	}

	function describe(at: [number, number] | null | undefined): string {
		if (!at || Math.abs(at[0]) > 180) return '';
		const [lon, lat] = at;
		const ns = lat < 0 ? 'S' : 'N';
		const ew = lon < 0 ? 'W' : 'E';
		return `${Math.abs(lat).toFixed(1)}° ${ns}, ${Math.abs(lon).toFixed(1)}° ${ew}`;
	}

	function hover(city: City | null) {
		const spot = spots.find((c) => c.city === city);
		if (spot) anchor = onScreen(spot.x, spot.y);
		hovered = city;
		wake();
	}

	// Dashed grid every 30 degrees, a small cross where the lines meet.
	// Every 60 on phones, where 30 would crowd the map.
	const LONS = $derived(
		compact ? [-120, -60, 0, 60, 120] : [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150]
	);
	const LATS = [60, 30, 0, -30, -60];
	const gridX = $derived(LONS.map((lon) => projection([lon, 0])?.[0] ?? 0));
	const gridY = $derived(LATS.map((lat) => projection([0, lat])?.[1] ?? 0));

	const spots = $derived(
		places.map((place) => {
			const [x, y] = projection([place.coords[1], place.coords[0]]) ?? [0, 0];
			return { ...place, x, y };
		})
	);

	// The journey itself: a dashed great-circle arc between the two cities.
	const routePath = $derived(places.length > 1 ? route(projection, places) : '');
	function route(p: Projection, list: Props['places']): string {
		const at = geoInterpolate(
			[list[0].coords[1], list[0].coords[0]],
			[list[1].coords[1], list[1].coords[0]]
		);
		return (
			geoPath(p)({
				type: 'LineString',
				coordinates: Array.from({ length: 24 }, (_, i) => at(i / 23))
			}) ?? ''
		);
	}

	// 5,000 km measured along the equator, the only place this projection is true.
	const scaleBar = $derived(
		(projection([5000 / 111.32, 0])?.[0] ?? 0) - (projection([0, 0])?.[0] ?? 0)
	);

	// Choosing a city zooms the world towards it while it fades out; the parent
	// shows the city map underneath.
	let flying = $state.raw<{ x: number; y: number } | null>(null);
	const FLY_MS = 900;

	export function flyTo(city: City): Promise<void> {
		const spot = spots.find((s) => s.city === city);
		const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (!spot || still) return Promise.resolve();
		flying = onScreen(spot.x, spot.y);
		return new Promise((resolve) => setTimeout(resolve, FLY_MS));
	}

	// The flight in reverse: start close in on the city, transparent, and pull back.
	async function arrive(city: City) {
		await settled();
		const spot = spots.find((s) => s.city === city);
		if (!spot || !root) return;
		root.style.transformOrigin = `${spot.x}px ${spot.y}px`;
		root.animate(
			[
				{ transform: 'scale(9)', opacity: 0 },
				{ opacity: 1, offset: 0.5 },
				{ transform: 'none', opacity: 1 }
			],
			{ duration: FLY_MS, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }
		);
	}

	onMount(() => {
		let alive = true;
		reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (from && !reduced) arrive(from);
		root?.addEventListener('pointerdown', onPointerMove);
		root?.addEventListener('pointermove', onPointerMove);
		root?.addEventListener('pointerleave', onPointerLeave);
		(async () => {
			try {
				const res = loaded ? null : await fetch(`${PUBLIC_R2_URL}/world-lines.json`);
				if (res?.ok) lines = loaded = await res.json();
			} catch {
				// The grid, the places and the timeline still work without coastlines.
			}
			if (!alive) return;
			requestAnimationFrame(() =>
				requestAnimationFrame(() => {
					if (alive) onready();
				})
			);
		})();
		return () => {
			alive = false;
			cancelAnimationFrame(raf);
			clearTimeout(lingerTimer);
			root?.removeEventListener('pointerdown', onPointerMove);
			root?.removeEventListener('pointermove', onPointerMove);
			root?.removeEventListener('pointerleave', onPointerLeave);
		};
	});
</script>

<div
	class={['world', { flying, focused: hovered !== null }]}
	bind:this={root}
	bind:clientWidth={width}
	bind:clientHeight={height}
	style:transform-origin={flying ? `${flying.x}px ${flying.y}px` : undefined}
>
	<canvas bind:this={canvas} aria-hidden="true"></canvas>
	{#if width && height}
		<svg bind:this={svg} {width} {height} role="group" aria-label="World map: choose a city">
			<g class="grid" aria-hidden="true">
				{#each gridX as x}<line x1={x} x2={x} y1="-60" y2={height + 60} />{/each}
				{#each gridY as y}<line x1="-60" x2={width + 60} y1={y} y2={y} />{/each}
			</g>
			<g class="crosses" aria-hidden="true">
				{#each gridX as x, i}
					{#each gridY as y, j}
						{#if (i + j) % 2 === 0}
							<path d="M{x - 4},{y}h8M{x},{y - 4}v8" />
						{/if}
					{/each}
				{/each}
			</g>

			<path class="route" d={routePath} />

			{#each spots as spot (spot.city)}
				{@const up = spot.city === 'tokyo'}
				{@const room = width - spot.x - 110}
				{@const dx = up ? (compact ? 14 : Math.max(8, Math.min(46, room))) : compact ? -14 : -46}
				{@const dy = (up ? -1 : 1) * (compact ? 44 : 54)}
				{@const run = compact ? 0 : up ? 72 : -96}
				{@const anchor = compact ? 'end' : 'start'}
				{@const textX = compact
					? Math.min(spot.x + dx + 24, width - 12)
					: spot.x + dx + Math.min(run, 0)}
				{@const nameY = spot.y + dy + (up ? -24 : compact ? 24 : -8)}
				<g
					class={['place', { active: hovered === spot.city }]}
					role="button"
					tabindex="0"
					aria-label="Open the {spot.name} map"
					onclick={() => onselect(spot.city)}
					onpointerenter={(e) => e.pointerType === 'mouse' && hover(spot.city)}
					onpointerleave={(e) => e.pointerType === 'mouse' && hover(null)}
					onfocus={(e) => e.currentTarget.matches(':focus-visible') && hover(spot.city)}
					onblur={() => hover(null)}
					onkeydown={(e) => {
						if (e.key !== 'Enter' && e.key !== ' ') return;
						e.preventDefault();
						onselect(spot.city);
					}}
				>
					<circle class="hit" cx={spot.x} cy={spot.y} r="24" />
					<rect
						class="hit"
						x={compact ? textX - 100 : textX - 8}
						y={nameY - 26}
						width="112"
						height="52"
					/>
					<circle class="echo" cx={spot.x} cy={spot.y} r="22" />
					<circle class="echo wide" cx={spot.x} cy={spot.y} r="36" />
					<circle class="ring" cx={spot.x} cy={spot.y} r="10" />
					<circle class="dot" cx={spot.x} cy={spot.y} r="3.5" />
					<path class="leader" d="M{spot.x},{spot.y}l{dx},{dy}h{run}" />
					<text class="name" x={textX} y={nameY} text-anchor={anchor}>{spot.name}</text>
					<text class="note" x={textX} y={nameY + (up || compact ? 16 : 24)} text-anchor={anchor}
						>{spot.note}</text
					>
					{#each spot.stops as stop, i}
						<text
							class="stop"
							x={textX}
							y={compact && up ? nameY - 28 - i * 18 : nameY + (compact ? 38 : 46) + i * 18}
							text-anchor={anchor}
							style:transition-delay="{i * 50}ms">{stop}</text
						>
					{/each}
				</g>
			{/each}
		</svg>
		<!-- Outside the moving map, so it stays in its corner. -->
		<svg class="legend" {width} {height} aria-hidden="true">
			{#if !compact && readout}
				<text class="readout" x={width - 40} y={height - 62} text-anchor="end">{readout}</text>
			{/if}
			{#if !compact}
				<g class="scale" transform="translate({width - scaleBar - 40}, {height - 34})">
					<path
						bind:this={scaleLine}
						d="M0,-4v8M0,0h{scaleBar}M{scaleBar},-4v8M{scaleBar / 2},-3v6"
					/>
					<text x={scaleBar} y="-10" text-anchor="end">5,000 km at the equator</text>
				</g>
			{/if}
		</svg>
	{/if}
</div>

<style>
	.world {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--paper);
		/* Dragging a finger bends the map; the page itself never scrolls. */
		touch-action: none;
		-webkit-user-select: none;
		user-select: none;
		-webkit-tap-highlight-color: transparent;
	}

	.world.flying {
		transform: scale(9);
		opacity: 0;
		pointer-events: none;
		transition:
			transform 0.9s cubic-bezier(0.6, 0, 0.3, 1),
			opacity 0.45s ease 0.45s;
	}

	svg {
		position: relative;
		display: block;
		overflow: visible;
		transform-origin: 0 0;
		will-change: transform;
	}

	path,
	line {
		fill: none;
	}

	.grid line {
		stroke: rgba(17, 17, 16, 0.12);
		stroke-width: 1;
		stroke-dasharray: 4 6;
	}

	.crosses path {
		stroke: rgba(17, 17, 16, 0.4);
	}

	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}

	.route {
		stroke: var(--ink);
		stroke-width: 1.25;
		stroke-dasharray: 5 5;
	}

	.focused .route {
		animation: travel 0.8s linear infinite;
	}

	@keyframes travel {
		to {
			stroke-dashoffset: -10;
		}
	}

	/* Dashed rings that spread from a hovered city. */
	.echo {
		fill: none;
		stroke: var(--ink);
		stroke-dasharray: 4 4;
		opacity: 0;
		pointer-events: none;
		transform: scale(0.4);
		transform-box: fill-box;
		transform-origin: center;
		transition:
			transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1),
			opacity 0.3s ease;
	}

	.active .echo {
		opacity: 0.8;
		transform: scale(1);
	}

	.active .echo.wide {
		opacity: 0.4;
		transition-delay: 0.07s;
	}

	.stop {
		font-family: var(--font-sans);
		font-size: 13px;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.25s ease;
	}

	.active .stop {
		opacity: 1;
	}

	.place {
		cursor: pointer;
		outline: none;
	}

	.hit {
		fill: transparent;
	}

	.ring {
		fill: var(--paper);
		stroke: var(--ink);
		stroke-width: 1;
		transform-box: fill-box;
		transform-origin: center;
		transition: transform 0.25s ease;
	}

	.active .ring {
		transform: scale(1.5);
	}

	.dot {
		fill: var(--ink);
	}

	.leader {
		stroke: var(--ink);
		stroke-width: 1;
	}

	/* A paper-coloured outline keeps labels readable over the contour lines. */
	text {
		fill: var(--ink);
		paint-order: stroke;
		stroke: var(--paper);
		stroke-width: 5px;
		stroke-linejoin: round;
	}

	.name {
		font-family: var(--font-serif);
		font-size: 28px;
	}

	.active .name {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 4px;
	}

	.note,
	.readout,
	.scale text {
		font-family: var(--font-sans);
		font-size: 12px;
	}

	.legend {
		position: absolute;
		inset: 0;
		pointer-events: none;
		will-change: auto;
	}

	.scale path {
		transform-box: fill-box;
		transform-origin: right center;
		stroke: var(--muted);
	}

	.readout,
	.scale text {
		fill: var(--muted);
		font-size: 11px;
	}

	@media (prefers-reduced-motion: reduce) {
		.ring,
		.echo,
		.stop {
			transition: none;
		}

		.focused .route {
			animation: none;
		}
	}
</style>
