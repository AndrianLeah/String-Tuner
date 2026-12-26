<script setup lang="ts">
/** The main screen: the lamp panel, what to do, the strings, and the bar with the three keys. */
import { Capacitor } from '@capacitor/core'
import { computed, onScopeDispose, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfig } from '../composables/useConfig'
import { useReferenceTone } from '../composables/useReferenceTone'
import { PANEL_VIEWS, useSettings } from '../composables/useSettings'
import { useTuner } from '../composables/useTuner'
import { decodeTuning, type OwnTuning } from '../data/ownTuning'
import { noteName } from '../data/tunings'
import LampPanel from '../panel/LampPanel.vue'
import { INITIAL_STATE, TRACE_LENGTH, type PanelState } from '../panel/scenes'
import { TUNING_HASH } from '../services/share'
import { UiLampKey, UiMark } from '../ui'
import TunerReadout from './TunerReadout.vue'
import { readingOf } from './reading'
import SettingsMenu from './SettingsMenu.vue'
import StartKey from './StartKey.vue'
import StringKeys from './StringKeys.vue'
import TuningEditor from './TuningEditor.vue'
import TuningSelector from './TuningSelector.vue'

const { t, locale } = useI18n()
const { activeTuning, selectTuning } = useConfig()
const { settings, setSetting } = useSettings()
const tuner = useTuner(
	activeTuning,
	computed(() => settings.value.toleranceCents),
)
const { isListening, stringIndex, lockedIndex, needleCents, hint, tunedStrings, allTuned } = tuner
const tone = useReferenceTone()

const tuningsOpen = ref(false)
const settingsOpen = ref(false)

// ── Start and Stop ──────────────────────────────────────────────────────────
/** Once allowed, the microphone opens faster than this: a longer wait is the device asking */
const ASKING_MS = 300
const starting = ref(false)
const asking = ref(false)

async function toggle() {
	if (isListening.value) return tuner.stop()
	starting.value = true
	// The microphone must not hear the app's own sound
	await tone.stop()
	const askingTimer = setTimeout(() => (asking.value = true), ASKING_MS)
	try {
		await tuner.start()
	} finally {
		clearTimeout(askingTimer)
		starting.value = asking.value = false
	}
	// The editor was opened while the device was asking
	if (editing.value) tuner.stop()
}
const startLabel = computed(() => {
	if (starting.value) return t('tuner.starting')
	if (isListening.value) return t('tuner.stop')
	return tuner.problem.value ? t('mic.retry') : t('tuner.start')
})

// ── Strings ─────────────────────────────────────────────────────────────────
/** While listening a string locks; before, it plays, so the app never hears itself */
function onString(index: number) {
	if (isListening.value) return tuner.toggleLock(index)
	if (starting.value) return
	if (tone.playing.value === index) void tone.stop()
	else tone.play(index, activeTuning.value.tuning[index].frequency)
}
watch(activeTuning, () => void tone.stop())

// ── The editor ──────────────────────────────────────────────────────────────
/** What the editor is open on; without an id it is a new tuning */
interface Editing {
	draft: OwnTuning
	id?: string
	/** Each opening is an editor of its own */
	key: number
}
const editing = shallowRef<Editing | null>(null)
/** A tuning from a link, waiting for the open editor to close */
const waiting = shallowRef<OwnTuning | null>(null)
const editor = useTemplateRef<InstanceType<typeof TuningEditor>>('editor')
let editors = 0

/** The editor plays its strings: the microphone must not hear them, nor two sound at once */
function edit(draft: OwnTuning, id?: string) {
	if (isListening.value) tuner.stop()
	void tone.stop()
	editing.value = { draft, id, key: editors++ }
}
function onEditorClosed() {
	const draft = waiting.value
	waiting.value = null
	if (draft) edit(draft)
	else editing.value = null
}
/** A new tuning is made to be used; one changed from the list goes back to it */
function onSaved(id: string) {
	if (editing.value?.id === undefined) {
		selectTuning(id)
		tuningsOpen.value = false
	}
	onEditorClosed()
}

/**
 * A tuning someone shared, in the address: the editor opens on it, and the address is cleaned. An
 * editor already open closes first, in its own way: with changes it asks.
 */
function openShared() {
	if (!location.hash.startsWith(TUNING_HASH)) return
	const draft = decodeTuning(location.hash.slice(TUNING_HASH.length))
	history.replaceState(history.state, '', location.pathname + location.search)
	if (!draft) return
	if (editing.value) {
		waiting.value = draft
		editor.value?.close()
		return
	}
	tuningsOpen.value = settingsOpen.value = false
	edit(draft)
}
openShared()
window.addEventListener('hashchange', openShared)
onScopeDispose(() => window.removeEventListener('hashchange', openShared))

/** The string that sounds has been in tune for long enough */
const confirmed = computed(
	() => stringIndex.value !== null && tunedStrings.value.has(stringIndex.value),
)
const VIBRATE_MS = 30
watch(
	() => tunedStrings.value.size,
	(now, before) => {
		if (now > before && settings.value.vibrate) navigator.vibrate?.(VIBRATE_MS)
	},
)

