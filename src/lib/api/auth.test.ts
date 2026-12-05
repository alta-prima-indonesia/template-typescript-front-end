import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { refreshSession, requestSignIn, requestSignOut, requestUserdata } from '@/lib/api/auth'
import { toSignInError } from '@/lib/schemas/sign-in'

import type { SignInErrorKey } from '@/lib/schemas/sign-in'

type Sent = {
	body: unknown
	headers: Headers
	method: string | undefined
	path: string
}

const realFetch = globalThis.fetch
let sent: Sent[] = []

function answer(status: number, data: unknown, code: string | null = null): void {
	globalThis.fetch = ((input: Request | string | URL, init?: RequestInit) => {
		sent.push({
			body: init?.body ? JSON.parse(String(init.body)) : undefined,
			headers: new Headers(init?.headers),
			method: init?.method,
			path: new URL(String(input)).pathname,
		})
		return Promise.resolve(
			Response.json(
				{
					code,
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

beforeEach(() => {
	sent = []
	process.env.API_BASE_URL = 'http://api.test'
	process.env.API_KEY = 'test-key'
})

afterEach(() => {
	globalThis.fetch = realFetch
})

const tokens = {
	accessToken: 'access',
	accessTokenExpiresAt: '2026-11-17T00:15:00.000Z',
	refreshToken: 'refresh',
	refreshTokenExpiresAt: '2026-11-24T00:00:00.000Z',
}

describe('requestSignIn', () => {
	test('posts the credentials with the browser IP and timezone', async () => {
		answer(200, {
			...tokens,
			isPasswordChangeRequired: false,
		})

		await requestSignIn(
			{
				email: 'admin@example.test',
				password: 'secret',
			},
			'203.0.113.7',
			'Asia/Jakarta',
		)

		expect(sent).toHaveLength(1)
		expect(sent[0]?.path).toBe('/v1/auth/login')
		expect(sent[0]?.method).toBe('POST')
		expect(sent[0]?.body).toEqual({
			email: 'admin@example.test',
			password: 'secret',
		})
		expect(sent[0]?.headers.get('x-client-ip')).toBe('203.0.113.7')
		expect(sent[0]?.headers.get('x-client-timezone')).toBe('Asia/Jakarta')
		expect(sent[0]?.headers.get('authorization')).toBeNull()
	})

	// The sign-in response is where the BFF learns about a forced password change; every later call answers 403 until
	// the user changes it
	test('relays isPasswordChangeRequired from the back-end', async () => {
		answer(200, {
			...tokens,
			isPasswordChangeRequired: true,
		})

		const result = await requestSignIn(
			{
				email: 'reset@example.test',
				password: 'temporary',
			},
			undefined,
			undefined,
		)

		expect(result.ok && result.data.isPasswordChangeRequired).toBe(true)
	})

	test.each<
		[
			number,
			string,
			SignInErrorKey,
		]
	>([
		[
			401,
			'UNAUTHORIZED',
			'invalidCredentials',
		],
		[
			403,
			'FORBIDDEN',
			'accountSuspended',
		],
		[
			429,
			'TOO_MANY_REQUESTS',
			'tooManyAttempts',
		],
		[
			503,
			'SERVICE_UNAVAILABLE',
			'unavailable',
		],
	])('a %i answer maps to the %s / %s sign-in error', async (status, code, error) => {
		answer(status, null, code)

		const result = await requestSignIn(
			{
				email: 'admin@example.test',
				password: 'secret',
			},
			undefined,
			undefined,
		)

		expect(result).toEqual({
			code,
			ok: false,
			status,
		})
		expect(result.ok ? null : toSignInError(result.status)).toBe(error)
	})
})

describe('refreshSession', () => {
	test('sends the refresh token in the body, never as a bearer', async () => {
		answer(200, tokens)

		await refreshSession('refresh-1', '203.0.113.7')

		expect(sent[0]?.path).toBe('/v1/auth/refresh')
		expect(sent[0]?.body).toEqual({
			refreshToken: 'refresh-1',
		})
		expect(sent[0]?.headers.get('authorization')).toBeNull()
	})
})

describe('requestUserdata', () => {
	test('returns code and at most one role', async () => {
		const user = {
			code: 'ada',
			email: 'ada@example.test',
			id: '01932a1b-7c3d-7a1e-8f2b-4d5e6f708192',
			name: 'Ada Prima',
			profilePicture: 'https://api.dicebear.com/10.x/notionists/svg?seed=ada',
			roles: [
				{
					id: '01932a1b-7c3d-7a1e-8f2b-4d5e6f708a01',
					name: 'Administrator',
				},
			],
		}
		answer(200, user)

		const result = await requestUserdata('token-1', undefined)

		expect(sent[0]?.headers.get('authorization')).toBe('Bearer token-1')
		expect(result).toEqual({
			data: user,
			ok: true,
		})
	})

	test('a pending forced password change answers 403 FORBIDDEN', async () => {
		answer(403, null, 'FORBIDDEN')

		expect(await requestUserdata('token-1', undefined)).toEqual({
			code: 'FORBIDDEN',
			ok: false,
			status: 403,
		})
	})
})

describe('requestSignOut', () => {
	test('posts with the bearer token and no body', async () => {
		answer(200, null)

		const result = await requestSignOut('token-1', undefined)

		expect(result.ok).toBe(true)
		expect(sent[0]?.path).toBe('/v1/auth/logout')
		expect(sent[0]?.method).toBe('POST')
		expect(sent[0]?.body).toBeUndefined()
		expect(sent[0]?.headers.get('authorization')).toBe('Bearer token-1')
	})
})
