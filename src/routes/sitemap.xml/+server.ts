import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const baseUrl = 'https://jovan.frandika.com';

	// Static pages. /journey is deliberately left out — it is still reachable
	// and crawlable via the nav, just not advertised here.
	// lastmod comes from git at build time (see vite.config.ts), so it only
	// moves when the page's content actually changes.
	const staticPages = [
		{ url: '/', priority: '1.0', changefreq: 'weekly', lastmod: __LANDING_PAGE_LASTMOD__ },
		{ url: '/projects', priority: '0.9', changefreq: 'weekly', lastmod: __PROJECTS_LASTMOD__ },
		{ url: '/book', priority: '0.7', changefreq: 'weekly', lastmod: __BOOK_LASTMOD__ }
	];

	// Build XML
	const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${staticPages
	.map(
		(page) => `  <url>
    <loc>${baseUrl}${page.url}</loc>
    <lastmod>${page.lastmod}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
    <image:image>
      <image:loc>${baseUrl}/og.png</image:loc>
      <image:title>Jovan Frandika</image:title>
    </image:image>
  </url>`
	)
	.join('\n')}
</urlset>`.trim();

	return new Response(xml, {
		headers: {
			'Content-Type': 'application/xml',
			'Cache-Control': 'max-age=0, s-maxage=3600'
		}
	});
};
