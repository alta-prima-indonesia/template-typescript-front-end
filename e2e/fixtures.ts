// Shared by the fake API (e2e/fake-api.ts) and the specs. Synthetic values only

// What GET /v1/auth/userdata returns for any signed-in session in E2E. Synthetic only
export const CURRENT_USER = {
	email: 'ada@example.test',
	id: '01932a1b-7c3d-7a1e-8f2b-4d5e6f708192',
	name: 'Ada Lovelace',
} as const

// Visible copy the specs look for; keep in sync with the components
export const COPY = {
	changePassword: {
		confirm: 'Confirm new password',
		current: 'Current password',
		new: 'New password',
		oldPasswordIncorrect: 'The current password is incorrect.',
		submit: 'Change password',
		title: 'Change password',
	},
	dashboard: {
		title: 'Dashboard',
	},
	notFound: {
		title: 'Page not found',
	},
	signIn: {
		email: 'Email',
		errors: {
			accountSuspended: 'This account is suspended.',
			emailRequired: 'Enter your email address.',
			invalidCredentials: 'The email or password is incorrect.',
			passwordRequired: 'Enter your password.',
			tooManyAttempts: 'Too many attempts. Try again later.',
			unavailable: 'The service is unavailable. Try again later.',
		},
		password: 'Password',
		remember: 'Remember me',
		submit: 'Sign in',
		title: 'Sign in',
	},
	signOut: 'Sign out',
} as const

// Sessions whose access token carries a session id with this prefix must change the password first
export const MUST_CHANGE_SID_PREFIX = 'must-change-'

export const USERS = {
	active: {
		email: 'admin@example.test',
		password: 'correct-password',
	},
	// Signs in with `isPasswordChangeRequired: true`, like an account with a password an admin set
	mustChange: {
		email: 'must-change@example.test',
		password: 'correct-password',
	},
	// Only the client-IP spec signs in with this one, so its recorded IP is not overwritten by parallel tests
	ipCheck: {
		email: 'ip-check@example.test',
		password: 'correct-password',
	},
	suspended: {
		email: 'suspended@example.test',
		password: 'correct-password',
	},
	// Only the timezone spec signs in with this one, for the same reason as ipCheck
	timezoneCheck: {
		email: 'timezone-check@example.test',
		password: 'correct-password',
	},
} as const

// Sign-ins with these emails get the back-end's failure statuses, whatever the password
export const OUTAGE_EMAIL = 'outage@example.test'
export const THROTTLED_EMAIL = 'throttled@example.test'

// The fake API answers a sign-in from an email with this prefix only after a delay, to catch a second submit while
// the first is pending; the password is USERS.active's. A fresh address per test keeps its sign-in count its own
export const SLOW_EMAIL_PREFIX = 'slow-'

export function slowEmail(): string {
	return `${SLOW_EMAIL_PREFIX}${crypto.randomUUID()}@example.test`
}

// Lifetime of a fake refresh token, as the back-end default (REFRESH_TOKEN_EXPIRES_SEC)
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60

// Any refresh token with this prefix is valid; OUTAGE_REFRESH answers 503; the fake API rejects everything else
export const VALID_REFRESH_PREFIX = 'refresh-'
export const OUTAGE_REFRESH = 'outage'

// Same shape as the back-end access token ({ exp, iat, sid }); the BFF only reads `exp`, so the signature is fake
export function fakeAccessToken(expiresInSeconds: number, sid: string = crypto.randomUUID()): string {
	const iat = Math.floor(Date.now() / 1000)
	const payload = Buffer.from(
		JSON.stringify({
			exp: iat + expiresInSeconds,
			iat,
			sid,
		}),
	).toString('base64url')
	return `eyJhbGciOiJIUzI1NiJ9.${payload}.fake-signature`
}
