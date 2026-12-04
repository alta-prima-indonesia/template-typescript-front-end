// The browser's IP as seen by the TLS terminator (Coolify / Traefik), forwarded to the back-end as `x-client-ip`.
// Only the right-most `x-forwarded-for` entry: Traefik appends the peer it saw, while every entry to its left came
// from the client and can be forged. Assumes exactly one proxy in front of the app
export function getClientIp(headers: Headers): string | undefined {
	const forwarded = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
	return forwarded || headers.get('x-real-ip')?.trim() || undefined
}
