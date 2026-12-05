import { describe, expect, test } from 'bun:test'

import { getChangePasswordFieldErrors, parseChangePasswordForm, toChangePasswordState } from '@/lib/schemas/change-password'

function form(fields: Record<string, string>): FormData {
	const data = new FormData()
	for (const [key, value] of Object.entries(fields)) {
		data.set(key, value)
	}
	return data
}

function errorsOf(fields: Record<string, string>): ReturnType<typeof getChangePasswordFieldErrors> {
	const result = parseChangePasswordForm(form(fields))
	return result.success ? {} : getChangePasswordFieldErrors(result.issues)
}

describe('parseChangePasswordForm', () => {
	test('accepts a short old password: it is only checked against the hash', () => {
		const result = parseChangePasswordForm(
			form({
				confirmNewPassword: 'new-password-1',
				newPassword: 'new-password-1',
				oldPassword: 'temp',
			}),
		)
		expect(result.success).toBe(true)
	})

	test('requires every field', () => {
		expect(errorsOf({})).toEqual({
			confirmNewPassword: 'confirmRequired',
			newPassword: 'newPasswordRequired',
			oldPassword: 'oldPasswordRequired',
		})
	})

	test('applies the policy to the new password', () => {
		expect(
			errorsOf({
				confirmNewPassword: 'short',
				newPassword: 'short',
				oldPassword: 'old-password',
			}).newPassword,
		).toBe('newPasswordTooShort')
	})

	test('the confirmation must match', () => {
		expect(
			errorsOf({
				confirmNewPassword: 'new-password-2',
				newPassword: 'new-password-1',
				oldPassword: 'old-password',
			}),
		).toEqual({
			confirmNewPassword: 'confirmMismatch',
		})
	})

	test('the new password must differ from the old one', () => {
		expect(
			errorsOf({
				confirmNewPassword: 'same-password',
				newPassword: 'same-password',
				oldPassword: 'same-password',
			}),
		).toEqual({
			newPassword: 'newPasswordSame',
		})
	})
})

describe('toChangePasswordState', () => {
	test('400 is the wrong old password, shown under its field', () => {
		expect(toChangePasswordState(400)).toEqual({
			errors: {
				oldPassword: 'oldPasswordIncorrect',
			},
		})
	})

	test('anything else reads as unavailable', () => {
		for (const status of [
			0,
			403,
			500,
		]) {
			expect(toChangePasswordState(status).formError).toBe('unavailable')
		}
	})
})
