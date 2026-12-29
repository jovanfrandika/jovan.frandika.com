<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { on } from 'svelte/events';
	import { browser } from '$app/env';
	import MapSkeleton from './MapSkeleton.svelte';
	import MapHalo from './MapHalo.svelte';
	import { geoMercator, geoPath, geoCentroid } from 'd3-geo';
	import type { GeoProjection } from 'd3-geo';
	import type { FeatureCollection, Feature, Geometry } from 'geojson';

	type City = 'jakarta' | 'tokyo';
	type Props = {
		jakartaRoads: number[][][];
		tokyoRoads: number[][][];
		jakartaBoundary: FeatureCollection | null;
		tokyoBoundary: FeatureCollection | null;
		currentCity: City;
		markers: Array<{
			id: number;
			title: string;
			coords: [number, number]; // [lat, lon]
			city: City;
		}>;
		selectedMarkerId: number | null;
		isLoading: boolean;
		onmarkerclick: (id: number) => void;
	};
	let {
		jakartaRoads,
		tokyoRoads,
		jakartaBoundary,
		tokyoBoundary,
		// switchCity sets this ahead of the parent, which follows in its callback.
		currentCity,
		markers,
		selectedMarkerId,
		isLoading,
		onmarkerclick
	}: Props = $props();

	let containerElement: HTMLDivElement;
	let panZoomLayer: HTMLDivElement;
	let width = $state(0);
	let height = $state(0);
	// The map is laid out once, for the size it first had: re-projecting a million
	// road points on every resize is too slow. Everything on it (roads, pins, grid)
	// must use this size, never width/height, or pins slide off the city when the
	// window, or a phone's address bar, changes it.
	let baseWidth = $state(0);
	let baseHeight = $state(0);

	// Only the scale is reactive: pins divide by it to keep their size. Panning
	// (x/y) goes straight to the DOM and must not re-render anything.
	let transformX = 0;
	let transformY = 0;
	let transformScale = $state(1);
	let isDragging = $state(false);
	let dragStart = { x: 0, y: 0 };
	let lastTransform = { x: 0, y: 0 };

	const MIN_SCALE = 0.3;
	const MAX_SCALE = 3;

	// Directly write the CSS transform, bypassing Svelte's scheduler on every
	// mousemove.
	//
	// Two phases, so zoom is both smooth and sharp:
	// - While moving, the layer has will-change:transform: the browser scales a
	//   cached bitmap on the GPU, with no repaint of the 1.3M-command roads path.
	//   That bitmap is stretched, so lines thicken and go soft mid-gesture.
	// - Once the gesture settles, will-change is dropped for a couple of frames
	//   so the SVG re-rasterises crisply at the new scale, then restored so the
	//   layer stays pre-promoted (see the .pan-zoom-layer CSS for why). --k
	//   (= 1/scale) is updated at the same time, so every stroke width divides
	//   by the zoom and lines keep their on-screen weight.
	//   (vector-effect: non-scaling-stroke can't do this: it ignores CSS
	//   transforms on ancestors.) One repaint per gesture, not per frame.
	let settleTimer: ReturnType<typeof setTimeout> | undefined;
	let settleFrame = 0;
	const SETTLE_MS = 160;

	let halo = $state<MapHalo>();
	// Called on settle (applyTransform) and when the outline or the viewport
	// changes, not on every pan/zoom frame.
	function redrawHalo() {
		halo?.draw(transformX, transformY, transformScale);
	}

	function applyTransform() {
		if (!panZoomLayer) return;
		const layer = panZoomLayer;
		layer.style.transform = `translate(${transformX}px, ${transformY}px) scale(${transformScale})`;
		clearTimeout(settleTimer);
		cancelAnimationFrame(settleFrame);
		layer.style.willChange = 'transform';
		settleTimer = setTimeout(() => {
			layer.style.setProperty('--k', String(1 / transformScale));
			redrawHalo();
			layer.style.willChange = 'auto';
			settleFrame = requestAnimationFrame(() => {
				settleFrame = requestAnimationFrame(() => (layer.style.willChange = 'transform'));
			});
		}, SETTLE_MS);
	}

	// City center coordinates [lon, lat]
	const cityConfigs = {
		jakarta: {
			center: [106.8456, -6.2088] as [number, number],
			scale: 180000
		},
		tokyo: {
			center: [139.6917, 35.6895] as [number, number],
			scale: 180000
		}
	};

	function createProjection(city: City): GeoProjection {
		const config = cityConfigs[city];
		return geoMercator()
			.center(config.center)
			.scale(config.scale)
			.translate([baseWidth / 2, baseHeight / 2]);
	}

	function boundaryToPath(boundary: FeatureCollection | null, projection: GeoProjection): string {
		if (!boundary) return '';
		const pathGenerator = geoPath(projection);
		return boundary.features
			.map((f: Feature<Geometry>) => pathGenerator(f as Feature<Geometry>) || '')
			.join(' ');
	}

	function getWardPaths(
		boundary: FeatureCollection | null,
		projection: GeoProjection,
		city: City
	): Array<{ id: string; path: string; name: string; centroid: { x: number; y: number } }> {
		if (!boundary) return [];
		const pathGenerator = geoPath(projection);
		return boundary.features
			.map((f: Feature<Geometry>, index: number) => {
				const name =
					city === 'tokyo'
						? ((f.properties?.N03_004 || `Ward ${index + 1}`) as string)
						: ((f.properties?.district || `Ward ${index + 1}`) as string);

				const centroidCoords = geoCentroid(f as Feature<Geometry>);
				const projectedCentroid = projection(centroidCoords);

				return {
					id: `${city}-ward-${index}`,
					path: pathGenerator(f) || '',
					name,
					centroid: projectedCentroid
						? { x: projectedCentroid[0], y: projectedCentroid[1] }
						: { x: 0, y: 0 }
				};
			})
			.filter(
				(w: { id: string; path: string; name: string; centroid: { x: number; y: number } }) =>
					w.path
			);
	}

	let hoveredWardId = $state<string | null>(null);
	let selectedWardId = $state<string | null>(null);
	let wardsRendered = $state(false);

	function roadsToSinglePath(roads: number[][][], projection: GeoProjection): string {
		if (!roads || roads.length === 0) return '';

		// Two path-size optimisations for mobile performance:
		// 1. Integer coordinates (Math.round) instead of toFixed(1) — removes decimal
		//    points, cutting ~2 chars per coordinate. With 2.6M coords this saves ~5MB.
		// 2. Skip sub-pixel moves: if the rounded x,y hasn't changed since the previous
		//    point the command is invisible at any zoom level and can be dropped.
		//    Eliminates ~25-35% of commands in dense urban road networks.
		// Combined: path drops from ~15MB/1.3M cmds → ~7MB/900K cmds, halving the
		// time the browser spends parsing and rasterising the SVG.
		const parts: string[] = [];
		for (const road of roads) {
			if (!road || road.length < 2) continue;

			const firstProjected = projection([road[0][1], road[0][0]]);
			if (!firstProjected) continue;

			let prevX = Math.round(firstProjected[0]);
			let prevY = Math.round(firstProjected[1]);
			let segment = `M${prevX},${prevY}`;
			let hasLines = false;

			for (let i = 1; i < road.length; i++) {
				const projected = projection([road[i][1], road[i][0]]);
				if (!projected) continue;
				const x = Math.round(projected[0]);
				const y = Math.round(projected[1]);
				if (x === prevX && y === prevY) continue; // sub-pixel — skip
				segment += `L${x},${y}`;
				prevX = x;
				prevY = y;
				hasLines = true;
			}

			if (hasLines) parts.push(segment);
		}

		return parts.join('');
	}

	// Pre-project ward GeoJSON polygons to screen coordinates and compute bounding boxes.
	// Returns one entry per ward: an array of rings (MultiPolygon has multiple rings)
	// each with its pre-projected points and a tight bounding box for fast rejection.
	type ProjectedRing = {
		pts: Float32Array; // interleaved x,y — avoids object allocation per point
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
	};
	function buildProjectedWardRings(
		features: Feature<Geometry>[],
		projection: GeoProjection
	): ProjectedRing[][] {
		return features.map((f) => {
			const geom = f.geometry;
			const rawRings: number[][][] =
				geom.type === 'Polygon'
					? [geom.coordinates[0]]
					: geom.type === 'MultiPolygon'
						? geom.coordinates.map((poly) => poly[0])
						: [];

			return rawRings.flatMap((rawRing) => {
				const coords: number[] = [];
				let minX = Infinity,
					maxX = -Infinity,
					minY = Infinity,
					maxY = -Infinity;
				for (const coord of rawRing) {
					const p = projection(coord as [number, number]);
					if (!p) continue;
					coords.push(p[0], p[1]);
					if (p[0] < minX) minX = p[0];
					if (p[0] > maxX) maxX = p[0];
					if (p[1] < minY) minY = p[1];
					if (p[1] > maxY) maxY = p[1];
				}
				if (coords.length < 6) return []; // need ≥ 3 points
				return [{ pts: new Float32Array(coords), minX, maxX, minY, maxY }];
			});
		});
	}

	// 2D ray-casting PIP on a pre-projected ring (interleaved Float32Array).
	function pointInRing(px: number, py: number, ring: ProjectedRing): boolean {
		if (px < ring.minX || px > ring.maxX || py < ring.minY || py > ring.maxY) return false;
		const pts = ring.pts;
		const n = pts.length;
		let inside = false;
		let j = n - 2; // previous point (x index)
		for (let i = 0; i < n; i += 2) {
			const xi = pts[i],
				yi = pts[i + 1];
			const xj = pts[j],
				yj = pts[j + 1];
			if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
				inside = !inside;
			}
			j = i;
		}
		return inside;
	}

	// Assign each road segment to the ward that contains its midpoint.
	// Uses 2D Cartesian PIP on pre-projected ward polygons — O(roads × wards) with
	// bbox early-rejection making the average case ~5-10× cheaper than full PIP.
	// Falls back to nearest centroid only for roads exactly on ward boundaries.
	function assignRoadsToWards(
		roads: number[][][],
		wardRings: ProjectedRing[][],
		wardCentroids: Array<{ x: number; y: number }>,
		projection: GeoProjection
	): number[][][][] {
		const n = wardRings.length;
		const wardRoads: number[][][][] = Array.from({ length: n }, () => []);
		if (n === 0 || roads.length === 0) return wardRoads;

		for (const road of roads) {
			if (!road || road.length < 2) continue;
			const mid = road[Math.floor(road.length / 2)];
			const proj = projection([mid[1], mid[0]]);
			if (!proj) continue;
			const px = proj[0],
				py = proj[1];

			let assignedIdx = -1;
			outer: for (let i = 0; i < n; i++) {
				for (const ring of wardRings[i]) {
					if (pointInRing(px, py, ring)) {
						assignedIdx = i;
						break outer;
					}
				}
			}

			// Fallback to nearest centroid for boundary-edge roads inside no single ward
			if (assignedIdx === -1) {
				let minDist = Infinity;
				for (let i = 0; i < n; i++) {
					const dx = px - wardCentroids[i].x;
					const dy = py - wardCentroids[i].y;
					const d = dx * dx + dy * dy;
					if (d < minDist) {
						minDist = d;
						assignedIdx = i;
					}
				}
			}

			if (assignedIdx >= 0) wardRoads[assignedIdx].push(road);
		}

		return wardRoads;
	}

	function projectMarker(
		coords: [number, number],
		projection: GeoProjection
	): { x: number; y: number } | null {
		const projected = projection([coords[1], coords[0]]);
		if (!projected) return null;
		return { x: projected[0], y: projected[1] };
	}

	function getMarkerWidth(title: string): number {
		const charWidth = 7;
		const padding = 24;
		return Math.max(80, title.length * charWidth + padding);
	}

	function handleResize() {
		if (containerElement) {
			const w = containerElement.clientWidth;
			const h = containerElement.clientHeight;
			if (!w || !h) return;
			if (!baseWidth) {
				baseWidth = w;
				baseHeight = h;
			} else {
				// Keep whatever was in the middle in the middle.
				transformX += (w - width) / 2;
				transformY += (h - height) / 2;
				applyTransform();
			}
			width = w;
			height = h;
		}
	}

	function handleMouseDown(e: MouseEvent) {
		if (e.button !== 0) return;
		hasMoved = false;
		isDragging = true;
		dragStart = { x: e.clientX, y: e.clientY };
		lastTransform = { x: transformX, y: transformY };
		e.preventDefault();
	}

	function handleMouseMove(e: MouseEvent) {
		if (!isDragging) return;
		const dx = e.clientX - dragStart.x;
		const dy = e.clientY - dragStart.y;
		if (Math.abs(dx) > 5 || Math.abs(dy) > 5) hasMoved = true;
		transformX = lastTransform.x + dx;
		transformY = lastTransform.y + dy;
		// Direct DOM write — skips Svelte scheduler entirely, no component re-render
		applyTransform();
	}

	function handleMouseUp() {
		isDragging = false;
	}

	let isPinching = false;
	let initialPinchDistance = 0;
	let initialPinchScale = 1;
	let pinchMidpoint = { x: 0, y: 0 };

	function getTouchDistance(touches: TouchList): number {
		const dx = touches[1].clientX - touches[0].clientX;
		const dy = touches[1].clientY - touches[0].clientY;
		return Math.hypot(dx, dy);
	}

	function getTouchMidpoint(touches: TouchList): { x: number; y: number } {
		return {
			x: (touches[0].clientX + touches[1].clientX) / 2,
			y: (touches[0].clientY + touches[1].clientY) / 2
		};
	}

	// Whether the last press moved the map: letting go then isn't a tap on the ward.
	let hasMoved = false;

	function handleWardTap(wardId: string) {
		if (!hasMoved) handleWardClick(wardId);
	}

	function handleTouchStart(e: TouchEvent) {
		e.preventDefault();
		hasMoved = false;
		if (e.touches.length === 2) {
			isPinching = true;
			isDragging = false;
			initialPinchDistance = getTouchDistance(e.touches);
			initialPinchScale = transformScale;
			const rect = containerElement.getBoundingClientRect();
			const mid = getTouchMidpoint(e.touches);
			pinchMidpoint = { x: mid.x - rect.left, y: mid.y - rect.top };
			lastTransform = { x: transformX, y: transformY };
		} else if (e.touches.length === 1 && !isPinching) {
			isDragging = true;
			dragStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
			lastTransform = { x: transformX, y: transformY };
		}
	}

	function handleTouchMove(e: TouchEvent) {
		e.preventDefault();
		if (isPinching && e.touches.length === 2) {
			hasMoved = true;
			const currentDistance = getTouchDistance(e.touches);
			const scaleFactor = currentDistance / initialPinchDistance;
			const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, initialPinchScale * scaleFactor));

			const scaleChange = newScale / initialPinchScale;
			transformX = pinchMidpoint.x - (pinchMidpoint.x - lastTransform.x) * scaleChange;
			transformY = pinchMidpoint.y - (pinchMidpoint.y - lastTransform.y) * scaleChange;
			transformScale = newScale;
			applyTransform();
		} else if (isDragging && e.touches.length === 1) {
			const dx = e.touches[0].clientX - dragStart.x;
			const dy = e.touches[0].clientY - dragStart.y;
			if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
				hasMoved = true;
			}
			transformX = lastTransform.x + dx;
			transformY = lastTransform.y + dy;
			applyTransform();
		}
	}

	function handleTouchEnd(e: TouchEvent) {
		if (e.touches.length < 2) {
			isPinching = false;
		}
		if (e.touches.length === 0) {
			isDragging = false;
		}
	}

	function handleWheel(e: WheelEvent) {
		e.preventDefault();
		const zoomFactor = 0.1;
		const delta = e.deltaY > 0 ? -zoomFactor : zoomFactor;
		const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, transformScale + delta));

		const rect = containerElement.getBoundingClientRect();
		const mouseX = e.clientX - rect.left;
		const mouseY = e.clientY - rect.top;

		const scaleChange = newScale / transformScale;
		transformX = mouseX - (mouseX - transformX) * scaleChange;
		transformY = mouseY - (mouseY - transformY) * scaleChange;
		transformScale = newScale;
		applyTransform();
	}

	export function panToMarker(markerId: number, duration = 800) {
		const marker = markers.find((m) => m.id === markerId);
		if (!marker) return;

		const projection = createProjection(marker.city);
		const projected = projectMarker(marker.coords, projection);
		if (!projected) return;

		const targetX = width / 2 - projected.x * transformScale;
		const targetY = height / 2 - projected.y * transformScale;

		const startX = transformX;
		const startY = transformY;
		const startTime = performance.now();

		function animate(currentTime: number) {
			const elapsed = currentTime - startTime;
			const progress = Math.min(elapsed / duration, 1);
			const eased = 1 - Math.pow(1 - progress, 3);

			transformX = startX + (targetX - startX) * eased;
			transformY = startY + (targetY - startY) * eased;
			applyTransform();

			if (progress < 1) {
				requestAnimationFrame(animate);
			}
		}

		requestAnimationFrame(animate);
	}

	function panToWard(wardId: string, duration = 800) {
		const ward = currentWardPaths.find((w) => w.id === wardId);
		if (!ward) return;

		const targetX = width / 2 - ward.centroid.x * transformScale;
		const targetY = height / 2 - ward.centroid.y * transformScale;

		const startX = transformX;
		const startY = transformY;
		const startTime = performance.now();

		function animate(currentTime: number) {
			const elapsed = currentTime - startTime;
			const progress = Math.min(elapsed / duration, 1);
			const eased = 1 - Math.pow(1 - progress, 3);

			transformX = startX + (targetX - startX) * eased;
			transformY = startY + (targetY - startY) * eased;
			applyTransform();

			if (progress < 1) {
				requestAnimationFrame(animate);
			}
		}

		requestAnimationFrame(animate);
	}

	function handleWardClick(wardId: string) {
		if (selectedWardId === wardId) {
			selectedWardId = null;
		} else {
			selectedWardId = wardId;
			panToWard(wardId);
		}
	}

	export function switchCity(city: City, callback?: () => void) {
		if (city === currentCity) {
			callback?.();
			return;
		}

		transformX = (width - baseWidth) / 2;
		transformY = (height - baseHeight) / 2;
		transformScale = 1;
		applyTransform();
		wardsRendered = false;
		selectedWardId = null;
		hoveredWardId = null;
		currentCity = city;

		if (callback) {
			setTimeout(callback, 100);
		}
	}

	const projection = $derived(baseWidth && baseHeight ? createProjection(currentCity) : null);

	const currentRoads = $derived(currentCity === 'tokyo' ? tokyoRoads : jakartaRoads);
	const currentBoundary = $derived(currentCity === 'tokyo' ? tokyoBoundary : jakartaBoundary);

	// The expensive part, seconds on a phone: only runs when the city or its data
	// changes, never on hover, select, pan or resize.
	const cityPaths = $derived.by(() => {
		if (!projection || !currentBoundary) return { boundaryPath: '', wardPaths: [] };
		const baseWards = getWardPaths(currentBoundary, projection, currentCity);

		// Assign each road to its nearest ward, then build per-ward path strings.
		const roadGroups = assignRoadsToWards(
			currentRoads,
			buildProjectedWardRings(currentBoundary.features, projection),
			baseWards.map((w) => w.centroid),
			projection
		);
		return {
			boundaryPath: boundaryToPath(currentBoundary, projection),
			wardPaths: baseWards.map((ward, i) => ({
				...ward,
				roadsPath: roadsToSinglePath(roadGroups[i], projection)
			}))
		};
	});

	const currentBoundaryPath = $derived(cityPaths.boundaryPath);
	const currentWardPaths = $derived(cityPaths.wardPaths);

	// Merged boundary path — one static DOM node for all ward outlines.
	// Never changes on hover/select, so zero SVG repaints per interaction.
	const allWardsBoundaryPath = $derived(currentWardPaths.map((w) => w.path).join(' '));

	// Dashed grid every 0.05 degrees with a cross at every other meeting point,
	// like the world map's. Wide enough to fill the screen at MIN_SCALE.
	const GRID_STEP = 0.05;
	const GRID_REACH = 20;
	const grid = $derived(projection ? cityGrid(projection, cityConfigs[currentCity].center) : null);
	function cityGrid(p: GeoProjection, [lon, lat]: [number, number]) {
		const steps = Array.from({ length: GRID_REACH * 2 + 1 }, (_, i) => i - GRID_REACH);
		const at = (v: number, i: number) => (Math.round(v / GRID_STEP) + i) * GRID_STEP;
		const xs = steps.map((i) => Math.round(p([at(lon, i), lat])?.[0] ?? 0));
		const ys = steps.map((i) => Math.round(p([lon, at(lat, i)])?.[1] ?? 0)).reverse();
		const [x0, x1, y0, y1] = [xs[0], xs[xs.length - 1], ys[0], ys[ys.length - 1]];
		return {
			lines:
				xs.map((x) => `M${x},${y0}V${y1}`).join('') + ys.map((y) => `M${x0},${y}H${x1}`).join(''),
			crosses: xs.flatMap((x, i) => ys.filter((_, j) => (i + j) % 2 === 0).map((y) => ({ x, y })))
		};
	}

	// Hovering (or selecting) a ward fades the rest of the city back, the way
	// hovering a city does on the world map. The veil covers every other ward and
	// keeps its last shape while it fades out.
	const focusedWard = $derived(
		currentWardPaths.find((w) => w.id === (hoveredWardId ?? selectedWardId)) ?? null
	);
	let lastVeil = '';
	const veilPath = $derived(focusedWard ? (lastVeil = veilAround(focusedWard.id)) : lastVeil);
	function veilAround(id: string): string {
		return currentWardPaths
			.filter((w) => w.id !== id)
			.map((w) => w.path)
			.join(' ');
	}

	const showSkeleton = $derived(isLoading || currentWardPaths.length === 0);
	$effect(() => {
		// Untracked: it also reads the scale, which changes on every zoom frame.
		if (halo && currentBoundaryPath && width && height) untrack(redrawHalo);
	});

	$effect(() => {
		if (currentWardPaths.length === 0 || isLoading) {
			wardsRendered = false;
			return;
		}
		const timer = setTimeout(() => (wardsRendered = true), 100);
		return () => clearTimeout(timer);
	});

	// Markers wait until the roads are drawn and the skeleton has fully faded
	// out; floating over its dot screen they are unreadable.
	let skeletonGone = $state(false);
	$effect(() => {
		if (showSkeleton) skeletonGone = false;
	});
	const markersVisible = $derived(wardsRendered && skeletonGone);

	const projectedMarkers = $derived(
		projection
			? markers
					.filter((m) => m.city === currentCity)
					.map((m) => {
						const pos = projectMarker(m.coords, projection);
						return pos ? { ...m, x: pos.x, y: pos.y } : null;
					})
					.filter((m): m is NonNullable<typeof m> => m !== null)
			: []
	);

	onMount(() => {
		if (!browser) return;

		handleResize();
		applyTransform();
		window.addEventListener('resize', handleResize);
		window.addEventListener('mousemove', handleMouseMove);
		window.addEventListener('mouseup', handleMouseUp);
		// Svelte makes ontouchstart/ontouchmove passive, and these must be able to
		// stop the page from scrolling along with the map.
		const offTouch = [
			on(containerElement, 'touchstart', handleTouchStart, { passive: false }),
			on(containerElement, 'touchmove', handleTouchMove, { passive: false })
		];

		return () => {
			window.removeEventListener('resize', handleResize);
			window.removeEventListener('mousemove', handleMouseMove);
			window.removeEventListener('mouseup', handleMouseUp);
			offTouch.forEach((off) => off());
			clearTimeout(settleTimer);
			cancelAnimationFrame(settleFrame);
		};
	});
