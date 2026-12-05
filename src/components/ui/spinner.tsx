import { cn } from 'cn'
import { Loader2Icon } from 'lucide-react'

import type { ComponentProps } from 'react'

function Spinner({
	className,
	label,
	...props
}: ComponentProps<'svg'> & {
	label: string
}) {
	return (
		<Loader2Icon
			aria-label={label}
			className={cn('size-4 animate-spin', className)}
			data-slot="spinner"
			role="status"
			{...props}
		/>
	)
}

export { Spinner }
