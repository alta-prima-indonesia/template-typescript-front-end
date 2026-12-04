import { site } from '@/lib/site'

import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
	return {
		background_color: site.themeColor,
		description: site.description,
		display: 'standalone',
		id: '/',
		lang: 'en',
		name: site.name,
		scope: '/',
		short_name: site.shortName,
		start_url: '/',
		theme_color: site.themeColor,
	}
}
