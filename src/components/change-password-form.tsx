'use client'

import { LoaderCircleIcon } from 'lucide-react'
import { startTransition, useActionState } from 'react'

import { PasswordInput } from '@/components/password-input'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { changePassword } from '@/lib/auth/actions'
import { getChangePasswordFieldErrors, parseChangePasswordForm } from '@/lib/schemas/change-password'

import type { FormEvent, ReactNode } from 'react'
import type { ChangePasswordErrorKey, ChangePasswordInput, ChangePasswordState } from '@/lib/schemas/change-password'

const ERRORS: Record<ChangePasswordErrorKey, string> = {
	confirmMismatch: 'The passwords do not match.',
	confirmRequired: 'Confirm the new password.',
	newPasswordRequired: 'Enter a new password.',
	newPasswordSame: 'The new password must differ from the current one.',
	newPasswordTooLong: 'Use at most 100 characters.',
	newPasswordTooShort: 'Use at least 8 characters.',
	oldPasswordIncorrect: 'The current password is incorrect.',
	oldPasswordRequired: 'Enter your current password.',
	unavailable: 'The service is unavailable. Try again later.',
}

const FIELDS: {
	autoComplete: 'current-password' | 'new-password'
	description?: string
	label: string
	name: keyof ChangePasswordInput
}[] = [
	{
		autoComplete: 'current-password',
		label: 'Current password',
		name: 'oldPassword',
	},
	{
		autoComplete: 'new-password',
		description: 'At least 8 characters.',
		label: 'New password',
		name: 'newPassword',
	},
	{
		autoComplete: 'new-password',
		label: 'Confirm new password',
		name: 'confirmNewPassword',
	},
]

const initialState: ChangePasswordState = {
	errors: {},
}

export function ChangePasswordForm(): ReactNode {
	// Validates on the client first to skip a round trip; the Server Action validates again and asks the back-end
	const submit = async (state: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> => {
		const result = parseChangePasswordForm(formData)
		if (!result.success) {
			return {
				errors: getChangePasswordFieldErrors(result.issues),
			}
		}
		return changePassword(state, formData)
	}

	const [state, formAction, pending] = useActionState(submit, initialState)
	const { errors, formError } = state

	// Submit through a transition instead of `action` so React does not reset the fields on a validation error
	const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
		event.preventDefault()
		const formData = new FormData(event.currentTarget)
		startTransition(() => {
			formAction(formData)
		})
	}

	return (
		<form
			method="post"
			noValidate
			onSubmit={handleSubmit}>
			<FieldGroup>
				{FIELDS.map((field) => {
					const error = errors[field.name]
					return (
						<Field
							data-invalid={!!error}
							key={field.name}>
							<FieldLabel htmlFor={field.name}>{field.label}</FieldLabel>
							<PasswordInput
								aria-describedby={error ? `${field.name}-error` : undefined}
								aria-invalid={!!error}
								autoComplete={field.autoComplete}
								id={field.name}
								name={field.name}
							/>
							{field.description && !error && <FieldDescription>{field.description}</FieldDescription>}
							{error && <FieldError id={`${field.name}-error`}>{ERRORS[error]}</FieldError>}
						</Field>
					)
				})}
				{formError && <FieldError>{ERRORS[formError]}</FieldError>}
				<Button
					aria-busy={pending}
					className="w-full"
					disabled={pending}
					type="submit">
					{pending && (
						<LoaderCircleIcon
							className="animate-spin"
							data-icon="inline-start"
						/>
					)}
					Change password
				</Button>
			</FieldGroup>
		</form>
	)
}
