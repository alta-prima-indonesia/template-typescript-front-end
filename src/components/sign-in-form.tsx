'use client'

import { LoaderCircleIcon } from 'lucide-react'
import { startTransition, useActionState } from 'react'

import { PasswordInput } from '@/components/password-input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { signIn } from '@/lib/auth/actions'
import { getFieldErrors, parseSignInForm } from '@/lib/schemas/sign-in'

import type { FormEvent, ReactNode } from 'react'
import type { SignInErrorKey, SignInState } from '@/lib/schemas/sign-in'

const ERRORS: Record<SignInErrorKey, string> = {
	accountSuspended: 'This account is suspended.',
	emailInvalid: 'Enter a valid email address.',
	emailRequired: 'Enter your email address.',
	invalidCredentials: 'The email or password is incorrect.',
	passwordRequired: 'Enter your password.',
	tooManyAttempts: 'Too many attempts. Try again later.',
	unavailable: 'The service is unavailable. Try again later.',
}

const initialState: SignInState = {
	errors: {},
}

// Internal app on shared machines: keep browsers and password managers from saving or filling credentials.
// Chrome ignores `autocomplete="off"` on login fields, so the password uses `new-password` (no saved-login fill).
// The `data-*` flags opt out of 1Password, Bitwarden, LastPass, and Dashlane
const noPasswordManager = {
	'data-1p-ignore': true,
	'data-bwignore': true,
	'data-form-type': 'other',
	'data-lpignore': true,
} as const

export function SignInForm({ defaultEmail }: { defaultEmail?: string | undefined }): ReactNode {
	// Validates on the client first to skip a round trip; the Server Action validates again and asks the back-end
	const submit = async (state: SignInState, formData: FormData): Promise<SignInState> => {
		const result = parseSignInForm(formData)
		if (!result.success) {
			return {
				errors: getFieldErrors(result.issues),
			}
		}
		return signIn(state, formData)
	}

	const [state, formAction, pending] = useActionState(submit, initialState)
	const { errors, formError } = state

	// `method="post"` keeps a native submit before hydration (or without JS) from putting credentials in a GET query string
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
			autoComplete="off"
			method="post"
			noValidate
			onSubmit={handleSubmit}>
			<FieldGroup>
				<Field data-invalid={!!errors.email}>
					<FieldLabel htmlFor="email">Email</FieldLabel>
					<Input
						aria-describedby={errors.email ? 'email-error' : undefined}
						aria-invalid={!!errors.email}
						autoComplete="off"
						defaultValue={defaultEmail}
						id="email"
						inputMode="email"
						name="email"
						placeholder="name@example.com"
						type="email"
						{...noPasswordManager}
					/>
					{errors.email && <FieldError id="email-error">{ERRORS[errors.email]}</FieldError>}
				</Field>
				<Field data-invalid={!!errors.password}>
					<FieldLabel htmlFor="password">Password</FieldLabel>
					<PasswordInput
						aria-describedby={errors.password ? 'password-error' : undefined}
						aria-invalid={!!errors.password}
						autoComplete="new-password"
						id="password"
						name="password"
						{...noPasswordManager}
					/>
					{errors.password && <FieldError id="password-error">{ERRORS[errors.password]}</FieldError>}
				</Field>
				<Field orientation="horizontal">
					<Checkbox
						defaultChecked={!!defaultEmail}
						id="remember"
						name="remember"
					/>
					<FieldLabel
						className="font-normal"
						htmlFor="remember">
						Remember me
					</FieldLabel>
				</Field>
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
					Sign in
				</Button>
			</FieldGroup>
		</form>
	)
}
