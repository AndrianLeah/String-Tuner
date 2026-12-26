<script setup lang="ts">
import { ref } from 'vue'
import UiMark from './UiMark.vue'

/** A field to search with, and a mark that clears it. */
withDefaults(
	defineProps<{
		placeholder?: string
		/** Accessible name of the field */
		label: string
		/** Accessible name of the clear button */
		clearLabel: string
	}>(),
	{ placeholder: '' },
)
const model = defineModel<string>({ default: '' })

const input = ref<HTMLInputElement | null>(null)

function clear() {
	model.value = ''
	input.value?.focus()
}
</script>

<template>
	<label class="ui-search">
		<UiMark name="search" />
		<input
			ref="input"
			v-model="model"
			type="search"
			:placeholder="placeholder"
			:aria-label="label"
			autocomplete="off"
			spellcheck="false"
			enterkeyhint="search"
		/>
		<button v-if="model" type="button" :aria-label="clearLabel" :title="clearLabel" @click="clear">
			<UiMark name="clear" />
		</button>
	</label>
</template>

<style scoped>
.ui-search {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	height: var(--size-control);
	padding-inline-start: var(--space-4);
	border-radius: var(--radius-control);
	background: var(--surface-field);
	color: var(--text-secondary);
	cursor: text;
}
.ui-search:focus-within {
	outline: 3px solid var(--state-focus);
	outline-offset: -3px;
}

input {
	flex: 1;
	min-width: 0;
	height: 100%;
	padding: 0;
	border: none;
	outline: none;
	background: none;
	color: var(--text-primary);
	font: var(--type-label);
	user-select: text;
	-webkit-user-select: text;
	appearance: none;
}
input::placeholder {
	color: var(--text-secondary);
	opacity: 1;
}
input::-webkit-search-cancel-button {
	display: none;
}

button {
	flex: none;
	display: grid;
	place-items: center;
	width: var(--size-hit);
	height: 100%;
	padding: 0;
	border: none;
	border-radius: var(--radius-control);
	background: none;
	color: inherit;
	cursor: pointer;
}
</style>
