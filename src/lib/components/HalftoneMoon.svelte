<script lang="ts">
	import { onMount } from 'svelte';

	/**
	 * A small moon in a 45° dot screen whose light keeps travelling round it, so
	 * it runs through its phases. Decorative: hidden from assistive tech. Only
	 * draws while on screen; one still frame under reduced motion.
	 */
	let { size = 92 }: { size?: number } = $props();

	const PITCH = 3.6;
	const PERIOD_MS = 14000;
	const START = -0.9; // opens as a waxing moon, not a black or empty disc

	// Darker seas, so the lit side isn't blank: x, y, radius, strength.
	const SEAS = [
		[-0.32, -0.38, 0.3, 0.38],
		[0.22, -0.25, 0.22, 0.3],
		[-0.45, 0.12, 0.26, 0.26],
		[0.4, 0.2, 0.16, 0.22],
		[0.02, 0.58, 0.13, 0.2]
	];

	let canvas: HTMLCanvasElement;

	type Dot = { x: number; y: number; nx: number; nz: number; sea: number };

	onMount(() => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const dpr = Math.min(window.devicePixelRatio || 1, 3);
		canvas.width = canvas.height = Math.round(size * dpr);
		ctx.scale(dpr, dpr);
		const ink = getComputedStyle(canvas).color;
		const c = size / 2;
		const R = c - 1.5;

		const dots: Dot[] = [];
		const n = Math.ceil(size / PITCH);
		for (let i = -n; i <= n; i++) {
			for (let j = -n; j <= n; j++) {
				const x = ((i - j) * PITCH) / Math.SQRT2;
				const y = ((i + j) * PITCH) / Math.SQRT2;
				const nx = x / R;
				const ny = y / R;
				const d2 = nx * nx + ny * ny;
				if (d2 > 0.95) continue;
				let sea = 0;
				for (const [sx, sy, sr, s] of SEAS) {
					sea += s * Math.exp(-((nx - sx) ** 2 + (ny - sy) ** 2) / (sr * sr));
				}
				dots.push({ x: c + x, y: c + y, nx, nz: Math.sqrt(1 - d2), sea });
			}
		}

		const draw = (angle: number) => {
			const sx = Math.sin(angle);
			const sz = Math.cos(angle);
			ctx.clearRect(0, 0, size, size);
			ctx.fillStyle = ctx.strokeStyle = ink;
			ctx.beginPath();
			for (const p of dots) {
				const light = Math.max(0, p.nx * sx + p.nz * sz) ** 0.6;
				const dark = Math.min(1, 1 - light * (1 - p.sea));
				const r = PITCH * Math.sqrt(dark / Math.PI);
				if (r < 0.3) continue;
				ctx.moveTo(p.x + r, p.y);
				ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
			}
			ctx.fill();
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.arc(c, c, R, 0, Math.PI * 2);
			ctx.stroke();
		};

		draw(START);
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		let frame = 0;
		let last = 0;
		let angle = START;
		const tick = (now: number) => {
			// Capped, so returning to the tab doesn't jump a phase.
			// Hurries through the dark half, where there's little to see.
			const pace = 1.6 - Math.cos(angle);
			if (last) angle += (Math.min(now - last, 50) / PERIOD_MS) * Math.PI * 2 * pace;
			last = now;
			draw(angle);
			frame = requestAnimationFrame(tick);
		};
		const seen = new IntersectionObserver(([entry]) => {
			cancelAnimationFrame(frame);
			last = 0;
			if (entry.isIntersecting) frame = requestAnimationFrame(tick);
		});
		seen.observe(canvas);
		return () => {
			seen.disconnect();
			cancelAnimationFrame(frame);
		};
	});
</script>

<canvas bind:this={canvas} style:width="{size}px" style:height="{size}px" aria-hidden="true"
></canvas>

<style>
	canvas {
		display: block;
		color: var(--ink);
	}
</style>
