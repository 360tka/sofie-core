import posthog from 'posthog-js'
import type { PostHogConfig } from 'posthog-js'

import type { IPostHogPublicConfig } from '@sofie-automation/meteor-lib/dist/Settings'

import { POSTHOG_CONFIG } from './Settings.js'

let initialised = false

/** Build the posthog-js init options from the runtime config */
export function buildPostHogOptions(config: IPostHogPublicConfig): Partial<PostHogConfig> {
	return {
		api_host: config.apiHost,
		...(config.uiHost ? { ui_host: config.uiHost } : {}),
		person_profiles: 'identified_only' as const,
		capture_pageview: 'history_change' as const,
		autocapture: false,
		capture_exceptions: true,
		disable_session_recording: false,
		session_recording: {
			maskAllInputs: config.maskInputs !== false,
			...(config.maskText ? { maskTextSelector: '*' } : {}),
		},
	}
}

/**
 * Initialise PostHog once, from the config injected at runtime by the server.
 * Does nothing (no SDK init, no network) when the config is absent.
 */
export function initPostHog(config: IPostHogPublicConfig | undefined = POSTHOG_CONFIG): boolean {
	if (initialised) return true
	if (!config?.key || !config.apiHost) return false

	posthog.init(config.key, buildPostHogOptions(config))
	posthog.register({
		app: 'sofie-core',
		...(config.environment ? { environment: config.environment } : {}),
	})
	initialised = true
	return true
}

/** Report an error caught by a React error boundary. No-op when PostHog is disabled. */
export function capturePostHogException(error: unknown, componentStack?: string | null): void {
	if (!initialised) return
	posthog.captureException(error, { componentStack })
}

/**
 * Send a Notification Center toast to PostHog as a `sofie_notification` event, once per id.
 * Toasts (e.g. a failed Take) otherwise leave no trace in any log.
 */
const capturedNotificationIds = new Set<string>()
export function capturePostHogNotification(notice: {
	id: string | undefined
	status: number
	message: unknown
	source: unknown
}): void {
	if (!initialised || !notice.id || capturedNotificationIds.has(notice.id)) return
	capturedNotificationIds.add(notice.id)
	try {
		posthog.capture('sofie_notification', {
			notification_id: notice.id,
			level: NOTICE_LEVEL_NAMES[notice.status] ?? notice.status,
			message: notificationText(notice.message),
			source: notice.source as string | undefined, // ids are protected strings: plain strings at runtime
		})
	} catch {
		// telemetry must never break showing the notification (e.g. a circular message arg)
	}
}

// Mirrors NoticeLevel (notifications.ts); kept local so this module stays dependency-free.
const NOTICE_LEVEL_NAMES: Record<number, string> = { 1: 'critical', 2: 'warning', 4: 'notification', 8: 'tip' }

function notificationText(message: unknown): string {
	if (typeof message === 'string') return message
	// React elements also carry a `key` (usually null) — check them first.
	if (message && typeof message === 'object' && '$$typeof' in message) return '[react node]'
	if (message && typeof message === 'object' && 'key' in message) {
		const { key, args } = message as { key: string; args?: Record<string, unknown> }
		return String(key).replace(/{{\s*(\w+)\s*}}/g, (_m, name: string) => {
			const v = args?.[name]
			if (v === undefined) return `{{${name}}}`
			return typeof v === 'string' ? v : JSON.stringify(v)
		})
	}
	// shortcut: JSX messages are sent as a marker only; render to text if they turn out to matter.
	return message == null ? '' : '[react node]'
}
