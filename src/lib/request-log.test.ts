import { describe, expect, test } from 'bun:test'

import { formatRequestLog } from '@/lib/request-log'

const TIME = new Date('2026-11-04T01:02:03.000Z')

describe('formatRequestLog', () => {
	test('writes one JSON line with the client IP and timezone', () => {
		expect(
			JSON.parse(
				formatRequestLog(
					{
						clientIp: '198.51.100.4',
						method: 'GET',
						path: '/id/sign-in',
						timezone: 'Asia/Jakarta',
					},
					TIME,
				),
			),
		).toEqual({
			clientIp: '198.51.100.4',
			level: 'info',
			method: 'GET',
			msg: 'request received',
			path: '/id/sign-in',
			time: '2026-11-04T01:02:03.000Z',
			timezone: 'Asia/Jakarta',
		})
	})

	test('keeps the keys with null when the values are unknown', () => {
		const line = JSON.parse(
			formatRequestLog(
				{
					clientIp: undefined,
					method: 'POST',
					path: '/id',
					timezone: undefined,
				},
				TIME,
			),
		)
		expect(line.clientIp).toBeNull()
		expect(line.timezone).toBeNull()
	})

	test('logs an IPv6 client IP as is', () => {
		expect(
			JSON.parse(
				formatRequestLog(
					{
						clientIp: '2001:db8::1',
						method: 'GET',
						path: '/id',
						timezone: undefined,
					},
					TIME,
				),
			).clientIp,
		).toBe('2001:db8::1')
	})

	test('logs a client IP that is not an IP as null', () => {
		for (const clientIp of [
			'1.1.1.1\n{"level":"error"}',
			'not-an-ip',
			'a'.repeat(16_000),
		]) {
			expect(
				JSON.parse(
					formatRequestLog(
						{
							clientIp,
							method: 'GET',
							path: '/id',
							timezone: undefined,
						},
						TIME,
					),
				).clientIp,
			).toBeNull()
		}
	})

	test('a forged value cannot break out of its line', () => {
		expect(
			formatRequestLog(
				{
					clientIp: undefined,
					method: 'GET',
					path: '/id\n{"level":"error"}',
					timezone: undefined,
				},
				TIME,
			),
		).not.toContain('\n')
	})
})
