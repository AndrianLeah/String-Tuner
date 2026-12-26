<script setup lang="ts">
/**
 * A key you press that has a picture: a small piece of the panel, with the picture lit on it. A
 * ring crosses its lamps from the finger, and some pictures move (lampKey.ts).
 */
import { computed, useTemplateRef } from 'vue'
import type { LampIcon } from '../panel/lampIcons'
import LampFace from './LampFace.vue'

const props = withDefaults(
	defineProps<{
		icon: LampIcon
		/** What it does, for screen readers and as a tooltip */
		label: string
		size?: 48 | 56 | 64
		/** Round, or the wider key at the end of a stepper: 56 × 48 */
		round?: boolean
		/** On or off, for a key that can be: settings open, a sound playing */
		active?: boolean
		/** Turn it to dark on light while it is on */
		invert?: boolean
	}>(),
	{ size: 48, round: true, active: undefined },
)

const [width, height] = props.round ? [props.size, props.size] : [56, 48]
const face = useTemplateRef('face')
const inverted = computed(() => props.invert && props.active)
</script>

<template>
	<button
		type="button"
		class="ui-lamp-key"
		:class="{ 'is-round': round, 'is-inverted': inverted }"
		:style="{ width: `${width}px`, height: `${height}px` }"
		:aria-label="label"
		:title="label"
		:aria-pressed="active"
		@pointerdown="face?.press($event)"
	>
		<LampFace
			ref="face"
			:icon="icon"
			:width="width"
			:height="height"
			:round="round"
			:active="active"
			:look="inverted ? 'inverse' : 'key'"
			:enters="icon === 'close'"
		/>
	</button>
</template>

<style scoped>
.ui-lamp-key {
	flex: none;
	display: block;
	padding: 0;
	overflow: hidden;
	border: none;
	border-radius: var(--radius-segment);
	background: var(--surface-control);
	cursor: pointer;
	touch-action: manipulation;
	transition:
		background var(--duration-quick),
		opacity var(--duration-quick),
		transform var(--duration-quick) var(--ease-out);
}
.is-round {
	border-radius: var(--radius-full);
}
.is-inverted {
	background: var(--text-primary);
}
@media (hover: hover) {
	.ui-lamp-key:hover:not(:disabled, .is-inverted) {
		background: var(--surface-separator);
	}
}
.ui-lamp-key:active:not(:disabled) {
	transform: scale(0.95);
}
.ui-lamp-key:disabled {
	opacity: 0.4;
	cursor: default;
}
</style>
