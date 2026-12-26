<script setup lang="ts">
/**
 * An own tuning, string by string: a semitone at a time, or a cent at a time, with a way to hear
 * each. Nothing is lost by closing it: with changes it asks first.
 */
import { computed, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfig } from '../composables/useConfig'
import { useReferenceTone } from '../composables/useReferenceTone'
import { useSettings } from '../composables/useSettings'
import {
	addString,
	cleanName,
	encodeTuning,
	fine,
	HIGHEST_NOTE,
	LOWEST_NOTE,
	MAX_CENTS,
	MAX_NAME,
	MAX_STRINGS,
	midiOf,
	move,
	removeString,
	type OwnTuning,
} from '../data/ownTuning'
import { CONCERT_PITCH, noteName, type TuningString } from '../data/tunings'
import { shareTuning } from '../services/share'
import {
	UiButton,
	UiDialog,
	UiLampKey,
	UiSegmentedControl,
	UiSheet,
	UiStepper,
	UiTextField,
	type SegmentOption,
} from '../ui'
import { hertz } from './reading'

const props = defineProps<{
	/** Where to start from */
	draft: OwnTuning
	/** The tuning to change; without it, a new one */
	id?: string
}>()
const emit = defineEmits<{ saved: [id: string]; deleted: []; close: [] }>()

const { t, locale } = useI18n()
const { saveTuning, deleteCustomTuning } = useConfig()
const { settings } = useSettings()

const name = ref(props.draft.name)
const strings = ref<TuningString[]>([...props.draft.tuning])
const edited = computed<OwnTuning>(() => ({
	...props.draft,
	name: cleanName(name.value),
	tuning: strings.value,
}))
const shownName = computed(() => edited.value.name || t('tuning.mine'))
const isChanged = computed(() => encodeTuning(edited.value) !== encodeTuning(props.draft))

// ── The strings, from the thickest ──────────────────────────────────────────
type Way = 'notes' | 'fine'
const way = ref<Way>('notes')
const ways = computed<SegmentOption<Way>[]>(() => [
	{ value: 'notes', label: t('editor.notes') },
	{ value: 'fine', label: t('editor.fine') },
])

const hertzOf = ({ frequency }: TuningString) =>
	(frequency * settings.value.referencePitch) / CONCERT_PITCH
function noteOf({ note, octave }: TuningString): string {
	const { noteNames: names } = settings.value
	const { name, sign } = noteName(note, { flats: props.draft.preferFlats, names })
	return `${name}${sign ?? ''}${octave}`
}
const signed = (cents: number) => (cents > 0 ? `+${cents}` : `${cents}`.replace('-', '−'))

const rows = computed(() =>
	strings.value.map((string, index) => {
		const cents = string.cents ?? 0
		return {
			index,
			/** Strings are counted from the thinnest */
			number: strings.value.length - index,
			hertz: hertz(hertzOf(string), t, locale.value),
			...(way.value === 'notes'
				? { value: midiOf(string), min: LOWEST_NOTE, max: HIGHEST_NOTE, text: noteOf(string) }
				: { value: cents, min: -MAX_CENTS, max: MAX_CENTS, text: signed(cents) }),
		}
	}),
)
function set(index: number, value: number) {
	const change = value - rows.value[index].value
	strings.value = strings.value.map((string, i) => {
		if (i !== index) return string
		return way.value === 'notes' ? move(string, change) : fine(string, change)
	})
}
const count = computed({
	get: () => strings.value.length,
	set(wanted) {
		// The strings have other numbers now
		void tone.stop()
		while (strings.value.length < wanted) strings.value = addString(strings.value)
		while (strings.value.length > wanted) strings.value = removeString(strings.value)
	},
})

// ── Hearing them ────────────────────────────────────────────────────────────
const tone = useReferenceTone()
function hear(index: number) {
	if (tone.playing.value === index) void tone.stop()
	else tone.play(index, hertzOf(strings.value[index]))
}
// The string that plays follows its change
watch(strings, () => {
	const { value: index } = tone.playing
	if (index !== null) tone.play(index, hertzOf(strings.value[index]))
})

// ── Saving, sharing, leaving ────────────────────────────────────────────────
const asking = ref<'save' | 'delete' | null>(null)

function save() {
	emit('saved', saveTuning(edited.value, props.id))
}
function close() {
	if (isChanged.value) asking.value = 'save'
	else emit('close')
}
// The page itself is left: only the browser can ask
const askTheBrowser = (event: BeforeUnloadEvent) => event.preventDefault()
watchEffect((onCleanup) => {
	if (!isChanged.value) return
	window.addEventListener('beforeunload', askTheBrowser)
	onCleanup(() => window.removeEventListener('beforeunload', askTheBrowser))
})
function remove() {
	if (props.id) deleteCustomTuning(props.id)
	emit('deleted')
}

const NOTICE_MS = 2000
const notice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | undefined
async function share() {
	const result = await shareTuning({ ...edited.value, name: shownName.value })
	if (result !== 'copied' && result !== 'failed') return
	notice.value = t(result === 'copied' ? 'editor.copied' : 'editor.notShared')
	clearTimeout(noticeTimer)
	noticeTimer = setTimeout(() => (notice.value = ''), NOTICE_MS)
}
onBeforeUnmount(() => clearTimeout(noticeTimer))

