import { describe, expect, test } from 'bun:test'
import { safeParse } from 'valibot'

import { API } from '@/lib/api/contract'

import type { Endpoint } from '@/lib/api/contract'

// Paths the back-end serves (its src/schemas constants, synced into src/api-schemas). A failure here means the sync
// moved a route: check the callers before updating the expectation
const EXPECTED = {
	'auth.changePassword': 'POST /v1/auth/change-password',
	'auth.login': 'POST /v1/auth/login',
	'auth.logout': 'POST /v1/auth/logout',
	'auth.refresh': 'POST /v1/auth/refresh',
	'auth.userdata': 'GET /v1/auth/userdata',
	'auth.verify': 'GET /v1/auth/verify',
} as const

function entries(): [
	string,
	Endpoint,
][] {
	return Object.entries(API).flatMap(([group, endpoints]) =>
		Object.entries(endpoints).map(
			([name, endpoint]): [
				string,
				Endpoint,
			] => [
				`${group}.${name}`,
				endpoint,
			],
		),
	)
}

describe('API registry', () => {
	test('every endpoint resolves to the back-end path and method', () => {
		expect(
			Object.fromEntries(
				entries().map(([name, endpoint]) => [
					name,
					`${endpoint.method} ${endpoint.path}`,
				]),
			),
		).toEqual(EXPECTED)
	})

	test('no two endpoints share a method and path', () => {
		const targets = entries().map(([, endpoint]) => `${endpoint.method} ${endpoint.path}`)
		expect(new Set(targets).size).toBe(targets.length)
	})

	test('only POST endpoints declare a body, only GET endpoints a query', () => {
		for (const [name, endpoint] of entries()) {
			if (endpoint.body) {
				expect(`${name} ${endpoint.method}`).toBe(`${name} POST`)
			}
			if (endpoint.query) {
				expect(`${name} ${endpoint.method}`).toBe(`${name} GET`)
			}
		}
	})
})

describe('auth.changePassword body (forced password change)', () => {
	const valid = {
		confirmNewPassword: 'new-password-1',
		newPassword: 'new-password-1',
		oldPassword: 'temp',
	}

	test('accepts a short old password: it is only checked against the hash', () => {
		expect(safeParse(API.auth.changePassword.body, valid).success).toBe(true)
	})

	test('applies the policy to the new password', () => {
		expect(
			safeParse(API.auth.changePassword.body, {
				...valid,
				confirmNewPassword: 'short',
				newPassword: 'short',
			}).success,
		).toBe(false)
	})

	test('reports a mismatched confirmation on confirmNewPassword', () => {
		const result = safeParse(API.auth.changePassword.body, {
			...valid,
			confirmNewPassword: 'new-password-2',
		})
		expect(result.success).toBe(false)
		expect(result.issues?.map((issue) => issue.path?.map((item) => item.key).join('.'))).toEqual([
			'confirmNewPassword',
		])
	})
})

describe('auth.refresh body', () => {
	test('rejects an empty or oversized token before it reaches the back-end', () => {
		expect(
			safeParse(API.auth.refresh.body, {
				refreshToken: '',
			}).success,
		).toBe(false)
		expect(
			safeParse(API.auth.refresh.body, {
				refreshToken: 'x'.repeat(257),
			}).success,
		).toBe(false)
		expect(
			safeParse(API.auth.refresh.body, {
				refreshToken: 'x'.repeat(43),
			}).success,
		).toBe(true)
	})
})
