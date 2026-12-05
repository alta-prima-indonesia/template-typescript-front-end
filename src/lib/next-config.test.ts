import { expect, test } from 'bun:test'

import nextConfig from '../../next.config'

// `next dev` logs each Server Function call with its arguments, which would print the sign-in password
test('next dev does not log Server Function arguments', async () => {
	const config = await nextConfig
	expect(config.logging).toMatchObject({
		serverFunctions: false,
	})
})
