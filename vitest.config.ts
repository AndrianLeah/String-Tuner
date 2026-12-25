import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
	viteConfig,
	// Style sheets are empty in the tests, except the one that has a test
	defineConfig({ test: { css: { include: [/\/tokens\.css/] } } }),
)
