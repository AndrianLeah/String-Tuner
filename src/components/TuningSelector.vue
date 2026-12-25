<script setup lang="ts">
/** The tunings of each instrument: the player's own first, then chromatic and the ready-made ones. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfig } from '../composables/useConfig'
import { useSettings } from '../composables/useSettings'
import type { OwnTuning } from '../data/ownTuning'
import {
	CHROMATIC,
	INSTRUMENT_CATEGORIES,
	noteName,
	PRESET_TUNINGS,
	type InstrumentCategory,
	type TuningPreset,
} from '../data/tunings'
import {
	UiButton,
	UiLampKey,
	UiListRow,
	UiMark,
	UiSearchField,
	UiSegmentedControl,
	UiSheet,
	type SegmentOption,
} from '../ui'

const emit = defineEmits<{
	close: []
	/** Open the editor on a tuning; without an id it is a new one */
	edit: [draft: OwnTuning, id?: string]
}>()
const { t } = useI18n()
const { config, ownTunings, activeTuning, selectTuning } = useConfig()
const { settings } = useSettings()

const categoryOptions = computed<SegmentOption<InstrumentCategory>[]>(() =>
	INSTRUMENT_CATEGORIES.map((value) => ({ value, label: t(`selector.${value}`) })),
)
const category = ref<InstrumentCategory>(activeTuning.value.category)
const search = ref('')
// A new instrument starts from its full list
watch(category, () => (search.value = ''))

// Typing is the point of the field with a keyboard; on a touch screen the keyboard would hide the list
const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false

// ── What is in the list ─────────────────────────────────────────────────────
const notesOf = ({ tuning, preferFlats: flats }: TuningPreset) =>
	tuning.map(({ note }) => {
		const { name, sign } = noteName(note, { flats, names: settings.value.noteNames })
		return name + (sign ?? '')
	})
const secondLine = (tuning: TuningPreset) =>
	tuning.chromatic
		? t('tuner.anyNote')
		: notesOf(tuning)
				.map((note, i) => note + tuning.tuning[i].octave)
				.join(' ')
const nameOf = (tuning: TuningPreset) => (tuning.chromatic ? t('tuning.chromatic') : tuning.name)

/** ♯ and ♭ can be typed as # and b */
const plain = (words: string) => words.toLowerCase().replaceAll('♯', '#').replaceAll('♭', 'b')
const query = computed(() => plain(search.value.trim()))
function isFound(tuning: TuningPreset): boolean {
	if (plain(nameOf(tuning)).includes(query.value)) return true
	return !tuning.chromatic && plain(notesOf(tuning).join(' ')).includes(query.value)
}

type Item =
	| { kind: 'heading'; id: string; label: string }
	| { kind: 'tuning'; id: string; tuning: TuningPreset; isOwn: boolean }

const items = computed<Item[]>(() => {
	const rows = (tunings: readonly TuningPreset[], isOwn: boolean): Item[] =>
		tunings
			.filter((tuning) => tuning.chromatic || tuning.category === category.value)
			.filter(isFound)
			.map((tuning) => ({ kind: 'tuning', id: tuning.id, tuning, isOwn }))
	const own = rows(ownTunings.value, true)
	const readyMade = rows([CHROMATIC, ...PRESET_TUNINGS], false)
	if (own.length === 0 || query.value) return [...own, ...readyMade]
	return [
		{ kind: 'heading', id: 'own', label: t('selector.own') },
		...own,
		{ kind: 'heading', id: 'all', label: t('selector.all') },
		...readyMade,
	]
})

// ── Choosing ────────────────────────────────────────────────────────────────
/** Long enough to see the check drawn */
const CHOSEN_MS = 300
let closing: ReturnType<typeof setTimeout> | undefined
function choose(id: string) {
	selectTuning(id)
	clearTimeout(closing)
	closing = setTimeout(() => emit('close'), CHOSEN_MS)
}
onBeforeUnmount(() => clearTimeout(closing))

