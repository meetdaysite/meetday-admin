"use client"

import React from "react"
import { formatChatDateTag } from "@/lib/chat-date"

export function ChatDateDivider({ date }: { date: string }) {
	const label = formatChatDateTag(date)
	if (!label) return null
	return (
		<div className="w-full flex items-center justify-center my-3 select-none">
			<div className="flex items-center gap-2 max-w-full w-full justify-center px-4">
				<div className="h-px bg-black/10 flex-1 max-w-[80px]" />
				<span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-neutral-100 text-neutral-600 border border-neutral-200 shadow-2xs shrink-0">
					{label}
				</span>
				<div className="h-px bg-black/10 flex-1 max-w-[80px]" />
			</div>
		</div>
	)
}
