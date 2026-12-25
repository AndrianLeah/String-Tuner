<script setup lang="ts">
/** A line of text to write, such as a name. Enter puts the keyboard away. */
defineProps<{
	/** Accessible name of the field */
	label: string
	placeholder?: string
	maxlength?: number
}>()
const model = defineModel<string>({ required: true })
</script>

<template>
	<input
		v-model="model"
		class="ui-text-field"
		type="text"
		:aria-label="label"
		:placeholder="placeholder"
		:maxlength="maxlength"
		autocomplete="off"
		spellcheck="false"
		enterkeyhint="done"
		@keydown.enter="($event.target as HTMLInputElement).blur()"
	/>
</template>

<style scoped>
.ui-text-field {
	width: 100%;
	height: var(--size-control);
	padding: 0 var(--space-4);
	border: none;
	border-radius: var(--radius-control);
	background: var(--surface-field);
	color: var(--text-primary);
	font: var(--type-label);
	text-overflow: ellipsis;
	user-select: text;
	-webkit-user-select: text;
}
.ui-text-field:focus-visible {
	outline: 3px solid var(--state-focus);
	outline-offset: -3px;
}
.ui-text-field::placeholder {
	color: var(--text-secondary);
	opacity: 1;
}
</style>
