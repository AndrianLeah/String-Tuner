/**
 * The page that records a guitar for the accuracy tests: 54 takes, one at a time, with the
 * app's own microphone settings. Not linked from the app. Nothing leaves the phone until the
 * player saves the file.
 */
import { MIC_CONSTRAINTS } from '../src/tuner/micConstraints'
import { allTakes, forgetAll, forgetTake, savedIds, saveTake } from './store'
import { createTakeRecorder, TAKES, type Take, type TakeState } from './takes'
import { language, texts } from './texts'
import { encodeWav } from './wav'
import { zip } from './zip'

/** Passes every sample on, 128 at a time, from the sound thread to the page */
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
	process([input]) {
		if (input[0]) this.port.postMessage(input[0].slice())
		return true
	}
})`

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const buttons = {
	start: $<HTMLButtonElement>('start'),
	again: $<HTMLButtonElement>('again'),
	skip: $<HTMLButtonElement>('skip'),
	save: $<HTMLButtonElement>('save'),
	clear: $<HTMLButtonElement>('clear'),
}

let done = new Set<string>()
const skipped = new Set<string>()
let lastId: string | null = null
let session: { stop(): void; restart(): void } | null = null
/** From the tap on Start until the microphone is open, or refused */
let starting = false
let state: TakeState = 'mute'
/** The take being written, if any */
let saving = Promise.resolve()

const next = (): Take | undefined => TAKES.find((t) => !done.has(t.id) && !skipped.has(t.tuning))

function show() {
	const take = next()
	const running = session !== null
	$('take').hidden = !running || !take
	$('intro').hidden = running
	$('count').textContent = texts.count(done.size, TAKES.length)
	if (take) {
		const edge = take.string === 6 ? texts.thickest : take.string === 1 ? texts.thinnest : ''
		$('tuning').textContent = texts.tuning[take.tuning]
		$('string').textContent = texts.string(take.string) + (edge && `, ${edge}`)
		$('strength').textContent = texts.strength[take.strength]
		$('state').textContent = texts[state]
		$('take').dataset.state = state
	}
	buttons.start.hidden = !take
	buttons.start.disabled = starting
	buttons.start.textContent = running ? texts.pause : done.size > 0 ? texts.resume : texts.start
	buttons.start.classList.toggle('main', !running)
	buttons.again.hidden = lastId === null
	buttons.skip.hidden = !running || !take
	buttons.save.hidden = running || done.size === 0
	buttons.save.classList.toggle('main', !take)
	buttons.clear.hidden = running || done.size === 0
	buttons.clear.textContent = texts.clear
}

const say = (message = '') => ($('message').textContent = message)

async function keep(take: Take, samples: Float32Array, sampleRate: number) {
	// Counted at once, so that a tap on "again" means this take and not the one before
	done.add(take.id)
	lastId = take.id
	show()
	try {
		await saveTake({
			id: take.id,
			wav: await encodeWav(samples, sampleRate).arrayBuffer(),
			sampleRate,
			peak: samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0),
			recordedAt: new Date().toISOString(),
		})
	} catch {
		done.delete(take.id)
		lastId = null
		stop()
		say(texts.noStore)
		return
	}
	if (!next()) {
		stop()
		say(texts.done)
	}
}

async function start() {
	if (starting) return
	starting = true
	say()
	show()
	try {
		await openSession()
	} finally {
		starting = false
		show()
	}
}

async function openSession() {
	const context = new AudioContext()
	let stream: MediaStream | null = null
	try {
		stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS)
		const module = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }))
		await context.audioWorklet.addModule(module)
		URL.revokeObjectURL(module)
		await context.resume()
	} catch {
		stream?.getTracks().forEach((track) => track.stop())
		void context.close()
		say(texts.noMic)
		return
	}
	const recorder = createTakeRecorder(context.sampleRate)
	const tap = new AudioWorkletNode(context, 'tap')
	tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
		const take = next()
		if (!session || !take) return
		const heard = recorder.feed(data)
		$<HTMLProgressElement>('level').value = Math.min(1, Math.sqrt(heard.level))
		if (heard.state !== state) {
			state = heard.state
			show()
		}
		if (heard.take) saving = keep(take, heard.take, context.sampleRate)
	}
	context.createMediaStreamSource(stream).connect(tap)
	const screenOn = navigator.wakeLock?.request('screen').catch(() => null)
	const tracks = stream.getTracks()
	tracks.forEach((track) => track.addEventListener('ended', stop))
	// The takes are ten minutes of someone's playing: not to be cleaned away with old pages
	void navigator.storage?.persist?.().catch(() => {})
	state = 'mute'
	session = {
		restart: recorder.restart,
		stop() {
			tracks.forEach((track) => track.stop())
			void context.close()
			void screenOn?.then((lock) => lock?.release())
		},
	}
}

function stop() {
	session?.stop()
	session = null
	show()
}

async function save() {
	const takes = await allTakes()
	const details = new Map(TAKES.map((take) => [take.id, take]))
	const list = {
		page: 1,
		device: navigator.userAgent,
		takes: takes.map(({ id, sampleRate, peak, recordedAt }) => ({
			...details.get(id),
			file: `${id}.wav`,
			sampleRate,
			peak,
			recordedAt,
		})),
	}
	const file = new File(
		[
			zip([
				{ name: 'takes.json', data: new TextEncoder().encode(JSON.stringify(list, null, '\t')) },
				...takes.map(({ id, wav }) => ({ name: `${id}.wav`, data: new Uint8Array(wav) })),
			]),
		],
		`guitar-${new Date().toISOString().slice(0, 10)}.zip`,
		{ type: 'application/zip' },
	)
	if (navigator.canShare?.({ files: [file] })) {
		try {
			await navigator.share({ files: [file] })
			return
		} catch (error) {
			// Closing the share sheet is not a failure; a refusal is, and the file is saved instead
			if (error instanceof Error && error.name === 'AbortError') return
		}
	}
	const link = document.createElement('a')
	link.href = URL.createObjectURL(file)
	link.download = file.name
	link.click()
	setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
	say(texts.saved)
}

buttons.start.addEventListener('click', () => (session ? stop() : void start()))
buttons.again.addEventListener('click', async () => {
	const id = lastId
	if (id === null) return
	lastId = null
	session?.restart()
	await saving
	await forgetTake(id)
	done.delete(id)
	show()
})
buttons.skip.addEventListener('click', () => {
	const take = next()
	if (take) skipped.add(take.tuning)
	session?.restart()
	if (!next()) stop()
	show()
})
// A phone locked, or another app on top: the sound has a hole in it, so the take starts over
document.addEventListener('visibilitychange', () => session?.restart())
buttons.save.addEventListener('click', () => void save())
buttons.clear.addEventListener('click', async () => {
	if (buttons.clear.textContent !== texts.clearSure) {
		buttons.clear.textContent = texts.clearSure
		return
	}
	await forgetAll()
	done = new Set()
	skipped.clear()
	lastId = null
	say()
	show()
})

document.documentElement.lang = language
document.title = texts.title
$('title').textContent = texts.title
$('intro').textContent = texts.intro
for (const key of ['again', 'skip', 'save'] as const) buttons[key].textContent = texts[key]
savedIds()
	.then((ids) => (done = new Set(ids.filter((id) => TAKES.some((take) => take.id === id)))))
	.catch(() => {})
	.finally(show)
