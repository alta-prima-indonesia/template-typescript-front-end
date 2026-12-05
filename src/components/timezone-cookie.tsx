'use client'

import { useEffect } from 'react'

import { TIMEZONE_COOKIE } from '@/lib/timezone'

const MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000

// Requests carry no timezone, so the browser leaves it in a cookie for the request log in Proxy.
// The first request of a new browser has no cookie yet
export function TimezoneCookie(): null {
	useEffect(() => {
		// Cookie Store needs a secure context (HTTPS or localhost) and a recent browser; without it the log has no timezone
		if (!('cookieStore' in globalThis)) {
			return
		}
		cookieStore
			.set({
				expires: Date.now() + MAX_AGE_MS,
				name: TIMEZONE_COOKIE,
				sameSite: 'lax',
				value: Intl.DateTimeFormat().resolvedOptions().timeZone,
			})
			// A write the browser refuses only costs a `null` in the log, so it is not worth reporting
			.catch(() => undefined)
	}, [])

	return null
}
