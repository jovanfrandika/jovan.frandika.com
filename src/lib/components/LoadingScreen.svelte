<script lang="ts">
	import { fade } from 'svelte/transition';
	import { onMount } from 'svelte';
	import { animate } from 'animejs';

	let { isLoading = true, isNavigating = false }: { isLoading?: boolean; isNavigating?: boolean } =
		$props();

	// Combined loading state - show if either is loading
	const showLoading = $derived(isLoading || isNavigating);

	let canvas = $state<HTMLCanvasElement>();
	let moving = $state(false);
	let isAnimating = false;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let currentAnimation: any = null; // Store reference to current animation

	// Halftone screen. A real 45° screen: a square lattice rotated 45°, dot AREA
	// proportional to darkness (r = pitch * sqrt(d / pi) for a square cell), so a
	// travelling wave of darkness reads as dots swelling and shrinking across
	// the shape, the way the site's images are printed.
	const PITCH = 5;
	const W = 112;
	const H = 112;
	const dots: { x: number; y: number }[] = [];
	{
		const c = Math.SQRT1_2;
		const n = Math.ceil(Math.hypot(W, H) / PITCH);
		for (let i = -n; i <= n; i++) {
			for (let j = -n; j <= n; j++) {
				const x = W / 2 + (i * c - j * c) * PITCH;
				const y = H / 2 + (i * c + j * c) * PITCH;
				if (Math.hypot(x - W / 2, y - H / 2) < W / 2 + PITCH) dots.push({ x, y });
			}
		}
	}
	const reduced =
		typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	// Diagonal wave, 0.1 to 0.8 darkness. Area-proportional radius.
	const radius = ({ x, y }: { x: number; y: number }, t: number) =>
		PITCH * Math.sqrt((0.45 + 0.35 * Math.sin((x + y) * 0.045 - t)) / Math.PI);

	// Every frame is one filled path on a canvas: hundreds of SVG circles under a
	// clip path were slow to repaint on phones.
	const SIZE = 140;
	function paint(ctx: CanvasRenderingContext2D, m: number, t: number) {
		const scale = ctx.canvas.width / W;
		ctx.setTransform(scale, 0, 0, scale, 0, 0);
		ctx.clearRect(0, 0, W, H);
		ctx.save();
		ctx.beginPath();
		for (const [x, y] of outline(m)) ctx.lineTo(x, y);
		ctx.clip();
		ctx.beginPath();
		for (const dot of dots) {
			const r = radius(dot, t);
			ctx.moveTo(dot.x + r, dot.y);
			ctx.arc(dot.x, dot.y, r, 0, Math.PI * 2);
		}
		ctx.fill();
		ctx.restore();
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let waveAnimation: any = null;
	const wave = { t: 0 };

	// The outline: an eight-armed asterisk (the ornament at the foot of the home
	// page) at m = 0, a circle at m = 1. Both are sampled at the same angles, so
	// blending the radii morphs one into the other.
	const SAMPLES = 192;
	const ARM = Math.PI / 4;
	function outline(m: number) {
		const points: [number, number][] = [];
		for (let i = 0; i < SAMPLES; i++) {
			const a = (2 * Math.PI * i) / SAMPLES;
			const off = Math.abs(a - Math.round(a / ARM) * ARM);
			const asterisk = Math.min(55, 6.5 / Math.max(Math.sin(off), 0.001));
			const r = asterisk + (48 - asterisk) * m;
			points.push([W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a)]);
		}
		return points;
	}

	function stopAnimation() {
		isAnimating = false;
		moving = false;
		if (currentAnimation) {
			try {
				// Pause and reset the current animation
				waveAnimation?.pause();
				waveAnimation = null;
				currentAnimation.pause();
			} catch (error) {
				// Silently ignore if animation is already stopped
			}
			currentAnimation = null;
		}
	}

	function startAnimation() {
		// Mutex: prevent multiple animations
		if (isAnimating) return;
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx) return;

		// Clean up any existing animation first
		stopAnimation();

		isAnimating = true;
		canvas.width = canvas.height = SIZE * Math.min(window.devicePixelRatio || 1, 3);
		ctx.fillStyle = getComputedStyle(canvas).color;
		paint(ctx, 0, 0);
		moving = true;
		// The wave runs alongside the morph, on its own loop.
		waveAnimation = animate(wave, {
			t: Math.PI * 2,
			duration: 1400,
			ease: 'linear',
			loop: true
		});
		// Asterisk to circle and back, resting a moment on each.
		// New each time: a reused one can carry over where the last run stopped.
		const morph = { m: 0 };
		currentAnimation = animate(morph, {
			m: 1,
			// Quick: between pages the loader is up for well under a second, and the
			// whole change has to be seen in that time.
			duration: 380,
			loopDelay: 70,
			ease: 'inOutSine',
			alternate: true,
			loop: true,
			onUpdate: () => paint(ctx, morph.m, wave.t)
		});
	}

	// Restart animation whenever showLoading becomes true
	$effect(() => {
		if (canvas && showLoading && !reduced) startAnimation();
	});

	onMount(() => {
		return () => {
			stopAnimation();
		};
	});
</script>

{#if showLoading}
	<!-- Keeps moving through the fade-out, and only then stops. -->
	<div class="loading-screen" transition:fade={{ duration: 300 }} onoutroend={stopAnimation}>
		<!-- One still frame: what shows before the script runs, and all there is
		     under reduced motion. The canvas takes over from it. -->
		<svg
			class={{ hidden: moving }}
			width={SIZE}
			height={SIZE}
			viewBox="0 0 {W} {H}"
			xmlns="http://www.w3.org/2000/svg"
			aria-hidden="true"
		>
			<defs>
				<!-- The morphing shape is a clip path: the dot screen shows only
				     inside it, so the outline itself is made of dots. -->
				<clipPath id="loader-shape">
					<polygon
						points={outline(0)
							.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
							.join(' ')}
					/>
				</clipPath>
			</defs>
			<g clip-path="url(#loader-shape)" fill="var(--ink)">
				{#each dots as dot, k (k)}
					<circle cx={dot.x.toFixed(1)} cy={dot.y.toFixed(1)} r={radius(dot, 0).toFixed(2)} />
				{/each}
			</g>
		</svg>
		<canvas bind:this={canvas} style:width="{SIZE}px" style:height="{SIZE}px" aria-hidden="true"
		></canvas>
	</div>
{/if}

<style>
	.loading-screen {
		position: fixed;
		/* Not 100vh, which on iPhones includes the space behind the browser's bars. */
		inset: 0;
		background: var(--paper);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 9999;
	}

	canvas {
		position: absolute;
		color: var(--ink);
	}

	.hidden {
		visibility: hidden;
	}
</style>
