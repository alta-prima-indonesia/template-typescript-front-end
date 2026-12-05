// guest: signed-in users are sent to the dashboard (sign-in). protected: guests are sent to sign-in (every other page).
// public: open to everyone; Proxy skips the session check
export type RouteAccess = 'guest' | 'protected' | 'public'

export const CHANGE_PASSWORD_PATH = '/change-password'
export const DASHBOARD_PATH = '/dashboard'
export const SIGN_IN_PATH = '/sign-in'

const GUEST_ONLY_PATHS = new Set<string>([
	SIGN_IN_PATH,
])
// Pages open to guests and signed-in users alike (a landing or status page). Empty: every page needs a session
const OPEN_PATHS = new Set<string>([])

// One trailing slash is the same page (`/sign-in/`)
function normalize(pathname: string): string {
	return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
}

export function classifyPath(pathname: string): RouteAccess {
	const path = normalize(pathname)
	if (OPEN_PATHS.has(path)) {
		return 'public'
	}
	return GUEST_ONLY_PATHS.has(path) ? 'guest' : 'protected'
}
