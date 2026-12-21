/**
 * Browser-safe PostHog configuration, resolved from the container env at runtime.
 * Only present when PostHog is enabled (POSTHOG_KEY set and POSTHOG_API_HOST valid).
 */
export interface IPostHogPublicConfig {
	key: string
	apiHost: string
	uiHost?: string
	/** If true, session replay masks all text */
	maskText: boolean
	/** If false, session replay records input values too (default true: masked) */
	maskInputs?: boolean
	environment?: string
}

/**
 * Settings injected into the meteor runtime config, which is available on the client side.
 */
export interface IExtendedSettings {
	sofieVersionExtended: string
	/** If true, enable http header based security measures */
	enableHeaderAuth: boolean
	/** The default URL for the DDP connection */
	DDP_DEFAULT_CONNECTION_URL: string
	/** PostHog config. Absent when PostHog is disabled */
	posthog?: IPostHogPublicConfig
}
