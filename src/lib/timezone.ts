// Not `session_*`: it is not part of the session and outlives sign-out
export const TIMEZONE_COOKIE = 'timezone'

// Same as TIMEZONE_REGEX in the back-end's get-client-timezone.ts, which stores null for anything else
const TIMEZONE_PATTERN = /^[A-Za-z0-9_+\-/]{1,64}$/

// The browser sets this cookie, so any client can forge it: only to record, never for a decision
export function parseTimezone(value: string | undefined): string | undefined {
	return value && TIMEZONE_PATTERN.test(value) ? value : undefined
}
