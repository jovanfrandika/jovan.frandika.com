<script lang="ts">
	import { onMount } from 'svelte';
	import { SCENES } from '#lib/utils/markScenes.ts';

	/**
	 * A project's emblem: a small sculpture, lit from the upper left like the
	 * site's halftone photographs and printed in the same 45° dot screen. It
	 * turns slowly, and a little further towards a mouse over the project.
	 * Decorative. Draws only while on screen; one still frame under reduced motion.
	 */
	let { name }: { name: string } = $props();

	const PITCH = 2.7;
	const FRAME_MS = 1000 / 30; // slow movement: 30 fps is plenty, at half the work
	const SWING_S = 13;
	const REACH = 1.12; // half the frame, in scene units
	const LIGHT = [-0.52, 0.62, 0.59];

	let canvas: HTMLCanvasElement;

	onMount(() => {
		const scene = SCENES[name];
		const ctx = canvas.getContext('2d');
		if (!scene || !ctx) return;
		const { dist, tone } = scene;
		const ink = getComputedStyle(canvas).color;
		const roll = scene.roll ?? 0;

		let size = 0;
		let dots: { x: number; y: number; u: number; v: number; dark: number }[] = [];
		let lean = 0;
		let leanTo = 0;

		const layout = () => {
			size = canvas.clientWidth;
			const dpr = Math.min(window.devicePixelRatio || 1, 3);
			canvas.width = canvas.height = Math.round(size * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			dots = [];
			const c = size / 2;
			const n = Math.ceil(size / PITCH);
			for (let i = -n; i <= n; i++) {
				for (let j = -n; j <= n; j++) {
					const x = ((i - j) * PITCH) / Math.SQRT2;
					const y = ((i + j) * PITCH) / Math.SQRT2;
					if (Math.max(Math.abs(x), Math.abs(y)) > c - 1) continue;
					const u = (x / c) * REACH;
					const v = (-y / c) * REACH;
					dots.push({ x: c + x, y: c + y, u, v, dark: -1 });
				}
			}
		};

		const draw = (t: number) => {
			const yaw = scene.yaw + lean + scene.swing * Math.sin((t / SWING_S) * Math.PI * 2);
			const [sy, cy] = [Math.sin(yaw), Math.cos(yaw)];
			const [sp, cp] = [Math.sin(scene.pitch), Math.cos(scene.pitch)];
			const [sr, cr] = [Math.sin(roll), Math.cos(roll)];
			// Picture plane to object space: undo roll, then pitch, then yaw.
			const turn = (x: number, y: number, z: number): [number, number, number] => {
				const x1 = cr * x + sr * y;
				const y1 = cr * y - sr * x;
				const y2 = cp * y1 + sp * z;
				const z2 = cp * z - sp * y1;
				return [cy * x1 - sy * z2, y2, cy * z2 + sy * x1];
			};
			const [dx, dy, dz] = turn(0, 0, -1);
			const [lx, ly, lz] = turn(LIGHT[0], LIGHT[1], LIGHT[2]);
			const soft = (PITCH / size) * REACH * 1.4;

			ctx.clearRect(0, 0, size, size);
			ctx.fillStyle = ink;
			ctx.beginPath();
			for (const p of dots) {
				const [ox, oy, oz] = turn(p.u, p.v, 1.6);
				let s = 0;
				let d = 0;
				let nearest = Infinity;
				let at = 0;
				for (let k = 0; k < 48 && s < 3.2; k++) {
					d = dist(ox + dx * s, oy + dy * s, oz + dz * s, t);
					if (d < nearest) {
						nearest = d;
						at = s;
					}
					if (d < 0.004) break;
					s += Math.max(d, 0.006);
				}
				// A ray that only just misses still prints a lighter dot: soft edges.
				const cover = Math.min(1, Math.max(0, 1 - (nearest - 0.004) / soft));
				let dark = 0;
				if (cover > 0) {
					const x = ox + dx * at;
					const y = oy + dy * at;
					const z = oz + dz * at;
					const e = 0.012;
					const d0 = dist(x, y, z, t);
					const nx = dist(x + e, y, z, t) - d0;
					const ny = dist(x, y + e, z, t) - d0;
					const nz = dist(x, y, z + e, t) - d0;
					const len = Math.hypot(nx, ny, nz) || 1;
					// Clamped: a hair over 1 would make the power below NaN.
					const lit = Math.min(1, Math.max(0, (nx * lx + ny * ly + nz * lz) / len));
					const facing = Math.min(1, Math.max(0, -(nx * dx + ny * dy + nz * dz) / len));
					const own = tone ? tone(x, y, z, t) : 0;
					// Shade, a darker rim so lit edges don't melt into the paper, and
					// the object's own colour on top.
					const shade = 0.1 + 0.82 * (1 - lit) ** 1.25 + 0.3 * (1 - facing) ** 3;
					dark = own > 0 ? Math.max(own, shade * 0.6 + own * 0.5) : shade + own;
					dark = Math.min(1, Math.max(0, dark)) * cover;
				}
				// Ease between frames, so dots swell and shrink instead of popping.
				p.dark = p.dark < 0 ? dark : p.dark + (dark - p.dark) * 0.4;
				const r = PITCH * Math.sqrt(p.dark / Math.PI);
				if (r < 0.28) continue;
				ctx.moveTo(p.x + r, p.y);
				ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
			}
			ctx.fill();
		};

		let time = 0;
		layout();
		draw(time);
		const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const resized = new ResizeObserver(() => {
			if (canvas.clientWidth === size) return;
			layout();
			draw(time);
		});
		resized.observe(canvas);
		if (still) return () => resized.disconnect();

		let frame = 0;
		let last = 0;
		const tick = (now: number) => {
			frame = requestAnimationFrame(tick);
			if (!last) last = now;
			if (now - last < FRAME_MS - 2) return;
			time += Math.min(now - last, 100) / 1000;
			last = now;
			lean += (leanTo - lean) * 0.08;
			draw(time);
		};
		const seen = new IntersectionObserver(([entry]) => {
			cancelAnimationFrame(frame);
			last = 0;
			if (entry.isIntersecting) frame = requestAnimationFrame(tick);
		});
		seen.observe(canvas);

		const row = canvas.closest('li');
		const onMove = (e: PointerEvent) => {
			if (e.pointerType !== 'mouse' || !row) return;
			const box = row.getBoundingClientRect();
			leanTo = ((e.clientX - box.left) / box.width - 0.5) * 1.1;
		};
		const onLeave = () => (leanTo = 0);
		row?.addEventListener('pointermove', onMove);
		row?.addEventListener('pointerleave', onLeave);

		return () => {
			cancelAnimationFrame(frame);
			seen.disconnect();
			resized.disconnect();
			row?.removeEventListener('pointermove', onMove);
			row?.removeEventListener('pointerleave', onLeave);
		};
	});
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		color: var(--ink);
	}
</style>
