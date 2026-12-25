/**
 * What the first visit downloads before the app can be used, compressed as the web server does:
 * the page, its script and style, and the font for Latin letters. Over the limit it fails.
 *
 *   npm run build && npm run size
 */
import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

const LIMIT_KB = 200
const dist = path.resolve(import.meta.dirname, '../dist')

const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
const named = [...page.matchAll(/(?:src|href)="[^"]*\/(assets\/[^"]+\.(?:js|css))"/g)]
const font = fs.readdirSync(path.join(dist, 'assets')).filter((file) => file.includes('-latin-wght'))
const files = ['index.html', ...named.map(([, file]) => file), ...font.map((f) => `assets/${f}`)]
if (files.length < 4) throw new Error(`The page, a script, a style and a font: found only ${files}`)

let total = 0
for (const file of files) {
	const bytes = fs.readFileSync(path.join(dist, file))
	const size = file.endsWith('.woff2') ? bytes.length : gzipSync(bytes).length
	total += size
	console.log(`${(size / 1024).toFixed(1).padStart(7)} KB  ${file}`)
}
console.log(`${(total / 1024).toFixed(1).padStart(7)} KB  in all, of ${LIMIT_KB}`)
if (total > LIMIT_KB * 1024) process.exitCode = 1
