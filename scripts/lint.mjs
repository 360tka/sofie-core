// `yarn lint` entrypoint.
// With file/dir arguments (package `lint` scripts, lint-staged) this is plain eslint.
// Without, it lints each package in its own eslint process, one after another: type-aware linting of the
// whole monorepo in a single process needs >4 GB of heap, while the largest package fits in node's default.
import { spawnSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import process from 'process'

const args = process.argv.slice(2)

function eslint(extraArgs) {
	const res = spawnSync('yarn', ['eslint', ...extraArgs], {
		stdio: 'inherit',
		shell: process.platform === 'win32',
	})
	return res.status ?? 1
}

if (args.some((a) => !a.startsWith('-'))) {
	process.exit(eslint(args))
}

const targets = [
	'eslint.config.mjs',
	...fs
		.readdirSync('packages', { withFileTypes: true })
		.filter((d) => d.isDirectory() && fs.existsSync(path.join('packages', d.name, 'package.json')))
		.map((d) => `packages/${d.name}`),
]

const failed = []
for (const target of targets) {
	console.log(`\n> eslint ${target}`)
	if (eslint([...args, '--no-error-on-unmatched-pattern', target]) !== 0) failed.push(target)
}

if (failed.length) {
	console.error(`\nLint failed in: ${failed.join(', ')}`)
	process.exit(1)
}
