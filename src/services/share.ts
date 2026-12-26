import { encodeTuning, type OwnTuning } from '../data/ownTuning'

/** Always the public site: a link made in the Android app or on a computer opens anywhere */
const SITE = 'https://andrianleah.github.io/String-Tuner/'
/** What comes before the tuning in the address, after # */
export const TUNING_HASH = '#tuning='

/** A link that holds the tuning itself. What follows # stays in the browser */
export function shareLink(tuning: OwnTuning): string {
	return SITE + TUNING_HASH + encodeTuning(tuning)
}

/** Send the link the way the device does, or put it in the clipboard */
export async function shareTuning(
	tuning: OwnTuning,
): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
	const url = shareLink(tuning)
	if (navigator.share) {
		try {
			await navigator.share({ title: tuning.name, url })
			return 'shared'
		} catch (error) {
			// The player closed it; anything else, and there is still the clipboard
			if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
		}
	}
	try {
		await navigator.clipboard.writeText(url)
		return 'copied'
	} catch {
		return 'failed'
	}
}