</script>

<div
	class={['map-container', { dragging: isDragging }]}
	bind:this={containerElement}
	onmousedown={handleMouseDown}
	ontouchend={handleTouchEnd}
	onwheel={handleWheel}
	role="application"
	aria-label="Interactive city roads map"
>
	<!-- Loading: a halftone screen over the whole map, outside the pan/zoom
	     layer so it always fills the screen whatever the zoom. -->
	{#if showSkeleton}
		<MapSkeleton onoutroend={() => (skeletonGone = true)} />
	{/if}

	<!--
		GPU-composited pan/zoom layer.
		will-change:transform (set from applyTransform) promotes this div to its
		own compositor layer, so pan/zoom mid-gesture is a GPU-only operation; it
		is re-rasterised once, crisply, when the gesture settles.
	-->
	<div bind:this={panZoomLayer} class="pan-zoom-layer">
		{#if wardsRendered && currentBoundaryPath}
			<MapHalo bind:this={halo} boundaryPath={currentBoundaryPath} {width} {height} />
		{/if}
		<svg {width} {height} class="map-svg">
			<defs>
				{#if currentBoundaryPath}
					<clipPath id="{currentCity}-clip">
						<path d={currentBoundaryPath} />
					</clipPath>
				{/if}
			</defs>

			<!-- Ward rendering — 3-layer approach to eliminate per-hover SVG repaints:
			     Layer 1: single merged path for all ward outlines (static, never changes on interaction)
			     Layer 2: 1-2 overlay paths for highlighted wards (only these update on hover/select)
			     Layer 3: transparent hit-target paths (no visual attributes change on interaction) -->
			{#if wardsRendered}
				{#if grid}
					<path d={grid.lines} class="grid-lines" />
					{#each grid.crosses as c}
						<path d="M-4,0h8M0,-4v8" class="grid-cross" style="--x: {c.x}px; --y: {c.y}px" />
					{/each}
				{/if}

				<!-- City outline only, no lines between wards: stroke every ward, then
				     cover the inside with paper so just the outer half-stroke is left. -->
				<path d={allWardsBoundaryPath} class="outline" />
				<path d={allWardsBoundaryPath} class="land" />

				<!-- Layer 1: Per-ward road paths — static attributes, no reactive deps.
				     Svelte never touches these on hover/select; only city/resize rebuilds them. -->
				{#each currentWardPaths as ward (ward.id)}
					{#if ward.roadsPath}
						<path
							d={ward.roadsPath}
							fill="none"
							stroke="rgba(0, 0, 0, 0.4)"
							style="stroke-width: calc(0.5px * var(--k, 1))"
							pointer-events="none"
							class="ward-roads"
						/>
					{/if}
				{/each}
			{/if}
		</svg>

		<!-- Layer 2: the veil, on its own compositor layer, so fading it in and out
		     never repaints the roads underneath. -->
		<svg {width} {height} class={['map-svg veil', { on: focusedWard !== null }]} aria-hidden="true">
			<path d={veilPath} />
		</svg>

		<svg {width} {height} class="map-svg">
			{#if wardsRendered}
				<!-- Layer 3: Invisible hit targets — fill="transparent" makes the whole area
				     clickable but no visual attributes ever change, so zero SVG repaints -->
				{#each currentWardPaths as ward (ward.id)}
					<path
						d={ward.path}
						fill="transparent"
						stroke="none"
						pointer-events="all"
						class="ward-hit-target"
						onmouseenter={() => (hoveredWardId = ward.id)}
						onmouseleave={() => (hoveredWardId = null)}
						onfocus={(e) => e.currentTarget.matches(':focus-visible') && (hoveredWardId = ward.id)}
						onblur={() => (hoveredWardId = null)}
						onclick={() => handleWardTap(ward.id)}
						ontouchend={(e) => {
							e.stopPropagation();
							handleWardTap(ward.id);
						}}
						onkeydown={(e) => e.key === 'Enter' && handleWardClick(ward.id)}
						role="button"
						tabindex="0"
						aria-label={`${ward.name} ward`}
						aria-pressed={selectedWardId === ward.id}
					/>
				{/each}
			{/if}

			{#if focusedWard && wardsRendered}
				<text
					x={focusedWard.centroid.x}
					y={focusedWard.centroid.y}
					text-anchor="middle"
					dominant-baseline="middle"
					class="ward-label"
					pointer-events="none">{focusedWard.name}</text
				>
			{/if}

			<!-- Markers — these use transformScale for size compensation so they stay
			     visually constant during zoom. Only re-renders on zoom (transformScale
			     change), not during pan (transformX/Y change). -->
			{#each markersVisible ? projectedMarkers : [] as marker (marker.id)}
				{@const markerWidth = getMarkerWidth(marker.title)}
				<g
					class={['marker', { selected: selectedMarkerId === marker.id, current: marker.id === 1 }]}
					transform="translate({marker.x}, {marker.y})"
					onclick={() => onmarkerclick(marker.id)}
					onkeydown={(e) => e.key === 'Enter' && onmarkerclick(marker.id)}
					role="button"
					tabindex="0"
					aria-label={marker.title}
				>
					<rect
						x={-markerWidth / 2 / transformScale}
						y={-35 / transformScale}
						width={markerWidth / transformScale}
						height={28 / transformScale}
						rx={14 / transformScale}
						class="marker-bg"
					/>
					<polygon
						points="
							{-7 / transformScale},{-7 / transformScale}
							{7 / transformScale},{-7 / transformScale}
							0,0
						"
						class="marker-arrow"
					/>
					<text
						y={-18 / transformScale}
						text-anchor="middle"
						class="marker-text"
						font-size={12 / transformScale}
					>
						{marker.title}
					</text>
				</g>
			{/each}
		</svg>
	</div>
</div>

<style>
	.map-container {
		position: relative;
		width: 100%;
		height: 100%;
		background: var(--paper, #f3f2ee);
		cursor: grab;
		overflow: hidden;
		touch-action: none;
		/* Isolate layout recalculations to this subtree */
		contain: layout;
	}

	.map-container.dragging {
		cursor: grabbing;
	}

	/* GPU compositor layer. will-change:transform pre-promotes this element so Chrome
	   rasterises it on the compositor thread (not the main thread) as soon as the
	   roads path is painted. Without it, the first touchstart triggers a synchronous
	   layer promotion that blocks the main thread for the full SVG rasterisation time
	   — the exact "first-touch jank" users feel on mobile.
	   With the road path now ~7 MB / 900K commands (halved from ~15 MB / 1.3M by
	   integer coords + sub-pixel skipping), the compositor rasterisation is fast
	   enough not to stall the initial page paint.
	   transform-origin:0 0 matches pan/zoom math (offsets relative to top-left). */
	.pan-zoom-layer {
		will-change: transform;
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		transform-origin: 0 0;
	}

	.ward-roads {
		pointer-events: none;
	}

	/* overflow:visible is critical: road paths project to coordinates beyond the SVG's
	   width×height (the road network bbox is 1035×1104 but the SVG is ~1200×820).
	   With the old <g transform> approach the SVG clipped AFTER the inner transform,
	   making out-of-bounds paths visible. With the CSS-transform approach the SVG
	   clips first. Setting overflow:visible restores equivalent behaviour — the
	   .map-container's overflow:hidden is the sole clip boundary. */
	.map-svg {
		position: absolute;
		top: 0;
		left: 0;
		display: block;
		overflow: visible;
	}

	.grid-lines,
	.grid-cross {
		fill: none;
		pointer-events: none;
	}

	.grid-lines {
		stroke: rgba(17, 17, 16, 0.14);
		stroke-width: calc(1px * var(--k, 1));
		stroke-dasharray: calc(4px * var(--k, 1)) calc(6px * var(--k, 1));
	}

	.grid-cross {
		stroke: rgba(17, 17, 16, 0.45);
		stroke-width: 1px;
		transform: translate(var(--x), var(--y)) scale(var(--k, 1));
	}

	.outline {
		fill: none;
		stroke: rgba(17, 17, 16, 0.8);
		stroke-width: calc(2px * var(--k, 1));
		stroke-linejoin: round;
		pointer-events: none;
	}

	.land {
		fill: var(--paper, #f3f2ee);
		pointer-events: none;
	}

	.veil {
		opacity: 0;
		pointer-events: none;
		will-change: opacity;
		transition: opacity 0.35s ease;
	}

	.veil.on {
		opacity: 0.6;
	}

	.veil path {
		fill: var(--paper, #f3f2ee);
	}

	@media (prefers-reduced-motion: reduce) {
		.veil {
			transition: none;
		}
	}

	.ward-hit-target {
		cursor: pointer;
		outline: none;
	}

	.ward-label {
		fill: var(--ink, #111110);
		font-family: var(--font-serif, serif);
		font-size: calc(26px * var(--k, 1));
		font-weight: 400;
		/* A paper-coloured halo so the label stays legible over the dot screen. */
		paint-order: stroke;
		stroke: var(--paper, #f3f2ee);
		stroke-width: calc(4px * var(--k, 1));
		stroke-linejoin: round;
	}

	.marker {
		cursor: pointer;
	}

	/* Newsprint markers: paper pill with an ink rule by default, solid ink when
	   selected. The current role is marked by a heavier rule, not green. */
	.marker-bg {
		fill: var(--paper, #f3f2ee);
		stroke: var(--ink, #111110);
		stroke-width: 1.25;
		transition:
			fill 0.2s ease,
			stroke-width 0.2s ease;
	}

	.marker.current .marker-bg {
		stroke-width: 2.25;
	}

	.marker.selected .marker-bg {
		fill: var(--ink, #111110);
	}

	.marker-arrow {
		fill: var(--ink, #111110);
		transition: fill 0.2s ease;
	}

	.marker-text {
		fill: var(--ink, #111110);
		font-weight: 600;
		font-family: var(--font-sans, sans-serif);
		transition: fill 0.2s ease;
	}

	.marker.selected .marker-text {
		fill: var(--paper, #f3f2ee);
	}
</style>
