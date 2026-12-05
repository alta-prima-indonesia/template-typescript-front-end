// Upgrade direct dependencies to their latest release, except HOLD packages, which only move within their major.
// Why: `bun update --latest` has no ignore option and follows the `latest` dist-tag, which can jump a major that the
// code is not ready for.

import { file, spawnSync } from 'bun'

import pkg from '../package.json'

// Package -> allowed major; bump the major here deliberately. Empty: every dependency follows `latest`
const HOLD: Record<string, number> = {}

const bun = (args: string[]): void => {
	console.info(`$ bun ${args.join(' ')}`)

	const result = spawnSync(
		[
			'bun',
			...args,
		],
		{
			stderr: 'inherit',
			stdout: 'inherit',
		},
	)

	if (!result.success) {
		process.exit(result.exitCode ?? 1)
	}
}

const devNames = new Set(Object.keys(pkg.devDependencies))
const allNames = [
	...Object.keys(pkg.dependencies),
	...devNames,
]

const free = allNames.filter((name) => !(name in HOLD))
const held = Object.entries(HOLD).map(([name, major]) => ({
	flags: devNames.has(name)
		? [
				'--dev',
			]
		: [],
	major,
	name,
}))

bun([
	'update',
	'--latest',
	...free,
])

for (const item of held) {
	// `^major` lets Bun resolve the newest stable release of that major (minimumReleaseAge applies, prereleases excluded)
	bun([
		'add',
		...item.flags,
		`${item.name}@^${item.major}`,
	])

	// ...then pin it, so a held package never drifts: `bun add x@^7` would keep "^7"
	const { version } = (await file(`node_modules/${item.name}/package.json`).json()) as {
		version: string
	}

	bun([
		'add',
		...item.flags,
		`${item.name}@${version}`,
	])
}
