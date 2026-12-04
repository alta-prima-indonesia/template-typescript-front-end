// Back-end endpoints the BFF may call, built only from the synced contract in src/api-schemas/.
// A path, method, request schema, or response schema that changes in the back-end changes here on the next sync, so
// `bun typecheck` flags every caller that no longer fits.

import { AUTH_BASE_PATH, AUTH_ROUTES } from '@/api-schemas/auth/auth.constants'
import {
	ChangePasswordBodySchema,
	ChangePasswordResponseSchema,
	GetUserdataResponseSchema,
	LoginBodySchema,
	LoginResponseSchema,
	LogoutResponseSchema,
	RefreshSessionBodySchema,
	RefreshSessionResponseSchema,
	VerifySessionResponseSchema,
} from '@/api-schemas/auth/auth.schemas'
import { API_PREFIX } from '@/api-schemas/shared/api.constants'

import type { GenericSchema } from 'valibot'

export type HttpMethod = 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT'

// `body` and `query` are validated before the request leaves the BFF; `response` only types the result (the back-end
// documents its response schemas as a compile-time contract, not parsed at runtime)
export type Endpoint = {
	body?: GenericSchema
	method: HttpMethod
	path: `/${string}`
	query?: GenericSchema
	response: GenericSchema
}

const AUTH = `${API_PREFIX}${AUTH_BASE_PATH}` as const

// `satisfies`, not an annotation: each entry keeps its own schema types. Keys are the back-end names (AUTH_ROUTES)
export const API = {
	auth: {
		changePassword: {
			body: ChangePasswordBodySchema,
			method: 'POST',
			path: `${AUTH}${AUTH_ROUTES.CHANGE_PASSWORD}`,
			response: ChangePasswordResponseSchema,
		},
		login: {
			body: LoginBodySchema,
			method: 'POST',
			path: `${AUTH}${AUTH_ROUTES.LOGIN}`,
			response: LoginResponseSchema,
		},
		logout: {
			method: 'POST',
			path: `${AUTH}${AUTH_ROUTES.LOGOUT}`,
			response: LogoutResponseSchema,
		},
		refresh: {
			body: RefreshSessionBodySchema,
			method: 'POST',
			path: `${AUTH}${AUTH_ROUTES.REFRESH}`,
			response: RefreshSessionResponseSchema,
		},
		userdata: {
			method: 'GET',
			path: `${AUTH}${AUTH_ROUTES.USERDATA}`,
			response: GetUserdataResponseSchema,
		},
		verify: {
			method: 'GET',
			path: `${AUTH}${AUTH_ROUTES.VERIFY}`,
			response: VerifySessionResponseSchema,
		},
	},
} as const satisfies Record<string, Record<string, Endpoint>>
