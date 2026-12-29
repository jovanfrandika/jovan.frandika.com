/**
 * Script to trim road data - remove unnecessary fields, simplify structure,
 * and clip roads to boundary polygons for smooth edges
 */

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INPUT_DIR = path.join(__dirname, '..', 'static', 'threejs');
const OUTPUT_DIR = INPUT_DIR;

/**
 * Check if a point is inside a polygon using ray casting algorithm
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @param {Array} polygon - Array of [lon, lat] coordinates
 */
function pointInPolygon(lat, lon, polygon) {
	let inside = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const xi = polygon[i][0],
			yi = polygon[i][1];
		const xj = polygon[j][0],
			yj = polygon[j][1];

		if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
			inside = !inside;
		}
	}
	return inside;
}

/**
 * Check if a point is inside any polygon of a MultiPolygon or Polygon geometry
 */
function pointInGeometry(lat, lon, geometry) {
	if (geometry.type === 'Polygon') {
		// Polygon: coordinates is [outer, ...holes]
		return pointInPolygon(lat, lon, geometry.coordinates[0]);
	} else if (geometry.type === 'MultiPolygon') {
		// MultiPolygon: coordinates is [[outer, ...holes], [outer, ...holes], ...]
		for (const polygon of geometry.coordinates) {
			if (pointInPolygon(lat, lon, polygon[0])) {
				return true;
			}
		}
	}
	return false;
}

/**
 * Check if a point is inside any feature of a GeoJSON FeatureCollection
 */
function pointInBoundary(lat, lon, boundaryGeoJSON) {
	for (const feature of boundaryGeoJSON.features) {
		if (pointInGeometry(lat, lon, feature.geometry)) {
			return true;
		}
	}
	return false;
}

/**
 * Find intersection point between a line segment and polygon edge
 */
function lineIntersection(p1, p2, p3, p4) {
	const x1 = p1[1],
		y1 = p1[0]; // lon, lat
	const x2 = p2[1],
		y2 = p2[0];
	const x3 = p3[0],
		y3 = p3[1]; // polygon uses [lon, lat]
	const x4 = p4[0],
		y4 = p4[1];

	const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
	if (Math.abs(denom) < 1e-10) return null;

	const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
	const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;

	if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
		return [y1 + t * (y2 - y1), x1 + t * (x2 - x1)]; // [lat, lon]
	}
	return null;
}

/**
 * Find the intersection point where a line segment crosses the boundary
 */
function findBoundaryIntersection(p1, p2, boundaryGeoJSON) {
	let closestIntersection = null;
	let closestDist = Infinity;

	for (const feature of boundaryGeoJSON.features) {
		const geometry = feature.geometry;
		let rings = [];

		if (geometry.type === 'Polygon') {
			rings = [geometry.coordinates[0]];
		} else if (geometry.type === 'MultiPolygon') {
			rings = geometry.coordinates.map((p) => p[0]);
		}

		for (const ring of rings) {
			for (let i = 0; i < ring.length - 1; i++) {
				const intersection = lineIntersection(p1, p2, ring[i], ring[i + 1]);
				if (intersection) {
					const dist = Math.pow(intersection[0] - p1[0], 2) + Math.pow(intersection[1] - p1[1], 2);
					if (dist < closestDist) {
						closestDist = dist;
						closestIntersection = intersection;
					}
				}
			}
		}
	}

	return closestIntersection;
}

/**
 * Clip a road segment to the boundary, creating smooth edges
 */
function clipRoadToBoundary(roadCoords, boundaryGeoJSON) {
	const clippedSegments = [];
	let currentSegment = [];

	for (let i = 0; i < roadCoords.length; i++) {
		const point = roadCoords[i];
		const isInside = pointInBoundary(point[0], point[1], boundaryGeoJSON);

		if (isInside) {
			// If this is the first point of a new segment and we came from outside
			if (currentSegment.length === 0 && i > 0) {
				const prevPoint = roadCoords[i - 1];
				const intersection = findBoundaryIntersection(prevPoint, point, boundaryGeoJSON);
				if (intersection) {
					currentSegment.push(intersection);
				}
			}
			currentSegment.push(point);
		} else {
			// Point is outside
			if (currentSegment.length > 0) {
				// We were inside, now going outside - find intersection
				const prevPoint = roadCoords[i - 1];
				const intersection = findBoundaryIntersection(prevPoint, point, boundaryGeoJSON);
				if (intersection) {
					currentSegment.push(intersection);
				}
				// Save current segment if it has at least 2 points
				if (currentSegment.length >= 2) {
					clippedSegments.push(currentSegment);
				}
				currentSegment = [];
			}
		}
	}

	// Don't forget the last segment
	if (currentSegment.length >= 2) {
		clippedSegments.push(currentSegment);
	}

	return clippedSegments;
}

