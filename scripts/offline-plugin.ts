import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { workerSource } from './offline-worker.ts'

/** Not needed to open and use the app: the recording page, and pictures for shops and links */
const LEFT_OUT = [/^lab\//, /^assets\/lab-/, /^screenshots\//, /^og-image\./, /^sw\.js$/]

/** Writes sw.js once everything else is in the output folder, with the list of what it keeps */
export function offline(): Plugin {
	let folder = ''
	return {
		name: 'string-tuner:offline',
		apply: 'build',
		configResolved(config) {
			folder = path.resolve(config.root, config.build.outDir)
		},
		closeBundle() {
			const files = readdirSync(folder, { recursive: true, withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
				.map((file) => file.replaceAll(path.sep, '/'))
				.filter((file) => !LEFT_OUT.some((pattern) => pattern.test(file)))
				.sort()
			const listed = files.map((file) => {
				const sum = createHash('sha256').update(readFileSync(path.join(folder, file)))
				// The page is kept under the address people open
				return [file === 'index.html' ? '' : file, `sha256-${sum.digest('base64')}`] as const
			})
			const version = createHash('sha256').update(JSON.stringify(listed)).digest('hex').slice(0, 12)
			writeFileSync(path.join(folder, 'sw.js'), workerSource(listed, version))
		},
	}
}
