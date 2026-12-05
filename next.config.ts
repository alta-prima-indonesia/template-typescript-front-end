import type { NextConfig } from 'next'

// Baseline hardening; no nonce-based CSP (incompatible with Partial Prerendering)
const securityHeaders = [
	{
		key: 'X-Content-Type-Options',
		value: 'nosniff',
	},
	{
		key: 'X-Frame-Options',
		value: 'DENY',
	},
	{
		key: 'Referrer-Policy',
		value: 'strict-origin-when-cross-origin',
	},
	{
		key: 'Permissions-Policy',
		value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
	},
]

const nextConfig: NextConfig = {
	cacheComponents: true,
	compiler: {
		...(process.env.NODE_ENV === 'production'
			? {
					reactRemoveProperties: {
						properties: [
							'^data-testid$',
						],
					},
					removeConsole: {
						exclude: [
							'error',
							'warn',
							'info',
							'table',
						],
					},
				}
			: {}),
	},
	devIndicators: {
		position: 'bottom-right',
	},
	experimental: {
		// Rust React Compiler in Turbopack; without it `reactCompiler` needs babel-plugin-react-compiler
		turbopackRustReactCompiler: true,
	},
	headers: async () => [
		{
			headers: securityHeaders,
			source: '/:path*',
		},
	],
	logging: {
		// Dev logs each Server Function call with its arguments, which include the sign-in password
		serverFunctions: false,
	},
	// Self-hosted in Docker: `.next/standalone` carries only the traced runtime files
	output: 'standalone',
	partialPrefetching: true,
	poweredByHeader: false,
	productionBrowserSourceMaps: false,
	reactCompiler: true,
	reactStrictMode: false, // No double render in development
	typedRoutes: true,
	typescript: {
		tsconfigPath: 'tsconfig.json',
	},
}

export default nextConfig
