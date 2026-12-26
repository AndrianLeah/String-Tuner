/**
 * Runs in the page before the app: instead of the microphone, strings that the script plucks.
 *
 *   __pluck(hz, seconds)   a string with its harmonics, loud at once and then fading
 *   __blocked = true       the microphone is refused
 */
;(() => {
	const context = new AudioContext()
	const microphone = context.createMediaStreamDestination()

	// A room is never silent
	const room = context.createBufferSource()
	room.buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
	const samples = room.buffer.getChannelData(0)
	for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() - 0.5) * 0.002
	room.loop = true
	room.connect(microphone)
	room.start()

	const harmonics = new Float32Array([0, 1, 0.6, 0.4, 0.3, 0.2, 0.1])
	const wave = context.createPeriodicWave(new Float32Array(harmonics.length), harmonics)
	window.__pluck = (hz, seconds = 6) => {
		const now = context.currentTime
		const string = context.createOscillator()
		string.setPeriodicWave(wave)
		string.frequency.value = hz
		const level = context.createGain()
		level.gain.setValueAtTime(0, now)
		level.gain.linearRampToValueAtTime(0.4, now + 0.005)
		level.gain.exponentialRampToValueAtTime(0.02, now + seconds)
		string.connect(level).connect(microphone)
		string.start(now)
		string.stop(now + seconds)
	}

	Object.defineProperty(navigator, 'mediaDevices', {
		value: {
			getUserMedia: async () => {
				if (window.__blocked) throw Object.assign(new Error(), { name: 'NotAllowedError' })
				await context.resume()
				return microphone.stream.clone()
			},
		},
	})
})()
