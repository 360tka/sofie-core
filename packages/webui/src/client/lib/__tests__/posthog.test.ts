import posthog from 'posthog-js'

import { buildPostHogOptions, initPostHog } from '../posthog.js'

jest.mock('posthog-js', () => ({
	__esModule: true,
	default: { init: jest.fn(), register: jest.fn(), captureException: jest.fn() },
}))

describe('posthog', () => {
	it('does not initialise without config', () => {
		expect(initPostHog(undefined)).toBe(false)
		expect(posthog.init).not.toHaveBeenCalled()
	})

	it('builds options with masking', () => {
		const base = { key: 'phc_x', apiHost: 'http://h', maskText: false }
		expect(buildPostHogOptions(base).session_recording).toEqual({ maskAllInputs: true })
		expect(buildPostHogOptions({ ...base, maskText: true, uiHost: 'https://eu.posthog.com' })).toMatchObject({
			session_recording: { maskAllInputs: true, maskTextSelector: '*' },
			ui_host: 'https://eu.posthog.com',
			autocapture: false,
			capture_exceptions: true,
		})
	})

	it('initialises once when configured', () => {
		expect(initPostHog({ key: 'phc_x', apiHost: 'http://h', maskText: false, environment: 'studio' })).toBe(true)
		initPostHog({ key: 'phc_x', apiHost: 'http://h', maskText: false })
		expect(posthog.init).toHaveBeenCalledTimes(1)
		expect(posthog.register).toHaveBeenCalledWith({ app: 'sofie-core', environment: 'studio' })
	})
})
