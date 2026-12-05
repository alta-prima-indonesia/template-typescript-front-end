'use client'

import { LogOutIcon } from 'lucide-react'
import { useTransition } from 'react'

import { Button } from '@/components/ui/button'
import { signOut } from '@/lib/auth/actions'

import type { ReactNode } from 'react'

export function SignOutButton(): ReactNode {
	const [pending, startTransition] = useTransition()

	return (
		<Button
			aria-busy={pending}
			disabled={pending}
			onClick={() => {
				startTransition(async () => {
					await signOut()
				})
			}}
			variant="outline">
			<LogOutIcon data-icon="inline-start" />
			Sign out
		</Button>
	)
}
