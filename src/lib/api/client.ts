// Server-only: reads API_BASE_URL and API_KEY. Import from Proxy, Server Actions, and Server Components only

import { unstable_rethrow } from 'next/navigation'
import { getDotPath, safeParse } from 'valibot'

import type { GenericSchema, InferInput, InferOutput } from 'valibot'
import type { Endpoint } from '@/lib/api/contract'

// Back-end envelope (`ok()` and exceptionFilter in template-typescript-back-end)
type Envelope<T> = {
	code: string | null
	data: T
	message: string
	statusCode: number
}

// `status: 0` means the API was unreachable or answered with something that is not the envelope
export type ApiResult<T> =
	| {
			data: T
			ok: true
	  }
	| {
			code: string | null
			ok: false
			status: number
	  }

// What a call to `E` returns once the back-end answers
export type ApiResponse<E extends Endpoint> = ApiResult<InferOutput<E['response']>>

// `body` and `query` are required exactly when the endpoint declares them, typed by the contract schema's input
type BodyOption<E extends Endpoint> = E extends {
	body: infer S extends GenericSchema
}
	? {
			body: InferInput<S>
		}
	: {
			body?: never
		}

type QueryOption<E extends Endpoint> = E extends {
	query: infer S extends GenericSchema
}
	? {
			query: InferInput<S>
		}
	: {
			query?: never
		}

export type CallOptions<E extends Endpoint> = BodyOption<E> &
	QueryOption<E> & {
		accessToken?: string | undefined
		// Browser IP for the back-end sign-in rate limit and request log
		clientIp?: string | undefined
		// Browser timezone for Session.timezone at sign-in
		clientTimezone?: string | undefined
	}

const TIMEOUT_MS = 10_000

function getConfig(): {
	apiKey: string
	baseUrl: string
} {
	const baseUrl = process.env.API_BASE_URL
	const apiKey = process.env.API_KEY
	if (!(baseUrl && apiKey)) {
		throw new Error('API_BASE_URL and API_KEY must be set')
	}
	return {
		apiKey,
		baseUrl,
	}
}

const UNAVAILABLE = {
	code: null,
	ok: false,
	status: 0,
} as const

// Same answer the back-end gives a request that fails its validator (ERROR_CODES.VALIDATION_ERROR), without the round trip
const INVALID_REQUEST = {
	code: 'VALIDATION_ERROR',
	ok: false,
	status: 400,
} as const

// Path, check, and expectation only: an issue's `input` (and valibot's default message, which quotes it) may be a
// password or a token
function describeIssues(schema: GenericSchema, input: unknown): string[] | null {
	const result = safeParse(schema, input)
	return result.success ? null : result.issues.map((issue) => `${getDotPath(issue) ?? '(root)'}: ${issue.type}${issue.expected ? ` (expected ${issue.expected})` : ''}`)
}

function toSearch(query: unknown): string {
	const params = new URLSearchParams()
	for (const [key, value] of Object.entries(query ?? {})) {
		if (value !== undefined && value !== null) {
			params.set(key, String(value))
		}
	}
	const search = params.toString()
	return search ? `?${search}` : ''
}

// Calls one endpoint of the contract (`API` in contract.ts). The request is checked against the contract schemas
// first: a body or query the back-end would refuse never leaves the BFF, is logged, and answers 400 VALIDATION_ERROR
export async function callApi<E extends Endpoint>(endpoint: E, options: CallOptions<E>): Promise<ApiResponse<E>> {
	const target = `${endpoint.method} ${endpoint.path}`
	for (const part of [
		'body',
		'query',
	] as const) {
		const schema = endpoint[part]
		const issues = schema ? describeIssues(schema, options[part]) : null
		if (issues) {
			console.error(`Request to ${target} breaks the API contract (${part})`, issues)
			return INVALID_REQUEST
		}
	}

	let config: ReturnType<typeof getConfig>
	try {
		config = getConfig()
	} catch (error) {
		// Misconfiguration: log it loudly, but answer like an outage so Proxy keeps sessions and forms say "unavailable"
		console.error(error)
		return UNAVAILABLE
	}
	const { apiKey, baseUrl } = config
	const headers = new Headers({
		accept: 'application/json',
		'x-api-key': apiKey,
	})
	if (options.body !== undefined) {
		headers.set('content-type', 'application/json')
	}
	if (options.accessToken) {
		headers.set('authorization', `Bearer ${options.accessToken}`)
	}
	if (options.clientIp) {
		headers.set('x-client-ip', options.clientIp)
	}
	if (options.clientTimezone) {
		headers.set('x-client-timezone', options.clientTimezone)
	}

	try {
		const response = await fetch(new URL(`${endpoint.path}${toSearch(options.query)}`, baseUrl), {
			body: options.body === undefined ? undefined : JSON.stringify(options.body),
			cache: 'no-store',
			headers,
			method: endpoint.method,
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})
		const envelope = (await response.json()) as Envelope<InferOutput<E['response']>>
		return response.ok
			? {
					data: envelope.data,
					ok: true,
				}
			: {
					code: envelope.code,
					ok: false,
					status: response.status,
				}
	} catch (error) {
		// A prerender abort, redirect, or notFound must reach Next.js. Swallowing it turns the static shell into a failed userdata call.
		unstable_rethrow(error)
		// Network error, timeout, or a non-JSON body (for example a gateway error page)
		return UNAVAILABLE
	}
}
