import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { NextRequest, NextResponse } from 'next/server'

import { handleSession } from '@/lib/auth/proxy'
import { ACCESS_COOKIE, REFRESH_COOKIE, REMEMBER_COOKIE, readAccessToken, signAccessToken } from '@/lib/auth/session'

type Refresh = {
	body: unknown
	clientIp: string | null
}

const realFetch = globalThis.fetch
let refreshes: Refresh[] = []

// The back-end refresh endpoint; every other path fails the test
function backEnd(status: number, data: unknown): void {
	globalThis.fetch = ((input: Request | string | URL, init?: RequestInit) => {
		const url = new URL(String(input))
		if (url.pathname !== '/v1/auth/refresh') {
			throw new Error(`unexpected call to ${url.pathname}`)
		}
		refreshes.push({
			body: JSON.parse(String(init?.body)),
			clientIp: new Headers(init?.headers).get('x-client-ip'),
		})
		return Promise.resolve(
			Response.json(
				{
					code: status < 400 ? null : 'UNAUTHORIZED',
					data,
					message: '',
					statusCode: status,
				},
				{
					status,
				},
			),
		)
	}) as typeof fetch
}

function unreachable(): void {
	globalThis.fetch = ((_input: Request | string | URL, _init?: RequestInit) => {
		refreshes.push({
			body: null,
			clientIp: null,
		})
		return Promise.reject(new Error('offline'))
	}) as typeof fetch
}

function jwt(exp: number): string {
	return `header.${Buffer.from(
		JSON.stringify({
			exp,
		}),
	).toString('base64url')}.signature`
}

const NOW = Math.floor(Date.now() / 1000)
const freshToken = jwt(NOW + 900)
const expiredToken = jwt(NOW - 60)

// Each test uses its own refresh token: Proxy keeps a successful rotation for 30 s per token and browser (refresh.ts),
// in a module-level map that outlives a test (and a `--rerun-each` pass), so a reused token would replay another answer
function nextRefreshToken(): string {
	return `refresh-${crypto.randomUUID()}`
}

function rotatedPair(): Record<string, string> {
	return {
		accessToken: freshToken,
		accessTokenExpiresAt: new Date((NOW + 900) * 1000).toISOString(),
		refreshToken: nextRefreshToken(),
		refreshTokenExpiresAt: new Date((NOW + 7 * 86_400) * 1000).toISOString(),
	}
}

function request(path: string, cookies: Record<string, string> = {}): NextRequest {
	return new NextRequest(new URL(path, 'http://app.test'), {
		headers: {
			cookie: Object.entries(cookies)
				.map(([name, value]) => `${name}=${value}`)
				.join('; '),
			'user-agent': 'Chrome',
			'x-forwarded-for': '203.0.113.7',
		},
	})
}

async function run(path: string, cookies?: Record<string, string>): Promise<NextResponse> {
	return handleSession(request(path, cookies), NextResponse.next())
}

beforeAll(() => {
	process.env.SESSION_SECRET = 'unit-test-session-secret-0123456789abcdef'
})

beforeEach(() => {
	refreshes = []
	process.env.API_BASE_URL = 'http://api.test'
	process.env.API_KEY = 'test-key'
})

afterEach(() => {
	globalThis.fetch = realFetch
})

describe('handleSession', () => {
	test('a guest on a protected page goes to sign-in', async () => {
		unreachable()
		const response = await run('/dashboard')
		expect(response.headers.get('location')).toBe('http://app.test/sign-in')
		expect(refreshes).toHaveLength(0)
	})

	test('a fresh signed cookie passes without a refresh', async () => {
		unreachable()
		const response = await run('/dashboard', {
			[ACCESS_COOKIE]: await signAccessToken(freshToken),
		})
		expect(response.headers.get('location')).toBeNull()
		expect(refreshes).toHaveLength(0)
	})

	test('a signed-in user on sign-in goes to the dashboard', async () => {
		unreachable()
		const response = await run('/sign-in', {
			[ACCESS_COOKIE]: await signAccessToken(freshToken),
		})
		expect(response.headers.get('location')).toBe('http://app.test/dashboard')
	})

	test('a cookie this BFF did not sign is not trusted, even with a future exp', async () => {
		unreachable()
		const response = await run('/dashboard', {
			[ACCESS_COOKIE]: `${freshToken}~forged`,
		})
		expect(response.headers.get('location')).toBe('http://app.test/sign-in')
		// The forged cookie is cleared: the back-end was never asked, so nothing says the session may still be valid
		expect(response.cookies.get(ACCESS_COOKIE)?.value).toBe('')
	})

	test('an expired access token is refreshed and the new pair is set on the response', async () => {
		const refreshToken = nextRefreshToken()
		const pair = rotatedPair()
		backEnd(200, pair)

		const response = await run('/dashboard', {
			[ACCESS_COOKIE]: await signAccessToken(expiredToken),
			[REFRESH_COOKIE]: refreshToken,
			[REMEMBER_COOKIE]: '1',
		})

		expect(response.headers.get('location')).toBeNull()
		expect(refreshes).toEqual([
			{
				body: {
					refreshToken,
				},
				clientIp: '203.0.113.7',
			},
		])
		expect(await readAccessToken(response.cookies.get(ACCESS_COOKIE)?.value)).toBe(freshToken)
		expect(response.cookies.get(REFRESH_COOKIE)?.value).toBe(pair.refreshToken)
		// Remembered sessions keep a persistent cookie
		expect(response.cookies.get(REFRESH_COOKIE)?.maxAge).toBeGreaterThan(0)
	})

	test('parallel requests with one expired session share one rotation', async () => {
		const refreshToken = nextRefreshToken()
		backEnd(200, rotatedPair())
		const cookies = {
			[REFRESH_COOKIE]: refreshToken,
		}

		const responses = await Promise.all([
			run('/dashboard', cookies),
			run('/change-password', cookies),
		])

		expect(refreshes).toHaveLength(1)
		for (const response of responses) {
			expect(response.headers.get('location')).toBeNull()
		}
	})

	test('a refused refresh token ends the session and clears its cookies', async () => {
		backEnd(401, null)
		const response = await run('/dashboard', {
			[ACCESS_COOKIE]: await signAccessToken(expiredToken),
			[REFRESH_COOKIE]: nextRefreshToken(),
		})
		expect(response.headers.get('location')).toBe('http://app.test/sign-in')
		for (const name of [
			ACCESS_COOKIE,
			REFRESH_COOKIE,
			REMEMBER_COOKIE,
		]) {
			expect(response.cookies.get(name)?.value).toBe('')
		}
	})

	// A suspended account (403) is a refusal too: its tokens are worthless
	test('a 403 on refresh (suspended account) also clears the session', async () => {
		backEnd(403, null)
		const response = await run('/dashboard', {
			[REFRESH_COOKIE]: nextRefreshToken(),
		})
		expect(response.headers.get('location')).toBe('http://app.test/sign-in')
		expect(response.cookies.get(REFRESH_COOKIE)?.value).toBe('')
	})

	test('an unreachable back-end keeps the cookies so the next request retries', async () => {
		unreachable()
		const response = await run('/dashboard', {
			[ACCESS_COOKIE]: await signAccessToken(expiredToken),
			[REFRESH_COOKIE]: nextRefreshToken(),
		})
		expect(refreshes).toHaveLength(1)
		expect(response.headers.get('location')).toBe('http://app.test/sign-in')
		expect(response.cookies.getAll()).toEqual([])
	})
})
