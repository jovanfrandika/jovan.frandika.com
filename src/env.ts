import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_R2_URL: {
		public: true,
		static: true, // read at build time and written into the client bundle
		description: "CDN URL for /journey's map data"
	}
});
