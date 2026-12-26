import posthog from 'posthog-js'
import React from 'react'

import { buildPostHogOptions, capturePostHogNotification, initPostHog } from '../posthog.js'

jest.mock('posthog-js', () => ({
	__esModule: true,
	default: { init: jest.fn(), register: jest.fn(), captureException: jest.fn(), capture: jest.fn() },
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
		expect(buildPostHogOptions({ ...base, maskInputs: false }).session_recording).toEqual({ maskAllInputs: false })
	})

	it('initialises once when configured', () => {
		expect(initPostHog({ key: 'phc_x', apiHost: 'http://h', maskText: false, environment: 'studio' })).toBe(true)
		initPostHog({ key: 'phc_x', apiHost: 'http://h', maskText: false })
		expect(posthog.init).toHaveBeenCalledTimes(1)
		expect(posthog.register).toHaveBeenCalledWith({ app: 'sofie-core', environment: 'studio' })
	})

	it('captures each toast once, with readable text', () => {
		initPostHog({ key: 'phc_x', apiHost: 'http://h', maskText: false })
		const notice = {
			id: 'n1',
			status: 1,
			message: { key: 'Take failed: {{reason}}', args: { reason: 'boom' } },
			source: 'rundown0',
		}
		capturePostHogNotification(notice)
		capturePostHogNotification(notice)
		expect(posthog.capture).toHaveBeenCalledTimes(1)
		expect(posthog.capture).toHaveBeenCalledWith('sofie_notification', {
			notification_id: 'n1',
			level: 'critical',
			message: 'Take failed: boom',
			source: 'rundown0',
		})
	})

	it('sends the text of React element messages, not their React key', () => {
		initPostHog({ key: 'phc_x', apiHost: 'http://h', maskText: false })
		capturePostHogNotification({
			id: 'n2',
			status: 2,
			// Shape of RundownNotifier's part-note toast: <><h5>{segment}{' — '}{part}</h5><div>{msg}</div></>
			message: React.createElement(
				React.Fragment,
				null,
				React.createElement('h5', null, 'Segment A', ' — Part 1'),
				null,
				React.createElement('div', null, 'Clip ', 'clip', 17, '.mov', ' is missing')
			),
			source: undefined,
		})
		expect(posthog.capture).toHaveBeenLastCalledWith(
			'sofie_notification',
			expect.objectContaining({ message: 'Segment A — Part 1 Clip clip17.mov is missing' })
		)
	})

	it('falls back to a marker for React elements without text children', () => {
		initPostHog({ key: 'phc_x', apiHost: 'http://h', maskText: false })
		capturePostHogNotification({ id: 'n3', status: 2, message: React.createElement('hr'), source: undefined })
		expect(posthog.capture).toHaveBeenLastCalledWith(
			'sofie_notification',
			expect.objectContaining({ message: '[react node]' })
		)
	})
})
