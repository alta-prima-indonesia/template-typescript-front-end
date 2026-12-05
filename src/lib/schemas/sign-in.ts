import { boolean, email, getDotPath, maxLength, nonEmpty, object, pipe, safeParse, string, toLowerCase, trim } from 'valibot'

import type { BaseIssue, InferOutput, SafeParseResult } from 'valibot'

// Keys into `signIn.errors`; the page maps them to localized copy and passes them to the form
export type SignInErrorKey = 'accountSuspended' | 'emailInvalid' | 'emailRequired' | 'invalidCredentials' | 'passwordRequired' | 'tooManyAttempts' | 'unavailable'

// Back-end limit on a presented password (PresentedPasswordSchema)
const PASSWORD_MAX_LENGTH = 100

// Mirrors the back-end LoginBodySchema. A presented password is only checked against the hash, so there is no
// policy (minimum length) here; one over the limit can never match, so it reads as wrong credentials
export const signInSchema = object({
	email: pipe(string(), trim(), nonEmpty<string, SignInErrorKey>('emailRequired'), email<string, SignInErrorKey>('emailInvalid'), toLowerCase()),
	password: pipe(
		string(),
		nonEmpty<string, SignInErrorKey>('passwordRequired'),
		maxLength<string, typeof PASSWORD_MAX_LENGTH, SignInErrorKey>(PASSWORD_MAX_LENGTH, 'invalidCredentials'),
	),
	remember: boolean(),
})

export type SignInInput = InferOutput<typeof signInSchema>

export type SignInFieldErrors = Partial<Record<keyof SignInInput, SignInErrorKey>>

export type SignInState = {
	errors: SignInFieldErrors
	formError?: SignInErrorKey
}

// Shared by the client pre-check and the Server Action, so both read the form the same way
export function parseSignInForm(formData: FormData): SafeParseResult<typeof signInSchema> {
	return safeParse(signInSchema, {
		email: String(formData.get('email') ?? ''),
		password: String(formData.get('password') ?? ''),
		remember: formData.get('remember') === 'on',
	})
}

// First issue per field
export function getFieldErrors(
	issues: [
		BaseIssue<unknown>,
		...BaseIssue<unknown>[],
	],
): SignInFieldErrors {
	const errors: SignInFieldErrors = {}
	for (const issue of issues) {
		const key = getDotPath(issue) as keyof SignInInput | null
		if (key && !errors[key]) {
			errors[key] = issue.message as SignInErrorKey
		}
	}
	return errors
}

// HTTP status of a failed POST /v1/auth/login → form error. 0 is "no answer" (see ApiResult)
export function toSignInError(status: number): SignInErrorKey {
	switch (status) {
		case 400:
		case 401:
			return 'invalidCredentials'
		case 403:
			return 'accountSuspended'
		case 429:
			return 'tooManyAttempts'
		default:
			return 'unavailable'
	}
}