// ── Own tunings ─────────────────────────────────────────────────────────────
const copyOf = ({ category, preferFlats, tuning }: TuningPreset, name: string): OwnTuning => ({
	name,
	category,
	preferFlats,
	tuning: tuning.map((string) => ({ ...string })),
})
/** A new tuning starts from the one in use, as it is written: without the capo, at A4 = 440 Hz */
function create() {
	const ofThisTab = [...PRESET_TUNINGS, ...ownTunings.value].filter(
		(tuning) => tuning.category === category.value,
	)
	const inUse = ofThisTab.find(({ id }) => id === config.value.selectedTuningId)
	emit('edit', copyOf(inUse ?? ofThisTab[0], ''))
}
</script>

<template>
	<UiSheet
		:title="t('selector.title')"
		:close-label="t('common.close')"
		size="lg"
		@close="emit('close')"
	>
		<template #actions>
			<UiButton class="new-tuning" :size="48" @click="create">
				<template #mark><UiMark name="plus" /></template>
				{{ t('selector.new') }}
			</UiButton>
		</template>
		<template #toolbar>
			<UiSegmentedControl
				v-model="category"
				class="ui-sheet-line"
				:options="categoryOptions"
				:label="t('selector.title')"
			/>
			<UiSearchField
				v-model="search"
				:placeholder="t('selector.searchPlaceholder')"
				:label="t('selector.searchPlaceholder')"
				:clear-label="t('common.clear')"
				:autofocus="finePointer"
			/>
		</template>

		<!-- Another instrument: its list fades in where the other one was -->
		<Transition name="other-list" mode="out-in">
			<TransitionGroup
				:key="category"
				tag="div"
				class="tuning-list"
				:name="query ? 'none' : 'tuning'"
			>
				<p v-if="items.length === 0" key="nothing" class="nothing" role="status">
					{{ t('selector.noResults') }}
				</p>
				<template v-for="item in items" :key="item.id">
					<h3 v-if="item.kind === 'heading'">{{ item.label }}</h3>
					<UiListRow
						v-else
						:title="nameOf(item.tuning)"
						:selected="activeTuning.id === item.id"
						@select="choose(item.id)"
					>
						{{ secondLine(item.tuning) }}
						<template v-if="!item.tuning.chromatic" #meta>
							{{ t('tuning.strings', item.tuning.strings) }}
						</template>
						<template v-if="item.isOwn" #action>
							<UiLampKey
								icon="edit"
								:label="t('selector.edit', { name: item.tuning.name })"
								@click="emit('edit', copyOf(item.tuning, item.tuning.name), item.id)"
							/>
						</template>
					</UiListRow>
				</template>
			</TransitionGroup>
		</Transition>
	</UiSheet>
</template>

<style scoped>
/* When a long title leaves no room for the word, the plus is enough: the word goes to a second line,
   which is out of sight */
.new-tuning {
	flex: 0 1 auto;
	flex-wrap: wrap;
	min-width: var(--size-key);
	overflow: hidden;
	line-height: var(--size-key);
	text-size-adjust: none;
}
.new-tuning :deep(.ui-mark) {
	height: var(--size-key);
}
@media (max-width: 389px) {
	.new-tuning {
		padding-inline: var(--space-3);
	}
}
@media (max-width: 374px) {
	.new-tuning {
		width: var(--size-key);
		padding: 0 var(--space-2);
	}
}

.tuning-list {
	position: relative;
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 4px var(--space-4);
}
h3 {
	grid-column: 1 / -1;
	padding: var(--space-3) var(--space-4) 0;
	color: var(--text-secondary);
	font: var(--type-small);
}
h3:first-child {
	padding-top: 0;
}
.nothing {
	grid-column: 1 / -1;
	padding: var(--space-6) 0;
	color: var(--text-secondary);
	font: var(--type-body);
	text-align: center;
}
@media (min-width: 640px) {
	.tuning-list {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

.other-list-enter-active,
.other-list-leave-active {
	transition: opacity var(--duration-quick);
}
.other-list-enter-from,
.other-list-leave-to {
	opacity: 0;
}

/* One deleted in the editor: once that is out of the way, the rows below close the gap */
.tuning-leave-active {
	position: absolute;
	visibility: hidden;
}
.tuning-move {
	transition: transform 200ms var(--ease-out) var(--duration-base);
}
</style>
