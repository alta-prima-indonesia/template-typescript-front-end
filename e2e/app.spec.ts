import { expect, test } from '@playwright/test'

import { TIMEZONE_COOKIE } from '@/lib/timezone'
import { COPY, CURRENT_USER } from './fixtures'
import { cookieValues, dashboardHeading, sessionWith, signedAccess } from './helpers'

// Every page is protected (e2e/auth.spec.ts); these tests run signed in
test.beforeEach(async ({ context }) => {
	await context.addCookies(sessionWith(await signedAccess(600)))
})

test.describe('browser timezone', () => {
	test.use({
		timezoneId: 'Asia/Tokyo',
	})

	test('is stored in a cookie for the request log', async ({ context, page }) => {
		await page.goto('/')
		await expect.poll(async () => (await cookieValues(context))[TIMEZONE_COOKIE]).toBe('Asia/Tokyo')
	})
})

test('home redirects to the dashboard', async ({ page }) => {
	await page.goto('/')
	await expect(page).toHaveURL('/dashboard')
	await expect(dashboardHeading(page)).toBeVisible()
})

test('the dashboard shows the signed-in user from the back-end', async ({ page }) => {
	await page.goto('/dashboard')
	await expect(page.getByText(CURRENT_USER.name)).toBeVisible()
	await expect(page.getByText(CURRENT_USER.email)).toBeVisible()
})

test('the protected shell has one main landmark', async ({ page }) => {
	await page.goto('/dashboard')
	await expect(page.getByRole('main')).toHaveCount(1)
})

test('unknown paths render the 404 page', async ({ page }) => {
	const response = await page.goto('/does-not-exist')
	expect(response?.status()).toBe(404)
	await expect(
		page.getByRole('heading', {
			name: COPY.notFound.title,
		}),
	).toBeVisible()
})

test('GET /health is the liveness probe', async ({ request }) => {
	const response = await request.get('/health')
	expect(response.status()).toBe(200)
	expect(await response.json()).toEqual({
		status: 'ok',
	})
})

test('pages send the baseline security headers', async ({ request }) => {
	const headers = (await request.get('/sign-in')).headers()
	expect(headers['x-content-type-options']).toBe('nosniff')
	expect(headers['x-frame-options']).toBe('DENY')
	expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
	expect(headers['permissions-policy']).toContain('camera=()')
	expect(headers['x-powered-by']).toBeUndefined()
})
