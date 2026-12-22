import { applySyncPosition, rangeAtTextOffset, readSyncPosition, textOffsetOf } from '../prompterSync'

// jsdom has no layout (nor caretPositionFromPoint): take on-screen boxes from data attributes,
// which exercises the whole-element fallback
function rectOf(el: HTMLElement): DOMRect {
	const top = Number(el.dataset.top ?? 0)
	const height = Number(el.dataset.height ?? 0)
	return { top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top } as DOMRect
}

beforeEach(() => {
	document.body.innerHTML = `
		<div class="prompter">
			<div id="segment_s" data-top="0" data-height="400">
				<div id="line_a" data-top="100" data-height="100"><b>Hello</b> world</div>
				<div id="line_b" data-top="200" data-height="100"></div>
			</div>
		</div>`
	jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		return rectOf(this)
	})
	window.scrollBy = jest.fn()
	Object.defineProperty(window, 'innerHeight', { value: 400, configurable: true })
})
afterEach(() => jest.restoreAllMocks())

describe('prompterSync', () => {
	it('reads the innermost element under the read line', () => {
		expect(readSyncPosition({ marker: 'center' })).toEqual({ id: 'line_b', frac: 0 })
		expect(readSyncPosition({ marker: 'top', margin: 37.5 })).toEqual({ id: 'line_a', frac: 0.5 })
	})

	it('reads "down the line" upside down on a vertically mirrored controller', () => {
		// read line mirrored to 400 - 120 = 280: 80% down line_b on screen = 20% down as read
		const pos = readSyncPosition({ marker: 'top', margin: 30, mirrorv: true })
		expect(pos?.id).toBe('line_b')
		expect(pos?.frac).toBeCloseTo(0.2)
	})

	it('puts the same spot under the read line on an unmirrored viewer', () => {
		applySyncPosition({ startedAt: 1, id: 'line_b', frac: 0.25 }, { marker: 'center' })
		// line_b at 225 on screen, centre read line at 200
		expect(window.scrollBy).toHaveBeenCalledWith({ top: 25, behavior: 'instant' })
	})

	it('mirrors the spot on a vertically flipped viewer', () => {
		applySyncPosition({ startedAt: 1, id: 'line_a', frac: 0.25 }, { marker: 'top', mirrorv: true })
		// a quarter down as read = 3/4 down on screen = 175; flipped top read line = 400
		expect(window.scrollBy).toHaveBeenCalledWith({ top: -225, behavior: 'instant' })
	})

	it('ignores hello messages and unknown elements', () => {
		applySyncPosition({ startedAt: 1 }, {})
		applySyncPosition({ startedAt: 1, id: 'nope', frac: 0 }, {})
		expect(window.scrollBy).not.toHaveBeenCalled()
	})

	it('maps text offsets across nested text nodes both ways', () => {
		const el = document.getElementById('line_a')!
		const range = rangeAtTextOffset(el, 7)!
		expect(range.startContainer.textContent).toBe(' world')
		expect(range.startOffset).toBe(2)
		expect(textOffsetOf(el, range.startContainer, range.startOffset)).toBe(7)
		// clamped to the end, also just past it
		expect(rangeAtTextOffset(el, 12)!.startOffset).toBe(6)
		expect(rangeAtTextOffset(el, 999)!.startOffset).toBe(6)
	})
})
