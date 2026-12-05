import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { unknown } from 'valibot'

import { PaginationQuerySchema } from '@/api-schemas/shared/pagination.schemas'
import { callApi } from '@/lib/api/client'
import { API } from '@/lib/api/contract'

import type { Endpoint } from '@/lib/api/contract'

// The template back-end has no paginated list yet; a local endpoint exercises the query path
const LIST = {
	method: 'GET',
	path: '/v1/items',
	query: PaginationQuerySchema,
	response: unknown(),
} as const satisfies Endpoint

type Sent = {
	init: RequestInit | undefined
	url: string
}

const realFetch = globalThis.fetch
let sent: Sent[] = []

function answer(status: number, data: unknown): void {
	globalThis.fetch = ((input: Request | string | URL, init?: RequestInit) => {
		sent.push({
			init,
			url: String(input),
		})
		return Promise.resolve(
			Response.json(
				{
					code: status < 400 ? null : 'UNAUTHORIZED',
					data,
					message: '',
					statusCode: status,
				},
				{
					status,
				},
			),
		)
	}) as typeof fetch
}

beforeEach(() => {
	sent = []
	process.env.API_BASE_URL = 'http://api.test'
	process.env.API_KEY = 'test-key'
})

afterEach(() => {
	globalThis.fetch = realFetch
})

test('a body that breaks the contract answers 400 VALIDATION_ERROR without calling the back-end', async () => {
	answer(200, null)
	const log = spyOn(console, 'error').mockImplementation(() => undefined)

	const result = await callApi(API.auth.login, {
		body: {
			email: 'not-an-email',
			password: '',
		},
	})

	expect(result).toEqual({
		code: 'VALIDATION_ERROR',
		ok: false,
		status: 400,
	})
	expect(sent).toHaveLength(0)
	// Paths and messages only: the presented values never reach the log
	expect(JSON.stringify(log.mock.calls)).toContain('email')
	expect(JSON.stringify(log.mock.calls)).not.toContain('not-an-email')
	log.mockRestore()
})

test('a query that breaks the contract never leaves the BFF', async () => {
	answer(200, null)
	const log = spyOn(console, 'error').mockImplementation(() => undefined)

	const result = await callApi(LIST, {
		query: {
			pageSize: '7',
		},
	})

	expect(result.ok).toBe(false)
	expect(sent).toHaveLength(0)
	log.mockRestore()
})

test('a valid body goes to the contract path and method with the API key', async () => {
	answer(200, {
		accessToken: 'a',
	})

	const result = await callApi(API.auth.login, {
		body: {
			email: 'admin@example.com',
			password: 'secret',
		},
		clientIp: '203.0.113.7',
	})

	expect(result.ok).toBe(true)
	expect(sent).toHaveLength(1)
	expect(sent[0]?.url).toBe('http://api.test/v1/auth/login')
	expect(sent[0]?.init?.method).toBe('POST')
	const headers = new Headers(sent[0]?.init?.headers)
	expect(headers.get('x-api-key')).toBe('test-key')
	expect(headers.get('x-client-ip')).toBe('203.0.113.7')
	expect(headers.get('content-type')).toBe('application/json')
})

test('a valid query is sent as the search string', async () => {
	answer(200, [])

	await callApi(LIST, {
		query: {
			page: '2',
			pageSize: '50',
		},
	})

	expect(sent[0]?.url).toBe('http://api.test/v1/items?page=2&pageSize=50')
	expect(sent[0]?.init?.method).toBe('GET')
	expect(sent[0]?.init?.body).toBeUndefined()
})

test('userdata sends the access token as a bearer GET', async () => {
	answer(200, {})

	await callApi(API.auth.userdata, {
		accessToken: 'token-1',
		clientIp: '203.0.113.7',
	})

	expect(sent).toHaveLength(1)
	expect(sent[0]?.url).toBe('http://api.test/v1/auth/userdata')
	expect(sent[0]?.init?.method).toBe('GET')
	const headers = new Headers(sent[0]?.init?.headers)
	expect(headers.get('authorization')).toBe('Bearer token-1')
	expect(headers.get('x-client-ip')).toBe('203.0.113.7')
	expect(sent[0]?.init?.body).toBeUndefined()
})

test('a network error answers as unavailable', async () => {
	globalThis.fetch = ((_input: Request | string | URL, _init?: RequestInit) => Promise.reject(new Error('offline'))) as typeof fetch

	const result = await callApi(API.auth.userdata, {
		accessToken: 'token-1',
	})

	expect(result).toEqual({
		code: null,
		ok: false,
		status: 0,
	})
})

test('a prerender abort is rethrown instead of becoming an outage', async () => {
	const abort = new Error('prerender')
	;(
		abort as Error & {
			digest: string
		}
	).digest = 'HANGING_PROMISE_REJECTION'
	globalThis.fetch = ((_input: Request | string | URL, _init?: RequestInit) => Promise.reject(abort)) as typeof fetch

	await expect(
		callApi(API.auth.userdata, {
			accessToken: 'token-1',
		}),
	).rejects.toBe(abort)
})

test('a back-end error keeps its status and code', async () => {
	answer(401, null)

	const result = await callApi(API.auth.logout, {
		accessToken: 'expired',
	})

	expect(result).toEqual({
		code: 'UNAUTHORIZED',
		ok: false,
		status: 401,
	})
})

// Compile-time contract: `bun typecheck` fails if any of these lines stops being an error. Never called at runtime
export function contractTypeErrors(): void {
	// @ts-expect-error: login needs a body
	void callApi(API.auth.login, {})
	void callApi(API.auth.login, {
		body: {
			email: 'a@b.c',
			password: 'x',
			// @ts-expect-error: field not in LoginBodySchema
			username: 'a',
		},
	})
	void callApi(API.auth.login, {
		body: {
			email: 'a@b.c',
			// @ts-expect-error: password must be a string
			password: 1,
		},
	})
	void callApi(API.auth.logout, {
		// @ts-expect-error: logout takes no body
		body: {
			refreshToken: 'x',
		},
	})
	void callApi(API.auth.refresh, {
		body: {
			refreshToken: 'x',
		},
		// @ts-expect-error: refresh takes no query
		query: {},
	})
}
