import { applySyncPosition, flipY, readSyncPosition } from '../prompterSync'

// jsdom has no layout: take offsetTop / offsetHeight from data attributes
beforeAll(() => {
	Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
		get(this: HTMLElement) {
			return Number(this.dataset.top ?? 0)
		},
	})
	Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
		get(this: HTMLElement) {
			return Number(this.dataset.height ?? 0)
		},
	})
	Object.defineProperty(HTMLElement.prototype, 'offsetParent', { get: () => null })
})

beforeEach(() => {
	document.body.innerHTML = `
		<div class="prompter" data-top="0" data-height="1000">
			<div id="segment_s" data-top="0" data-height="400">
				<div id="line_a" data-top="100" data-height="100"></div>
				<div id="line_b" data-top="200" data-height="100"></div>
			</div>
		</div>`
	window.scrollTo = jest.fn()
	Object.defineProperty(window, 'innerHeight', { value: 400, configurable: true })
})

describe('prompterSync', () => {
	it('flipY is its own inverse', () => {
		expect(flipY(flipY(123, true, 10, 1000), true, 10, 1000)).toBe(123)
		expect(flipY(123, false, 10, 1000)).toBe(123)
	})

	it('reads the innermost element under the read marker', () => {
		Object.defineProperty(window, 'scrollY', { value: 150, configurable: true })
		expect(readSyncPosition({ marker: 'top' })).toEqual({ id: 'line_a', frac: 0.5 })
	})

	it('puts the same spot under the read marker on an unmirrored viewer', () => {
		applySyncPosition({ startedAt: 1, id: 'line_b', frac: 0.25 }, { marker: 'center' })
		// line_b at 225, centre marker at 200
		expect(window.scrollTo).toHaveBeenCalledWith({ top: 25, behavior: 'instant' })
	})

	it('mirrors the read position on a vertically flipped viewer', () => {
		applySyncPosition({ startedAt: 1, id: 'line_a', frac: 0.5 }, { marker: 'top', mirrorv: true })
		// layout 150 shows at 850; the flipped top marker sits at the bottom of the 400px window
		expect(window.scrollTo).toHaveBeenCalledWith({ top: 450, behavior: 'instant' })
	})

	it('ignores hello messages and unknown elements', () => {
		applySyncPosition({ startedAt: 1 }, {})
		applySyncPosition({ startedAt: 1, id: 'nope', frac: 0 }, {})
		expect(window.scrollTo).not.toHaveBeenCalled()
	})
})
