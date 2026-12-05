import { NextResponse } from 'next/server'

import { getClientIp } from '@/lib/auth/client-ip'
import { handleSession } from '@/lib/auth/proxy'
import { formatRequestLog } from '@/lib/request-log'
import { TIMEZONE_COOKIE, parseTimezone } from '@/lib/timezone'

import type { NextRequest } from 'next/server'

export default function proxy(request: NextRequest): Promise<NextResponse> {
	console.info(
		formatRequestLog({
			clientIp: getClientIp(request.headers),
			method: request.method,
			path: request.nextUrl.pathname,
			timezone: parseTimezone(request.cookies.get(TIMEZONE_COOKIE)?.value),
		}),
	)
	return handleSession(request, NextResponse.next())
}

export const config = {
	// Skip /api, Next.js internals, /icon, /manifest.webmanifest, /robots.txt, /health, and static files (by extension).
	// `api`, `icon`, and `health` are anchored so routes like /apikey or /icons still pass the session check.
	// Only known static extensions are skipped: a page path with a dot (/users/john.doe) must still pass the session check
	matcher: '/((?!api/|api$|_next|icon$|health$|.*\\.(?:avif|css|gif|ico|jpe?g|js|json|map|png|svg|txt|webmanifest|webp|woff2?|xml)$).*)',
}
