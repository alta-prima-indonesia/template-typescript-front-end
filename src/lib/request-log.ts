import { isIP } from 'node:net'

type RequestLogEntry = {
	clientIp: string | undefined
	method: string
	path: string
	timezone: string | undefined
}

// One JSON line per request on stdout, the same shape as the back-end log. The path has no query string: it can hold secrets
export function formatRequestLog({ clientIp, method, path, timezone }: RequestLogEntry, time: Date = new Date()): string {
	return JSON.stringify({
		// Checked here only: a container reached without Traefik gets whatever the header holds
		clientIp: clientIp && isIP(clientIp) !== 0 ? clientIp : null,
		level: 'info',
		method,
		msg: 'request received',
		path,
		time: time.toISOString(),
		timezone: timezone ?? null,
	})
}
