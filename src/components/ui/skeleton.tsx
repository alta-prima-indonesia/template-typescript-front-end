import { cn } from 'cn'

import type { ComponentProps } from 'react'

function Skeleton({ className, ...props }: ComponentProps<'div'>) {
	return (
		<div
			className={cn('bg-muted animate-pulse rounded-md', className)}
			data-slot="skeleton"
			{...props}
		/>
	)
}

export { Skeleton }
