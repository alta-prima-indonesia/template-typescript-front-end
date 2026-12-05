import { expect, test } from '@playwright/test'

import { ACCESS_COOKIE, REFRESH_COOKIE, REMEMBER_COOKIE, signAccessToken } from '@/lib/auth/session'
import { TIMEZONE_COOKIE } from '@/lib/timezone'
import { COPY, OUTAGE_EMAIL, OUTAGE_REFRESH, REFRESH_TTL_SECONDS, THROTTLED_EMAIL, USERS, VALID_REFRESH_PREFIX, fakeAccessToken, slowEmail } from './fixtures'
import {
	FAKE_API_URL,
	DOUBLE_SUBMITS,
	checkRemember,
	cookieValues,
	countPosts,
	dashboardHeading,
	fillSignIn,
	gotoSignIn,
	recordRequests,
	sessionCookies,
	sessionWith,
	signedAccess,
	signOut,
	submitSignIn,
} from './helpers'

test('guests are sent to sign-in', async ({ page }) => {
	await page.goto('/')
	await expect(page).toHaveURL('/sign-in')
	await expect(
		page.getByRole('heading', {
			name: COPY.signIn.title,
		}),
	).toBeVisible()
})

test('a protected deep link sends guests to sign-in', async ({ page }) => {
	await page.goto('/users/42')
	await expect(page).toHaveURL('/sign-in')
	await page.goto('/settings')
	await expect(page).toHaveURL('/sign-in')
})

test('the dashboard sends guests to sign-in', async ({ page }) => {
	await page.goto('/dashboard')
	await expect(page).toHaveURL('/sign-in')
})

test('the sign-in form opts out of browser and password-manager autofill', async ({ page }) => {
	await gotoSignIn(page)
	await expect(page.locator('main form')).toHaveAttribute('autocomplete', 'off')
	await expect(page.locator('#email')).toHaveAttribute('autocomplete', 'off')
	await expect(page.locator('#password')).toHaveAttribute('autocomplete', 'new-password')
	for (const selector of [
		'#email',
		'#password',
	]) {
		await expect(page.locator(selector)).toHaveAttribute('data-1p-ignore', 'true')
		await expect(page.locator(selector)).toHaveAttribute('data-lpignore', 'true')
		await expect(page.locator(selector)).toHaveAttribute('data-bwignore', 'true')
	}
})

test('empty fields are reported before any request', async ({ page }) => {
	await gotoSignIn(page)
	const posts = countPosts(page)
	await submitSignIn(page)
	await expect(page.getByText(COPY.signIn.errors.emailRequired)).toBeVisible()
	await expect(page.getByText(COPY.signIn.errors.passwordRequired)).toBeVisible()
	expect(posts()).toBe(0)
})

test('wrong credentials keep the user on sign-in', async ({ page }) => {
	await gotoSignIn(page)
	await fillSignIn(page, USERS.active.email, 'wrong-password')
	await submitSignIn(page)
	await expect(page.getByText(COPY.signIn.errors.invalidCredentials)).toBeVisible()
	await expect(page).toHaveURL('/sign-in')
	// The fields survive a failed attempt
	await expect(page.getByLabel(COPY.signIn.email)).toHaveValue(USERS.active.email)
})

test('a suspended account is told so', async ({ context, page }) => {
	await gotoSignIn(page)
	await fillSignIn(page, USERS.suspended.email, USERS.suspended.password)
	await submitSignIn(page)
	await expect(page.getByText(COPY.signIn.errors.accountSuspended)).toBeVisible()
	await expect(page).toHaveURL('/sign-in')
	expect(await sessionCookies(context)).toEqual([])
})

for (const failure of [
	{
		email: OUTAGE_EMAIL,
		message: COPY.signIn.errors.unavailable,
		name: 'a back-end outage during sign-in is reported',
	},
	{
		email: THROTTLED_EMAIL,
		message: COPY.signIn.errors.tooManyAttempts,
		name: 'a rate-limited sign-in is reported',
	},
]) {
	test(failure.name, async ({ context, page }) => {
		await gotoSignIn(page)
		await fillSignIn(page, failure.email, 'any-password')
		await submitSignIn(page)
		await expect(page.getByText(failure.message)).toBeVisible()
		await expect(page).toHaveURL('/sign-in')
		expect((await cookieValues(context))[ACCESS_COOKIE]).toBeUndefined()
	})
}