// ── What is shown ───────────────────────────────────────────────────────────
const reading = computed(() =>
	readingOf(
		{
			tuning: activeTuning.value,
			names: settings.value.noteNames,
			listening: isListening.value,
			asking: asking.value,
			problem: tuner.problem.value,
			inApp: Capacitor.getPlatform() === 'android',
			playing: tone.playing.value,
			index: stringIndex.value,
			locked: lockedIndex.value,
			cents: needleCents.value,
			hint: hint.value,
			confirmed: confirmed.value,
			frequency: tuner.frequency.value,
			allTuned: allTuned.value,
			tenths: settings.value.view !== 'needle',
		},
		t,
		locale.value,
	),
)

/** The last 4 seconds of the string that sounds, for the graph */
const trace = ref<number[]>([])
const TRACE_MS = 4000 / (TRACE_LENGTH - 1)
const tracing = setInterval(() => {
	if (!isListening.value || needleCents.value === null) return
	trace.value = [...trace.value, needleCents.value].slice(-TRACE_LENGTH)
}, TRACE_MS)
onScopeDispose(() => clearInterval(tracing))
watch([stringIndex, isListening], () => (trace.value = []), { flush: 'sync' })

const scene = computed<PanelState['scene']>(() => {
	if (starting.value) return 'asking'
	if (tuner.problem.value) return 'blocked'
	if (tone.playing.value !== null) return 'tone'
	if (!isListening.value) return 'rest'
	if (allTuned.value) return 'done'
	return stringIndex.value === null ? 'level' : 'tune'
})
const panel = computed<PanelState>(() => {
	const { noteNames: names, view, toleranceCents: tolerance } = settings.value
	const { tuning, preferFlats: flats } = activeTuning.value
	const string = tuning[tone.playing.value ?? stringIndex.value ?? -1]
	const { name, sign } = string
		? noteName(string.note, { flats, names: 'letters' })
		: { name: null, sign: null }
	return {
		...INITIAL_STATE,
		scene: scene.value,
		note: name,
		sign,
		octave: string?.octave ?? null,
		names,
		view,
		tolerance,
		cents: hint.value === null ? null : needleCents.value,
		inTune: hint.value === 'in-range',
		hold: confirmed.value ? 1 : tuner.stabilityProgress.value,
		clarity: tuner.signalClarity.value,
		level: tuner.level.value,
		trace: trace.value,
	}
})

/** A tap on the panel: the next way to show the pitch */
function nextView() {
	if (!isListening.value) return
	const at = PANEL_VIEWS.indexOf(settings.value.view)
	setSetting('view', PANEL_VIEWS[(at + 1) % PANEL_VIEWS.length])
}

const tuningName = computed(() => {
	const { name, chromatic } = activeTuning.value
	if (chromatic) return t('tuning.chromatic')
	const { capo } = settings.value
	return capo === 0 ? name : t('tuner.withCapo', { name, n: capo })
})
</script>

<template>
	<main class="tuner">
		<div class="tuner__panel"><LampPanel :state="panel" @tap="nextView" /></div>

		<div class="tuner__words">
			<TunerReadout :reading="reading" />
			<StringKeys
				v-if="!reading.body"
				:tuning="activeTuning"
				:names="settings.noteNames"
				:current="stringIndex"
				:locked="lockedIndex"
				:playing="tone.playing.value"
				:tuned="tunedStrings"
				:hint="hint"
				:listening="isListening"
				:complete="allTuned"
				@press="onString"
			/>
		</div>

		<div class="tuner__bar">
			<button
				type="button"
				class="tuning-button"
				:class="{ 'is-open': tuningsOpen }"
				aria-haspopup="dialog"
				@click="tuningsOpen = true"
			>
				<span :key="tuningName" class="tuning-button__name">{{ tuningName }}</span>
				<UiMark name="chevron" />
			</button>
			<StartKey
				:label="startLabel"
				:stops="isListening"
				:waiting="starting"
				:gone="allTuned"
				@click="toggle"
			/>
			<UiLampKey
				class="tuner__settings"
				icon="settings"
				:size="56"
				:label="t('settings.title')"
				aria-haspopup="dialog"
				@click="settingsOpen = true"
			/>
		</div>
	</main>

	<Teleport to="body">
		<Transition name="ui-sheet">
			<TuningSelector v-if="tuningsOpen" @close="tuningsOpen = false" @edit="edit" />
		</Transition>
		<Transition name="ui-sheet">
			<SettingsMenu v-if="settingsOpen" @close="settingsOpen = false" />
		</Transition>
		<!-- Over the list, which is still there when it closes -->
		<Transition name="ui-sheet">
			<TuningEditor
				v-if="editing"
				:id="editing.id"
				ref="editor"
				:key="editing.key"
				:draft="editing.draft"
				@saved="onSaved"
				@deleted="onEditorClosed"
				@close="onEditorClosed"
			/>
		</Transition>
	</Teleport>
</template>

