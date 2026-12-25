<script setup lang="ts">
/** A labelled group inside a sheet. */
defineProps<{ label: string }>()
</script>

<template>
	<section class="ui-section">
		<h3>{{ label }}</h3>
		<slot />
	</section>
</template>

<style scoped>
.ui-section {
	display: flex;
	flex-direction: column;
	gap: var(--space-2);
}
h3 {
	color: var(--text-secondary);
	font: var(--type-small);
}
</style>
