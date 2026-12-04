import { describe, expect, test } from 'bun:test'

import { parseTimezone } from '@/lib/timezone'

describe('parseTimezone', () => {
	test('accepts IANA names', () => {
		for (const timezone of [
			'Asia/Jakarta',
			'America/Argentina/Buenos_Aires',
			'Etc/GMT+7',
			'UTC',
		]) {
			expect(parseTimezone(timezone)).toBe(timezone)
		}
	})

	test('drops a missing, oversized, or malformed value', () => {
		for (const value of [
			undefined,
			'',
			'a'.repeat(65),
			'Asia/Jakarta\n{"level":"error"}',
			'<script>',
		]) {
			expect(parseTimezone(value)).toBeUndefined()
		}
	})
})
