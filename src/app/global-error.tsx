'use client'

import { RotateCcwIcon, ServerCrashIcon } from 'lucide-react'
import { useEffect } from 'react'

import { Button } from '@/components/ui/button'
import '@/styles/global.css'

import type { ReactNode } from 'react'

type GlobalErrorPageProps = {
	error: Error & {
		digest?: string
	}
	retry: () => void
}

// Replaces the root layout when it fails, so it renders its own <html> and <body>
export default function GlobalErrorPage({ error, retry }: GlobalErrorPageProps): ReactNode {
	useEffect(() => {
		console.error(error)
	}, [
		error,
	])

	return (
		<html lang="en">
			<body className="flex min-h-dvh antialiased">
				<main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
					<ServerCrashIcon className="text-destructive size-10" />
					<div className="flex flex-col gap-1">
						<h1 className="font-heading text-xl font-semibold">The application failed to load</h1>
						<p className="text-muted-foreground text-sm">{error.digest ? `Reference: ${error.digest}` : 'Please try again.'}</p>
					</div>
					<Button onClick={retry}>
						<RotateCcwIcon data-icon="inline-start" />
						Try again
					</Button>
				</main>
			</body>
		</html>
	)
}
