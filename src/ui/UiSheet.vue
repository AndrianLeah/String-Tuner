<script setup lang="ts">
/**
 * A sheet over the page: from the bottom of the screen on a phone, in the middle of a larger one.
 * Mount it with v-if inside <Transition name="ui-sheet"> to animate it in and out.
 *
 * Slots: the default one is the body, which scrolls when it is too long; `actions` go before the
 * close key; `toolbar` stays above the body, next to the title where there is room (what has the
 * class ui-sheet-line keeps a line for itself); `footer` stays below it.
 * It closes with its key, a tap outside or Escape, and keeps keyboard focus inside while open.
 */
import { useId, useTemplateRef } from 'vue'
import { useModal } from './modal'
import UiLampKey from './UiLampKey.vue'

withDefaults(
	defineProps<{
		title: string
		/** Accessible name of the close key */
		closeLabel: string
		/** md: as high as its content · lg: a long list, or a form in two columns */
		size?: 'md' | 'lg'
	}>(),
	{ size: 'md' },
)
const emit = defineEmits<{ close: [] }>()

const titleId = useId()
const onKeydown = useModal(useTemplateRef<HTMLElement>('panel'), () => emit('close'))
</script>

<template>
	<div class="ui-scrim ui-sheet" @click.self="emit('close')" @keydown="onKeydown">
		<div
			ref="panel"
			class="ui-sheet-panel"
			:class="`ui-sheet-panel--${size}`"
			role="dialog"
			aria-modal="true"
			:aria-labelledby="titleId"
			tabindex="-1"
		>
			<header>
				<h2 :id="titleId">{{ title }}</h2>
				<div v-if="$slots.toolbar" class="ui-sheet__toolbar"><slot name="toolbar" /></div>
				<div class="ui-sheet__keys">
					<slot name="actions" />
					<UiLampKey icon="close" :label="closeLabel" @click="emit('close')" />
				</div>
			</header>
			<div class="ui-sheet__body"><slot /></div>
			<footer v-if="$slots.footer"><slot name="footer" /></footer>
		</div>
	</div>
</template>

<style scoped>
/* On a phone the page behind stays in sight, down to the top of the panel */
.ui-sheet {
	padding-top: max(64px, env(safe-area-inset-top));
}
.ui-sheet-panel {
	max-height: 100%;
}
.ui-sheet-panel--lg {
	height: 100%;
}

header {
	flex: none;
	display: grid;
	grid-template: 'title keys' auto 'toolbar toolbar' auto / 1fr auto;
	align-items: center;
	gap: var(--space-4) var(--space-3);
	padding: var(--space-5) 0 var(--space-4);
}
h2 {
	grid-area: title;
	/* Its longest word is never under the keys */
	min-width: min-content;
	font: var(--type-title);
	letter-spacing: -0.3px;
	text-size-adjust: none;
}
.ui-sheet__keys {
	grid-area: keys;
	display: flex;
	gap: var(--space-3);
}
.ui-sheet__toolbar {
	grid-area: toolbar;
	display: flex;
	flex-direction: column;
	gap: var(--space-3);
	min-width: 0;
}

/* The body scrolls; its padding keeps focus rings from being clipped at the edges */
.ui-sheet__body {
	flex: 1 1 auto;
	min-height: 0;
	margin-inline: calc(-1 * var(--space-6));
	padding: 4px var(--space-6) calc(var(--space-6) + env(safe-area-inset-bottom));
	overflow-y: auto;
	overscroll-behavior: contain;
}
footer {
	flex: none;
	padding: var(--space-3) 0 calc(var(--space-6) + env(safe-area-inset-bottom));
}
.ui-sheet__body:not(:last-child) {
	padding-bottom: var(--space-2);
}

/* ── Wide: the toolbar next to the title ─────────────────────────────────────────────────────── */
@media (min-width: 640px) {
	header {
		grid-template: 'title toolbar keys' auto / auto 1fr auto;
		gap: var(--space-3) var(--space-4);
		padding-block: var(--space-4) var(--space-3);
	}
	.ui-sheet__toolbar {
		flex-direction: row;
	}
	.ui-sheet__toolbar > :deep(*) {
		flex: 1;
		min-width: 0;
	}
	.ui-sheet__toolbar:has(> :deep(.ui-sheet-line)) {
		display: contents;
	}
	.ui-sheet__toolbar > :deep(.ui-sheet-line) {
		grid-column: 1 / -1;
		grid-row: 2;
	}
}

/* ── A phone on its side: over most of the screen ────────────────────────────────────────────── */
@media (min-width: 640px) and (max-height: 639px) {
	.ui-sheet {
		padding-top: var(--space-2);
	}
	.ui-sheet-panel {
		max-width: 756px;
	}
}

/* ── Tablets and computers: in the middle ────────────────────────────────────────────────────── */
@media (min-width: 640px) and (min-height: 640px) {
	.ui-sheet {
		padding-top: var(--space-10);
	}
	.ui-sheet-panel--lg {
		max-width: 760px;
		height: auto;
		max-height: min(720px, 100%);
	}
}
</style>