<style scoped>
.tuner {
	--side: var(--space-6);
	display: grid;
	grid-template-rows: minmax(0, 1fr) auto auto;
	height: 100dvh;
	padding: max(var(--space-3), env(safe-area-inset-top)) env(safe-area-inset-right)
		max(var(--space-5), env(safe-area-inset-bottom)) env(safe-area-inset-left);
	overflow: hidden;
}

/* As large as it can be with its own shape */
.tuner__panel {
	container-type: size;
	display: grid;
	place-items: center;
	min-height: 0;
}
.tuner__panel :deep(.lamp-panel) {
	width: min(100cqw - 16px, 100cqh * 374 / 500, 560px);
}

.tuner__words {
	min-height: 176px;
	padding: var(--space-4) var(--side) 0;
}
.tuner__words .string-keys {
	margin-top: var(--space-3);
}
/* Seven and eight strings use the margins too */
.string-keys:has(:nth-child(7)) {
	margin-inline: calc(var(--space-2) - var(--side));
}

.tuner__bar {
	display: grid;
	/* Start is in the middle, unless a word of the tuning's name needs the room */
	grid-template-columns: minmax(min-content, 1fr) auto minmax(min-content, 1fr);
	align-items: center;
	gap: var(--space-2);
	padding: var(--space-5) var(--side) 0;
	/* No room for larger words: the phone's own text size changes the rest */
	text-size-adjust: none;
}
.tuner__settings {
	justify-self: end;
}

.tuning-button {
	justify-self: start;
	display: flex;
	align-items: center;
	gap: 4px;
	max-width: 100%;
	min-height: var(--size-hit);
	padding: 0;
	border: none;
	border-radius: var(--radius-segment);
	background: none;
	color: var(--text-primary);
	font: var(--type-label);
	line-height: 20px;
	text-align: start;
	cursor: pointer;
}
.tuning-button__name {
	display: -webkit-box;
	overflow: hidden;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	max-width: max(104px, 50vw - 130px);
	overflow-wrap: break-word;
	word-break: keep-all;
	animation: name-in 160ms var(--ease-out);
}
@keyframes name-in {
	from {
		opacity: 0;
		transform: translateY(5px);
	}
}
.tuning-button .ui-mark {
	width: 22px;
	height: 22px;
	color: var(--text-secondary);
	transition: transform var(--duration-base) var(--ease-out);
}
.tuning-button.is-open .ui-mark {
	transform: rotate(180deg);
}

@media (max-width: 374px) {
	.tuner {
		--side: 18px;
	}
	.tuner__bar {
		gap: 4px;
	}
	.tuning-button {
		gap: 2px;
		font: var(--type-small);
	}
	.tuning-button__name {
		max-width: 88px;
	}
	/* Six keys as wide as a finger */
	.string-keys:not(:has(:nth-child(7))) {
		margin-inline: -4px;
	}
}

/* Not much room beside the name of the tuning, nor on a small phone on its side */
@media (max-width: 374px), (max-width: 719px) and (min-aspect-ratio: 11 / 10) {
	.tuner__bar .start-key:not(.is-stop) {
		min-width: 108px;
		padding-inline: var(--space-3);
		font-size: 16px;
	}
}

/* ── A tablet held upright: everything larger, in the middle ─────────────────────────────────── */
@media (min-width: 640px) and (min-height: 640px) {
	.tuner {
		padding-block: 56px 46px;
	}
	.tuner__words {
		width: min(100%, 568px);
		min-height: 236px;
		margin-inline: auto;
		padding-top: var(--space-8);
	}
	.tuner__words .string-keys {
		margin-top: var(--space-5);
	}
	.tuner__bar {
		width: min(100%, 568px);
		margin-inline: auto;
		padding-top: var(--space-10);
	}
}

/* ── Wider than high: the panel on the left, the rest on the right ───────────────────────────── */
@media (min-width: 560px) and (min-aspect-ratio: 11 / 10) {
	.tuner {
		grid-template: 1fr auto auto 1fr / auto minmax(0, 411px);
		justify-content: center;
		column-gap: 44px;
		padding: 10px max(var(--space-5), env(safe-area-inset-right)) 10px
			max(var(--space-5), env(safe-area-inset-left));
	}
	.tuner__panel {
		grid-area: 1 / 1 / -1 / 2;
		width: min(calc((100dvh - 20px) * 374 / 500), 46vw);
	}
	.tuner__panel :deep(.lamp-panel) {
		width: min(100cqw, 100cqh * 374 / 500);
	}
	.tuner__words {
		grid-area: 2 / 2;
		width: auto;
		padding: 0;
		margin: 0;
	}
	.tuner__bar {
		grid-area: 3 / 2;
		width: auto;
		margin: 0;
		padding: var(--space-8) 0 0;
	}
}
@media (min-width: 640px) and (min-height: 640px) and (min-aspect-ratio: 11 / 10) {
	.tuner {
		grid-template-columns: auto minmax(0, 472px);
		column-gap: 64px;
		padding-block: 50px;
	}
	.tuner__panel {
		width: min(calc((100dvh - 100px) * 374 / 500), 50vw);
	}
	.tuner__bar {
		padding-top: calc(2 * var(--space-6));
	}
}
</style>
