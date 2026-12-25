/** What to record, and how a take starts by itself. No page and no microphone here. */

export const TUNINGS = [
	{ id: 'standard', semitones: 0 },
	{ id: 'capo2', semitones: 2 },
	{ id: 'half-down', semitones: -1 }, // last: the guitar is retuned only once
] as const
export const STRENGTHS = ['soft', 'normal', 'hard'] as const

export type TuningId = (typeof TUNINGS)[number]['id']
export type Strength = (typeof STRENGTHS)[number]

export interface Take {
	/** Also the name of its file */
	id: string
	tuning: TuningId
	/** 6 is the thickest */
	string: number
	strength: Strength
	/** The note it should give, as "F#2" */
	note: string
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
/** MIDI numbers of the open strings, 6 to 1 */
const OPEN_STRINGS = [40, 45, 50, 55, 59, 64]

export const TAKES: readonly Take[] = TUNINGS.flatMap((tuning) =>
	OPEN_STRINGS.flatMap((open, i) =>
		STRENGTHS.map((strength) => {
			const midi = open + tuning.semitones
			const string = 6 - i
			return {
				id: `${tuning.id}-${string}-${strength}`,
				tuning: tuning.id,
				string,
				strength,
				note: `${NOTES[midi % 12]}${Math.floor(midi / 12) - 1}`,
			}
		}),
	),
)

/** A take: this much of the room before the pluck, and this long in all (s) */
const BEFORE_S = 0.3
const TAKE_S = 4
/** The level is measured over this long (s) */
const BLOCK_S = 0.01
/** The room's own level is the median of the last blocks, this many (1 s) */
const ROOM_BLOCKS = 100
/** A pluck is this many times louder than the room, and at least this loud */
const PLUCK_RATIO = 4
const PLUCK_LEVEL = 0.0015
/** The strings are muted once a whole second stays below this… */
const MUTED_LEVEL = 0.0015
/** …or, in a noisy room, this near to the quietest it has been */
const NEAR_QUIET_RATIO = 1.6
/** The quietest is forgotten little by little (per block), in case the room has become noisier */
const FORGET = 1.0005

export type TakeState = 'mute' | 'ready' | 'recording'

export function createTakeRecorder(sampleRate: number) {
	const takeLength = TAKE_S * sampleRate
	const before = Math.round(BEFORE_S * sampleRate)
	const blockLength = Math.round(BLOCK_S * sampleRate)
	/** The last samples heard, for the moment before the pluck */
	const recent = new Float32Array(before)
	let recentAt = 0
	let take = new Float32Array(takeLength)
	let filled = 0
	let state: TakeState = 'mute'
	let blocks: number[] = []
	let energy = 0
	let counted = 0
	let level = 0
	let quietest = Infinity

	function remember(x: number) {
		recent[recentAt] = x
		recentAt = (recentAt + 1) % before
	}

	/** Has the room been as quiet as it gets for a whole second? */
	function muted(): boolean {
		if (blocks.length < ROOM_BLOCKS) return false
		quietest = Math.min(quietest * FORGET, room())
		return Math.max(...blocks) < Math.max(MUTED_LEVEL, quietest * NEAR_QUIET_RATIO)
	}

	function room(): number {
		return [...blocks].sort((a, b) => a - b)[blocks.length >> 1]
	}

	function onBlock() {
		if (state === 'ready' && level > Math.max(PLUCK_LEVEL, room() * PLUCK_RATIO)) {
			state = 'recording'
			take = new Float32Array(takeLength)
			for (let i = 0; i < before; i++) take[i] = recent[(recentAt + i) % before]
			filled = before
			return
		}
		blocks.push(level)
		if (blocks.length > ROOM_BLOCKS) blocks.shift()
		if (state === 'mute' && muted()) state = 'ready'
	}

	/** Start over: mute the strings, then wait for a pluck */
	function restart() {
		state = 'mute'
		blocks = []
	}

	return {
		restart,
		/** `take` is there once, when a take is complete */
		feed(samples: Float32Array): { state: TakeState; level: number; take: Float32Array | null } {
			let done: Float32Array | null = null
			for (const x of samples) {
				if (state === 'recording') {
					take[filled++] = x
					if (filled === takeLength) {
						done = take
						restart()
					}
				}
				remember(x)
				energy += x * x
				if (++counted < blockLength) continue
				level = Math.sqrt(energy / counted)
				energy = 0
				counted = 0
				if (state !== 'recording') onBlock()
			}
			return { state, level, take: done }
		},
	}
}
