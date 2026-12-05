import { beforeAll, describe, expect, test } from 'bun:test'

import {
	ACCESS_COOKIE,
	REFRESH_COOKIE,
	REMEMBERED_EMAIL_COOKIE,
	REMEMBER_COOKIE,
	clearSession,
	decodeTokenExpiry,
	isAccessTokenFresh,
	readAccessToken,
	signAccessToken,
	writeRememberedEmail,
	writeSession,
} from '@/lib/auth/session'

import type { CookieOptions, CookieWriter } from '@/lib/auth/session'

type Written = Map<
	string,
	{
		options: CookieOptions
		value: string
	}
>

function jwt(payload: Record<string, unknown>): string {
	return `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`
}

function recorder(): {
	deleted: string[]
	store: CookieWriter
	written: Written
} {
	const written: Written = new Map()
	const deleted: string[] = []
	return {
		deleted,
		store: {
			delete: (name) => {
				deleted.push(name)
			},
			set: (name, value, options) => {
				written.set(name, {
					options,
					value,
				})
			},
		},
		written,
	}
}

beforeAll(() => {
	process.env.SESSION_SECRET = 'unit-test-session-secret-0123456789abcdef'
})

const pair = {
	accessToken: 'access',
	accessTokenExpiresAt: new Date(Date.now() + 900_000).toISOString(),
	refreshToken: 'refresh',
	refreshTokenExpiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
}

describe('decodeTokenExpiry', () => {
	test('reads exp from the payload', () => {
		expect(
			decodeTokenExpiry(
				jwt({
					exp: 1234,
				}),
			),
		).toBe(1234)
	})

	test('returns null for junk', () => {
		expect(decodeTokenExpiry('not-a-jwt')).toBeNull()
		expect(decodeTokenExpiry('a.%%%.c')).toBeNull()
		expect(
			decodeTokenExpiry(
				jwt({
					exp: 'soon',
				}),
			),
		).toBeNull()
	})
})

describe('isAccessTokenFresh', () => {
	const now = 1_000_000

	test('is fresh well before exp', () => {
		expect(
			isAccessTokenFresh(
				jwt({
					exp: now + 600,
				}),
				now,
			),
		).toBe(true)
	})

	test('is stale inside the refresh skew', () => {
		expect(
			isAccessTokenFresh(
				jwt({
					exp: now + 10,
				}),
				now,
			),
		).toBe(false)
	})

	test('is stale without a token', () => {
		expect(isAccessTokenFresh(null, now)).toBe(false)
	})
})

describe('signed access cookie', () => {
	test('round-trips a token this BFF signed', async () => {
		const token = jwt({
			exp: 1234,
		})
		expect(await readAccessToken(await signAccessToken(token))).toBe(token)
	})

	test('rejects a forged or unsigned value', async () => {
		const forged = jwt({
			exp: 9_999_999_999,
		})
		expect(await readAccessToken(forged)).toBeNull()
		expect(await readAccessToken(`${forged}~${Buffer.from('nope').toString('base64url')}`)).toBeNull()
		const signed = await signAccessToken(
			jwt({
				exp: 1,
			}),
		)
		// The signature of one token does not cover another
		expect(await readAccessToken(`${forged}~${signed.split('~')[1]}`)).toBeNull()
		expect(await readAccessToken(undefined)).toBeNull()
	})
})

describe('writeSession', () => {
	test('remembered sessions persist until the refresh token expires', async () => {
		const { store, written } = recorder()
		await writeSession(store, pair, true)
		const maxAge = written.get(REFRESH_COOKIE)?.options.maxAge ?? 0
		expect(maxAge).toBeGreaterThan(7 * 86_400 - 5)
		expect(written.get(ACCESS_COOKIE)?.options.maxAge).toBe(maxAge)
		expect(written.get(REMEMBER_COOKIE)?.value).toBe('1')
		expect(written.get(ACCESS_COOKIE)?.options.httpOnly).toBe(true)
		expect(await readAccessToken(written.get(ACCESS_COOKIE)?.value)).toBe(pair.accessToken)
	})

	test('other sessions end with the browser', async () => {
		const { deleted, store, written } = recorder()
		await writeSession(store, pair, false)
		expect(written.get(ACCESS_COOKIE)?.options.maxAge).toBeUndefined()
		expect(written.get(REFRESH_COOKIE)?.options.maxAge).toBeUndefined()
		expect(written.has(REMEMBER_COOKIE)).toBe(false)
		expect(deleted).toEqual([
			REMEMBER_COOKIE,
		])
	})
})

test('clearSession deletes every session cookie', () => {
	const { deleted, store } = recorder()
	clearSession(store)
	expect(deleted.sort()).toEqual(
		[
			ACCESS_COOKIE,
			REFRESH_COOKIE,
			REMEMBER_COOKIE,
		].sort(),
	)
})

describe('writeRememberedEmail', () => {
	test('keeps the email for a year when remembered', () => {
		const { store, written } = recorder()
		writeRememberedEmail(store, 'a@b.co', true)
		expect(written.get(REMEMBERED_EMAIL_COOKIE)?.value).toBe('a@b.co')
		expect(written.get(REMEMBERED_EMAIL_COOKIE)?.options.maxAge).toBe(365 * 86_400)
	})

	test('drops the email when not remembered', () => {
		const { deleted, store, written } = recorder()
		writeRememberedEmail(store, 'a@b.co', false)
		expect(written.size).toBe(0)
		expect(deleted).toEqual([
			REMEMBERED_EMAIL_COOKIE,
		])
	})

	test('clearSession keeps the remembered email', () => {
		const { deleted, store } = recorder()
		clearSession(store)
		expect(deleted).not.toContain(REMEMBERED_EMAIL_COOKIE)
	})
})
