/**
 * How the microphone is opened: with the browser's voice processing (echo cancellation, noise
 * suppression, automatic gain) turned off. Tuned for speech, it fades out a sustained note as if
 * it were noise and keeps changing the level. The recording page (lab/) uses the same, so that
 * it records what the app hears.
 */
export const MIC_CONSTRAINTS: MediaStreamConstraints = {
	audio: {
		echoCancellation: false,
		noiseSuppression: false,
		autoGainControl: false,
		channelCount: 1,
	},
	video: false,
}
