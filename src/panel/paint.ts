/** Draws lamps on a canvas: the panel's, the keys' and the small pictures'. */

export type Colour = readonly [red: number, green: number, blue: number, alpha: number]

export interface LampLook {
	/** A lamp that is off; null where there is no lamp to see */
	unlit: Colour | null
	/** Lit lamps: ink, off, ok */
	lit: readonly [Colour, Colour, Colour]
	/** The light around them; null where there is none, as in the light theme */
	glow: readonly [Colour, Colour, Colour] | null
}

/** Where the lamps are, in CSS pixels of a canvas `width` wide; it scales with the canvas */
export interface LampLayout {
	cols: number
	rows: number
	width: number
	height: number
	/** From lamp to lamp, and the centre of the first one */
	pitch: number
	left: number
	top: number
	/** Diameters: off, and fully lit */
	small: number
	large: number
	/** Which lamps there are, for shapes that are not a rectangle; all of them without it */
	mask?: Uint8Array
}

/** Sharper than this nobody sees, and it costs */
const MAX_PIXEL_RATIO = 3
/** How much of the light goes around the lamp */
const GLOW = 0.75

export interface Painter {
	/** Draw the lamps' light (LampField.light) */
	paint(light: Float32Array, look: LampLook): void
}

const rgb = ([red, green, blue]: readonly number[]) => `rgb(${red},${green},${blue})`

/** A painter for `canvas`, or null where nothing can be drawn */
export function createPainter(canvas: HTMLCanvasElement, layout: LampLayout): Painter | null {
	const pen = canvas.getContext('2d')
	if (!pen) return null
	const { cols, rows, pitch, left, top, small, large, mask } = layout
	const count = cols * rows
	const unlitLayer = document.createElement('canvas')
	const glowLayer = document.createElement('canvas')
	// One lamp of margin: the light of the outermost ones falls beyond them
	glowLayer.width = cols + 2
	glowLayer.height = rows + 2
	let scale = 0
	let drawnFor: LampLook | null = null

	function dot(to: CanvasRenderingContext2D, i: number, diameter: number) {
		to.beginPath()
		to.arc(left + (i % cols) * pitch, top + Math.floor(i / cols) * pitch, diameter / 2, 0, 7)
		to.fill()
	}

	/** Follow the canvas's size on the screen; false while it has none */
	function resize(look: LampLook): boolean {
		const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1)
		const width = Math.round(canvas.clientWidth * ratio)
		if (width === 0) return false
		if (width === canvas.width && scale > 0 && drawnFor === look) return true
		drawnFor = look
		scale = width / layout.width
		canvas.width = unlitLayer.width = width
		canvas.height = unlitLayer.height = Math.round(layout.height * scale)
		const back = unlitLayer.getContext('2d')
		if (back && look.unlit) {
			back.scale(scale, scale)
			back.fillStyle = rgb(look.unlit)
			for (let i = 0; i < count; i++) if (!mask || mask[i]) dot(back, i, small)
		}
		return true
	}

	/** The glow is the lamps' own picture, one pixel each, drawn large and soft */
	function drawGlow(to: CanvasRenderingContext2D, light: Float32Array, glow: LampLook['glow']) {
		const soft = glowLayer.getContext('2d')
		if (!soft || !glow || glow[1][3] === 0) return
		const image = soft.createImageData(cols + 2, rows + 2)
		for (let i = 0; i < count; i++) {
			const [ink, off, ok] = [light[i * 3], light[i * 3 + 1], light[i * 3 + 2]]
			const most = Math.max(ink, off, ok)
			if (most <= 0.05) continue
			const colour = glow[most === ink ? 0 : most === off ? 1 : 2]
			const at = ((Math.floor(i / cols) + 1) * (cols + 2) + (i % cols) + 1) * 4
			image.data[at] = colour[0]
			image.data[at + 1] = colour[1]
			image.data[at + 2] = colour[2]
			image.data[at + 3] = most * colour[3] * 255 * GLOW
		}
		soft.putImageData(image, 0, 0)
		to.imageSmoothingEnabled = true
		to.imageSmoothingQuality = 'high'
		const [x, y] = [left - pitch * 1.5, top - pitch * 1.5]
		to.drawImage(glowLayer, x, y, (cols + 2) * pitch, (rows + 2) * pitch)
	}

	return {
		paint(light, look) {
			if (!resize(look)) return
			pen.setTransform(1, 0, 0, 1, 0, 0)
			pen.clearRect(0, 0, canvas.width, canvas.height)
			pen.drawImage(unlitLayer, 0, 0)
			pen.scale(scale, scale)
			drawGlow(pen, light, look.glow)
			for (let i = 0; i < count; i++) {
				const parts = [light[i * 3], light[i * 3 + 1], light[i * 3 + 2]]
				const sum = parts[0] + parts[1] + parts[2]
				if (sum < 0.02) continue
				const strength = Math.min(1, sum)
				const mixed = [0, 1, 2].map((channel) =>
					parts.reduce((all, part, tone) => all + part * look.lit[tone][channel], 0),
				)
				if (look.unlit) {
					// From the colour of a lamp that is off to that of a lit one
					const { unlit } = look
					const over = Math.max(1, sum)
					pen.fillStyle = rgb(
						mixed.map((value, c) => Math.trunc(unlit[c] * (1 - strength) + value / over)),
					)
				} else {
					pen.globalAlpha = strength
					pen.fillStyle = rgb(mixed.map((value) => Math.trunc(value / sum)))
				}
				dot(pen, i, small + (large - small) * strength)
			}
			pen.globalAlpha = 1
		},
	}
}

/** A colour from the design tokens: #RRGGBB or #RRGGBBAA, or as short as the build makes them */
export function readColour(styles: CSSStyleDeclaration, token: string): Colour {
	const written = styles.getPropertyValue(token).trim()
	const isShort = written.length <= 5
	const hex = isShort ? written.replace(/[\da-f]/gi, (digit) => digit + digit) : written
	const part = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16) || 0
	return [part(1), part(3), part(5), hex.length > 7 ? part(7) / 255 : 1]
}
