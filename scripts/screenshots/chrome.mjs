/**
 * Headless Chrome for the screenshots, driven through the Chrome DevTools Protocol with nothing
 * but Node's own WebSocket (Node 22 or later).
 *
 * Chrome is found in its usual place on Windows, macOS and Linux; CHROME_PATH points at another
 * Chrome or Chromium. Each run uses a fresh, temporary profile.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const CHROME_PATHS = {
	win32: [
		'C:/Program Files/Google/Chrome/Application/chrome.exe',
		'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
	],
	darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
	linux: [
		'/usr/bin/google-chrome',
		'/usr/bin/google-chrome-stable',
		'/usr/bin/chromium',
		'/usr/bin/chromium-browser',
	],
}

function findChrome() {
	if (process.env.CHROME_PATH) return process.env.CHROME_PATH
	const found = (CHROME_PATHS[process.platform] ?? []).find((file) => fs.existsSync(file))
	if (!found) throw new Error('Google Chrome not found: set CHROME_PATH to a Chrome or Chromium')
	return found
}

/** One WebSocket to the browser; pages talk through it as sessions */
async function connect(url) {
	const ws = new WebSocket(url)
	await new Promise((resolve, reject) => {
		ws.onopen = resolve
		ws.onerror = () => reject(new Error(`Cannot connect to ${url}`))
	})
	let nextId = 1
	const pending = new Map()
	const listeners = new Set()
	ws.onmessage = ({ data }) => {
		const message = JSON.parse(data)
		if (message.id === undefined) {
			for (const listener of listeners) listener(message)
			return
		}
		const call = pending.get(message.id)
		pending.delete(message.id)
		if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`))
		else call.resolve(message.result)
	}
	function send(method, params = {}, sessionId) {
		return new Promise((resolve, reject) => {
			const id = nextId++
			pending.set(id, { method, resolve, reject })
			ws.send(JSON.stringify({ id, method, params, sessionId }))
		})
	}
	/** The next event `method` of `sessionId` */
	function next(method, sessionId) {
		return new Promise((resolve) => {
			const listener = (message) => {
				if (message.method !== method || message.sessionId !== sessionId) return
				listeners.delete(listener)
				resolve(message.params)
			}
			listeners.add(listener)
		})
	}
	return { send, next, close: () => ws.close() }
}

/** Start Chrome; `args` are extra command-line switches */
export async function launchChrome(args = []) {
	const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'string-tuner-chrome-'))
	const chrome = spawn(
		findChrome(),
		[
			'--headless=new',
			'--remote-debugging-port=0',
			`--user-data-dir=${profile}`,
			'--no-first-run',
			'--no-default-browser-check',
			'--hide-scrollbars',
			'--force-color-profile=srgb',
			...args,
			'about:blank',
		],
		{ stdio: ['ignore', 'ignore', 'pipe'] },
	)
	const exited = new Promise((resolve) => chrome.once('exit', resolve))
	const url = await new Promise((resolve, reject) => {
		let output = ''
		chrome.stderr.on('data', (chunk) => {
			output += chunk
			const match = output.match(/DevTools listening on (ws:\/\/\S+)/)
			if (match) resolve(match[1])
		})
		exited.then((code) => reject(new Error(`Chrome exited (${code}):\n${output}`)))
	})
	const cdp = await connect(url)

	/** A new tab: navigate, evaluate, emulate a device, take screenshots */
	async function newPage() {
		const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
		const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
		const send = (method, params) => cdp.send(method, params, sessionId)
		await send('Page.enable')
		await send('Runtime.enable')

		async function goto(url) {
			const loaded = cdp.next('Page.loadEventFired', sessionId)
			await send('Page.navigate', { url })
			await loaded
		}

		async function evaluate(expression) {
			const { result, exceptionDetails } = await send('Runtime.evaluate', {
				expression,
				awaitPromise: true,
				returnByValue: true,
			})
			if (exceptionDetails) {
				throw new Error(`${expression}\n${exceptionDetails.exception?.description ?? ''}`)
			}
			return result.value
		}

		/** Click the first element matching `selector` whose text is `text` (any, without it) */
		async function click(selector, text) {
			const found = await evaluate(`(() => {
				const text = ${JSON.stringify(text ?? null)}
				const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find(
					(el) => text === null || el.textContent.trim() === text,
				)
				element?.click()
				return Boolean(element)
			})()`)
			if (!found) throw new Error(`Nothing to click: ${selector} ${text ?? ''}`)
		}

		/** The viewport as a PNG (or `format` webp / jpeg at `quality`), in a Buffer */
		async function screenshot(options = {}) {
			const { data } = await send('Page.captureScreenshot', { format: 'png', ...options })
			return Buffer.from(data, 'base64')
		}

		return { send, goto, evaluate, click, screenshot }
	}

	async function close() {
		await cdp.send('Browser.close').catch(() => {})
		cdp.close()
		await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))])
		if (chrome.exitCode === null) chrome.kill()
		fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
	}

	return { newPage, close }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
