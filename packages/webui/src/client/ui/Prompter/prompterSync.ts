/**
 * Keeps a "viewer" prompter tab scrolled exactly like the "controller" tab in the same browser
 * (?sync=controller / ?sync=viewer). The position is exchanged as "which character of which script
 * element is under the read line, and how far through that visual line", so the viewer may be
 * mirrored and wrap its text differently. All maths is in on-screen (transformed) coordinates:
 * scrolling moves a mirrored .prompter by the same amount as an unmirrored one.
 */

export type PrompterSyncRole = 'controller' | 'viewer'

export interface PrompterSyncSender {
	/** When the sending controller tab started; the oldest controller wins */
	startedAt: number
	/** Random per tab, breaks ties between tabs started in the same millisecond */
	tabId: string
}

export interface PrompterSyncMessage extends PrompterSyncSender {
	/** Element id under the read line. Absent for the "hello" sent on startup */
	id?: string
	/** Character offset into the element's text, when the read line is on text */
	offset?: number
	/** 0..1 down the visual text line at `offset` (or down the whole element without it), as read */
	frac?: number
}

export interface PrompterSyncConfig {
	margin?: number
	marker?: 'center' | 'top' | 'bottom' | 'hide'
	mirrorv?: boolean
}

export function isOlderSender(a: PrompterSyncSender, b: PrompterSyncSender): boolean {
	return a.startedAt < b.startedAt || (a.startedAt === b.startedAt && a.tabId < b.tabId)
}

export function isSyncSender(msg: unknown): msg is PrompterSyncSender {
	const m = msg as PrompterSyncSender | null
	return typeof m?.startedAt === 'number' && typeof m.tabId === 'string'
}

/** Controllers send a heartbeat every 500 ms; one silent for longer than this has gone */
export const SYNC_LEADER_TIMEOUT = 1500

/**
 * Viewer side: follow only the oldest controller, so a second controller tab that sends before it
 * has heard of the first can't move the display. Take over from a leader that went silent.
 */
export function shouldFollow(
	leader: { sender: PrompterSyncSender; seenAt: number } | null,
	msg: PrompterSyncSender,
	now: number
): boolean {
	return !leader || now - leader.seenAt > SYNC_LEADER_TIMEOUT || !isOlderSender(leader.sender, msg)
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
 * Where the read line is on screen. A vertically mirrored screen reads at the mirrored spot.
 * Viewport-based on purpose: the rendered .read-marker is `position: fixed` inside the transformed
 * .prompter, so on a mirrored screen it sits against the whole document, not the viewport.
 */
function visualReadPosition(config: PrompterSyncConfig): number {
	const readPosition = getReadPosition(config)
	return config.mirrorv ? window.innerHeight - readPosition : readPosition
}

/** "Down the line as read" from an on-screen box: upside down when mirrored vertically */
function fracIn(y: number, rect: { top: number; height: number }, mirrorv: boolean | undefined): number {
	const frac = (y - rect.top) / rect.height
	return mirrorv ? 1 - frac : frac
}
function yAt(frac: number, rect: { top: number; height: number }, mirrorv: boolean | undefined): number {
	return rect.top + (mirrorv ? 1 - frac : frac) * rect.height
}

/** Number of text characters in `el` before (node, nodeOffset) */
export function textOffsetOf(el: HTMLElement, node: Node, nodeOffset: number): number {
	const range = document.createRange()
	range.setStart(el, 0)
	range.setEnd(node, nodeOffset)
	return range.toString().length
}

/** Collapsed range at the `offset`-th text character of `el` (clamped to its end) */
export function rangeAtTextOffset(el: HTMLElement, offset: number): Range | null {
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
	const range = document.createRange()
	let last: Text | null = null
	for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
		last = node
		if (offset <= node.length) {
			range.setStart(node, offset)
			return range
		}
		offset -= node.length
	}
	if (!last) return null
	range.setStart(last, last.length)
	return range
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
	const doc = document as Document & {
		caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
		caretRangeFromPoint?: (x: number, y: number) => Range | null
	}
	if (doc.caretPositionFromPoint) {
		const pos = doc.caretPositionFromPoint(x, y)
		return pos && { node: pos.offsetNode, offset: pos.offset }
	}
	const range = doc.caretRangeFromPoint?.(x, y)
	return range ? { node: range.startContainer, offset: range.startOffset } : null
}

/** Controller side: what is under the read line right now */
export function readSyncPosition(
	config: PrompterSyncConfig
): Omit<PrompterSyncMessage, keyof PrompterSyncSender> | null {
	const readY = visualReadPosition(config)

	// The smallest (innermost) element with an id that the read line crosses
	let best: { el: HTMLElement; rect: DOMRect } | null = null
	for (const el of document.querySelectorAll<HTMLElement>('.prompter [id]')) {
		const rect = el.getBoundingClientRect()
		if (rect.height > 0 && rect.top <= readY && readY < rect.bottom && (!best || rect.height < best.rect.height))
			best = { el, rect }
	}
	if (!best) return null
	const { el, rect } = best

	// On text: the character under the read line, so differently wrapped viewers land on the same words
	const caret = caretAt(rect.left + rect.width / 2, readY)
	if (caret && el.contains(caret.node)) {
		const offset = textOffsetOf(el, caret.node, caret.offset)
		const lineRect = rangeAtTextOffset(el, offset)?.getBoundingClientRect()
		if (lineRect && lineRect.height > 0) return { id: el.id, offset, frac: fracIn(readY, lineRect, config.mirrorv) }
	}
	return { id: el.id, frac: fracIn(readY, rect, config.mirrorv) }
}

/** Viewer side: scroll so the same spot sits under this window's read line. False if it can't */
export function applySyncPosition(msg: PrompterSyncMessage, config: PrompterSyncConfig): boolean {
	if (typeof msg?.id !== 'string' || typeof msg.frac !== 'number' || !Number.isFinite(msg.frac)) return false
	const el = document.getElementById(msg.id)
	// The viewer's own data may lag the controller's by a throttle tick; the next message catches up
	if (!el) return false

	let rect: DOMRect | undefined
	if (typeof msg.offset === 'number' && msg.offset >= 0)
		rect = rangeAtTextOffset(el, msg.offset)?.getBoundingClientRect()
	if (!rect || rect.height <= 0) rect = el.getBoundingClientRect()

	window.scrollBy({ top: yAt(msg.frac, rect, config.mirrorv) - visualReadPosition(config), behavior: 'instant' })
	return true
}
