'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { requestChangePassword, requestSignIn, requestSignOut } from '@/lib/api/auth'
import { getClientIp } from '@/lib/auth/client-ip'
import { CHANGE_PASSWORD_PATH, DASHBOARD_PATH, SIGN_IN_PATH } from '@/lib/auth/routes'
import { ACCESS_COOKIE, clearSession, readAccessToken, writeRememberedEmail, writeSession } from '@/lib/auth/session'
import { getChangePasswordFieldErrors, parseChangePasswordForm, toChangePasswordState } from '@/lib/schemas/change-password'
import { getFieldErrors, parseSignInForm, toSignInError } from '@/lib/schemas/sign-in'
import { TIMEZONE_COOKIE, parseTimezone } from '@/lib/timezone'

import type { ChangePasswordState } from '@/lib/schemas/change-password'
import type { SignInState } from '@/lib/schemas/sign-in'

export async function signIn(_state: SignInState, formData: FormData): Promise<SignInState> {
	// Re-validate: the client check can be bypassed
	const result = parseSignInForm(formData)
	if (!result.success) {
		return {
			errors: getFieldErrors(result.issues),
		}
	}

	const { email, password, remember } = result.output
	const response = await requestSignIn(
		{
			email,
			password,
		},
		getClientIp(await headers()),
		parseTimezone((await cookies()).get(TIMEZONE_COOKIE)?.value),
	)
	if (!response.ok) {
		return {
			errors: {},
			formError: toSignInError(response.status),
		}
	}

	const store = await cookies()
	await writeSession(store, response.data, remember)
	writeRememberedEmail(store, email, remember)
	// Until the password changes, the back-end answers 403 on every guarded route except change-password and logout
	redirect(response.data.isPasswordChangeRequired ? CHANGE_PASSWORD_PATH : DASHBOARD_PATH)
}

export async function signOut(): Promise<void> {
	const store = await cookies()
	const accessToken = await readAccessToken(store.get(ACCESS_COOKIE)?.value)
	// Best effort: the cookies go either way, and a session the back-end could not revoke expires on its own
	if (accessToken) {
		await requestSignOut(accessToken, getClientIp(await headers()))
	}
	clearSession(store)
	redirect(SIGN_IN_PATH)
}

export async function changePassword(_state: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
	// Re-validate: the client check can be bypassed
	const result = parseChangePasswordForm(formData)
	if (!result.success) {
		return {
			errors: getChangePasswordFieldErrors(result.issues),
		}
	}

	const store = await cookies()
	const accessToken = await readAccessToken(store.get(ACCESS_COOKIE)?.value)
	const response = accessToken ? await requestChangePassword(result.output, accessToken, getClientIp(await headers())) : null
	// No token, or the back-end no longer knows the session: sign in again
	if (!response || (!response.ok && response.status === 401)) {
		clearSession(store)
		redirect(SIGN_IN_PATH)
	}
	if (!response.ok) {
		return toChangePasswordState(response.status)
	}

	// The back-end revoked every other session; this one stays signed in
	redirect(DASHBOARD_PATH)
}
