/**
 * Makes every picture of the app: the README's, the installed app's and the link preview.
 *
 *   node scripts/screenshots/pictures.mjs [name…]     all of them, or those named
 *
 * It builds the app and opens it in headless Chrome, with plucked strings in place of the
 * microphone (strings.js). Needs Node 22 or later and Google Chrome (or CHROME_PATH). The app is
 * driven through its own markup: if that changes, so must STATES.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build, preview } from 'vite'
import { launchChrome, sleep } from './chrome.mjs'

const here = import.meta.dirname
const root = path.resolve(here, '../..')
const only = process.argv.slice(2)

const STANDARD = [82.407, 110, 146.832, 195.998, 246.942, 329.628]
/** A tuning of the person's own, so that the list shows one */
const OWN = {
	id: 'own-1',
	name: 'Drop D, my way',
	category: 'guitar',
	strings: 6,
	tuning: [
		{ note: 'D', octave: 2, frequency: 73.4162 },
		{ note: 'A', octave: 2, frequency: 110 },
		{ note: 'D', octave: 3, frequency: 146.832 },
		{ note: 'G', octave: 3, frequency: 195.998 },
		{ note: 'A', octave: 3, frequency: 220 },
		{ note: 'D', octave: 4, frequency: 293.665 },
	],
}

const cents = (hz, away) => hz * 2 ** (away / 1200)
const pluck = (page, hz) => page.evaluate(`__pluck(${hz})`)
async function start(page) {
	await page.click('.start-key')
	await sleep(600)
}
/** Each string left ringing until it is confirmed */
async function tune(page, strings) {
	for (const [index, hz] of strings.entries()) {
		await pluck(page, hz)
		const last = index === STANDARD.length - 1
		if (last) await untilItSays(page, 'All strings in tune!')
		else await untilItSays(page, 'In tune', `String ${STANDARD.length - index}`)
	}
}
/** A slow computer gets the same picture, a moment later */
async function until(page, isTrue) {
	for (let tries = 0; tries < 100; tries++) {
		if (await page.evaluate(isTrue)) return
		await sleep(50)
	}
	throw new Error(`Never true: ${isTrue}`)
}
/** `string`: which one the words are about, not the one before */
async function untilItSays(page, words, string = '') {
	const said = [words, string].map((text) => JSON.stringify(text))
	await until(
		page,
		`document.querySelector('.readout__title').textContent.trim() === ${said[0]} &&
		(document.querySelector('.readout__detail')?.textContent ?? '').includes(${said[1]})`,
	)
	await sleep(400)
}
async function openTunings(page) {
	await page.click('.tuning-button')
	await sleep(700)
}

/** What is done in the app before the picture is taken */
const STATES = {
	ready: () => sleep(900),
	low: async (page) => {
		await start(page)
		await tune(page, STANDARD.slice(0, 1))
		await pluck(page, cents(110, -28))
		await untilItSays(page, 'Tune up', 'String 5')
	},
	high: async (page) => {
		await start(page)
		await tune(page, STANDARD.slice(0, 2))
		await pluck(page, cents(146.832, 22))
		await untilItSays(page, 'Tune down', 'String 4')
	},
	inTune: async (page) => {
		await start(page)
		await tune(page, STANDARD.slice(0, 1))
		await pluck(page, cents(110, 0.6))
		await untilItSays(page, 'In tune', 'String 5')
	},
	allInTune: async (page) => {
		await start(page)
		await tune(page, STANDARD)
	},
	tunings: openTunings,
	editor: async (page) => {
		await openTunings(page)
		await page.click('.ui-list-row__action button')
		await sleep(700)
	},
	settings: async (page) => {
		await page.click('.tuner__settings')
		await sleep(700)
	},
}

const PHONE = { width: 390, height: 844, scale: 2 }
const shot = (state, theme, size = PHONE, settings = {}) => ({ state, theme, size, settings })

