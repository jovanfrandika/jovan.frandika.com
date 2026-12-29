/**
 * Svelte attachment: a magnifying lens that follows the pointer across text.
 *
 * Letters under the pointer swell, and letters around them are pushed outward
 * from it — the bulge of a real lens — so neighbours never pile up on top of
 * each other. Everything moves with transforms, so the text never reflows or
 * re-wraps while hovered.
 *
 * Progressive enhancement: the server renders plain text. On the client the
 * text is split into per-letter spans (aria-hidden), with an sr-only copy of
 * the original kept for screen readers, which would otherwise read the letters
 * one by one. Skipped entirely under prefers-reduced-motion.
 *
 * Usage: <p {@attach magnify()}>…</p>  or  <p {@attach magnify({ strength: 1, radius: 40 })}>
 */
type MagnifyOptions = {
	/** Extra scale at the centre of the lens: 0.8 means letters grow to 1.8×. */
	strength?: number;
	/** Lens radius in CSS pixels (the Gaussian's spread). */
	radius?: number;
};

export const magnify =
	({ strength = 0.8, radius = 44 }: MagnifyOptions = {}) =>
	(node: HTMLElement) => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		const original = node.textContent?.replace(/\s+/g, ' ').trim() ?? '';

		// Move the existing content into an aria-hidden layer, keeping any child
		// elements (e.g. an animated arrow) intact, then split its text nodes.
		const visual = document.createElement('span');
		visual.setAttribute('aria-hidden', 'true');
		while (node.firstChild) visual.appendChild(node.firstChild);

		const walker = document.createTreeWalker(visual, NodeFilter.SHOW_TEXT);
		const textNodes: Text[] = [];
		while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

		const letters: HTMLSpanElement[] = [];
		for (const textNode of textNodes) {
			const fragment = document.createDocumentFragment();
			// Spaces stay as plain text between word spans, so wrapping is unchanged;
			// each word is nowrap so it can't break between its own letters.
			for (const part of (textNode.textContent ?? '').split(/(\s+)/)) {
				if (!part) continue;
				if (/^\s+$/.test(part)) {
					fragment.appendChild(document.createTextNode(part));
					continue;
				}
				const word = document.createElement('span');
				word.className = 'mag-word';
				for (const char of part) {
					const letter = document.createElement('span');
					letter.className = 'mag-letter';
					letter.textContent = char;
					word.appendChild(letter);
					letters.push(letter);
				}
				fragment.appendChild(word);
			}
			textNode.replaceWith(fragment);
		}

		const sr = document.createElement('span');
		sr.className = 'sr-only';
		sr.textContent = original;
		node.append(sr, visual);
		node.classList.add('magnify');

		// Letter geometry relative to the node, measured untransformed: centre,
		// width, and which wrapped line it sits on. Re-measured on each entry, since
		// layout may have changed (resize, font load).
		type Geo = { x: number; y: number; w: number; line: number };
		let geo: Geo[] = [];
		let lines: number[][] = []; // letter indices per line, left to right
		const measure = () => {
			for (const l of letters) l.style.transform = '';
			const box = node.getBoundingClientRect();
			const tops: number[] = [];
			geo = letters.map((l) => {
				const r = l.getBoundingClientRect();
				let line = tops.findIndex((t) => Math.abs(t - r.top) < r.height / 2);
				if (line === -1) line = tops.push(r.top) - 1;
				return {
					x: r.left - box.left + r.width / 2,
					y: r.top - box.top + r.height / 2,
					w: r.width,
					line
				};
			});
			lines = tops.map(() => []);
			geo.forEach((g, i) => lines[g.line].push(i));
		};

		let frame = 0;
		let pointer: { x: number; y: number } | null = null;

		const render = () => {
			frame = 0;
			if (!pointer) return;
			const p = pointer;
			const twoSigmaSq = 2 * radius * radius;
			const g = geo.map((c) => Math.exp(-((c.x - p.x) ** 2 + (c.y - p.y) ** 2) / twoSigmaSq));
			const m = g.map((v) => 1 + strength * v);
			// Extra width each letter gains by scaling up.
			const extra = geo.map((c, i) => (m[i] - 1) * c.w);
			const shift = new Array<number>(letters.length).fill(0);

			// Make room the way a dock does: on each line, the letter nearest the
			// pointer stays put, and every other letter moves outward by the extra
			// width of the enlarged letters between them. Spacing only ever grows,
			// so magnified letters can't overlap their neighbours — pushing each
			// letter by its own distance (the first version) squeezed them together.
			for (const line of lines) {
				let anchor = 0;
				for (let k = 1; k < line.length; k++) {
					if (Math.abs(geo[line[k]].x - p.x) < Math.abs(geo[line[anchor]].x - p.x)) anchor = k;
				}
				for (let k = anchor + 1; k < line.length; k++) {
					shift[line[k]] = shift[line[k - 1]] + (extra[line[k - 1]] + extra[line[k]]) / 2;
				}
				for (let k = anchor - 1; k >= 0; k--) {
					shift[line[k]] = shift[line[k + 1]] - (extra[line[k + 1]] + extra[line[k]]) / 2;
				}
			}

			for (let i = 0; i < letters.length; i++) {
				// Lines above/below the pointer lean away vertically so the enlarged
				// line doesn't collide with them, and the lens lifts slightly.
				const dy = geo[i].y - p.y;
				const ty = dy * (m[i] - 1) * 0.5 - 4 * g[i];
				letters[i].style.transform = `translate(${shift[i].toFixed(2)}px, ${ty.toFixed(
					2
				)}px) scale(${m[i].toFixed(3)})`;
			}
		};

		const onEnter = () => measure();
		const onMove = (e: PointerEvent) => {
			const box = node.getBoundingClientRect();
			pointer = { x: e.clientX - box.left, y: e.clientY - box.top };
			if (!frame) frame = requestAnimationFrame(render);
		};
		const onLeave = () => {
			pointer = null;
			cancelAnimationFrame(frame);
			frame = 0;
			for (const l of letters) l.style.transform = '';
		};

		// On touch screens pointerleave often never fires — a touch that turns into
		// a scroll is cancelled instead — which left letters stuck magnified. Reset
		// when a touch or pen lifts or is cancelled.
		const onLift = (e: PointerEvent) => {
			if (e.pointerType !== 'mouse') onLeave();
		};

		node.addEventListener('pointerenter', onEnter);
		node.addEventListener('pointermove', onMove);
		node.addEventListener('pointerleave', onLeave);
		node.addEventListener('pointerup', onLift);
		node.addEventListener('pointercancel', onLift);

		return () => {
			cancelAnimationFrame(frame);
			node.removeEventListener('pointerenter', onEnter);
			node.removeEventListener('pointermove', onMove);
			node.removeEventListener('pointerleave', onLeave);
			node.removeEventListener('pointerup', onLift);
			node.removeEventListener('pointercancel', onLift);
		};
	};
