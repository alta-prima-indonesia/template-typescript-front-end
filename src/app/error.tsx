'use client'

import { RotateCcwIcon, TriangleAlertIcon } from 'lucide-react'
import { useEffect } from 'react'

import { Button } from '@/components/ui/button'

import type { ReactNode } from 'react'

type ErrorPageProps = {
	error: Error & {
		digest?: string
	}
	retry: () => void
}

export default function ErrorPage({ error, retry }: ErrorPageProps): ReactNode {
	useEffect(() => {
		console.error(error)
	}, [
		error,
	])

	// In production Next.js replaces server error messages with a generic one; `digest` links it to the server log
	return (
		<main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
			<TriangleAlertIcon className="text-destructive size-10" />
			<div className="flex flex-col gap-1">
				<h1 className="font-heading text-xl font-semibold">Something went wrong</h1>
				<p className="text-muted-foreground text-sm">{error.digest ? `Reference: ${error.digest}` : 'Please try again.'}</p>
			</div>
			<Button onClick={retry}>
				<RotateCcwIcon data-icon="inline-start" />
				Try again
			</Button>
		</main>
	)
}
