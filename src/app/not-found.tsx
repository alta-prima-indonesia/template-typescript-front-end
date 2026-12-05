import { FileQuestionIcon, HouseIcon } from 'lucide-react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'

import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
	title: 'Page not found',
}

export default function NotFoundPage(): ReactNode {
	return (
		<main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
			<FileQuestionIcon className="text-muted-foreground size-10" />
			<div className="flex flex-col gap-1">
				<h1 className="font-heading text-xl font-semibold">Page not found</h1>
				<p className="text-muted-foreground text-sm">The page you are looking for does not exist or has moved.</p>
			</div>
			<Link
				className={buttonVariants({
					variant: 'outline',
				})}
				href="/">
				<HouseIcon data-icon="inline-start" />
				Back to home
			</Link>
		</main>
	)
}