/** The pictures: one screen, or `phones` side by side */
const PICTURES = {
	'docs/screenshots/phones.webp': {
		phones: [shot('low', 'dark'), shot('inTune', 'dark'), shot('allInTune', 'dark')],
		width: 1500,
		height: 920,
	},
	'docs/screenshots/panels.webp': {
		phones: [
			shot('high', 'dark', PHONE, { view: 'strobe' }),
			shot('high', 'light', PHONE, { view: 'graph' }),
			shot('ready', 'light'),
		],
		width: 1500,
		height: 920,
	},
	'docs/screenshots/sheets.webp': {
		phones: [shot('tunings', 'dark'), shot('editor', 'dark'), shot('settings', 'light')],
		width: 1500,
		height: 920,
	},
	'docs/screenshots/phone-landscape-dark.webp': shot('high', 'dark', {
		width: 844,
		height: 390,
		scale: 2,
	}),
	'docs/screenshots/tablet-light.webp': shot('low', 'light', {
		width: 820,
		height: 1180,
		scale: 1,
	}),
	'docs/screenshots/desktop-light.webp': shot('low', 'light', {
		width: 1440,
		height: 900,
		scale: 1,
	}),
	'docs/screenshots/desktop-dark-tunings.webp': shot('tunings', 'dark', {
		width: 1440,
		height: 900,
		scale: 1,
	}),
	'public/screenshots/phone-dark.webp': shot('low', 'dark'),
	'public/screenshots/desktop-dark.webp': shot('inTune', 'dark', {
		width: 1440,
		height: 900,
		scale: 1,
	}),
	'public/og-image.jpg': {
		phones: [shot('low', 'dark'), shot('inTune', 'dark'), shot('allInTune', 'dark')],
		width: 1200,
		height: 630,
		screen: 540,
	},
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'string-tuner-pictures-'))
const strings = fs.readFileSync(path.join(here, 'strings.js'), 'utf8')
let server
let chrome

/** Each page has an address of its own, so its own saved settings */
let pages = 0
async function take({ state, theme, size, settings }, options) {
	const page = await chrome.newPage()
	await page.send('Emulation.setDeviceMetricsOverride', {
		width: size.width,
		height: size.height,
		deviceScaleFactor: size.scale,
		mobile: size.width < 900,
	})
	await page.send('Emulation.setFocusEmulationEnabled', { enabled: true })
	const saved = {
		'string-tuner-settings': { theme, language: 'en', ...settings },
		'string-tuner-config': { selectedTuningId: 'std6', customTunings: [OWN] },
	}
	const save = Object.entries(saved)
		.map(
			([key, value]) => `localStorage.setItem('${key}', ${JSON.stringify(JSON.stringify(value))})`,
		)
		.join('\n')
	await page.send('Page.addScriptToEvaluateOnNewDocument', {
		source: `if (location.host) {\n${save}\n${strings}\n}`,
	})
	const address = new URL(server.resolvedUrls.local[0])
	await page.goto(`http://p${pages++}.localhost:${address.port}${address.pathname}`)
	await page.evaluate('document.fonts.ready.then(() => true)')
	await sleep(300)
	await STATES[state](page)
	const picture = await page.screenshot(options)
	await page.send('Page.close').catch(() => {})
	return picture
}

async function group({ phones, width, height, screen = 760 }, options) {
	const screens = await Promise.all(phones.map((phone) => take(phone)))
	const page = await chrome.newPage()
	await page.send('Emulation.setDeviceMetricsOverride', {
		width,
		height,
		deviceScaleFactor: 1,
		mobile: false,
	})
	await page.goto(pathToFileURL(path.join(here, 'group.html')).href)
	const images = screens.map(
		(png) => `<div class="phone"><img src="data:image/png;base64,${png.toString('base64')}"></div>`,
	)
	await page.evaluate(`document.body.style.setProperty('--height', '${screen}px')`)
	await page.evaluate(`document.body.innerHTML = ${JSON.stringify(images.join(''))}`)
	await page.evaluate('Promise.all([...document.images].map((image) => image.decode()))')
	await sleep(200)
	return page.screenshot(options)
}

try {
	await build({ root, logLevel: 'warn', build: { outDir: work, emptyOutDir: true } })
	server = await preview({
		root,
		logLevel: 'warn',
		build: { outDir: work },
		preview: { host: '127.0.0.1', port: 4180, allowedHosts: true },
	})
	chrome = await launchChrome(['--autoplay-policy=no-user-gesture-required', '--mute-audio'])
	const wanted = Object.entries(PICTURES).filter(
		([file]) => !only.length || only.some((name) => file.includes(name)),
	)
	// One at a time: with more, the strings start to crackle
	for (const [file, picture] of wanted) {
		const format = file.endsWith('.jpg') ? 'jpeg' : 'webp'
		const bytes = await (picture.phones ? group : take)(picture, { format, quality: 90 })
		fs.writeFileSync(path.join(root, file), bytes)
		console.log(`${String(Math.round(bytes.length / 1024)).padStart(5)} KB  ${file}`)
	}
} finally {
	await chrome?.close()
	await server?.close()
	fs.rmSync(work, { recursive: true, force: true })
}
