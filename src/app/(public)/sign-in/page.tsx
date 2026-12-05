import { cookies } from 'next/headers'
import { Suspense } from 'react'

import { SignInForm } from '@/components/sign-in-form'
import { REMEMBERED_EMAIL_COOKIE } from '@/lib/auth/session'
import { site } from '@/lib/site'

import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
	title: 'Sign in',
}

// Reads the remembered email at request time, so it streams in behind the prerendered shell
async function RememberedSignInForm(): Promise<ReactNode> {
	const email = (await cookies()).get(REMEMBERED_EMAIL_COOKIE)?.value
	return <SignInForm defaultEmail={email} />
}

// Proxy sends signed-in users to the dashboard before this renders, so the page never reads the session
export default function SignInPage(): ReactNode {
	return (
		<main className="flex flex-1 items-center justify-center p-6">
			<div className="flex w-full max-w-sm flex-col gap-6">
				<div className="flex flex-col gap-1.5">
					<h1 className="font-heading text-2xl font-semibold">Sign in</h1>
					<p className="text-muted-foreground text-sm">Sign in to {site.name} with your email and password.</p>
				</div>
				<Suspense fallback={<SignInForm />}>
					<RememberedSignInForm />
				</Suspense>
			</div>
		</main>
	)
}
