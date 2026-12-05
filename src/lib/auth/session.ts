// Session cookies of the BFF. Pure: works on both `cookies()` (Server Actions) and `NextResponse.cookies` (Proxy)

import type { RefreshSessionResponseType } from '@/api-schemas/auth/auth.types'

export const ACCESS_COOKIE = 'session_access'
export const REFRESH_COOKIE = 'session_refresh'
// Present only when the user chose "remember me"; keeps the persistence choice across refreshes
export const REMEMBER_COOKIE = 'session_remember'
// Email prefilled on the sign-in page; unlike the session cookies it survives sign-out and is kept only while "remember me" is checked
export const REMEMBERED_EMAIL_COOKIE = 'remembered_email'
const REMEMBERED_EMAIL_MAX_AGE_SECONDS = 365 * 86_400

// Refresh this long before the access token expires, so a request never reaches the API with a token about to lapse
const EXPIRY_SKEW_SECONDS = 30

// `<access token>~<HMAC-SHA256 of it, base64url>`; `~` never occurs in a JWT
const SIGNATURE_SEPARATOR = '~'

const SECRET_MIN_LENGTH = 32

export type CookieOptions = {
	httpOnly: true
	maxAge?: number
	path: '/'
	sameSite: 'lax'
	secure: boolean
}

export type CookieWriter = {
	delete: (name: string) => unknown
	set: (name: string, value: string, options: CookieOptions) => unknown
}

const encoder = new TextEncoder()

let key: Promise<CryptoKey> | undefined

// The BFF cannot verify the back-end JWT (it has no JWT secret), so it signs the cookie itself: Proxy then only trusts
// an `exp` it wrote. Without this, any cookie with a future `exp` would pass as signed in
function getKey(): Promise<CryptoKey> {
	const secret = process.env.SESSION_SECRET
	if (!secret || secret.length < SECRET_MIN_LENGTH) {
		throw new Error(`SESSION_SECRET must be set to at least ${SECRET_MIN_LENGTH} characters`)
	}
	key ??= crypto.subtle.importKey(
		'raw',
		encoder.encode(secret),
		{
			hash: 'SHA-256',
			name: 'HMAC',
		},
		false,
		[
			'sign',
			'verify',
		],
	)
	return key
}

export function nowInSeconds(): number {
	return Math.floor(Date.now() / 1000)
}

// No `maxAge` makes a browser-session cookie; token expiry is checked from the token itself, not the cookie
export function cookieOptions(maxAge?: number): CookieOptions {
	return {
		httpOnly: true,
		maxAge,
		path: '/',
		sameSite: 'lax',
		secure: process.env.NODE_ENV === 'production',
	}
}

export async function signAccessToken(token: string): Promise<string> {
	const signature = await crypto.subtle.sign('HMAC', await getKey(), encoder.encode(token))
	return `${token}${SIGNATURE_SEPARATOR}${Buffer.from(signature).toString('base64url')}`
}

// The access token inside a cookie value, or null when the value was not signed by this BFF
export async function readAccessToken(value: string | undefined): Promise<string | null> {
	const [token, signature, ...rest] = value?.split(SIGNATURE_SEPARATOR) ?? []
	if (!(token && signature) || rest.length > 0) {
		return null
	}
	const valid = await crypto.subtle.verify('HMAC', await getKey(), Buffer.from(signature, 'base64url'), encoder.encode(token))
	return valid ? token : null
}

// Reads `exp` without verifying the JWT: the BFF only schedules refreshes, the back-end verifies every token
export function decodeTokenExpiry(token: string): number | null {
	const [, payload] = token.split('.')
	if (!payload) {
		return null
	}
	try {
		const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
			exp?: unknown
		}
		return typeof exp === 'number' ? exp : null
	} catch {
		return null
	}
}

export function isAccessTokenFresh(token: string | null, now: number = nowInSeconds()): boolean {
	const exp = token ? decodeTokenExpiry(token) : null
	return exp !== null && exp - EXPIRY_SKEW_SECONDS > now
}

// Both cookies live as long as the refresh token when remembered; otherwise until the browser closes
export async function writeSession(store: CookieWriter, pair: RefreshSessionResponseType, remember: boolean): Promise<void> {
	const maxAge = remember ? Math.max(0, Math.floor(Date.parse(pair.refreshTokenExpiresAt) / 1000) - nowInSeconds()) : undefined
	const options = cookieOptions(maxAge)
	store.set(ACCESS_COOKIE, await signAccessToken(pair.accessToken), options)
	store.set(REFRESH_COOKIE, pair.refreshToken, options)
	if (remember) {
		store.set(REMEMBER_COOKIE, '1', options)
	} else {
		store.delete(REMEMBER_COOKIE)
	}
}

export function writeRememberedEmail(store: CookieWriter, email: string, remember: boolean): void {
	if (remember) {
		store.set(REMEMBERED_EMAIL_COOKIE, email, cookieOptions(REMEMBERED_EMAIL_MAX_AGE_SECONDS))
	} else {
		store.delete(REMEMBERED_EMAIL_COOKIE)
	}
}

export function clearSession(store: CookieWriter): void {
	store.delete(ACCESS_COOKIE)
	store.delete(REFRESH_COOKIE)
	store.delete(REMEMBER_COOKIE)
}
