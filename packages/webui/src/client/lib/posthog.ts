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
			maskAllInputs: true,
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