for (const double of DOUBLE_SUBMITS) {
	test(`submitting twice by ${double.name} sends one sign-in`, async ({ page, request }) => {
		const email = slowEmail()
		await gotoSignIn(page)
		await fillSignIn(page, email, USERS.active.password)
		await double.submitTwice(page)
		const submit = page.getByRole('button', {
			name: COPY.signIn.submit,
		})
		await expect(submit).toBeDisabled()
		await expect(submit).toHaveAttribute('aria-busy', 'true')
		await expect(page).toHaveURL('/dashboard')
		const response = await request.get(`${FAKE_API_URL}/e2e/sign-in-count?email=${encodeURIComponent(email)}`)
		expect((await response.json()).data).toBe(1)
	})
}

test('signing in sets HttpOnly browser-session cookies and lands on the dashboard', async ({ context, page }) => {
	await gotoSignIn(page)
	await fillSignIn(page, USERS.active.email, USERS.active.password)
	await submitSignIn(page)
	await expect(page).toHaveURL('/dashboard')
	await expect(dashboardHeading(page)).toBeVisible()

	const cookies = await sessionCookies(context)
	expect(cookies.map((cookie) => cookie.name).sort()).toEqual(
		[
			ACCESS_COOKIE,
			REFRESH_COOKIE,
		].sort(),
	)
	for (const cookie of cookies) {
		// Out of reach of page scripts, not sent on cross-site requests, HTTPS only (the build is production)
		expect(cookie.httpOnly).toBe(true)
		expect(cookie.sameSite).toBe('Lax')
		expect(cookie.secure).toBe(true)
		// -1: a session cookie, gone when the browser closes
		expect(cookie.expires).toBe(-1)
	}
})

test('"remember me" makes the session cookies persistent', async ({ context, page }) => {
	await gotoSignIn(page)
	await fillSignIn(page, USERS.active.email, USERS.active.password)
	await checkRemember(page)
	await submitSignIn(page)
	await expect(page).toHaveURL('/dashboard')

	const cookies = await sessionCookies(context)
	expect(cookies.map((cookie) => cookie.name).sort()).toEqual(
		[
			ACCESS_COOKIE,
			REFRESH_COOKIE,
			REMEMBER_COOKIE,
		].sort(),
	)
	// Every cookie lives exactly as long as the refresh token
	const refreshExpiry = Date.now() / 1000 + REFRESH_TTL_SECONDS
	for (const cookie of cookies) {
		expect(cookie.httpOnly).toBe(true)
		expect(cookie.sameSite).toBe('Lax')
		expect(cookie.secure).toBe(true)
		expect(Math.abs(cookie.expires - refreshExpiry)).toBeLessThan(60)
	}
	expect((await cookieValues(context))[REMEMBER_COOKIE]).toBe('1')
})

test.describe('signed in', () => {
	test.beforeEach(async ({ context }) => {
		await context.addCookies(sessionWith(await signedAccess(600), `${VALID_REFRESH_PREFIX}e2e`))
	})

	test('sign-in sends signed-in users to the dashboard', async ({ page }) => {
		await page.goto('/sign-in')
		await expect(page).toHaveURL('/dashboard')
	})

	test('the dashboard renders for signed-in users', async ({ page }) => {
		await page.goto('/dashboard')
		await expect(page).toHaveURL('/dashboard')
		await expect(
			page.getByRole('heading', {
				name: COPY.dashboard.title,
			}),
		).toBeVisible()
	})

	test('signing out from the dashboard goes to sign-in', async ({ page }) => {
		await page.goto('/dashboard')
		await signOut(page)
		await expect(page).toHaveURL('/sign-in')
	})

	test('signing out clears the session', async ({ context, page, request }) => {
		await page.goto('/')
		// The beforeEach session is replaced by one whose raw access token is known here
		const token = fakeAccessToken(600)
		await context.clearCookies()
		await context.addCookies(sessionWith(await signAccessToken(token), `${VALID_REFRESH_PREFIX}e2e`))
		await page.goto('/')
		await signOut(page)
		await expect(page).toHaveURL('/sign-in')
		const cookies = await cookieValues(context)
		expect(cookies[ACCESS_COOKIE]).toBeUndefined()
		expect(cookies[REFRESH_COOKIE]).toBeUndefined()
		// The back-end session is revoked with the token the BFF holds, not only the browser's cookies
		const response = await request.get(`${FAKE_API_URL}/e2e/signed-out?token=${encodeURIComponent(token)}`)
		expect((await response.json()).data).toBe(true)
	})
})

