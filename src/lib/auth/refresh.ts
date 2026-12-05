import type { RefreshSessionResponseType } from '@/api-schemas/auth/auth.types'
import type { ApiResult } from '@/lib/api/client'

type RefreshFn = (refreshToken: string, clientIp: string | undefined) => Promise<ApiResult<RefreshSessionResponseType>>

// Who presents the token: shared results only go back to the same browser (IP + user agent)
export type RefreshClient = {
	ip: string | undefined
	userAgent: string | undefined
}

// `rejected`: the back-end refused the token (4xx), so the session is over.
// `unavailable`: the back-end could not answer; the session may still be valid, so keep its cookies
export type RefreshOutcome =
	| {
			pair: RefreshSessionResponseType
			status: 'ok'
	  }
	| {
			status: 'rejected' | 'unavailable'
	  }

// Same window as the back-end reuse grace (REUSE_GRACE_MS): requests from the same browser that still carry the old
// refresh token within it get the pair the first refresh produced instead of a 401
const SHARE_MS = 30_000

type Entry = {
	expiresAt: number
	outcome: Promise<RefreshOutcome>
}

function toOutcome(response: ApiResult<RefreshSessionResponseType>): RefreshOutcome {
	if (response.ok) {
		return {
			pair: response.data,
			status: 'ok',
		}
	}
	return {
		status: response.status === 0 || response.status >= 500 ? 'unavailable' : 'rejected',
	}
}

// Single-flight per refresh token and browser, as the back-end asks: parallel requests (RSC prefetches, several tabs)
// share one rotation. Keying on the browser too keeps the back-end guarantee that a replayed token from elsewhere
// gets no tokens. Per process: the standalone server runs one, so one map covers every request
export function createRefresher(refresh: RefreshFn): (refreshToken: string, client: RefreshClient) => Promise<RefreshOutcome> {
	const shared = new Map<string, Entry>()

	return (refreshToken, client) => {
		const now = Date.now()
		for (const [key, entry] of shared) {
			if (entry.expiresAt <= now) {
				shared.delete(key)
			}
		}

		const key = JSON.stringify([
			refreshToken,
			client.ip ?? '',
			client.userAgent ?? '',
		])
		const existing = shared.get(key)
		if (existing) {
			return existing.outcome
		}

		const outcome = refresh(refreshToken, client.ip).then(toOutcome)
		shared.set(key, {
			expiresAt: now + SHARE_MS,
			outcome,
		})
		// Only a rotated pair is worth sharing: a failure is not kept, so the next request asks the back-end again
		outcome
			.then((result) => {
				if (result.status !== 'ok') {
					shared.delete(key)
				}
			})
			.catch(() => {
				shared.delete(key)
			})
		return outcome
	}
}
