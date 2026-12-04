// Signed-in user for server components.
// Reads the access token from the `session_access` cookie and calls GET /v1/auth/userdata.
// Request-time: wrap the component that awaits this in `<Suspense>` so the rest of the page stays prerendered.
// `cache` dedupes calls within one request. Null means the cookie is missing or the back-end did not return the user.

import { cookies, headers } from 'next/headers'
import { cache } from 'react'

import { requestUserdata } from '@/lib/api/auth'
import { getClientIp } from '@/lib/auth/client-ip'
import { ACCESS_COOKIE, readAccessToken } from '@/lib/auth/session'

import type { GetUserdataResponseType } from '@/api-schemas/auth/auth.types'

export type CurrentUser = GetUserdataResponseType

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
	const accessToken = await readAccessToken((await cookies()).get(ACCESS_COOKIE)?.value)
	if (!accessToken) {
		console.error('Could not load the signed-in user: no access token')
		return null
	}

	const response = await requestUserdata(accessToken, getClientIp(await headers()))
	if (!response.ok) {
		console.error('Could not load the signed-in user', response.status)
		return null
	}

	return response.data
})