defineExpose({ close })
</script>

<template>
	<UiSheet
		class="tuning-editor"
		:title="t(id ? 'editor.edit' : 'editor.new')"
		:close-label="t('common.close')"
		size="lg"
		@close="close"
	>
		<template #toolbar>
			<UiTextField
				v-model="name"
				:label="t('editor.name')"
				:placeholder="t('tuning.mine')"
				:maxlength="MAX_NAME"
			/>
			<UiSegmentedControl v-model="way" :options="ways" :label="t('editor.show')" />
		</template>

		<div class="editor-strings" :style="{ '--rows': Math.ceil(rows.length / 2) }">
			<div v-for="row in rows" :key="row.number" class="editor-string">
				<span class="editor-string__number" aria-hidden="true">{{ row.number }}</span>
				<UiLampKey
					icon="speaker"
					invert
					:label="t('editor.hear', { n: row.number })"
					:active="tone.playing.value === row.index"
					@click="hear(row.index)"
				/>
				<span class="editor-string__hertz">{{ row.hertz }}</span>
				<UiStepper
					:key="way"
					:model-value="row.value"
					:min="row.min"
					:max="row.max"
					:value-text="row.text"
					:label="t('tuner.string', { n: row.number })"
					:decrement-label="t('editor.lower', { n: row.number })"
					:increment-label="t('editor.raise', { n: row.number })"
					@update:model-value="set(row.index, $event)"
				/>
			</div>
		</div>

		<template #footer>
			<div class="editor-foot">
				<UiStepper
					v-model="count"
					class="editor-count"
					:min="1"
					:max="MAX_STRINGS"
					:value-text="t('tuning.strings', count)"
					:label="t('editor.count')"
					:decrement-label="t('editor.fewer')"
					:increment-label="t('editor.more')"
				/>
				<div class="editor-keys">
					<UiLampKey
						v-if="id"
						icon="delete"
						:size="56"
						:label="t('editor.delete')"
						@click="asking = 'delete'"
					/>
					<UiButton variant="main" block @click="save">{{ t('editor.save') }}</UiButton>
					<UiLampKey v-if="id" icon="share" :size="56" :label="t('editor.share')" @click="share" />
					<p class="editor-notice" :class="{ 'is-shown': notice }" role="status">{{ notice }}</p>
				</div>
			</div>

			<Transition name="ui-sheet">
				<UiDialog
					v-if="asking === 'save'"
					:title="t('editor.saveTitle')"
					:body="t('editor.saveBody', { name: shownName })"
					:main="{ label: t('editor.save') }"
					:quiet="{ label: t('editor.discard') }"
					@main="save"
					@quiet="emit('close')"
					@cancel="asking = null"
				/>
				<UiDialog
					v-else-if="asking === 'delete'"
					:title="t('editor.deleteTitle')"
					:body="t('editor.deleteBody', { name: shownName })"
					:main="{ label: t('editor.delete'), danger: true }"
					:quiet="{ label: t('editor.keep') }"
					@main="remove"
					@quiet="asking = null"
					@cancel="asking = null"
				/>
			</Transition>
		</template>
	</UiSheet>
</template>

<style scoped>
.editor-strings {
	display: grid;
	gap: 4px var(--space-8);
}
.editor-string {
	display: grid;
	grid-template-columns: 14px 48px minmax(79px, 1fr) minmax(140px, 184px);
	align-items: center;
	gap: var(--space-2);
	animation: string-in 200ms var(--ease-out);
}
@keyframes string-in {
	from {
		opacity: 0;
	}
}
.editor-string__number {
	color: var(--text-secondary);
	font: var(--type-label);
}
/* Whole or not at all: without room it falls to a second line, which is hidden */
.editor-string__hertz {
	display: flex;
	flex-wrap: wrap;
	height: 1lh;
	overflow: hidden;
	color: var(--text-secondary);
	font: var(--type-small);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
.editor-string__hertz::before {
	content: '';
	width: 1px;
	height: 1lh;
}

.editor-foot {
	display: grid;
	gap: var(--space-3) var(--space-8);
}
.editor-keys {
	position: relative;
	display: flex;
	gap: var(--space-3);
}
.editor-notice {
	position: absolute;
	right: 0;
	bottom: calc(100% + 8px);
	padding: 10px 16px;
	border-radius: var(--radius-full);
	background: var(--text-primary);
	color: var(--text-inverse);
	font: var(--type-small);
	opacity: 0;
	transform: translateY(6px);
	pointer-events: none;
	transition:
		opacity var(--duration-quick),
		transform var(--duration-quick) var(--ease-out);
}
.editor-notice:empty {
	visibility: hidden;
}
.editor-notice.is-shown {
	opacity: 1;
	transform: none;
}

/* The narrowest columns: the notes need the room of the frequencies */
@media (max-width: 359px), (min-width: 640px) and (max-width: 779px) {
	.editor-string {
		grid-template-columns: 14px 48px minmax(140px, 184px);
		justify-content: space-between;
	}
	.editor-string__hertz {
		display: none;
	}
}

/* Wide: the strings in two columns, thickest first down the left one */
@media (min-width: 640px) {
	.editor-strings {
		grid-template-rows: repeat(var(--rows), auto);
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
	}
	.editor-foot {
		grid-template-columns: 1fr 1fr;
	}
}
</style>
