// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import TunerReadout from './TunerReadout.vue'
import type { Reading } from './reading'

/** How wide words are in the font of the titles, in the height of their letters, as measured */
it.each([
	['Klaar om te stemmen', 9.7],
	['Toutes les cordes sont accordées !', 16],
	['Дёрните струну', 7.5],
	['Starten…', 4.2],
	['すべての弦が合いました！', 11.8],
	['保持…', 2.7],
	['Tizleştir', 3.6],
])('"%s" is given the room it takes, and not much more', (title, measured) => {
	const reading = { title, tone: 'plain' } as unknown as Reading
	const line = mount(TunerReadout, { props: { reading } }).get('.readout__words')
	const given = parseFloat((line.element as HTMLElement).style.getPropertyValue('--title'))
	expect(given).toBeGreaterThanOrEqual(measured - 0.05)
	expect(given).toBeLessThan(measured * 1.2)
})
