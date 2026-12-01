/**
 * Makes docs/screenshots/sheets.webp, the README's picture of the two sheets on a phone: the list
 * of tunings in the dark theme and Settings in the light one, taken from the real app.
 *
 *   node scripts/screenshots/sheets.mjs
 *
 * It builds the app, serves the build (vite preview) and opens it in headless Chrome as a
 * 390 × 844 phone at 2x. The microphone is an oscillator: it takes the tuner through E2, A2 and
 * D3, each confirmed, to a G3 left flat, so Settings opens over a tuning in progress. The two
 * screens are set in phone frames on the dark background (sheets.html) and Chrome encodes the
 * picture as WebP.
 *
 * Needs Node 22 or later and Google Chrome (or CHROME_PATH). The app is driven through its own
 * markup (the tuning pill, the gear's label, Start, the Light segment): if those change, so must
 * the steps below.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build, preview } from 'vite'
import { launchChrome, sleep } from './chrome.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const output = path.join(root, 'docs/screenshots/sheets.webp')

/** The phone: an iPhone-sized viewport, touch only (so no search field takes the focus) */
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
/** The strings the oscillator plays, each held until the tuner confirms it, then a flat G3 */
const CONFIRMED = [82.4069, 110, 146.8324]
const FLAT_G3 = 191
/** Long enough for guitar's stableMs (1 s) and the move to the next string */
const HOLD_MS = 2200
/** Chrome's WebP quality: about 45 KB for this picture */
const WEBP_QUALITY = 90

/**
 * Runs in the page before the app: getUserMedia answers with a sawtooth (a string has harmonics)
 * whose pitch the script sets through window.__setPitch
 */
const OSCILLATOR = `(() => {
	window.__setPitch = () => {}
	navigator.mediaDevices.getUserMedia = async () => {
		const context = new AudioContext()
		const oscillator = context.createOscillator()
		oscillator.type = 'sawtooth'
		const gain = context.createGain()
		gain.gain.value = 0.25
		const destination = context.createMediaStreamDestination()
		oscillator.connect(gain).connect(destination)
		oscillator.start()
		window.__setPitch = (hz) => oscillator.frequency.setValueAtTime(hz, context.currentTime)
		return destination.stream
	}
})()`

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'string-tuner-sheets-'))
let server
let chrome

try {
	console.log('Building the app…')
	await build({ root, logLevel: 'warn' })
	server = await preview({ root, logLevel: 'warn', preview: { host: '127.0.0.1', port: 4180 } })
	const app = server.resolvedUrls.local[0]

	chrome = await launchChrome(['--autoplay-policy=no-user-gesture-required', '--mute-audio'])
	const page = await chrome.newPage()
	await page.send('Emulation.setDeviceMetricsOverride', PHONE)
	await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
	await page.send('Page.addScriptToEvaluateOnNewDocument', { source: OSCILLATOR })

	// English, dark, A4 = 440 Hz
	await page.goto(app)
	const settings = { theme: 'dark', language: 'en', referencePitch: 440 }
	await page.evaluate(
		`localStorage.setItem('string-tuner-settings', '${JSON.stringify(settings)}')`,
	)
	await page.goto(app)
	await page.evaluate('document.fonts.ready.then(() => true)')
	await sleep(1500) // the pieces rise into place

	// Left phone: the list of tunings
	await page.click('.tuning-pill')
	await sleep(1500)
	fs.writeFileSync(path.join(work, 'left.png'), await page.screenshot())
	await page.click('.ui-sheet__close')
	await sleep(1000)

	// Right phone: tuning, three strings confirmed and G3 flat; then Settings, light theme
	await page.click('button', 'Start')
	await sleep(800)
	for (const hz of CONFIRMED) {
		await page.evaluate(`window.__setPitch(${hz})`)
		await sleep(HOLD_MS)
	}
	const tuned = await page.evaluate(`document.querySelectorAll('.string-chip.tuned').length`)
	if (tuned !== CONFIRMED.length) {
		throw new Error(`${tuned} strings confirmed, not ${CONFIRMED.length}`)
	}
	await page.evaluate(`window.__setPitch(${FLAT_G3})`)
	await sleep(1500)
	await page.click('button[aria-label="Settings"]')
	await sleep(1200)
	await page.click('[role="radio"]', 'Light')
	await sleep(2000) // the theme opens as a circle from the tap
	fs.writeFileSync(path.join(work, 'right.png'), await page.screenshot())

	// The two phones on the background
	fs.copyFileSync(path.join(here, 'sheets.html'), path.join(work, 'sheets.html'))
	fs.copyFileSync(
		path.join(root, 'src/assets/background/resonance-dark.jpg'),
		path.join(work, 'background.jpg'),
	)
	const canvas = await chrome.newPage()
	await canvas.send('Emulation.setDeviceMetricsOverride', {
		width: 1100,
		height: 920,
		deviceScaleFactor: 1,
		mobile: false,
	})
	await canvas.goto(pathToFileURL(path.join(work, 'sheets.html')).href)
	await canvas.evaluate('Promise.all([...document.images].map((image) => image.decode()))')
	await sleep(300)
	fs.writeFileSync(output, await canvas.screenshot({ format: 'webp', quality: WEBP_QUALITY }))
	console.log(`${path.relative(root, output)}: ${fs.statSync(output).size} bytes`)
} finally {
	await chrome?.close()
	await server?.close()
	fs.rmSync(work, { recursive: true, force: true })
}
