import { describe, expect, test } from 'bun:test'

import { getClientIp } from '@/lib/auth/client-ip'
import { classifyPath } from '@/lib/auth/routes'

describe('classifyPath', () => {
	test('sign-in is guest-only, with or without a trailing slash', () => {
		expect(classifyPath('/sign-in')).toBe('guest')
		expect(classifyPath('/sign-in/')).toBe('guest')
	})

	test('every other page is protected', () => {
		for (const path of [
			'/',
			'/dashboard',
			'/change-password',
			'/sign-in/extra',
			'/sign-in-help',
			'/users/john.doe',
		]) {
			expect(classifyPath(path)).toBe('protected')
		}
	})
})

describe('getClientIp', () => {
	test('takes the right-most x-forwarded-for entry: the one the proxy appended', () => {
		// The left entry is whatever the browser sent; trusting it would let a client pick its rate-limit bucket
		expect(
			getClientIp(
				new Headers({
					'x-forwarded-for': '203.0.113.7, 198.51.100.4',
				}),
			),
		).toBe('198.51.100.4')
	})

	test('falls back to x-real-ip, then to nothing', () => {
		expect(
			getClientIp(
				new Headers({
					'x-real-ip': '198.51.100.4',
				}),
			),
		).toBe('198.51.100.4')
		expect(getClientIp(new Headers())).toBeUndefined()
	})
})
