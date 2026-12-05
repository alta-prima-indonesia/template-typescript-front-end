// Stand-in for template-typescript-back-end during E2E (playwright.config.ts webServer): only the auth routes the BFF
// calls, with the same envelope and statuses. Port and key come from the webServer env
import {
	CURRENT_USER,
	MUST_CHANGE_SID_PREFIX,
	OUTAGE_EMAIL,
	OUTAGE_REFRESH,
	REFRESH_TTL_SECONDS,
	SLOW_EMAIL_PREFIX,
	THROTTLED_EMAIL,
	USERS,
	VALID_REFRESH_PREFIX,
	fakeAccessToken,
} from './fixtures'

const API_KEY = process.env.FAKE_API_KEY
const PORT = Number(process.env.FAKE_API_PORT)

const ACCESS_TTL_SECONDS = 900
const SLOW_SIGN_IN_MS = 1500

// x-client-ip of the last sign-in per email, read by the specs to check what the BFF forwards
const signInClientIps = new Map<string, string | null>()
// x-client-timezone of the last sign-in per email, read by the specs to check what the BFF forwards
const signInTimezones = new Map<string, string | null>()
// Sign-in requests per email, read by the specs to count what the BFF sent
const signInCounts = new Map<string, number>()
// Access tokens the BFF presented to sign-out, so a spec can check that sign-out revoked its session
const signedOutTokens = new Set<string>()

// Must-change sessions that changed their password; userdata answers for them again
const changedSessions = new Set<string>()

// `sid` of the bearer token (the payload is the second dot-separated part), or null without one
function sessionId(request: Request): string | null {
	const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
	if (!token) {
		return null
	}
	const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as {
		sid?: string
	}
	return payload.sid ?? ''
}

function envelope(status: number, data: unknown, code: string | null = null): Response {
	return Response.json(
		{
			code,
			data,
			error: code ? [] : null,
			message: code ?? 'OK',
			meta: null,
			statusCode: status,
		},
		{
			status,
		},
	)
}

function tokenPair(sid?: string): Record<string, string> {
	return {
		accessToken: fakeAccessToken(ACCESS_TTL_SECONDS, sid),
		accessTokenExpiresAt: new Date(Date.now() + ACCESS_TTL_SECONDS * 1000).toISOString(),
		refreshToken: `${VALID_REFRESH_PREFIX}${crypto.randomUUID()}`,
		refreshTokenExpiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000).toISOString(),
	}
}

Bun.serve({
	fetch: async (request) => {
		const { pathname } = new URL(request.url)
		if (pathname === '/health') {
			return envelope(200, null)
		}
		const email = new URL(request.url).searchParams.get('email') ?? ''
		if (pathname === '/e2e/last-sign-in-client-ip') {
			return envelope(200, signInClientIps.get(email) ?? null)
		}
		if (pathname === '/e2e/last-sign-in-timezone') {
			return envelope(200, signInTimezones.get(email) ?? null)
		}
		if (pathname === '/e2e/sign-in-count') {
			return envelope(200, signInCounts.get(email) ?? 0)
		}
		if (pathname === '/e2e/signed-out') {
			return envelope(200, signedOutTokens.has(new URL(request.url).searchParams.get('token') ?? ''))
		}
		if (!API_KEY || request.headers.get('x-api-key') !== API_KEY) {
			return envelope(403, null, 'FORBIDDEN')
		}

		if (request.method === 'POST' && pathname === '/v1/auth/login') {
			const body = (await request.json()) as {
				email: string
				password: string
			}
			signInClientIps.set(body.email, request.headers.get('x-client-ip'))
			signInTimezones.set(body.email, request.headers.get('x-client-timezone'))
			signInCounts.set(body.email, (signInCounts.get(body.email) ?? 0) + 1)
			if (body.email === OUTAGE_EMAIL) {
				return envelope(503, null, 'SERVICE_UNAVAILABLE')
			}
			if (body.email === THROTTLED_EMAIL) {
				return envelope(429, null, 'TOO_MANY_REQUESTS')
			}
			const slow = body.email.startsWith(SLOW_EMAIL_PREFIX)
			if (slow) {
				await Bun.sleep(SLOW_SIGN_IN_MS)
			}
			const user = slow
				? body.password === USERS.active.password && USERS.active
				: Object.values(USERS).find((candidate) => candidate.email === body.email && candidate.password === body.password)
			if (!user) {
				return envelope(401, null, 'UNAUTHORIZED')
			}
			if (user === USERS.suspended) {
				return envelope(403, null, 'FORBIDDEN')
			}
			const mustChange = user === USERS.mustChange
			const sid = `${mustChange ? MUST_CHANGE_SID_PREFIX : ''}${crypto.randomUUID()}`
			return envelope(200, {
				...tokenPair(sid),
				isPasswordChangeRequired: mustChange,
			})
		}

		if (request.method === 'POST' && pathname === '/v1/auth/refresh') {
			const body = (await request.json()) as {
				refreshToken: string
			}
			if (body.refreshToken === OUTAGE_REFRESH) {
				return envelope(503, null, 'SERVICE_UNAVAILABLE')
			}
			return body.refreshToken.startsWith(VALID_REFRESH_PREFIX) ? envelope(200, tokenPair()) : envelope(401, null, 'UNAUTHORIZED')
		}

		if (request.method === 'GET' && pathname === '/v1/auth/userdata') {
			const sid = sessionId(request)
			if (sid === null) {
				return envelope(401, null, 'UNAUTHORIZED')
			}
			if (sid.startsWith(MUST_CHANGE_SID_PREFIX) && !changedSessions.has(sid)) {
				return envelope(403, null, 'FORBIDDEN')
			}
			return envelope(200, CURRENT_USER)
		}

		if (request.method === 'POST' && pathname === '/v1/auth/change-password') {
			const sid = sessionId(request)
			if (sid === null) {
				return envelope(401, null, 'UNAUTHORIZED')
			}
			const body = (await request.json()) as {
				oldPassword: string
			}
			if (body.oldPassword !== USERS.mustChange.password) {
				return envelope(400, null, 'VALIDATION_ERROR')
			}
			changedSessions.add(sid)
			return envelope(200, {
				id: CURRENT_USER.id,
			})
		}

		if (request.method === 'POST' && pathname === '/v1/auth/logout') {
			const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
			if (!token) {
				return envelope(401, null, 'UNAUTHORIZED')
			}
			signedOutTokens.add(token)
			return envelope(200, null)
		}

		return envelope(404, null, 'NOT_FOUND')
	},
	port: PORT,
})
