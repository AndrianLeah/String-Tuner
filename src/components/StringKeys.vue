<script setup lang="ts">
/**
 * The strings under the panel, the thickest on the left as in the tuning's name. While listening a
 * press locks a string; before Start it plays it. The chromatic tuning shows the nearest note with
 * its neighbours, and nothing to press while listening.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TunerHint } from '../composables/useTuner'
import { noteName, type NoteNames, type TuningPreset } from '../data/tunings'
import { LampFace, UiMark } from '../ui'

const props = defineProps<{
	tuning: TuningPreset
	names: NoteNames
	/** The string that sounds */
	current: number | null
	locked: number | null
	/** The string the app plays */
	playing: number | null
	tuned: ReadonlySet<number>
	hint: TunerHint
	listening: boolean
	/** Every string is in tune: the lamps answer one by one */
	complete?: boolean
}>()
const emit = defineEmits<{ press: [index: number] }>()

const { t } = useI18n()

const NEIGHBOURS = 2

/** The note in the middle of the chromatic keys: A4 before any note */
const middle = computed(() => {
	const strings = props.tuning.tuning
	const a4 = strings.findIndex(({ note, octave }) => note === 'A' && octave === 4)
	const last = strings.length - 1 - NEIGHBOURS
	return Math.min(last, Math.max(NEIGHBOURS, props.current ?? a4))
})

const keys = computed(() => {
	const { tuning, chromatic, preferFlats } = props.tuning
	const first = chromatic ? middle.value - NEIGHBOURS : 0
	const shown = chromatic ? tuning.slice(first, first + 2 * NEIGHBOURS + 1) : tuning
	return shown.map(({ note, octave }, place) => {
		const index = first + place
		const { name, sign } = noteName(note, { flats: preferFlats, names: props.names })
		const isCurrent = props.current === index && !props.complete
		const isOff = isCurrent && (props.hint === 'too-low' || props.hint === 'too-high')
		const said = name + (sign ?? '')
		return {
			index,
			name,
			sign,
			said,
			label: chromatic
				? `${said}${octave}`
				: t('tuner.stringKey', { n: tuning.length - index, note: said }),
			picture:
				props.locked === index
					? ('lock' as const)
					: props.playing === index
						? ('speaker' as const)
						: null,
			classes: {
				'is-on': isCurrent || props.playing === index,
				'is-off': isOff,
				'is-tuned': !isOff && (props.tuned.has(index) || (isCurrent && props.hint !== null)),
			},
		}
	})
})
const pressable = computed(() => !(props.tuning.chromatic && props.listening))
</script>

<template>
	<div
		class="string-keys"
		:class="{ 'is-waiting': listening && current === null, 'is-complete': complete }"
		role="group"
		:style="{ '--count': keys.length }"
	>
		<component
			:is="pressable ? 'button' : 'span'"
			v-for="(key, place) in keys"
			:key="tuning.chromatic ? place : key.index"
			class="string-key"
			:class="key.classes"
			:type="pressable ? 'button' : undefined"
			:style="{ '--place': place }"
			:aria-label="pressable ? key.label : undefined"
			:aria-pressed="pressable ? key.picture !== null : undefined"
			@click="pressable && emit('press', key.index)"
		>
			<LampFace
				v-if="key.picture"
				:key="key.picture"
				class="string-key__picture"
				:icon="key.picture"
				:width="30"
				:height="28"
				look="bare"
				:active="key.picture === 'speaker'"
				enters
			/>
			<i v-else class="string-key__lamp" />
			<b
				:class="{
					'is-plucked': current === key.index && listening,
					'is-long': key.said.length > 3,
				}"
			>
				<span :key="key.said">
					{{ key.name }}
					<UiMark v-if="key.sign" :name="key.sign === '♯' ? 'sharp' : 'flat'" />
				</span>
			</b>
		</component>
	</div>
</template>

<style scoped>
.string-keys {
	display: grid;
	grid-template-columns: repeat(var(--count), minmax(0, 76px));
	justify-content: center;
}

.string-key {
	display: grid;
	grid-template-rows: 28px 48px;
	gap: 4px;
	justify-items: center;
	align-items: center;
	padding: 0;
	border: none;
	border-radius: var(--radius-segment);
	background: none;
	color: var(--text-secondary);
	font: var(--type-note);
	touch-action: manipulation;
	transition: color var(--duration-quick);
}
button.string-key {
	cursor: pointer;
}
.is-waiting .string-key,
.string-key.is-tuned {
	color: var(--text-primary);
}

/* ── The lamp above the note ─────────────────────────────────────────────── */
.string-key__lamp {
	width: 10px;
	height: 10px;
	border-radius: var(--radius-full);
	background: var(--surface-control);
	transition:
		background var(--duration-lamp-off),
		box-shadow var(--duration-lamp-off);
}
.is-off .string-key__lamp {
	background: var(--lamp-off);
	box-shadow: 0 0 10px var(--glow-off);
}
.is-tuned .string-key__lamp {
	background: var(--lamp-ok);
	box-shadow: 0 0 10px var(--glow-ok);
	animation: strike 260ms linear;
}
/* All in tune: they answer one after the other, from the thick string */
.is-complete .string-key__lamp {
	animation: answer 420ms var(--ease-out) calc(260ms + var(--place) * 70ms);
}
@keyframes strike {
	0% {
		opacity: 0.1;
	}
	22% {
		opacity: 1;
	}
	38% {
		opacity: 0.25;
	}
	58% {
		opacity: 1;
	}
	72% {
		opacity: 0.6;
	}
}
@keyframes answer {
	30% {
		transform: scale(1.7);
	}
}

/* ── The note ────────────────────────────────────────────────────────────── */
b {
	display: grid;
	place-items: center;
	width: min(48px, 100%);
	height: 48px;
	border-radius: 24px;
	font-weight: inherit;
	transition:
		background var(--duration-quick),
		color var(--duration-quick),
		transform var(--duration-quick) var(--ease-out);
}
b.is-long {
	font-size: 18px;
}
.is-on b {
	background: var(--text-primary);
	color: var(--text-inverse);
}
@media (hover: hover) {
	button.string-key:hover:not(.is-on) b {
		background: var(--surface-control);
	}
}
button.string-key:active b {
	transform: scale(0.92);
}
b span {
	display: flex;
	align-items: center;
	/* Another tuning: only the letters that change turn over */
	animation: turn-over 240ms var(--ease-out) calc(var(--place) * 40ms) backwards;
}
b .ui-mark {
	width: 16px;
	height: 16px;
	margin-inline: -1px -2px;
}
.is-plucked {
	animation: pluck 480ms linear;
}
@keyframes turn-over {
	from {
		opacity: 0;
		transform: translateY(-14px);
	}
}
@keyframes pluck {
	8% {
		transform: translateX(3px);
	}
	20% {
		transform: translateX(-2.6px);
	}
	34% {
		transform: translateX(2px);
	}
	48% {
		transform: translateX(-1.4px);
	}
	62% {
		transform: translateX(0.9px);
	}
	78% {
		transform: translateX(-0.5px);
	}
}
</style>
