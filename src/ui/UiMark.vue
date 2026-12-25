<script lang="ts">
/** Smooth marks in the weight of the font: they belong to the text beside them (1em wide) */
const MARKS = {
	up: [3.6, 'M12 20.5V4M5 11 12 4l7 7'],
	down: [3.6, 'M12 3.5V20M5 13l7 7 7-7'],
	check: [3, 'M4.5 12.5l5 5L19.5 7'],
	chevron: [2.6, 'M6.5 9.5 12 15l5.5-5.5'],
	search: [2.6, 'M17 11A6 6 0 1 1 5 11a6 6 0 1 1 12 0ZM15.5 15.5 20 20'],
	clear: [2.6, 'M7 7l10 10M17 7 7 17'],
	plus: [2.8, 'M5 12h14M12 5v14'],
	sharp: [2.4, 'M9 4v16M15 4v16M5 9.5h14M5 15h14'],
	flat: [2.4, 'M8 3v17M8 13c2-2.5 8-3 8 1 0 3-4 4.5-8 6'],
} as const

export type MarkName = keyof typeof MARKS
</script>

<script setup lang="ts">
defineProps<{ name: MarkName }>()
</script>

<template>
	<svg class="ui-mark" viewBox="0 0 24 24" aria-hidden="true">
		<path :d="MARKS[name][1]" :stroke-width="MARKS[name][0]" pathLength="1" />
	</svg>
</template>

<style scoped>
.ui-mark {
	flex: none;
	width: 24px;
	height: 24px;
	fill: none;
	stroke: currentColor;
	stroke-linecap: round;
	stroke-linejoin: round;
}
</style>
