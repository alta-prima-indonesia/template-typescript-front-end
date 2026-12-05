import { defineConfig, devices } from '@playwright/test'

// E2E tests run against the production artifact the Dockerfile ships: the standalone server.js with
// .next/static and public copied next to it. A separate port keeps them clear of a running `bun run dev`.
// The back-end is replaced by e2e/fake-api.ts, so E2E needs no database or back-end checkout.
const port = 3100
const baseURL = `http://localhost:${port}`
// No local imports here: under `bun run` (bunfig `[run] bun = true`) Playwright fails to load a TS module from the config
const fakeApiPort = 3101
const fakeApiKey = 'e2e-api-key'
// Also in e2e/helpers.ts, which signs fake session cookies with it
const sessionSecret = 'e2e-session-secret-0123456789abcdef'

export default defineConfig({
	forbidOnly: !!process.env.CI,
	fullyParallel: true,
	// Playwright's bundled Chromium: `bunx playwright install --with-deps chromium` (CI does the same)
	projects: [
		{
			name: 'chromium',
			use: devices['Desktop Chrome'],
		},
	],
	reporter: process.env.CI ? 'github' : 'list',
	retries: process.env.CI ? 2 : 0,
	testDir: './e2e',
	use: {
		baseURL,
		trace: 'on-first-retry',
	},
	webServer: [
		{
			command: 'bun e2e/fake-api.ts',
			env: {
				FAKE_API_KEY: fakeApiKey,
				FAKE_API_PORT: String(fakeApiPort),
			},
			// Never reuse a server already on the port: it may be a real back-end
			reuseExistingServer: false,
			url: `http://localhost:${fakeApiPort}/health`,
		},
		{
			command: 'bun run build && bun run start:standalone',
			env: {
				API_BASE_URL: `http://localhost:${fakeApiPort}`,
				API_KEY: fakeApiKey,
				// Same as the Dockerfile: listen on every interface
				HOSTNAME: '0.0.0.0',
				PORT: String(port),
				SESSION_SECRET: sessionSecret,
			},
			// Never reuse a server already on the port: it may serve an older build
			reuseExistingServer: false,
			timeout: 300_000,
			url: `${baseURL}/health`,
		},
	],
})
