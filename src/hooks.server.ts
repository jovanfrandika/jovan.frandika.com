import type { Handle } from '@sveltejs/kit/hooks';

/**
 * Edge-compatible in-memory rate limiter
 * Tracks requests per IP address with automatic cleanup
 */
class RateLimiter {
	private requests: Map<
		string,
		{
			count: number;
			resetTime: number;
		}
	> = new Map();
	private readonly limit: number;
	private readonly windowMs: number;
	private lastCleanup = Date.now();
	private readonly cleanupInterval = 60000; // Cleanup every minute

	constructor(limit: number, windowMs: number) {
		this.limit = limit;
		this.windowMs = windowMs;
	}

	check(identifier: string): { allowed: boolean; resetTime: number } {
		this.cleanup();

		const now = Date.now();
		const record = this.requests.get(identifier);

		if (!record || now > record.resetTime) {
			// First request or window expired
			this.requests.set(identifier, {
				count: 1,
				resetTime: now + this.windowMs
			});
			return { allowed: true, resetTime: now + this.windowMs };
		}

		if (record.count >= this.limit) {
			// Rate limit exceeded
			return { allowed: false, resetTime: record.resetTime };
		}

		// Increment count
		record.count++;
		this.requests.set(identifier, record);
		return { allowed: true, resetTime: record.resetTime };
	}

	private cleanup(): void {
		const now = Date.now();
		if (now - this.lastCleanup < this.cleanupInterval) {
			return;
		}

		// Remove expired entries
		for (const [key, record] of this.requests.entries()) {
			if (now > record.resetTime) {
				this.requests.delete(key);
			}
		}

		this.lastCleanup = now;
	}
}

// Create rate limiter: 60 requests per minute per IP
const rateLimiter = new RateLimiter(60, 60000);

// API routes that should be rate limited
const RATE_LIMITED_ROUTES = ['/api/'];

function shouldRateLimit(pathname: string): boolean {
	return RATE_LIMITED_ROUTES.some((route) => pathname.startsWith(route));
}

function getClientIdentifier(event: { getClientAddress: () => string }): string {
	// Use IP address as identifier
	// In production, you might want to combine with user-agent or other factors
	return event.getClientAddress();
}

// Mirrors the /* block in the project-root _headers file. That file only
// covers static assets and prerendered pages served by the ASSETS binding;
// responses produced here by the Worker (sitemap.xml, the /about,
// /music and /parallax redirects) never pass through it, so they would
// otherwise ship bare. The CSP itself comes from csp in vite.config.ts.
function applySecurityHeaders(response: Response): Response {
	response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('X-Frame-Options', 'DENY');
	return response;
}

export const handle: Handle = async ({ event, resolve }) => {
	let userid = event.cookies.get('userid');

	if (!userid) {
		// if this is the first time the user has visited this app,
		// set a cookie so that we recognise them when they return
		userid = crypto.randomUUID();
		event.cookies.set('userid', userid, { path: '/' });
	}

	event.locals.userid = userid;

	// Apply rate limiting to API routes
	if (shouldRateLimit(event.url.pathname)) {
		const identifier = getClientIdentifier(event);
		const { allowed, resetTime } = rateLimiter.check(identifier);

		if (!allowed) {
			const retryAfter = Math.ceil((resetTime - Date.now()) / 1000);
			return applySecurityHeaders(
				Response.json(
					{
						error: 'Too Many Requests',
						message: 'Rate limit exceeded. Please try again later.',
						retryAfter
					},
					{
						status: 429,
						headers: {
							'Retry-After': retryAfter.toString(),
							'X-RateLimit-Limit': '60',
							'X-RateLimit-Reset': new Date(resetTime).toISOString()
						}
					}
				)
			);
		}

		// Add rate limit headers to successful responses
		const response = await resolve(event);
		response.headers.set('X-RateLimit-Limit', '60');
		response.headers.set('X-RateLimit-Reset', new Date(resetTime).toISOString());
		return applySecurityHeaders(response);
	}

	return applySecurityHeaders(await resolve(event));
};