/**
 * Trim and clip road data to boundary
 */
function trimRoadData(cityName) {
	console.log(`\n=== Trimming ${cityName.toUpperCase()} road data ===`);

	const inputPath = path.join(INPUT_DIR, `${cityName}-roads.json`);
	const boundaryPath = path.join(INPUT_DIR, `${cityName}-boundary.json`);
	const outputPath = path.join(OUTPUT_DIR, `${cityName}-trimmed-roads.json`);

	// Read original data
	const originalData = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
	const boundaryGeoJSON = JSON.parse(fs.readFileSync(boundaryPath, 'utf8'));

	console.log(`Original roads: ${originalData.elements.length}`);
	console.log(`Original size: ${(fs.statSync(inputPath).size / 1024 / 1024).toFixed(2)} MB`);
	console.log(`Boundary features: ${boundaryGeoJSON.features.length}`);

	// Extract coordinates and clip to boundary
	const trimmedRoads = [];
	let clippedCount = 0;
	let totalSegments = 0;

	for (const el of originalData.elements) {
		if (!el.geometry || el.geometry.length < 2) continue;

		// Convert to [lat, lon] format
		const roadCoords = el.geometry.map((node) => [node.lat, node.lon]);

		// Clip road to boundary
		const clippedSegments = clipRoadToBoundary(roadCoords, boundaryGeoJSON);

		if (clippedSegments.length > 0) {
			clippedCount++;
			for (const segment of clippedSegments) {
				trimmedRoads.push(segment);
				totalSegments++;
			}
		}
	}

	console.log(`Roads with segments inside boundary: ${clippedCount}`);
	console.log(`Total clipped segments: ${totalSegments}`);

	// Save trimmed data (JSON)
	const jsonData = JSON.stringify(trimmedRoads);
	fs.writeFileSync(outputPath, jsonData);

	// Save gzipped version
	const gzipPath = outputPath + '.gz';
	const gzippedData = zlib.gzipSync(jsonData, { level: 9 });
	fs.writeFileSync(gzipPath, gzippedData);

	const trimmedSize = fs.statSync(outputPath).size / 1024 / 1024;
	const gzipSize = fs.statSync(gzipPath).size / 1024 / 1024;
	const originalSize = fs.statSync(inputPath).size / 1024 / 1024;
	const reduction = ((1 - trimmedSize / originalSize) * 100).toFixed(1);
	const gzipReduction = ((1 - gzipSize / originalSize) * 100).toFixed(1);

	console.log(`Trimmed size: ${trimmedSize.toFixed(2)} MB`);
	console.log(`Gzipped size: ${gzipSize.toFixed(2)} MB`);
	console.log(`Size reduction: ${reduction}% (JSON), ${gzipReduction}% (gzip)`);
	console.log(`✅ Saved to: ${outputPath}`);
	console.log(`✅ Saved to: ${gzipPath}`);

	return { originalSize, trimmedSize, gzipSize, reduction, gzipReduction };
}

/**
 * Main execution
 */
async function main() {
	console.log('Starting road data trimming with boundary clipping...');
	console.log(`Directory: ${OUTPUT_DIR}\n`);

	try {
		const jakartaStats = trimRoadData('jakarta');
		const tokyoStats = trimRoadData('tokyo');

		console.log('\n=== Summary ===');
		console.log(
			`Jakarta: ${jakartaStats.originalSize.toFixed(2)} MB → ${jakartaStats.trimmedSize.toFixed(
				2
			)} MB (JSON) → ${jakartaStats.gzipSize.toFixed(2)} MB (gzip)`
		);
		console.log(
			`Tokyo: ${tokyoStats.originalSize.toFixed(2)} MB → ${tokyoStats.trimmedSize.toFixed(
				2
			)} MB (JSON) → ${tokyoStats.gzipSize.toFixed(2)} MB (gzip)`
		);

		console.log('\n📦 Files ready to upload to R2 bucket:');
		console.log(
			`   - static/threejs/jakarta-trimmed-roads.json.gz (upload with Content-Encoding: gzip)`
		);
		console.log(
			`   - static/threejs/tokyo-trimmed-roads.json.gz (upload with Content-Encoding: gzip)`
		);
		console.log('\n💡 For R2, upload the .gz files as .json with these headers:');
		console.log(`   Content-Type: application/json`);
		console.log(`   Content-Encoding: gzip`);
	} catch (error) {
		console.error('\n❌ Trimming failed:', error.message);
		console.error(error.stack);
		process.exit(1);
	}
}

main();
