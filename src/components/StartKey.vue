<script setup lang="ts">
/** The main key: Start with its word, which shrinks into the lamp key that stops. */
import { useTemplateRef } from 'vue'
import { LampFace } from '../ui'

defineProps<{
	label: string
	/** Listening: the key stops it */
	stops: boolean
	/** Waiting for the microphone */
	waiting: boolean
	/** Everything is in tune: there is nothing left to stop */
	gone: boolean
}>()
const face = useTemplateRef('face')
</script>

<template>
	<button
		type="button"
		class="start-key"
		:class="{ 'is-stop': stops, 'is-waiting': waiting, 'is-gone': gone }"
		:aria-label="stops ? label : undefined"
		:aria-busy="waiting || undefined"
		:disabled="waiting || gone"
		@pointerdown="face?.press($event)"
	>
		<LampFace v-if="stops" ref="face" icon="stop" :width="64" :height="64" round enters />
		<span v-else>{{ label }}</span>
	</button>
</template>

<style scoped>
.start-key {
	flex: none;
	display: grid;
	place-items: center;
	min-width: 120px;
	/* As high as its words, when the phone's own text size makes them two large lines */
	min-height: var(--size-main);
	padding: 0 var(--space-5);
	overflow: hidden;
	border: none;
	border-radius: 32px;
	background: var(--text-primary);
	color: var(--text-inverse);
	font: var(--type-main);
	line-height: 22px;
	text-wrap: balance;
	cursor: pointer;
	touch-action: manipulation;
	transition:
		min-width 280ms var(--ease-spring),
		background var(--duration-base),
		color var(--duration-base),
		opacity 160ms,
		transform var(--duration-quick) var(--ease-out);
}
.start-key.is-stop {
	min-width: var(--size-main);
	height: var(--size-main);
	padding: 0;
	background: var(--surface-control);
	transition-timing-function: var(--ease-out);
}
.is-waiting {
	background: var(--surface-control);
	color: var(--text-primary);
	cursor: default;
}
.is-gone {
	opacity: 0;
	pointer-events: none;
}
.start-key:active:not(:disabled) {
	transform: scale(0.96);
}
.start-key canvas,
.start-key span {
	animation: appear 160ms 100ms backwards;
}
@keyframes appear {
	from {
		opacity: 0;
	}
}
</style>
