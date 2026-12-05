// Smoke check of a running instance: the image in CI before it is pushed (.github/workflows/ci.yaml), or any instance it
// can reach by hand (`SMOKE_BASE_URL=http://127.0.0.1:3000 bun scripts/smoke.ts`). Needs no back-end: every check stays
// on paths that never call the API (liveness, the guest redirect, the static sign-in shell, a forged session cookie).
// Exits 1 on the first failed check.
//
// SMOKE_BASE_URL  required, e.g. http://127.0.0.1:3000
// SMOKE_WAIT_SEC  optional, default 0: poll GET /health until it answers (a container that is still starting)

import { env, sleep } from 'bun'

const REQUEST_TIMEOUT_MS = 10_000
const POLL_INTERVAL_MS = 2000

const { SMOKE_BASE_URL: baseUrl = '', SMOKE_WAIT_SEC: waitSec = '0' } = env

// next.config.ts sends these on every path
const SECURITY_HEADERS = {
	'referrer-policy': 'strict-origin-when-cross-origin',
	'x-content-type-options': 'nosniff',
	'x-frame-options': 'DENY',
}

function fail(check: string, detail: string): never {
	console.error(`FAIL  ${check}: ${detail}`)
	process.exit(1)
}

function pass(check: string): void {
	console.info(`ok    ${check}`)
}

function get(path: string, cookie?: string): Promise<Response> {
	return fetch(new URL(path, baseUrl), {
		headers: cookie
			? {
					cookie,
				}
			: {},
		redirect: 'manual',
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
	})
}

function expectRedirect(check: string, response: Response, location: string): void {
	const actual = response.headers.get('location')
	if (response.status < 300 || response.status >= 400 || !actual || new URL(actual, baseUrl).pathname !== location) {
		fail(check, `expected a redirect to ${location}, got ${response.status} ${String(actual)}`)
	}
	pass(check)
}

if (baseUrl === '') {
	fail('config', 'set SMOKE_BASE_URL')
}

// 1. Liveness: the probe the platform and the image HEALTHCHECK use
const deadline = Date.now() + Number(waitSec) * 1000
for (;;) {
	const health = await get('/health').catch((error: unknown) => error)
	if (health instanceof Response && health.ok) {
		const body = (await health.json()) as {
			status?: unknown
		}
		if (body.status !== 'ok') {
			fail('GET /health', `unexpected body ${JSON.stringify(body)}`)
		}
		for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
			if (health.headers.get(name) !== value) {
				fail('security headers', `${name} is ${String(health.headers.get(name))}, expected ${value}`)
			}
		}
		pass('GET /health answers ok with the security headers')
		break
	}
	if (Date.now() >= deadline) {
		fail('GET /health', health instanceof Response ? `status ${health.status}` : String(health))
	}
	await sleep(POLL_INTERVAL_MS)
}

// 2. Proxy: the session check sends guests to sign-in
expectRedirect('a guest on a protected page goes to sign-in', await get('/dashboard'), '/sign-in')

// 3. A session cookie this server did not sign is not trusted (SESSION_SECRET is set and the HMAC check runs)
const forged = await get('/dashboard', `session_access=header.${Buffer.from('{"exp":4102444800}').toString('base64url')}.signature~forged`)
expectRedirect('a forged session cookie goes to sign-in', forged, '/sign-in')
if (!forged.headers.getSetCookie().some((cookie) => cookie.startsWith('session_access=;'))) {
	fail('forged cookie cleared', `no clearing Set-Cookie for session_access in ${JSON.stringify(forged.headers.getSetCookie())}`)
}
pass('the forged cookie is cleared')

// 4. The prerendered sign-in page renders from the standalone trace (static chunks)
const signIn = await get('/sign-in')
const html = await signIn.text()
if (!(signIn.status === 200 && signIn.headers.get('content-type')?.startsWith('text/html') && html.includes('name="password"'))) {
	fail('GET /sign-in', `status ${signIn.status}, ${signIn.headers.get('content-type')}, password field ${html.includes('name="password"')}`)
}
const chunk = html.match(/\/_next\/static\/[^"']+\.js/)?.[0]
if (!chunk) {
	fail('static chunks', 'no /_next/static script in the sign-in page')
}
const asset = await get(chunk)
if (!asset.ok) {
	fail('static chunks', `GET ${chunk} answered ${asset.status}: .next/static was not copied into the image`)
}
pass('GET /sign-in renders the form and serves its static chunks')

console.info('smoke passed')
