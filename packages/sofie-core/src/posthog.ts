import { PostHog } from 'posthog-node'

import type { IPostHogPublicConfig } from '@sofie-automation/meteor-lib/dist/Settings'

import { logger } from './logging'

export interface PostHogEnvConfig {
	/** Browser-safe subset, handed to the webui at runtime */
	browser: IPostHogPublicConfig
	/** Ingest host used by the server-side SDK */
	serverApiHost: string
}

function clean(v: string | undefined): string | undefined {
	const t = v?.trim()
	return t ? t : undefined
}

/**
 * Parse the POSTHOG_* env vars. Returns undefined (PostHog disabled) when POSTHOG_KEY is unset/empty,
 * or when POSTHOG_API_HOST is missing (in which case a warning is passed to `warn`).
 */
export function parsePostHogEnv(
	env: NodeJS.ProcessEnv,
	warn: (msg: string) => void = () => undefined
): PostHogEnvConfig | undefined {
	const key = clean(env.POSTHOG_KEY)
	if (!key) return undefined

	const apiHost = clean(env.POSTHOG_API_HOST)
	if (!apiHost) {
		warn('POSTHOG_KEY is set but POSTHOG_API_HOST is missing: PostHog is disabled')
		return undefined
	}

	return {
		browser: {
			key,
			apiHost,
			uiHost: clean(env.POSTHOG_UI_HOST),
			maskText: clean(env.POSTHOG_MASK_TEXT)?.toLowerCase() === 'true',
			maskInputs: clean(env.POSTHOG_MASK_INPUTS)?.toLowerCase() !== 'false',
			environment: clean(env.POSTHOG_ENVIRONMENT),
		},
		serverApiHost: clean(env.POSTHOG_SERVER_API_HOST) ?? apiHost,
	}
}

let cachedConfig: PostHogEnvConfig | undefined
let configResolved = false

export function getPostHogConfig(): PostHogEnvConfig | undefined {
	if (!configResolved) {
		configResolved = true
		cachedConfig = parsePostHogEnv(process.env, (msg) => logger.warn(msg))
	}
	return cachedConfig
}

/** The config to inject into the served html. Undefined when disabled */
export function getPostHogPublicConfig(): IPostHogPublicConfig | undefined {
	return getPostHogConfig()?.browser
}

let client: PostHog | undefined

/** Start server-side error tracking, when enabled. */
export function initServerPostHog(): boolean {
	const config = getPostHogConfig()
	if (!config || client) return !!client

	try {
		client = new PostHog(config.browser.key, {
			host: config.serverApiHost,
			enableExceptionAutocapture: true,
		})
		const superProps: Record<string, string> = { app: 'sofie-core' }
		if (config.browser.environment) superProps.environment = config.browser.environment
		client.register(superProps).catch(() => undefined)
		logger.info(`PostHog error tracking enabled (host ${config.serverApiHost})`)
	} catch (e) {
		client = undefined
		logger.warn(`Failed to initialise PostHog: ${String(e)}`)
	}
	return !!client
}

/** Capture an error explicitly (most are caught by exception autocapture) */
export function capturePostHogException(error: unknown): void {
	client?.captureException(error, { distinctId: 'sofie-core-server', properties: { app: 'sofie-core' } })
}

export async function shutdownPostHog(): Promise<void> {
	const c = client
	client = undefined
	if (c) await c.shutdown()
}
