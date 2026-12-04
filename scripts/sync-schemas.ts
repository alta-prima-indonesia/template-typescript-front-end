// Pull the API contract (src/schemas/) from the back-end, which owns it, into src/api-schemas/.
// Follows the back-end's main branch; an optional argument (branch, tag or full commit SHA) pulls another ref:
// `bun run schemas:sync <ref>`. BACKEND_REPO_URL names the repository; BACKEND_REPO_TOKEN (optional) authenticates,
// otherwise git uses your own credentials. Both are read from .env by Bun. The target is deleted and rewritten: it holds
// only generated files, committed here so the image build needs no access to the back-end.

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'bun'

const DEFAULT_REF = 'main'
const ref = process.argv[2] ?? DEFAULT_REF

const repoUrl = process.env.BACKEND_REPO_URL
if (!repoUrl) {
	console.error('BACKEND_REPO_URL is not set: add the back-end repository URL to .env (see .env.example)')
	process.exit(1)
}

// The token travels as git config in the environment, never in the URL or argv, so it stays out of `ps`, git output,
// and the work directory's config. With a token, credential helpers and prompts are off: the token is the only way in
const token = process.env.BACKEND_REPO_TOKEN
const gitEnv = token
	? {
			...process.env,
			GIT_CONFIG_COUNT: '2',
			GIT_CONFIG_KEY_0: `http.${new URL(repoUrl).origin}/.extraHeader`,
			GIT_CONFIG_KEY_1: 'credential.helper',
			GIT_CONFIG_VALUE_0: `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`,
			GIT_CONFIG_VALUE_1: '',
			GIT_TERMINAL_PROMPT: '0',
		}
	: {
			...process.env,
			GIT_TERMINAL_PROMPT: '0',
		}

const SOURCE_DIR = 'src/schemas'
const TARGET_DIR = 'src/api-schemas'

// Contract files import each other through '@/schemas/'; here '@/*' maps to src/
const SOURCE_ALIAS = "'@/schemas/"
const TARGET_ALIAS = "'@/api-schemas/"

const git = (cwd: string, args: string[]): string => {
	const result = spawnSync(
		[
			'git',
			...args,
		],
		{
			cwd,
			env: gitEnv,
			stderr: 'inherit',
			stdout: 'pipe',
		},
	)

	// Thrown, not process.exit: the finally block below must still remove the work directory
	if (!result.success) {
		throw new Error(`git ${args[0]} failed with exit code ${result.exitCode}`)
	}

	return result.stdout.toString().trim()
}

const workDir = mkdtempSync(join(tmpdir(), 'schemas-sync-'))

try {
	git(workDir, [
		'init',
		'--quiet',
	])
	git(workDir, [
		'fetch',
		'--quiet',
		'--depth=1',
		repoUrl,
		ref,
	])
	git(workDir, [
		'checkout',
		'--quiet',
		'FETCH_HEAD',
		'--',
		SOURCE_DIR,
	])

	// A branch moves: name the commit actually fetched
	const commit = git(workDir, [
		'rev-parse',
		'--short',
		'FETCH_HEAD',
	])

	// Tests stay with the back-end; only contract sources travel
	const sourceDir = join(workDir, SOURCE_DIR)
	const files = readdirSync(sourceDir, {
		encoding: 'utf8',
		recursive: true,
	}).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))

	// Replaced only after a successful fetch: a failed sync keeps the current copy
	rmSync(TARGET_DIR, {
		force: true,
		recursive: true,
	})

	for (const file of files) {
		const out = join(TARGET_DIR, file)
		mkdirSync(dirname(out), {
			recursive: true,
		})
		writeFileSync(out, readFileSync(join(sourceDir, file), 'utf8').replaceAll(SOURCE_ALIAS, TARGET_ALIAS))
	}

	writeFileSync(
		join(TARGET_DIR, 'README.md'),
		`# API Schemas (generated)

Pulled from \`${repoUrl}\` (\`${SOURCE_DIR}/\`) at commit \`${commit}\` (\`${ref}\`) by \`bun run schemas:sync\`.

Do not edit these files. Change the contract in the back-end, then run the sync here and commit the result.
`,
	)

	console.info(`${TARGET_DIR}/ synced from ${repoUrl}@${commit} (${ref}): ${files.length} files`)
} finally {
	rmSync(workDir, {
		force: true,
		recursive: true,
	})
}
