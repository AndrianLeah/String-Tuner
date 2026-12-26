<script setup lang="ts">
/**
 * What to do, how far off, which string and which frequency. A screen reader hears the words when
 * they change, not the numbers, which change all the time.
 */
import { computed } from 'vue'
import { UiMark } from '../ui'
import type { Reading } from './reading'

const props = defineProps<{ reading: Reading }>()

const WIDE = /[mwMWжшщюыфмШЩЮЖФМ…]/
const NARROW = /[\s.,!:'’iljtfrıíìîії]/

/** About how wide a letter is, in the height of the letters: East Asian ones are square */
function widthOf(letter: string): number {
	if (letter > '\u2E7F') return 1
	if (WIDE.test(letter)) return 0.88
	return NARROW.test(letter) ? 0.36 : 0.6
}

/** Long words, in some languages, take smaller letters rather than a second line */
const room = computed(() => {
	const { title, arrow, cents } = props.reading
	return {
		'--title': [...title].reduce((all, letter) => all + widthOf(letter), 0),
		'--beside': (arrow ? 1.1 : 0) + (cents ? cents.length * 0.6 + 0.4 : 0),
	}
})

const said = computed(() => {
	const { title, body, detail, note } = props.reading
	const words = note ? [note, title] : [title, body ?? detail]
	return words.filter(Boolean).join('. ')
})
</script>

<template>
	<div class="readout" :class="[`is-${reading.tone}`, { 'is-message': reading.body }]">
		<p v-if="reading.body" class="readout__said" role="alert">{{ said }}</p>
		<p v-else class="readout__said" role="status">{{ said }}</p>
		<div class="readout__line readout__words" :style="room">
			<span class="readout__title" aria-hidden="true">
				<UiMark v-if="reading.arrow" :name="reading.arrow" />
				<span :key="reading.title" class="readout__swap">{{ reading.title }}</span>
			</span>
			<span class="readout__cents">{{ reading.cents }}</span>
		</div>
		<p v-if="reading.body" class="readout__body" aria-hidden="true">{{ reading.body }}</p>
		<div v-else class="readout__line readout__detail">
			<span aria-hidden="true">{{ reading.detail }}</span>
			<span>{{ reading.frequency }}</span>
		</div>
	</div>
</template>

<style scoped>
.readout {
	--largest: 32px;
	container-type: inline-size;
}
.readout__said {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}

.readout__line {
	display: flex;
	justify-content: space-between;
	gap: var(--space-3);
}
.readout__words {
	align-items: center;
	min-height: 40px;
	font: var(--type-words);
	letter-spacing: -0.4px;
	/* Large already: it stays as fitted when the phone's own text size is larger */
	text-size-adjust: none;
}
.readout__title {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	min-width: 0;
	font-size: clamp(
		17px,
		calc((100cqw - var(--beside) * var(--largest)) / var(--title)),
		var(--largest)
	);
	white-space: nowrap;
}
.readout__title .ui-mark {
	width: 28px;
	height: 28px;
	margin-inline-start: -2px;
	color: var(--state-off);
}
.readout__swap {
	animation: swap var(--duration-quick) var(--ease-out);
}
@keyframes swap {
	from {
		opacity: 0;
		transform: translateY(5px);
	}
}

.readout__cents {
	flex: none;
	color: var(--state-off);
	font-variant-numeric: tabular-nums;
}
.is-ok .readout__cents {
	color: var(--state-ok);
}

.readout__detail {
	min-height: 24px;
	margin-top: 4px;
	color: var(--text-secondary);
	font: var(--type-label);
	font-variant-numeric: tabular-nums;
}

.is-message .readout__words {
	font: var(--type-title);
	letter-spacing: -0.3px;
}
.is-message .readout__title {
	font-size: inherit;
	white-space: normal;
	text-wrap: balance;
}
.readout__body {
	margin-top: var(--space-2);
	color: var(--text-secondary);
	font: var(--type-body);
	text-wrap: pretty;
}

/* A tablet, a computer: read from further away */
@media (min-width: 640px) and (min-height: 640px) {
	.readout {
		--largest: 52px;
	}
	.readout__words {
		min-height: 64px;
		font: var(--type-words-large);
		letter-spacing: -1px;
	}
	.readout__title .ui-mark {
		width: 46px;
		height: 46px;
	}
	.readout__detail {
		font: var(--type-detail-large);
	}
}
</style>
