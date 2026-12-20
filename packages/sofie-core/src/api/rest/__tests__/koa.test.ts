import fs from 'fs/promises'
import os from 'os'
import path from 'path'

import type Koa from 'koa'

import { getPostHogPublicConfig } from '../../../posthog'
import { serveIndexHtml } from '../koa'

jest.mock('../../../posthog', () => ({ getPostHogPublicConfig: jest.fn() }))

describe('serveIndexHtml', () => {
	test('config values survive being inlined into the html', async () => {
		const posthog = {
			key: 'phc_test',
			apiHost: 'https://posthog.example',
			maskText: false,
			environment: "a$`b$'c$&d$$e</script><!--\u2028",
		}
		jest.mocked(getPostHogPublicConfig).mockReturnValue(posthog)

		const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sofie-webui-'))
		try {
			await fs.writeFile(
				path.join(dir, 'index.html'),
				'<head><script type="text/javascript" src="/meteor-runtime-config.js"></script></head>'
			)
			const ctx = {} as Koa.ParameterizedContext
			await serveIndexHtml(dir, ctx, jest.fn())

			const match = /^<head><script type="text\/javascript">[^(]*\((.*)\)<\/script><\/head>$/.exec(
				String(ctx.body)
			)
			expect(JSON.parse(match?.[1] ?? '')).toMatchObject({ posthog })
		} finally {
			await fs.rm(dir, { recursive: true })
		}
	})
})
