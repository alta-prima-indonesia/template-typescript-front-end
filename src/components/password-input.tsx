'use client'

import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useState } from 'react'

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'

import type { ComponentProps, ReactNode } from 'react'

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type'>

// Password field with a show/hide toggle. `aria-invalid` on the input styles the whole group
export function PasswordInput(props: PasswordInputProps): ReactNode {
	const [visible, setVisible] = useState(false)

	return (
		<InputGroup>
			<InputGroupInput
				type={visible ? 'text' : 'password'}
				{...props}
			/>
			<InputGroupAddon align="inline-end">
				<InputGroupButton
					aria-label={visible ? 'Hide password' : 'Show password'}
					aria-pressed={visible}
					onClick={() => setVisible((value) => !value)}
					size="icon-xs">
					{visible ? <EyeOffIcon /> : <EyeIcon />}
				</InputGroupButton>
			</InputGroupAddon>
		</InputGroup>
	)
}
