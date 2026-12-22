import { parsePostHogEnv } from '../posthog'

describe('parsePostHogEnv', () => {
	it('is disabled when POSTHOG_KEY is unset or blank', () => {
		const warn = jest.fn()
		expect(parsePostHogEnv({}, warn)).toBeUndefined()
		expect(parsePostHogEnv({ POSTHOG_KEY: '  ', POSTHOG_API_HOST: 'http://x' }, warn)).toBeUndefined()
		expect(warn).not.toHaveBeenCalled()
	})

	it('is disabled with a warning when the api host is missing', () => {
		const warn = jest.fn()
		expect(parsePostHogEnv({ POSTHOG_KEY: 'phc_x' }, warn)).toBeUndefined()
		expect(warn).toHaveBeenCalledTimes(1)
	})

	it('parses the full config', () => {
		const cfg = parsePostHogEnv({
			POSTHOG_KEY: 'phc_x',
			POSTHOG_API_HOST: 'http://10.0.0.1:3020',
			POSTHOG_SERVER_API_HOST: 'http://internal:8000',
			POSTHOG_UI_HOST: 'https://eu.posthog.com',
			POSTHOG_MASK_TEXT: 'true',
			POSTHOG_MASK_INPUTS: 'false',
			POSTHOG_ENVIRONMENT: 'studio',
		})
		expect(cfg).toEqual({
			browser: {
				key: 'phc_x',
				apiHost: 'http://10.0.0.1:3020',
				uiHost: 'https://eu.posthog.com',
				maskText: true,
				maskInputs: false,
				environment: 'studio',
			},
			serverApiHost: 'http://internal:8000',
		})
	})

	it('defaults server host to api host and mask to false', () => {
		const cfg = parsePostHogEnv({ POSTHOG_KEY: 'phc_x', POSTHOG_API_HOST: 'http://h', POSTHOG_MASK_TEXT: 'no' })
		expect(cfg?.serverApiHost).toBe('http://h')
		expect(cfg?.browser.maskText).toBe(false)
		expect(cfg?.browser.maskInputs).toBe(true)
		expect(cfg?.browser.uiHost).toBeUndefined()
	})
})
