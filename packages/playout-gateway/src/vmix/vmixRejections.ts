/**
 * vMix answers every TCP `FUNCTION` with `OK` or `ER <reason>`, but TSR sends commands
 * fire-and-forget and only surfaces replies as device *debug* messages (and only those that
 * aren't plain "Completed" OKs). So a rejected command is otherwise invisible. This watches
 * the vMix device's debug stream, keeps the last commands sent, and turns each `ER` reply
 * into a report carrying the commands that most likely caused it.
 *
 * Needs the vMix device's own Debug option on — TSR drops device debug output without it.
 */

const RECENT_WINDOW_MS = 2000
const RECENT_MAX = 20

export interface SentVmixCommand {
	at: number
	command: unknown
	timelineObjId?: string
}

export interface VmixRejection {
	deviceId: string
	reason: string
	/** Commands sent to this device in the last 2 s, oldest first. vMix doesn't say which one failed. */
	recentCommands: SentVmixCommand[]
}

export class VmixRejectionWatcher {
	private sent = new Map<string, SentVmixCommand[]>()

	constructor(private readonly now: () => number = Date.now) {}

	/** Feed one device debug message. Returns a rejection when it is a vMix `ER` reply. */
	onDebug(deviceId: string, args: unknown[]): VmixRejection | undefined {
		let rejection: VmixRejection | undefined
		for (const arg of args) {
			if (!arg || typeof arg !== 'object') continue
			const msg = arg as { command?: unknown; response?: unknown; message?: unknown; timelineObjId?: unknown }
			if (msg.response === 'ER') {
				const cutoff = this.now() - RECENT_WINDOW_MS
				rejection = {
					deviceId,
					reason: typeof msg.message === 'string' ? msg.message : '',
					recentCommands: (this.sent.get(deviceId) ?? []).filter((c) => c.at >= cutoff),
				}
			} else if (msg.command && typeof msg.command === 'object') {
				// A command TSR is about to send: { command: { command: 'PauseInput', input, ... }, context, timelineObjId }
				const list = this.sent.get(deviceId) ?? []
				list.push({
					at: this.now(),
					command: msg.command,
					timelineObjId: typeof msg.timelineObjId === 'string' ? msg.timelineObjId : undefined,
				})
				if (list.length > RECENT_MAX) list.shift()
				this.sent.set(deviceId, list)
			}
		}
		return rejection
	}
}

/**
 * Send one event to PostHog's capture API (via the LAN proxy). Off unless POSTHOG_KEY and an
 * ingest host are set — same env contract as Sofie Core. Plain fetch: no SDK in the gateway.
 */
export function capturePostHogEvent(
	event: string,
	properties: Record<string, unknown>,
	env: NodeJS.ProcessEnv = process.env,
	fetchImpl: typeof fetch = fetch
): void {
	const key = env.POSTHOG_KEY?.trim()
	const host = (env.POSTHOG_SERVER_API_HOST || env.POSTHOG_API_HOST)?.trim().replace(/\/+$/, '')
	if (!key || !host) return
	fetchImpl(`${host}/i/v0/e/`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			api_key: key,
			event,
			distinct_id: 'playout-gateway',
			properties: {
				app: 'playout-gateway',
				...(env.POSTHOG_ENVIRONMENT?.trim() ? { environment: env.POSTHOG_ENVIRONMENT.trim() } : {}),
				...properties,
			},
		}),
	}).catch(() => undefined) // telemetry must never affect playout
}
