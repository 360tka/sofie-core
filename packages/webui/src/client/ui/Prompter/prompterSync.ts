/**
 * Keeps a "viewer" prompter tab scrolled exactly like the "controller" tab in the same browser
 * (?sync=controller / ?sync=viewer). Positions are exchanged as "which element is under the read
 * marker, and how far through it", in layout coordinates, so the viewer may be mirrored and have
 * a different window size.
 */

export type PrompterSyncRole = 'controller' | 'viewer'

export interface PrompterSyncMessage {
	/** When the sending controller tab started; the oldest controller wins */
	startedAt: number
	/** Element id under the read marker. Absent for the "hello" sent on startup */
	id?: string
	/** 0..1, how far through that element the read marker is */
	frac?: number
}

export interface PrompterSyncConfig {
	margin?: number
	marker?: 'center' | 'top' | 'bottom' | 'hide'
	mirrorv?: boolean
}

export function prompterSyncChannelName(studioId: string): string {
	return `sofie-prompter-sync-${studioId}`
}

/** Read-marker position in the viewport (px from the top), before any mirroring */
export function getReadPosition(config: PrompterSyncConfig): number {
	let readPosition = ((config.margin || 0) / 100) * window.innerHeight
	switch (config.marker) {
		case 'top':
		case 'hide':
			break
		case 'center':
			readPosition = window.innerHeight / 2
			break
		case 'bottom':
			readPosition = window.innerHeight - readPosition
			break
	}
	return readPosition
}

/**
 * Maps a document Y between layout and on-screen position. A vertical flip (mirrorv, alone or with
 * mirror = rotate 180°) mirrors around the centre of the .prompter element. Its own inverse.
 */
export function flipY(y: number, flipped: boolean | undefined, prompterTop: number, prompterHeight: number): number {
	return flipped ? 2 * prompterTop + prompterHeight - y : y
}

function layoutTop(el: HTMLElement): number {
	// offsetTop ignores CSS transforms, unlike getBoundingClientRect
	let y = 0
	for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop
	return y
}

function prompterBox(): { top: number; height: number } | null {
	const prompter = document.querySelector<HTMLElement>('.prompter')
	return prompter ? { top: layoutTop(prompter), height: prompter.offsetHeight } : null
}

/** On-screen read-marker position: a vertically mirrored screen shows it mirrored too */
function visualReadPosition(config: PrompterSyncConfig): number {
	const readPosition = getReadPosition(config)
	return config.mirrorv ? window.innerHeight - readPosition : readPosition
}

/** Controller side: what is under the read marker right now */
export function readSyncPosition(config: PrompterSyncConfig): Pick<PrompterSyncMessage, 'id' | 'frac'> | null {
	const box = prompterBox()
	if (!box) return null
	const readY = flipY(window.scrollY + visualReadPosition(config), config.mirrorv, box.top, box.height)

	// The smallest (innermost) element with an id that contains the read line
	let best: { id: string; top: number; height: number } | null = null
	for (const el of document.querySelectorAll<HTMLElement>('.prompter [id]')) {
		const height = el.offsetHeight
		if (!height || (best && height >= best.height)) continue
		const top = layoutTop(el)
		if (top <= readY && readY < top + height) best = { id: el.id, top, height }
	}
	return best ? { id: best.id, frac: (readY - best.top) / best.height } : null
}

/** Viewer side: scroll so the same spot sits under this window's read marker */
export function applySyncPosition(msg: PrompterSyncMessage, config: PrompterSyncConfig): void {
	if (typeof msg?.id !== 'string' || typeof msg.frac !== 'number' || !Number.isFinite(msg.frac)) return
	const el = document.getElementById(msg.id)
	const box = prompterBox()
	// The viewer's own data may lag the controller's by a throttle tick; the next message catches up
	if (!el || !box) return
	const targetY = layoutTop(el) + msg.frac * el.offsetHeight
	window.scrollTo({
		top: flipY(targetY, config.mirrorv, box.top, box.height) - visualReadPosition(config),
		behavior: 'instant',
	})
}
