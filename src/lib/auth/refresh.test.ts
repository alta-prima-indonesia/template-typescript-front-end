import { expect, test } from 'bun:test'

import { createRefresher } from '@/lib/auth/refresh'

import type { RefreshSessionResponseType } from '@/api-schemas/auth/auth.types'
import type { ApiResult } from '@/lib/api/client'
import type { RefreshClient } from '@/lib/auth/refresh'

const browser: RefreshClient = {
	ip: '203.0.113.7',
	userAgent: 'Chrome',
}

const pair: RefreshSessionResponseType = {
	accessToken: 'new-access',
	accessTokenExpiresAt: '2026-11-03T00:15:00.000Z',
	refreshToken: 'new-refresh',
	refreshTokenExpiresAt: '2026-11-10T00:00:00.000Z',
}

function counting(result: ApiResult<RefreshSessionResponseType>): {
	calls: () => number
	refresh: () => Promise<ApiResult<RefreshSessionResponseType>>
} {
	let calls = 0
	return {
		calls: () => calls,
		refresh: () => {
			calls += 1
			return Promise.resolve(result)
		},
	}
}

test('parallel refreshes with one token share one rotation', async () => {
	const api = counting({
		data: pair,
		ok: true,
	})
	const refreshOnce = createRefresher(api.refresh)
	const outcomes = await Promise.all([
		refreshOnce('old', browser),
		refreshOnce('old', browser),
		refreshOnce('old', browser),
	])
	expect(api.calls()).toBe(1)
	for (const outcome of outcomes) {
		expect(outcome).toEqual({
			pair,
			status: 'ok',
		})
	}
})

test('a later request with the old token reuses the rotated pair', async () => {
	const api = counting({
		data: pair,
		ok: true,
	})
	const refreshOnce = createRefresher(api.refresh)
	await refreshOnce('old', browser)
	await refreshOnce('old', browser)
	expect(api.calls()).toBe(1)
})

test('another browser with the same token does not get the shared pair', async () => {
	const api = counting({
		data: pair,
		ok: true,
	})
	const refreshOnce = createRefresher(api.refresh)
	await refreshOnce('old', browser)
	await refreshOnce('old', {
		ip: '198.51.100.9',
		userAgent: 'curl',
	})
	// The back-end sees the replay and answers it itself (401 inside the grace window)
	expect(api.calls()).toBe(2)
})

test('a refused token is rejected and not kept', async () => {
	const api = counting({
		code: 'UNAUTHORIZED',
		ok: false,
		status: 401,
	})
	const refreshOnce = createRefresher(api.refresh)
	expect(await refreshOnce('old', browser)).toEqual({
		status: 'rejected',
	})
	await Promise.resolve()
	await refreshOnce('old', browser)
	expect(api.calls()).toBe(2)
})

test('an outage is reported as unavailable and retried', async () => {
	const api = counting({
		code: null,
		ok: false,
		status: 0,
	})
	const refreshOnce = createRefresher(api.refresh)
	expect(await refreshOnce('old', browser)).toEqual({
		status: 'unavailable',
	})
	// Let the cleanup callback run
	await Promise.resolve()
	await refreshOnce('old', browser)
	expect(api.calls()).toBe(2)
})
