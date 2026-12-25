import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
	base: '/String-Tuner/',
	plugins: [vue()],
	build: {
		rolldownOptions: {
			// The app, and the page that records a guitar for the accuracy tests (not linked from it)
			input: { main: 'index.html', lab: 'lab/index.html' },
		},
	},
})
