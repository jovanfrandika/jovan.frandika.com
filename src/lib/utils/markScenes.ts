/**
 * The little sculptures on /projects, as signed distance fields: each `dist`
 * gives how far a point is from the object's surface (y up, roughly within a
 * unit sphere). ProjectMark lights them and prints them as halftone.
 */
export type Scene = {
	dist: (x: number, y: number, z: number, t: number) => number;
	/** The object's own darkness at a point: 0 is marble, 1 is ink. */
	tone?: (x: number, y: number, z: number, t: number) => number;
	/** Resting turn and how far it swings either side, in radians. */
	yaw: number;
	swing: number;
	/** How far the viewer looks down on it, in radians. */
	pitch: number;
	/** Lean within the picture plane, in radians. */
	roll?: number;
};

const { abs, max, min, hypot, sin, cos, atan2, PI } = Math;

const box = (x: number, y: number, z: number, a: number, b: number, c: number, r = 0.015) => {
	const dx = abs(x) - a + r;
	const dy = abs(y) - b + r;
	const dz = abs(z) - c + r;
	return hypot(max(dx, 0), max(dy, 0), max(dz, 0)) + min(max(dx, dy, dz), 0) - r;
};

/** Upright cylinder. */
const post = (x: number, y: number, z: number, r: number, h: number) => {
	const dx = hypot(x, z) - r;
	const dy = abs(y) - h;
	return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0));
};

const ellipsoid = (x: number, y: number, z: number, a: number, b: number, c: number) => {
	const k = hypot(x / a, y / b, z / c);
	const g = hypot(x / (a * a), y / (b * b), z / (c * c));
	return g ? (k * (k - 1)) / g : -min(a, b, c);
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/** How far Pandora's lid is raised: mostly shut, now and then lifted. */
const lift = (t: number) => {
	const p = (t % 11) / 11;
	const open =
		p < 0.3 ? 0 : p < 0.5 ? (p - 0.3) / 0.2 : p < 0.7 ? 1 : p < 0.9 ? (0.9 - p) / 0.2 : 0;
	return 0.3 * smooth(open);
};

export const SCENES: Record<string, Scene> = {
	// A torii, the gate to the shrines whose seals it collects.
	Seal: {
		yaw: 0.45,
		swing: 0.4,
		pitch: 0.1,
		dist(x, y, z) {
			const ax = abs(x);
			const legs = post(ax - 0.52 - (0.1 * (0.6 - y)) / 1.4, y + 0.14, z, 0.095, 0.72);
			const feet = post(ax - 0.62, y + 0.84, z, 0.15, 0.06);
			const tie = box(x, y - 0.24, z, 0.78, 0.065, 0.07);
			const strut = box(x, y - 0.42, z, 0.06, 0.14, 0.05);
			// The top beams sweep up towards their ends.
			const bend = y - 0.14 * x * x;
			const beam = box(x, bend - 0.6, z, 0.88, 0.065, 0.11);
			const cap = box(x, bend - 0.73, z, 1, 0.07, 0.17);
			return min(legs, feet, tie, strut, beam, cap) * 0.85;
		}
	},
	// Two beamed notes: the song nobody could name.
	Mahora: {
		yaw: -0.35,
		swing: 0.55,
		pitch: 0.12,
		dist(x, y, z) {
			const head = (hx: number, hy: number) => {
				const dx = x - hx;
				const dy = y - hy;
				return ellipsoid(dx * 0.92 + dy * 0.39, dy * 0.92 - dx * 0.39, z, 0.31, 0.22, 0.24);
			};
			const slope = y - 0.2 * x;
			return (
				min(
					head(-0.56, -0.66),
					head(0.42, -0.46),
					post(x + 0.32, y - 0.02, z, 0.065, 0.64),
					post(x - 0.66, y - 0.2, z, 0.065, 0.64),
					box(x - 0.17, slope - 0.66, z, 0.55, 0.13, 0.075)
				) * 0.9
			);
		}
	},
	// A record, spinning.
	irie: {
		yaw: 0.35,
		swing: 0.18,
		pitch: -0.12,
		dist(x, y, z) {
			const r = hypot(x, y);
			return max(r - 0.94, abs(z) - 0.03, 0.045 - r);
		},
		tone(x, y, z, t) {
			const r = hypot(x, y);
			if (r > 0.94 || abs(z) < 0.02) return 0.9;
			const a = atan2(y, x);
			if (r < 0.33) return r > 0.3 ? 0.9 : cos(a + t * 1.1) > 0 ? 0.08 : 0.42;
			// Two opposite fans of light on the grooves, wavering as it turns.
			const fan = abs(cos(a - 0.75 * PI + 0.05 * sin(t * 1.1 + r * 9))) ** 14;
			const groove = 0.06 * sin(r * 70);
			return 0.93 - 0.8 * fan + (r > 0.62 && r < 0.65 ? -0.25 : groove);
		}
	},
	// The spear of Lugh, after the god who shares the name.
	lugh: {
		yaw: 0.5,
		swing: 0.75,
		pitch: 0,
		roll: -0.42,
		dist(x, y, z) {
			// Leaf-shaped blade with a ridge down the middle.
			const v = (y + 0.12) / 1.12;
			const half = v > 0 && v < 1 ? 0.25 * sin(PI * v ** 0.5) : 0;
			const blade = max((abs(x) + abs(z) * 2 - half) * 0.42, abs(y - 0.44) - 0.56);
			const socket = post(x, y + 0.2, z, 0.085, 0.16);
			const ring = post(x, y + 0.36, z, 0.12, 0.035);
			const shaft = post(x, y + 0.7, z, 0.05, 0.34);
			return min(blade, socket, ring, shaft);
		},
		tone: (_x, y) => (y < -0.4 ? 0.45 : 0)
	},
	// The box. The lid lifts a little, light gets as far as the gap, and it shuts.
	Pandora: {
		yaw: 0.62,
		swing: 0.16,
		pitch: 0.42,
		dist(x, y, z, t) {
			const up = lift(t);
			const body = box(x, y + 0.3, z, 0.66, 0.4, 0.48);
			const foot = box(x, y + 0.72, z, 0.72, 0.06, 0.54);
			const lid = box(x, y - 0.22 - up, z, 0.72, 0.1, 0.54);
			const crown = box(x, y - 0.37 - up, z, 0.56, 0.06, 0.38);
			return min(body, foot, lid, crown);
		},
		tone(x, y, z, t) {
			const up = lift(t);
			if (y < 0.115 && y > 0.115 - up * 0.45) return -up * 2.5;
			// A clasp on the front.
			return abs(x) < 0.09 && y < 0.02 && y > -0.2 && z > 0.4 ? 0.75 : 0;
		}
	}
};
