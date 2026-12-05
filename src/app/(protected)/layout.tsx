import Link from 'next/link'

import { SignOutButton } from '@/components/sign-out-button'
import { DASHBOARD_PATH } from '@/lib/auth/routes'
import { site } from '@/lib/site'

import type { ReactNode } from 'react'

// Proxy decides access by URL; this group only shares the app shell, which reads no session and stays prerendered
export default function ProtectedLayout({ children }: LayoutProps<'/'>): ReactNode {
	return (
		<div className="flex flex-1 flex-col">
			<header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4">
				<Link
					className="font-heading font-semibold"
					href={DASHBOARD_PATH}>
					{site.name}
				</Link>
				<SignOutButton />
			</header>
			<main className="flex flex-1 flex-col gap-4 p-4">{children}</main>
		</div>
	)
}
