import { expect, it } from 'vitest'
import { readColour } from './paint'

const read = (value: string) =>
	readColour({ getPropertyValue: () => ` ${value}` } as unknown as CSSStyleDeclaration, '--any')

it.each([
	['#FF6242', [255, 98, 66, 1]],
	['#ff624280', [255, 98, 66, 128 / 255]],
	// The build writes colours as short as it can: #FFFFFF00 becomes #fff0
	['#fff', [255, 255, 255, 1]],
	['#fff0', [255, 255, 255, 0]],
	['#0af8', [0, 170, 255, 136 / 255]],
])('reads the colour %s', (value, colour) => {
	expect(read(value)).toEqual(colour)
})
