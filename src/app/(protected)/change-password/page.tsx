import { ChangePasswordForm } from '@/components/change-password-form'

import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
	title: 'Change password',
}

// Sign-in lands here while the back-end requires a new password; until then every other guarded route answers 403
export default function ChangePasswordPage(): ReactNode {
	return (
		<div className="flex w-full max-w-sm flex-col gap-6">
			<div className="flex flex-col gap-1.5">
				<h1 className="font-heading text-2xl font-semibold">Change password</h1>
				<p className="text-muted-foreground text-sm">Other devices are signed out once the password changes.</p>
			</div>
			<ChangePasswordForm />
		</div>
	)
}
