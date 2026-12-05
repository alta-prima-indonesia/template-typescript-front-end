import { callApi } from '@/lib/api/client'
import { API } from '@/lib/api/contract'

import type { ChangePasswordBodyType, LoginBodyType } from '@/api-schemas/auth/auth.types'
import type { ApiResponse } from '@/lib/api/client'

export function requestSignIn(body: LoginBodyType, clientIp: string | undefined, clientTimezone: string | undefined): Promise<ApiResponse<typeof API.auth.login>> {
	return callApi(API.auth.login, {
		body,
		clientIp,
		clientTimezone,
	})
}

export function refreshSession(refreshToken: string, clientIp: string | undefined): Promise<ApiResponse<typeof API.auth.refresh>> {
	return callApi(API.auth.refresh, {
		body: {
			refreshToken,
		},
		clientIp,
	})
}

export function requestSignOut(accessToken: string, clientIp: string | undefined): Promise<ApiResponse<typeof API.auth.logout>> {
	return callApi(API.auth.logout, {
		accessToken,
		clientIp,
	})
}

export function requestUserdata(accessToken: string, clientIp: string | undefined): Promise<ApiResponse<typeof API.auth.userdata>> {
	return callApi(API.auth.userdata, {
		accessToken,
		clientIp,
	})
}

export function requestChangePassword(body: ChangePasswordBodyType, accessToken: string, clientIp: string | undefined): Promise<ApiResponse<typeof API.auth.changePassword>> {
	return callApi(API.auth.changePassword, {
		accessToken,
		body,
		clientIp,
	})
}
