// `yarn lint` entrypoint.
// With file/dir arguments (package `lint` scripts, lint-staged) this is plain eslint.
// Without, it lints each package in its own eslint process, one after another: type-aware linting of the
// whole monorepo in a single process needs >4 GB of heap, while the largest package fits in node's default.
import { spawnSync } from 'child_process'
import fs from 'fs'
import { createRequire } from 'module'
import path from 'path'
import process from 'process'
import { parseArgs } from 'util'

const args = process.argv.slice(2)

// Run eslint through node, not a shell, so paths with spaces survive on Windows
const eslintDir = path.dirname(createRequire(import.meta.url).resolve('eslint/package.json'))
const eslintBin = path.join(eslintDir, 'bin', 'eslint.js')

function eslint(extraArgs) {
	const res = spawnSync(process.execPath, [eslintBin, ...extraArgs], { stdio: 'inherit' })
	if (res.error) console.error(res.error)
	return res.status ?? 1
}

// The eslint options that take a value (see `eslint --help`), so that value is not mistaken for a file to lint
const valueOptions = [
	...['ext', 'global', 'parser', 'parser-options', 'plugin', 'rule', 'fix-type', 'ignore-pattern'],
	...['stdin-filename', 'max-warnings', 'report-unused-disable-directives-severity'],
	...['report-unused-inline-configs', 'cache-file', 'cache-location', 'cache-strategy', 'suppress-rule'],
	...['suppressions-location', 'print-config', 'flag', 'concurrency'],
]
const { values, positionals } = parseArgs({
	args,
	strict: false,
	options: {
		...Object.fromEntries(valueOptions.map((name) => [name, { type: 'string' }])),
		config: { type: 'string', short: 'c' },
		format: { type: 'string', short: 'f' },
		'output-file': { type: 'string', short: 'o' },
		help: { type: 'boolean', short: 'h' },
		version: { type: 'boolean', short: 'v' },
	},
})

// These do something other than linting the repo, so must not be repeated with a target appended
const runOnceOptions = ['print-config', 'stdin', 'inspect-config', 'env-info', 'init', 'mcp', 'help', 'version']

if (positionals.length > 0 || runOnceOptions.some((name) => (values[name] ?? 'false') !== 'false')) {
	process.exit(eslint(args))
}

// Each process only counts its own warnings, so a shared budget would silently pass when exceeded
if (Number(values['max-warnings']) > 0) {
	console.error('--max-warnings above 0 is only supported with a path, e.g. `yarn lint --max-warnings 5 packages/webui`')
	process.exit(2)
}

const targets = [
	'eslint.config.mjs',
	...fs
		.readdirSync('packages', { withFileTypes: true })
		.filter((d) => d.isDirectory() && fs.existsSync(path.join('packages', d.name, 'package.json')))
		.map((d) => `packages/${d.name}`),
]

/** One report per target (report.json -> report.packages-webui.json), so they don't overwrite each other */
function reportArgs(target) {
	if (!values['output-file']) return []
	const { dir, name, ext } = path.parse(values['output-file'])
	return ['--output-file', path.join(dir, `${name}.${target.replaceAll('/', '-')}${ext}`)] // the last one wins
}

const failed = []
for (const target of targets) {
	console.log(`\n> eslint ${target}`)
	if (eslint([...args, ...reportArgs(target), '--no-error-on-unmatched-pattern', target]) !== 0) failed.push(target)
}

if (failed.length) {
	console.error(`\nLint failed in: ${failed.join(', ')}`)
	process.exit(1)
}
