// Typed helpers for the specs. Spec files themselves must stay free of TypeScript-only syntax: under `bun run`
// (bunfig `[run] bun = true`) Playwright fails to build a spec with type imports or annotations; imported modules are fine
import { expect } from '@playwright/test'

import { ACCESS_COOKIE, REFRESH_COOKIE, signAccessToken } from '@/lib/auth/session'
import { COPY, fakeAccessToken } from './fixtures'

import type { BrowserContext, Locator, Page } from '@playwright/test'

type Cookies = Parameters<BrowserContext['addCookies']>[0]

// Same values as playwright.config.ts (which may not import local modules); the app signs session cookies with this
// secret, so the specs can sign a fake one the app accepts. Assigned, not defaulted: `bun run` loads `.env`, whose
// SESSION_SECRET would otherwise sign cookies the test server (pinned to this value) rejects, sending every spec to sign-in
process.env.SESSION_SECRET = 'e2e-session-secret-0123456789abcdef'
export const FAKE_API_URL = 'http://localhost:3101'

// A cookie value the app accepts: a fake access token signed like the BFF signs it
export function signedAccess(expiresInSeconds: number, sid?: string): Promise<string> {
	return signAccessToken(fakeAccessToken(expiresInSeconds, sid))
}

export function sessionWith(access: string, refresh?: string): Cookies {
	const cookie = (name: string, value: string): Cookies[number] => ({
		domain: 'localhost',
		httpOnly: true,
		name,
		path: '/',
		value,
	})
	return refresh
		? [
				cookie(ACCESS_COOKIE, access),
				cookie(REFRESH_COOKIE, refresh),
			]
		: [
				cookie(ACCESS_COOKIE, access),
			]
}

export async function cookieValues(context: BrowserContext): Promise<Record<string, string>> {
	return Object.fromEntries(
		(await context.cookies()).map((cookie) => [
			cookie.name,
			cookie.value,
		]),
	)
}

// Opens the sign-in page and waits until React has hydrated the form. The form streams in behind a Suspense boundary and
// can be visible before it hydrates; a submit in that gap is a native POST that reloads the page with no error shown.
// React tags a hydrated DOM node with a `__reactProps$*` key
export async function gotoSignIn(page: Page): Promise<void> {
	await page.goto('/sign-in')
	await expect
		.poll(() =>
			page
				.locator('form[autocomplete="off"]')
				.first()
				.evaluate((form) => Object.keys(form).some((key) => key.startsWith('__reactProps'))),
		)
		.toBe(true)
}

export async function fillSignIn(page: Page, email: string, password: string): Promise<void> {
	await page.getByLabel(COPY.signIn.email).fill(email)
	await page
		.getByLabel(COPY.signIn.password, {
			exact: true,
		})
		.fill(password)
}

export function submitSignIn(page: Page): Promise<void> {
	return page
		.getByRole('button', {
			name: COPY.signIn.submit,
		})
		.click()
}

// Counts POST requests from now on; a Server Action call is a POST to the page
export function countPosts(page: Page): () => number {
	let posts = 0
	page.on('request', (request) => {
		if (request.method() === 'POST') {
			posts += 1
		}
	})
	return () => posts
}

// Records "METHOD url" for every request from now on
export function recordRequests(page: Page): () => string[] {
	const requests: string[] = []
	page.on('request', (request) => {
		requests.push(`${request.method()} ${request.url()}`)
	})
	return () => requests
}

// Ways a user submits the filled sign-in form twice
export const DOUBLE_SUBMITS: {
	name: string
	submitTwice: (page: Page) => Promise<void>
}[] = [
	{
		name: 'Enter while the first is pending',
		submitTwice: async (page) => {
			await submitSignIn(page)
			// Enter submits a form implicitly, unless its submit button is disabled
			await page
				.getByLabel(COPY.signIn.password, {
					exact: true,
				})
				.press('Enter')
		},
	},
	{
		name: 'a double click',
		// Both clicks in one task, before React can render the pending state: `disabled` alone cannot stop the second
		submitTwice: async (page) => {
			const submits = await page.evaluate(() => {
				let count = 0
				document.querySelector('form')?.addEventListener('submit', () => {
					count += 1
				})
				const button = document.querySelector<HTMLButtonElement>('form button[type="submit"]')
				button?.click()
				button?.click()
				return count
			})
			// Proves the second submit happened, so one sign-in afterwards means the app stopped it
			if (submits !== 2) {
				throw new Error(`Expected the double click to submit the form twice, got ${submits}`)
			}
		},
	},
]

// The cookies this app's session is made of (not the timezone or remembered-email cookies)
export async function sessionCookies(context: BrowserContext): ReturnType<BrowserContext['cookies']> {
	return (await context.cookies()).filter((cookie) => cookie.name.startsWith('session_'))
}

export async function checkRemember(page: Page): Promise<void> {
	await page
		.getByRole('checkbox', {
			name: COPY.signIn.remember,
		})
		.check()
}

// Signs in through the form and waits for the dashboard
export async function signInWith(page: Page, email: string, password: string): Promise<void> {
	await gotoSignIn(page)
	await fillSignIn(page, email, password)
	await submitSignIn(page)
	await page.waitForURL('**/dashboard')
}

export async function signOut(page: Page): Promise<void> {
	await page
		.getByRole('button', {
			name: COPY.signOut,
		})
		.click()
	await page.waitForURL('**/sign-in')
}

export function dashboardHeading(page: Page): Locator {
	return page.getByRole('heading', {
		level: 1,
		name: COPY.dashboard.title,
	})
}

// Fills the change-password form with a matching confirmation and submits it
export async function fillChangePassword(page: Page, current: string, next: string): Promise<void> {
	await page
		.getByLabel(COPY.changePassword.current, {
			exact: true,
		})
		.fill(current)
	await page
		.getByLabel(COPY.changePassword.new, {
			exact: true,
		})
		.fill(next)
	await page
		.getByLabel(COPY.changePassword.confirm, {
			exact: true,
		})
		.fill(next)
	await page
		.getByRole('button', {
			name: COPY.changePassword.submit,
		})
		.click()
}
