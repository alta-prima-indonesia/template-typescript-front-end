import { NextResponse } from 'next/server'

import { refreshSession } from '@/lib/api/auth'
import { getClientIp } from '@/lib/auth/client-ip'
import { createRefresher } from '@/lib/auth/refresh'
import { DASHBOARD_PATH, SIGN_IN_PATH, classifyPath } from '@/lib/auth/routes'
import { ACCESS_COOKIE, REFRESH_COOKIE, REMEMBER_COOKIE, clearSession, isAccessTokenFresh, readAccessToken, writeSession } from '@/lib/auth/session'

import type { NextRequest } from 'next/server'

const refreshOnce = createRefresher(refreshSession)

function redirectTo(request: NextRequest, path: string): NextResponse {
	return NextResponse.redirect(new URL(path, request.url))
}

// Runs in Proxy on every page request (and Server Action POST), before rendering:
// - a fresh access token in a cookie this BFF signed passes through
// - an expiring one is rotated with the refresh token (single-flight), and the new pair is set on the response
// - a rejected session clears its cookies; an unreachable back-end keeps them so the next request retries
// - the sign-in page sends signed-in users to the dashboard; every other page sends guests to sign-in
// Proxy only gates pages: a session revoked on the back-end still passes here until the access token expires (up to
// 15 min). Anything that reads data calls the API, which checks the session on every request
export async function handleSession(request: NextRequest, response: NextResponse): Promise<NextResponse> {
	const access = classifyPath(request.nextUrl.pathname)
	if (access === 'public') {
		return response
	}

	const accessCookie = request.cookies.get(ACCESS_COOKIE)?.value
	const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value
	const fresh = isAccessTokenFresh(await readAccessToken(accessCookie))
	const outcome =
		!fresh && refreshToken
			? await refreshOnce(refreshToken, {
					ip: getClientIp(request.headers),
					userAgent: request.headers.get('user-agent') ?? undefined,
				})
			: null
	const signedIn = fresh || outcome?.status === 'ok'

	let result = response
	if (signedIn && access === 'guest') {
		result = redirectTo(request, DASHBOARD_PATH)
	} else if (!signedIn && access === 'protected') {
		result = redirectTo(request, SIGN_IN_PATH)
	}

	if (outcome?.status === 'ok') {
		// Next.js merges cookies set here into `cookies()` for this request's render and Server Actions
		await writeSession(result.cookies, outcome.pair, request.cookies.has(REMEMBER_COOKIE))
	} else if (!signedIn && outcome?.status !== 'unavailable' && (accessCookie || refreshToken)) {
		clearSession(result.cookies)
	}

	return result
}
