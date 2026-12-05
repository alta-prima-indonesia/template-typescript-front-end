import { describe, expect, test } from 'bun:test'

import { getFieldErrors, parseSignInForm, toSignInError } from '@/lib/schemas/sign-in'

function form(fields: Record<string, string>): FormData {
	const data = new FormData()
	for (const [key, value] of Object.entries(fields)) {
		data.set(key, value)
	}
	return data
}

describe('parseSignInForm', () => {
	test('normalizes the email and reads the checkbox', () => {
		const result = parseSignInForm(
			form({
				email: '  Admin@Example.com ',
				password: ' secret with spaces ',
				remember: 'on',
			}),
		)
		expect(result.success).toBe(true)
		expect(result.output).toEqual({
			email: 'admin@example.com',
			// Not trimmed: whitespace is part of the secret
			password: ' secret with spaces ',
			remember: true,
		})
	})

	test('a short password is accepted: sign-in checks the hash, not the policy', () => {
		expect(
			parseSignInForm(
				form({
					email: 'admin@example.com',
					password: 'x',
				}),
			).success,
		).toBe(true)
	})

	test('reports the first issue per field as a message key', () => {
		const empty = parseSignInForm(form({}))
		expect(empty.success).toBe(false)
		if (!empty.success) {
			expect(getFieldErrors(empty.issues)).toEqual({
				email: 'emailRequired',
				password: 'passwordRequired',
			})
		}

		const invalid = parseSignInForm(
			form({
				email: 'not-an-email',
				password: 'x'.repeat(101),
			}),
		)
		expect(invalid.success).toBe(false)
		if (!invalid.success) {
			expect(getFieldErrors(invalid.issues)).toEqual({
				email: 'emailInvalid',
				password: 'invalidCredentials',
			})
		}
	})
})

test('toSignInError maps back-end statuses', () => {
	expect(toSignInError(401)).toBe('invalidCredentials')
	expect(toSignInError(400)).toBe('invalidCredentials')
	expect(toSignInError(403)).toBe('accountSuspended')
	expect(toSignInError(429)).toBe('tooManyAttempts')
	expect(toSignInError(500)).toBe('unavailable')
	expect(toSignInError(0)).toBe('unavailable')
})
