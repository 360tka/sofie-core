import { capturePostHogEvent, VmixRejectionWatcher } from '../vmixRejections.js'

describe('VmixRejectionWatcher', () => {
	it('reports an ER reply with the commands sent in the last 2 s', () => {
		let now = 0
		const watcher = new VmixRejectionWatcher(() => now)
		watcher.onDebug('vmix0', [{ command: { command: 'Cut', input: '1' }, timelineObjId: 'old' }])
		now = 5000
		watcher.onDebug('vmix0', [{ command: { command: 'PauseInput', input: '9' }, timelineObjId: 'bed_d' }])
		expect(
			watcher.onDebug('vmix0', [{ command: 'FUNCTION', response: 'OK', message: 'Completed' }])
		).toBeUndefined()

		const rejection = watcher.onDebug('vmix0', [
			{ command: 'FUNCTION', response: 'ER', message: 'Input not found' },
		])
		expect(rejection).toEqual({
			deviceId: 'vmix0',
			reason: 'Input not found',
			recentCommands: [{ at: 5000, command: { command: 'PauseInput', input: '9' }, timelineObjId: 'bed_d' }],
		})
		expect(
			watcher.onDebug('vmix1', [{ command: 'FUNCTION', response: 'ER', message: 'x' }])?.recentCommands
		).toEqual([])
	})
})

describe('capturePostHogEvent', () => {
	it('posts to the capture API only when configured', () => {
		const fetchImpl = jest.fn().mockResolvedValue({}) as unknown as typeof fetch
		capturePostHogEvent('e', { a: 1 }, {}, fetchImpl)
		expect(fetchImpl).not.toHaveBeenCalled()

		capturePostHogEvent(
			'e',
			{ a: 1 },
			{ POSTHOG_KEY: 'phc_x', POSTHOG_SERVER_API_HOST: 'http://proxy:8080/' },
			fetchImpl
		)
		const [url, init] = (fetchImpl as unknown as jest.Mock).mock.calls[0]
		expect(url).toBe('http://proxy:8080/i/v0/e/')
		expect(JSON.parse(init.body)).toMatchObject({
			api_key: 'phc_x',
			event: 'e',
			distinct_id: 'playout-gateway',
			properties: { app: 'playout-gateway', a: 1 },
		})
	})
})
