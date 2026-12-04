import { LoaderCircleIcon } from 'lucide-react'

import type { ReactNode } from 'react'

export default function Loading(): ReactNode {
	return (
		<div
			aria-live="polite"
			className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2"
			role="status">
			<LoaderCircleIcon className="size-6 animate-spin" />
			<span className="text-sm">Loading…</span>
		</div>
	)
}
