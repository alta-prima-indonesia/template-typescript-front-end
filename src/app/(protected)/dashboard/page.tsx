import { KeyRoundIcon } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { getCurrentUser } from '@/lib/auth/current-user'
import { CHANGE_PASSWORD_PATH } from '@/lib/auth/routes'

import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
	title: 'Dashboard',
}

// Request-time: reads the session cookie and calls the back-end, so it streams in behind Suspense
async function CurrentUserCard(): Promise<ReactNode> {
	const user = await getCurrentUser()
	if (!user) {
		// 403 while a password change is pending: the back-end answers no guarded route but change-password
		return (
			<p className="text-muted-foreground text-sm">
				Could not load your account. If you were asked to set a new password,{' '}
				<Link
					className="text-foreground underline underline-offset-4"
					href={CHANGE_PASSWORD_PATH}>
					change it first
				</Link>
				.
			</p>
		)
	}

	return (
		<Card className="max-w-md">
			<CardHeader>
				<CardTitle>{user.name}</CardTitle>
				<CardDescription>{user.email}</CardDescription>
			</CardHeader>
			<CardContent>
				<Link
					className={buttonVariants({
						variant: 'outline',
					})}
					href={CHANGE_PASSWORD_PATH}>
					<KeyRoundIcon data-icon="inline-start" />
					Change password
				</Link>
			</CardContent>
		</Card>
	)
}

function CurrentUserCardFallback(): ReactNode {
	return (
		<Card className="max-w-md">
			<CardHeader>
				<Skeleton className="h-5 w-40" />
				<Skeleton className="h-4 w-56" />
			</CardHeader>
		</Card>
	)
}

// Protected by Proxy (guests go to /sign-in)
export default function DashboardPage(): ReactNode {
	return (
		<>
			<h1 className="font-heading text-3xl font-semibold">Dashboard</h1>
			<Suspense fallback={<CurrentUserCardFallback />}>
				<CurrentUserCard />
			</Suspense>
		</>
	)
}