test('an expired access token is refreshed before the page renders', async ({ context, page }) => {
	const expired = await signedAccess(-60)
	await context.addCookies(sessionWith(expired, `${VALID_REFRESH_PREFIX}e2e`))
	await page.goto('/')
	await expect(dashboardHeading(page)).toBeVisible()
	const cookies = await cookieValues(context)
	expect(cookies[ACCESS_COOKIE]).not.toBe(expired)
	expect(cookies[REFRESH_COOKIE]).not.toBe(`${VALID_REFRESH_PREFIX}e2e`)
})

test('a rejected refresh token ends the session', async ({ context, page }) => {
	await context.addCookies(sessionWith(await signedAccess(-60), 'revoked'))
	await page.goto('/')
	await expect(page).toHaveURL('/sign-in')
	const cookies = await cookieValues(context)
	expect(cookies[ACCESS_COOKIE]).toBeUndefined()
	expect(cookies[REFRESH_COOKIE]).toBeUndefined()
})

test('a forged access cookie does not pass as signed in', async ({ context, page }) => {
	// Valid shape and a far-future exp, but not signed by the BFF
	await context.addCookies(sessionWith(fakeAccessToken(600)))
	await page.goto('/')
	await expect(page).toHaveURL('/sign-in')
})

test('a back-end outage during refresh keeps the session cookies', async ({ context, page }) => {
	await context.addCookies(sessionWith(await signedAccess(-60), OUTAGE_REFRESH))
	await page.goto('/')
	// A design decision, not a side effect: the page cannot be shown signed in, so it goes to sign-in like a
	// guest; the cookies stay, so the first request after the outage refreshes and the user is back
	await expect(page).toHaveURL('/sign-in')
	expect((await cookieValues(context))[REFRESH_COOKIE]).toBe(OUTAGE_REFRESH)
})

test('only the proxy-appended x-forwarded-for entry reaches the back-end', async ({ page, request }) => {
	await page.setExtraHTTPHeaders({
		'x-forwarded-for': '203.0.113.66, 198.51.100.7',
	})
	await gotoSignIn(page)
	await fillSignIn(page, USERS.ipCheck.email, USERS.ipCheck.password)
	await submitSignIn(page)
	await expect(page).toHaveURL('/dashboard')
	const response = await request.get(`${FAKE_API_URL}/e2e/last-sign-in-client-ip?email=${encodeURIComponent(USERS.ipCheck.email)}`)
	expect((await response.json()).data).toBe('198.51.100.7')
})

test.describe('browser timezone', () => {
	test.use({
		timezoneId: 'Asia/Tokyo',
	})

	test('reaches the back-end in the x-client-timezone header', async ({ context, page, request }) => {
		await gotoSignIn(page)
		// The browser writes the cookie after hydration: wait, or the sign-in could outrun it
		await expect.poll(async () => (await cookieValues(context))[TIMEZONE_COOKIE]).toBe('Asia/Tokyo')
		await fillSignIn(page, USERS.timezoneCheck.email, USERS.timezoneCheck.password)
		await submitSignIn(page)
		await expect(page).toHaveURL('/dashboard')
		const response = await request.get(`${FAKE_API_URL}/e2e/last-sign-in-timezone?email=${encodeURIComponent(USERS.timezoneCheck.email)}`)
		expect((await response.json()).data).toBe('Asia/Tokyo')
	})
})

test.describe('sign-in before hydration', () => {
	// Streamed content stays hidden without JavaScript (the swap script is inline JS), so a JS-disabled page cannot be filled in
	test('the form posts natively when JavaScript is disabled', async ({ browser }) => {
		const context = await browser.newContext({
			javaScriptEnabled: false,
		})
		const page = await context.newPage()
		await page.goto('/sign-in')
		await expect(page.locator('form[autocomplete="off"]').first()).toHaveAttribute('method', 'post')
		await context.close()
	})

	test('a native submit never sends credentials in a GET query string', async ({ page }) => {
		// Block the app bundles: the page renders but never hydrates, so the submit stays native
		await page.route('**/_next/static/**/*.js', (route) => route.abort())
		const requests = recordRequests(page)
		await page.goto('/sign-in')
		await fillSignIn(page, USERS.ipCheck.email, USERS.ipCheck.password)
		await submitSignIn(page)
		// A native POST to the page comes back as the sign-in page, with an empty query string
		await expect.poll(() => requests().some((request) => request.startsWith('POST '))).toBe(true)
		await expect(page).toHaveURL('/sign-in')
		// No request carries a query string with the credentials (asset URLs may carry other query params)
		const urls = requests().join('\n')
		expect(urls).not.toMatch(/password=|email=/)
		expect(urls).not.toContain(encodeURIComponent(USERS.ipCheck.password))
		expect(page.url()).not.toContain('?')
	})
})
