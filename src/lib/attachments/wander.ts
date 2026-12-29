/**
 * Svelte attachment: letters stray from the pointer, then find their way back.
 *
 * Each letter is on a loose spring: near the pointer it is pushed aside and
 * tilted, and once the pointer moves on it drifts home, overshooting a little.
 * `stroll` names a word whose letters also get the `strolling` class, so CSS can
 * keep it moving by itself. The springs write `translate`/`rotate`, which leaves
 * `transform` free for that.
 *
 * The server renders plain text; the split happens here, with an sr-only copy
 * for screen readers. Skipped under prefers-reduced-motion.
 */
export const wander =
	({ stroll = '' }: { stroll?: string } = {}) =>
	(node: HTMLElement) => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		const RADIUS = 60;
		const STIFFNESS = 0.045;
		const DAMPING = 0.86;
		const LINGER_MS = 500;

		const original = node.textContent?.replace(/\s+/g, ' ').trim() ?? '';
		const visual = document.createElement('span');
		visual.setAttribute('aria-hidden', 'true');
		const letters = original.split(' ').flatMap((text, i) => {
			if (i) visual.append(' ');
			const word = document.createElement('span');
			word.className = 'stray-word';
			const spans = [...text].map((char, n) => {
				const el = document.createElement('span');
				el.className = text === stroll ? 'stray strolling' : 'stray';
				el.style.setProperty('--n', String(n));
				el.textContent = char;
				return el;
			});
			word.append(...spans);
			visual.append(word);
			return spans.map((el) => ({ el, hx: 0, hy: 0, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0 }));
		});
		const sr = document.createElement('span');
		sr.className = 'sr-only';
		sr.textContent = original;
		node.replaceChildren(sr, visual);

		let size = 16;
		let pointer: { x: number; y: number } | null = null;
		let frame = 0;
		let last = 0;
		let lingerTimer: ReturnType<typeof setTimeout> | undefined;

		// Home positions, relative to the node; the current offset is taken out.
		const measure = () => {
			size = parseFloat(getComputedStyle(node).fontSize);
			const box = node.getBoundingClientRect();
			for (const l of letters) {
				const r = l.el.getBoundingClientRect();
				l.hx = r.left - box.left + r.width / 2 - l.x;
				l.hy = r.top - box.top + r.height / 2 - l.y;
			}
		};

		const step = () => {
			let moving = pointer !== null;
			letters.forEach((l, i) => {
				let tx = 0;
				let ty = 0;
				let ta = 0;
				if (pointer) {
					const dx = l.hx - pointer.x;
					const near = Math.exp(-(dx * dx + (l.hy - pointer.y) ** 2) / (RADIUS * RADIUS));
					// Alternate up and down so neighbours part rather than pile up. Kept
					// short: the letters are paper-coloured and vanish outside the bar.
					tx = near * size * 0.3 * Math.tanh(dx / 14);
					ty = near * size * 0.13 * (i % 2 ? 1 : -1);
					ta = near * (i % 2 ? 16 : -16);
				}
				l.vx = (l.vx + (tx - l.x) * STIFFNESS) * DAMPING;
				l.vy = (l.vy + (ty - l.y) * STIFFNESS) * DAMPING;
				l.va = (l.va + (ta - l.a) * STIFFNESS) * DAMPING;
				l.x += l.vx;
				l.y += l.vy;
				l.a += l.va;
				if (
					Math.abs(l.x) + Math.abs(l.y) + Math.abs(l.a) + Math.abs(l.vx) + Math.abs(l.va) >
					0.05
				) {
					moving = true;
				}
			});
			return moving;
		};

		const tick = (now: number) => {
			// Fixed 60 Hz steps, so the springs feel the same on 120 Hz screens.
			let moving = true;
			let steps = Math.min(4, Math.floor((now - last) / (1000 / 60) + 0.1));
			if (steps > 0) last = now;
			while (steps-- > 0) moving = step();
			for (const l of letters) {
				l.el.style.translate = moving ? `${l.x.toFixed(2)}px ${l.y.toFixed(2)}px` : '';
				l.el.style.rotate = moving ? `${l.a.toFixed(2)}deg` : '';
			}
			frame = moving ? requestAnimationFrame(tick) : 0;
		};

		const onMove = (e: PointerEvent) => {
			clearTimeout(lingerTimer);
			if (!pointer) measure();
			const box = node.getBoundingClientRect();
			pointer = { x: e.clientX - box.left, y: e.clientY - box.top };
			if (!frame) {
				last = performance.now();
				frame = requestAnimationFrame(tick);
			}
		};
		const release = () => {
			pointer = null;
		};
		// A tap is over in an instant, so let its effect show before letting go.
		const onLift = (e: PointerEvent) => {
			if (e.pointerType === 'mouse') return;
			clearTimeout(lingerTimer);
			lingerTimer = setTimeout(release, LINGER_MS);
		};
		const onLeave = (e: PointerEvent) => (e.pointerType === 'mouse' ? release() : onLift(e));

		node.addEventListener('pointerdown', onMove);
		node.addEventListener('pointermove', onMove);
		node.addEventListener('pointerleave', onLeave);
		node.addEventListener('pointerup', onLift);
		node.addEventListener('pointercancel', onLift);

		return () => {
			clearTimeout(lingerTimer);
			cancelAnimationFrame(frame);
			node.removeEventListener('pointerdown', onMove);
			node.removeEventListener('pointermove', onMove);
			node.removeEventListener('pointerleave', onLeave);
			node.removeEventListener('pointerup', onLift);
			node.removeEventListener('pointercancel', onLift);
		};
	};
