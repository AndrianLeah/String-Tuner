// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { decodeTuning, stringAt } from '../data/ownTuning'
import { shareLink, shareTuning } from './share'

const mine = { name: 'Mine', category: 'guitar' as const, tuning: [stringAt(40)] }
const device = (over: { share?: unknown; clipboard?: unknown }) =>
	vi.stubGlobal('navigator', { ...over })

afterEach(() => vi.unstubAllGlobals())

it('the link opens the site, with the tuning after #, which is never sent to it', () => {
	const link = new URL(shareLink(mine))
	expect(link.origin + link.pathname + link.search).toBe(
		'https://andrianleah.github.io/String-Tuner/',
	)
	expect(decodeTuning(link.hash.replace('#tuning=', ''))).toEqual(mine)
})

describe('sharing', () => {
	it("goes through the device's own sheet, with the name", async () => {
		const share = vi.fn().mockResolvedValue(undefined)
		device({ share })
		expect(await shareTuning(mine)).toBe('shared')
		expect(share).toHaveBeenCalledWith({ title: 'Mine', url: shareLink(mine) })
	})

	it('closing that sheet is no failure, and copies nothing', async () => {
		const writeText = vi.fn()
		device({
			share: () => Promise.reject(new DOMException('', 'AbortError')),
			clipboard: { writeText },
		})
		expect(await shareTuning(mine)).toBe('cancelled')
		expect(writeText).not.toHaveBeenCalled()
	})

	it('copies the link where there is no such sheet, or it does not open', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined)
		device({ clipboard: { writeText } })
		expect(await shareTuning(mine)).toBe('copied')
		device({
			share: () => Promise.reject(new DOMException('', 'NotAllowedError')),
			clipboard: { writeText },
		})
		expect(await shareTuning(mine)).toBe('copied')
		expect(writeText).toHaveBeenCalledWith(shareLink(mine))
	})

	it('says when neither works', async () => {
		device({})
		expect(await shareTuning(mine)).toBe('failed')
		device({ clipboard: { writeText: () => Promise.reject(new Error('no')) } })
		expect(await shareTuning(mine)).toBe('failed')
	})
})
