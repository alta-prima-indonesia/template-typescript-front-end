import { expect, test } from '@playwright/test'

import { COPY, CURRENT_USER, USERS } from './fixtures'
import { dashboardHeading, fillChangePassword, fillSignIn, gotoSignIn, submitSignIn } from './helpers'

test.describe('a required password change', () => {
	test.beforeEach(async ({ page }) => {
		await gotoSignIn(page)
		await fillSignIn(page, USERS.mustChange.email, USERS.mustChange.password)
		await submitSignIn(page)
		await expect(page).toHaveURL('/change-password')
	})

	test('sign-in lands on change-password, and a new password opens the dashboard', async ({ page }) => {
		await fillChangePassword(page, USERS.mustChange.password, 'brand-new-password')
		await expect(page).toHaveURL('/dashboard')
		await expect(dashboardHeading(page)).toBeVisible()
		await expect(page.getByText(CURRENT_USER.name)).toBeVisible()
	})

	test('a wrong current password is shown under its field', async ({ page }) => {
		await fillChangePassword(page, 'wrong-password', 'brand-new-password')
		await expect(page.getByText(COPY.changePassword.oldPasswordIncorrect)).toBeVisible()
		await expect(page).toHaveURL('/change-password')
	})
})
