import { forward, getDotPath, maxLength, minLength, nonEmpty, object, partialCheck, pipe, safeParse, string } from 'valibot'

import type { BaseIssue, InferOutput, SafeParseResult } from 'valibot'

// Keys into the form's error copy
export type ChangePasswordErrorKey =
	| 'confirmMismatch'
	| 'confirmRequired'
	| 'newPasswordRequired'
	| 'newPasswordSame'
	| 'newPasswordTooLong'
	| 'newPasswordTooShort'
	| 'oldPasswordIncorrect'
	| 'oldPasswordRequired'
	| 'unavailable'

// Back-end CredentialSchema: the policy applies to the new password only
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 100

// Mirrors the back-end ChangePasswordBodySchema, plus its "must differ" rule from the action, so the only 400 left
// from the back-end is a wrong old password
export const changePasswordSchema = pipe(
	object({
		confirmNewPassword: pipe(string(), nonEmpty<string, ChangePasswordErrorKey>('confirmRequired')),
		newPassword: pipe(
			string(),
			nonEmpty<string, ChangePasswordErrorKey>('newPasswordRequired'),
			minLength<string, typeof PASSWORD_MIN_LENGTH, ChangePasswordErrorKey>(PASSWORD_MIN_LENGTH, 'newPasswordTooShort'),
			maxLength<string, typeof PASSWORD_MAX_LENGTH, ChangePasswordErrorKey>(PASSWORD_MAX_LENGTH, 'newPasswordTooLong'),
		),
		// A presented password is only checked against the hash, so no policy here; one over the limit can never match
		oldPassword: pipe(
			string(),
			nonEmpty<string, ChangePasswordErrorKey>('oldPasswordRequired'),
			maxLength<string, typeof PASSWORD_MAX_LENGTH, ChangePasswordErrorKey>(PASSWORD_MAX_LENGTH, 'oldPasswordIncorrect'),
		),
	}),
	forward(
		partialCheck(
			[
				[
					'confirmNewPassword',
				],
				[
					'newPassword',
				],
			],
			(input) => input.confirmNewPassword === input.newPassword,
			'confirmMismatch' satisfies ChangePasswordErrorKey,
		),
		[
			'confirmNewPassword',
		],
	),
	forward(
		partialCheck(
			[
				[
					'newPassword',
				],
				[
					'oldPassword',
				],
			],
			(input) => input.newPassword !== input.oldPassword,
			'newPasswordSame' satisfies ChangePasswordErrorKey,
		),
		[
			'newPassword',
		],
	),
)

export type ChangePasswordInput = InferOutput<typeof changePasswordSchema>

export type ChangePasswordFieldErrors = Partial<Record<keyof ChangePasswordInput, ChangePasswordErrorKey>>

export type ChangePasswordState = {
	errors: ChangePasswordFieldErrors
	formError?: ChangePasswordErrorKey
}

// Shared by the client pre-check and the Server Action, so both read the form the same way
export function parseChangePasswordForm(formData: FormData): SafeParseResult<typeof changePasswordSchema> {
	return safeParse(changePasswordSchema, {
		confirmNewPassword: String(formData.get('confirmNewPassword') ?? ''),
		newPassword: String(formData.get('newPassword') ?? ''),
		oldPassword: String(formData.get('oldPassword') ?? ''),
	})
}

// First issue per field
export function getChangePasswordFieldErrors(
	issues: [
		BaseIssue<unknown>,
		...BaseIssue<unknown>[],
	],
): ChangePasswordFieldErrors {
	const errors: ChangePasswordFieldErrors = {}
	for (const issue of issues) {
		const key = getDotPath(issue) as keyof ChangePasswordInput | null
		if (key && !errors[key]) {
			errors[key] = issue.message as ChangePasswordErrorKey
		}
	}
	return errors
}

// HTTP status of a failed POST /v1/auth/change-password → state. 0 is "no answer" (see ApiResult); the Server Action
// handles 401 itself (the session is gone)
export function toChangePasswordState(status: number): ChangePasswordState {
	switch (status) {
		// The form already enforces every other rule, so a 400 is the wrong old password
		case 400:
			return {
				errors: {
					oldPassword: 'oldPasswordIncorrect',
				},
			}
		default:
			return {
				errors: {},
				formError: 'unavailable',
			}
	}
}
