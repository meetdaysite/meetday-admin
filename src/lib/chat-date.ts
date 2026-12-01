/**
 * Shared date formatting and divider utilities for Admin Chat interfaces.
 */

export function formatChatDateTag(iso: string | null | undefined): string {
	if (!iso) return ""
	try {
		const d = new Date(iso)
		if (isNaN(d.getTime())) return ""
		const now = new Date()
		const isToday =
			d.getDate() === now.getDate() &&
			d.getMonth() === now.getMonth() &&
			d.getFullYear() === now.getFullYear()
		if (isToday) return "Today"

		const yesterday = new Date(now)
		yesterday.setDate(now.getDate() - 1)
		const isYesterday =
			d.getDate() === yesterday.getDate() &&
			d.getMonth() === yesterday.getMonth() &&
			d.getFullYear() === yesterday.getFullYear()
		if (isYesterday) return "Yesterday"

		return d.toLocaleDateString("en-IN", {
			day: "numeric",
			month: "short",
			year: "numeric",
		})
	} catch {
		return ""
	}
}

export function isSameDay(iso1: string | null | undefined, iso2: string | null | undefined): boolean {
	if (!iso1 || !iso2) return false
	try {
		const d1 = new Date(iso1)
		const d2 = new Date(iso2)
		return (
			d1.getFullYear() === d2.getFullYear() &&
			d1.getMonth() === d2.getMonth() &&
			d1.getDate() === d2.getDate()
		)
	} catch {
		return false
	}
}

export function formatChatTime(iso: string | null | undefined): string {
	if (!iso) return ""
	try {
		return new Date(iso).toLocaleTimeString([], {
			hour: "numeric",
			minute: "2-digit",
			hour12: true,
		})
	} catch {
		return ""
	}
}

export function formatMessageTimestamp(iso: string | null | undefined): string {
	if (!iso) return ""
	try {
		const d = new Date(iso)
		if (isNaN(d.getTime())) return ""
		const timeStr = d.toLocaleTimeString([], {
			hour: "numeric",
			minute: "2-digit",
			hour12: true,
		})
		const dateTag = formatChatDateTag(iso)
		if (dateTag === "Today") {
			return timeStr
		}
		return `${dateTag}, ${timeStr}`
	} catch {
		return ""
	}
}

export function getThreadSortTime(item: { lastMessageAt?: string | null; createdAt?: string | null }): number {
	const val = item.lastMessageAt || item.createdAt
	return val ? new Date(val).getTime() : 0
}
