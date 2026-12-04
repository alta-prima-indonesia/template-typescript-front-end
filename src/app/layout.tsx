import { TimezoneCookie } from '@/components/timezone-cookie'
import { site } from '@/lib/site'
import '@/styles/global.css'

import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
	applicationName: site.name,
	description: site.description,
	// Private app: keep it out of search engines, so pages set no canonical either
	robots: {
		follow: false,
		index: false,
	},
	title: {
		default: site.name,
		template: `%s · ${site.name}`,
	},
}

export const viewport: Viewport = {
	colorScheme: 'light dark',
	initialScale: 1,
	themeColor: [
		{
			color: site.themeColor,
			media: '(prefers-color-scheme: light)',
		},
		{
			color: site.themeColorDark,
			media: '(prefers-color-scheme: dark)',
		},
	],
	width: 'device-width',
}

export default function RootLayout({ children }: LayoutProps<'/'>): ReactNode {
	return (
		<html lang="en">
			<body className="flex min-h-dvh antialiased">
				<TimezoneCookie />
				{children}
			</body>
		</html>
	)
}
