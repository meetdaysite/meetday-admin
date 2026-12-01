"use client"

import { useEffect, useRef, useState, useCallback, useMemo } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Image as ImageIcon, ArrowLeft, Plus, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import PageHeader from "@/components/ui/PageHeader"
import { uploadMeetdayChatImage } from "@/lib/api/storage"
import { ImageLightbox } from "@/components/ui/ImageLightbox"
import { EmojiPicker } from "@/components/ui/EmojiPicker"
import { LinkifiedText } from "@/components/ui/linkified-text"
import { MentionPicker, type MentionSuggestion } from "@/components/chat/MentionPicker"
import { ChatDateDivider } from "@/components/chat/ChatDateDivider"
import { getThreadSortTime, isSameDay, formatMessageTimestamp } from "@/lib/chat-date"
import { getBrands } from "@/lib/api/brands"
import { getHosts } from "@/lib/api/hosts"
import { getSpacePartners, type SpacePartnerListItem } from "@/lib/api/space-profiles"
import type { Brand, Host } from "@/types"
import {
	getMeetdayChats,
	getMeetdayChatMessages,
	sendMeetdayChatMessage,
	editMeetdayChatMessage,
	deleteMeetdayChatMessage,
	resolveMeetdayChat,
	getMeetdayChatByUserId,
	startMeetdayChatByUser,
	type MeetdayChatThread,
	type MeetdayChatMessage,
} from "@/lib/api/meetday-chats"

const THREADS_POLL_MS = 8000
const MESSAGES_POLL_MS = 4000

// A Brand/Community picked from the search dropdown before any support chat thread exists
// between them and Meetday — the thread is only created once the first message is sent.
type PendingChatTarget = {
	userId: string
	userName: string
	userEmail: string
	userRole: "BRAND" | "HOST" | "SPACE_PARTNER"
	userLogoUrl: string | null
}

function toMeetdayChatContext(role: PendingChatTarget["userRole"] | "SPACE"): "HOST" | "BRAND" | "SPACE_PARTNER" {
	if (role === "SPACE" || role === "SPACE_PARTNER") return "SPACE_PARTNER"
	if (role === "BRAND") return "BRAND"
	return "HOST"
}

function roleLabel(role: string | null | undefined, context?: MeetdayChatThread["chatContext"]): string {
	const effectiveRole = context ?? role
	if (effectiveRole === "BRAND") return "Brand"
	if (effectiveRole === "HOST") return "Community"
	if (effectiveRole === "SPACE_PARTNER") return "Hub"
	return effectiveRole ?? ""
}

function timeAgo(iso: string | null) {
	if (!iso) return ""
	const diffMs = Date.now() - new Date(iso).getTime()
	const mins = Math.floor(diffMs / 60000)
	if (mins < 1) return "now"
	if (mins < 60) return `${mins}m`
	const hours = Math.floor(mins / 60)
	if (hours < 24) return `${hours}h`
	return `${Math.floor(hours / 24)}d`
}

export default function MeetdayChatsPage() {
	const [selectedId, setSelectedId] = useState<string | null>(null)
	const [pendingTarget, setPendingTarget] = useState<PendingChatTarget | null>(null)
	const [pickerOpen, setPickerOpen] = useState(false)
	const queryClient = useQueryClient()

	const threadsQuery = useQuery({
		queryKey: ["admin-meetday-chats"],
		queryFn: () => getMeetdayChats(),
		refetchInterval: THREADS_POLL_MS,
	})

	const threads = [...(threadsQuery.data ?? [])].sort((a, b) => getThreadSortTime(b) - getThreadSortTime(a))
	const selectedThread = threads.find(t => t.id === selectedId) ?? null

	// A Brand/Community picked from the "New Chat" search — opens their existing thread if one
	// already exists, otherwise shows an empty pending-conversation panel.
	async function handlePickTarget(target: PendingChatTarget) {
		setPickerOpen(false)
		try {
			const existing = await getMeetdayChatByUserId(target.userId, toMeetdayChatContext(target.userRole))
			if (existing.threadId) {
				await queryClient.invalidateQueries({ queryKey: ["admin-meetday-chats"] })
				setPendingTarget(null)
				setSelectedId(existing.threadId)
			} else {
				setSelectedId(null)
				setPendingTarget(target)
			}
		} catch {
			toast.error("Failed to open chat.")
		}
	}

	function handleThreadCreated(threadId: string) {
		queryClient.invalidateQueries({ queryKey: ["admin-meetday-chats"] })
		setPendingTarget(null)
		setSelectedId(threadId)
	}

	return (
		<div className="flex-1 min-h-0 flex flex-col h-full md:p-6 md:space-y-5 md:max-w-7xl md:mx-auto w-full">
			<div className="hidden md:block shrink-0">
				<PageHeader
					title="Support Chats"
					description="Direct support chats from Communities and Brands — reply as Meetday."
					buttons={
						<button
							type="button"
							onClick={() => setPickerOpen(true)}
							className="flex items-center gap-1.5 bg-[#EE2C2C] text-white text-xs font-black px-3.5 py-2 rounded-lg uppercase tracking-wider shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[1px] hover:translate-y-[1px] transition-all"
						>
							<Plus size={14} /> New Chat
						</button>
					}
				/>
			</div>

			<div className="flex-1 min-h-0 flex flex-col md:flex-row bg-white overflow-hidden md:border-[3px] md:border-black md:rounded-[24px] md:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] md:h-[calc(100vh-270px)] h-full">
				{/* Thread list */}
				<div className={cn(
					"flex flex-col h-full bg-white border-r-0 md:border-r-[3px] md:border-black",
					(selectedId || pendingTarget) ? "hidden md:flex md:w-80 shrink-0" : "w-full md:w-80 shrink-0 flex-1 md:flex-initial"
				)}>
					<div className="px-4 py-3 border-b border-black/10 md:hidden flex items-center justify-between shrink-0">
						<h2 className="font-heading font-black text-base text-black">Support Chats</h2>
						<div className="flex items-center gap-2">
							<span className="text-xs font-semibold text-black/50">{threads.length} chats</span>
							<button
								type="button"
								onClick={() => setPickerOpen(true)}
								className="flex items-center justify-center size-7 rounded-full bg-[#EE2C2C] text-white shrink-0"
								aria-label="Start new chat"
							>
								<Plus size={15} />
							</button>
						</div>
					</div>

					<div className="flex-1 overflow-y-auto">
						{threadsQuery.isLoading ? (
							<p className="text-caption text-text-tertiary text-center py-8">Loading…</p>
						) : threads.length === 0 ? (
							<p className="text-caption text-text-tertiary text-center py-8 px-4">No support chats yet.</p>
						) : (
							threads.map(t => (
								<button
									key={t.id}
									onClick={() => {
										setPendingTarget(null)
										setSelectedId(t.id)
									}}
									className={cn(
										"w-full text-left px-4 py-3 border-b border-black/10 transition-colors flex items-center gap-3",
										selectedId === t.id ? "bg-[#FFC940]/20" : "hover:bg-neutral-50",
									)}
								>
									<div className="w-9 h-9 rounded-full border border-black/15 bg-neutral-100 flex items-center justify-center font-black text-xs text-black/60 shrink-0 relative overflow-hidden">
										{t.userLogoUrl ? (
											<img
												src={t.userLogoUrl}
												alt={t.userName}
												className="w-full h-full object-cover"
											/>
										) : (
											t.userName.charAt(0).toUpperCase()
										)}
										{t.unreadCount > 0 && (
											<div className="absolute -top-1 -right-1 flex items-center gap-0.5 z-10">
												{t.hasUnreadMention && (
													<span className="size-4 rounded-full bg-black text-[#FFC940] text-[9px] font-black flex items-center justify-center border border-white shadow-xs" title="You were mentioned or replied to">
														@
													</span>
												)}
												<span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#EE2C2C] text-white text-[9px] font-black flex items-center justify-center border-2 border-white shadow-sm">
													{t.unreadCount > 9 ? "9+" : t.unreadCount}
												</span>
											</div>
										)}
									</div>
									<div className="flex-1 min-w-0">
										<div className="flex items-center justify-between gap-2">
											<p className="text-sm font-black text-black truncate">{t.userName}</p>
											<span className="text-[10px] font-semibold text-black/40 shrink-0">{timeAgo(t.lastMessageAt ?? t.createdAt)}</span>
										</div>
										<p className="text-[11px] font-semibold text-black/50 truncate mt-0.5">{(t.chatContext || t.userRole) ? `${roleLabel(t.userRole, t.chatContext)} • ` : ""}{t.userEmail}</p>
										{t.lastMessagePreview && (
											<p className="text-[11px] text-black/60 truncate mt-1">{t.lastMessagePreview}</p>
										)}
									</div>
								</button>
							))
						)}
					</div>
				</div>

				{/* Thread detail */}
				<div className={cn(
					"min-w-0 flex flex-col h-full bg-[#F8F9FB] md:bg-white",
					(selectedId || pendingTarget) ? "flex-1 w-full" : "hidden md:flex flex-1"
				)}>
					{selectedThread ? (
						<MeetdayAdminChatPanel
							key={selectedThread.id}
							thread={selectedThread}
							onBack={() => setSelectedId(null)}
						/>
					) : pendingTarget ? (
						<PendingChatPanel
							key={pendingTarget.userId}
							target={pendingTarget}
							onBack={() => setPendingTarget(null)}
							onThreadCreated={handleThreadCreated}
						/>
					) : (
						<div className="flex-1 flex items-center justify-center text-body-sm text-text-tertiary">Select a chat to view</div>
					)}
				</div>
			</div>

			{pickerOpen && (
				<NewSupportChatPicker
					onClose={() => setPickerOpen(false)}
					onPick={handlePickTarget}
				/>
			)}
		</div>
	)
}

function MeetdayAdminChatPanel({
	thread,
	onBack,
}: {
	thread: MeetdayChatThread
	onBack?: () => void
}) {
	const queryClient = useQueryClient()
	const [input, setInput] = useState("")
	const [uploadingImage, setUploadingImage] = useState(false)
	const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
	const [viewingImage, setViewingImage] = useState<string | null>(null)
	const [replyingTo, setReplyingTo] = useState<MeetdayChatMessage | null>(null)
	const [mentionQuery, setMentionQuery] = useState("")
	const [isMentionOpen, setIsMentionOpen] = useState(false)
	const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null)
	const highlightTimerRef = useRef<NodeJS.Timeout | null>(null)
	const bottomRef = useRef<HTMLDivElement>(null)
	const fileInputRef = useRef<HTMLInputElement>(null)

	const mentionSuggestions: MentionSuggestion[] = [
		{
			id: "user",
			name: thread.userName,
			tag: thread.userName.replace(/\s+/g, ""),
			role: roleLabel(thread.userRole, thread.chatContext) || "User",
			avatarUrl: thread.userLogoUrl,
		},
	]

	const handleInputChange = (val: string) => {
		setInput(val)

		const lastAt = val.lastIndexOf("@")
		if (lastAt !== -1 && (lastAt === 0 || /\s/.test(val[lastAt - 1]))) {
			const q = val.slice(lastAt + 1)
			if (!/\s/.test(q)) {
				setMentionQuery(q)
				setIsMentionOpen(true)
				return
			}
		}
		setIsMentionOpen(false)
	}

	const handleMentionSelect = (tag: string) => {
		const lastAt = input.lastIndexOf("@")
		if (lastAt !== -1) {
			const next = input.slice(0, lastAt) + `@${tag} `
			setInput(next)
		} else {
			setInput(prev => prev + `@${tag} `)
		}
		setIsMentionOpen(false)
	}

	const handleJumpToMessage = useCallback((messageId: string) => {
		const el = document.getElementById(`msg-${messageId}`)
		if (el) {
			el.scrollIntoView({ behavior: "smooth", block: "center" })
			if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
			setHighlightedMessageId(messageId)
			highlightTimerRef.current = setTimeout(() => {
				setHighlightedMessageId(null)
			}, 2000)
		}
	}, [])

	const messagesQuery = useQuery({
		queryKey: ["admin-meetday-chat-messages", thread.id],
		queryFn: () => getMeetdayChatMessages(thread.id),
		refetchInterval: MESSAGES_POLL_MS,
	})
	const messages = messagesQuery.data?.messages ?? []

	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: "smooth" })
	}, [messages.length])

	const sendMutation = useMutation({
		mutationFn: (payload: { content?: string; mediaKey?: string; replyToId?: string }) =>
			sendMeetdayChatMessage(thread.id, payload),
		onSuccess: () => {
			setInput("")
			setReplyingTo(null)
			queryClient.invalidateQueries({ queryKey: ["admin-meetday-chat-messages", thread.id] })
			queryClient.invalidateQueries({ queryKey: ["admin-meetday-chats"] })
		},
		onError: () => toast.error("Failed to send message."),
	})

	const editMutation = useMutation({
		mutationFn: ({ messageId, content }: { messageId: string; content: string }) =>
			editMeetdayChatMessage(thread.id, messageId, content),
		onSuccess: () => {
			setEditingMessageId(null)
			setInput("")
			toast.success("Message edited.")
			queryClient.invalidateQueries({ queryKey: ["admin-meetday-chat-messages", thread.id] })
		},
		onError: () => toast.error("Failed to edit message."),
	})

	const deleteMutation = useMutation({
		mutationFn: (messageId: string) => deleteMeetdayChatMessage(thread.id, messageId),
		onSuccess: () => {
			toast.success("Message deleted.")
			queryClient.invalidateQueries({ queryKey: ["admin-meetday-chat-messages", thread.id] })
		},
		onError: () => toast.error("Failed to delete message."),
	})

	function handleEditStart(m: MeetdayChatMessage) {
		setReplyingTo(null)
		setEditingMessageId(m.id)
		setInput(m.content)
	}

	function handleEditCancel() {
		setEditingMessageId(null)
		setInput("")
	}

	function handleDelete(m: MeetdayChatMessage) {
		if (!window.confirm("Delete this message? This can't be undone.")) return
		deleteMutation.mutate(m.id)
		if (editingMessageId === m.id) handleEditCancel()
	}

	const resolveMutation = useMutation({
		mutationFn: () => resolveMeetdayChat(thread.id),
		onSuccess: () => {
			toast.success("Marked as resolved.")
			queryClient.invalidateQueries({ queryKey: ["admin-meetday-chat-messages", thread.id] })
			queryClient.invalidateQueries({ queryKey: ["admin-meetday-chats"] })
		},
		onError: () => toast.error("Failed to mark as resolved."),
	})

	async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0]
		e.target.value = ""
		if (!file) return
		if (!file.type.startsWith("image/")) {
			toast.error("Only image files can be sent.")
			return
		}
		setUploadingImage(true)
		try {
			const mediaKey = await uploadMeetdayChatImage(file, thread.userId)
			sendMutation.mutate({ mediaKey })
		} catch {
			toast.error("Failed to send image.")
		} finally {
			setUploadingImage(false)
		}
	}

	return (
		<div className="flex-1 min-h-0 flex flex-col h-full">
			{/* Chat Header */}
			<div className="px-3 sm:px-5 py-2.5 sm:py-3 border-b border-black/10 md:border-b-[3px] md:border-black bg-white shrink-0 flex items-center justify-between gap-2.5">
				<div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
					{onBack && (
						<button
							type="button"
							onClick={onBack}
							className="md:hidden p-1.5 -ml-1 text-black/70 hover:text-black hover:bg-neutral-100 rounded-full shrink-0 transition-colors"
							aria-label="Back to chat list"
						>
							<ArrowLeft size={18} />
						</button>
					)}
					<div className="size-9 rounded-full border border-black/15 bg-neutral-100 flex items-center justify-center font-black text-xs text-black/60 shrink-0 overflow-hidden">
						{thread.userLogoUrl ? (
							<img
								src={thread.userLogoUrl}
								alt={thread.userName}
								className="w-full h-full object-cover"
							/>
						) : (
							thread.userName.charAt(0).toUpperCase()
						)}
					</div>
					<div className="min-w-0 flex-1">
						<p className="text-xs sm:text-sm font-heading font-black text-black truncate leading-tight">{thread.userName}</p>
						<p className="text-[10px] sm:text-[11px] font-semibold text-black/50 truncate">
							{(thread.chatContext || thread.userRole) ? `${roleLabel(thread.userRole, thread.chatContext)} • ` : ""}{thread.userEmail}
						</p>
					</div>
				</div>

				{thread.botDormant && (
					<button
						type="button"
						onClick={() => resolveMutation.mutate()}
						disabled={resolveMutation.isPending}
						className="shrink-0 px-2.5 py-1 text-[10px] sm:text-xs font-black uppercase rounded-lg border border-green-600 bg-green-50 text-green-700 hover:bg-green-100 transition-colors disabled:opacity-50"
					>
						{resolveMutation.isPending ? "…" : "Mark Resolved"}
					</button>
				)}
			</div>

			{/* Messages Stream */}
			<div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 flex flex-col gap-3">
				{messagesQuery.isLoading ? (
					<p className="text-caption text-text-tertiary text-center">Loading…</p>
				) : messages.length === 0 ? (
					<p className="text-caption text-text-tertiary text-center m-auto">No messages yet.</p>
				) : (
					messages.map((m, idx) => {
						const prevMessage = idx > 0 ? messages[idx - 1] : null
						const showDateDivider = !prevMessage || !isSameDay(prevMessage.createdAt, m.createdAt)
						const isMeetday = m.senderType === "ADMIN" || m.senderType === "BOT"
						const isBot = m.senderType === "BOT"
						const isAdminOwn = m.senderType === "ADMIN"
						const isDeleted = !!m.deletedAt
						const isDarkUserBubble = !isMeetday && (thread.chatContext === "BRAND" || thread.chatContext === "SPACE_PARTNER" || (!thread.chatContext && thread.userRole === "BRAND"))
						const isSystemMessage = m.content?.startsWith("[System]")
						if (isSystemMessage) {
							return (
								<div key={m.id} className="contents">
									{showDateDivider && <ChatDateDivider date={m.createdAt} />}
									<div className="w-full flex justify-center my-1">
										<span className="text-[11px] font-semibold text-text-tertiary bg-white border border-black/10 px-3 py-1 rounded-full shadow-xs">
											{m.content.replace(/^\[System\]\s*/, "")}
										</span>
									</div>
								</div>
							)
						}
						const userRoleLabel = roleLabel(thread.userRole, thread.chatContext)
						const senderLabel = isBot ? "Meetday" : isMeetday ? "Meetday • Admin" : `${thread.userName}${userRoleLabel ? ` • ${userRoleLabel}` : ""}`
						return (
							<div key={m.id} className="contents">
								{showDateDivider && <ChatDateDivider date={m.createdAt} />}
								<div
									id={`msg-${m.id}`}
									className={cn(
										"flex flex-col max-w-[85%] sm:max-w-[75%] md:max-w-[70%] transition-all duration-300 rounded-2xl p-1.5",
										isMeetday ? "self-end items-end" : "self-start items-start",
										highlightedMessageId === m.id && "ring-4 ring-[#EE2C2C] bg-[#FFC940]/40 shadow-xl scale-[1.03] animate-pulse"
									)}
								>
									<div className="flex items-center gap-2 mb-0.5 px-1">
										<span className="text-[10px] font-semibold uppercase tracking-wide text-black/40 font-heading">
											{senderLabel}
										</span>
										<button
											type="button"
											onClick={() => { setEditingMessageId(null); setReplyingTo(m) }}
											className="text-[10px] font-bold text-black/40 hover:text-black transition-colors"
										>
											Reply
										</button>
										{isAdminOwn && m.content && !isDeleted && (
											<button
												type="button"
												onClick={() => handleEditStart(m)}
												className="text-[10px] font-bold text-black/40 hover:text-black transition-colors"
											>
												Edit
											</button>
										)}
										{isAdminOwn && !isDeleted && (
											<button
												type="button"
												onClick={() => handleDelete(m)}
												className="text-[10px] font-bold text-black/40 hover:text-[#EE2C2C] transition-colors"
											>
												Delete
											</button>
										)}
									</div>
									<div
										className={cn(
											"rounded-2xl p-2 sm:p-2.5 text-xs sm:text-body-sm break-words break-all flex flex-col shadow-xs",
											isDeleted && "opacity-90",
											isBot
												? "bg-black text-white rounded-br-xs"
												: isMeetday
													? "bg-neutral-100 text-black rounded-br-xs"
													: thread.userRole === "BRAND"
														? "bg-[#EE2C2C] text-white rounded-bl-xs"
														: thread.userRole === "SPACE_PARTNER" || thread.userRole === "SPACE"
															? "bg-black text-white rounded-bl-xs"
															: "bg-[#FFC940] text-black rounded-bl-xs",
										)}
									>
										{m.replyTo && (
											<button
												type="button"
												onClick={() => handleJumpToMessage(m.replyTo!.id)}
												className={cn(
													"w-full text-left mb-1.5 px-3 py-2 rounded-xl transition-all cursor-pointer block border-l-4 shadow-xs",
													isBot
														? "bg-white/15 hover:bg-white/25 text-white border-white/70"
														: isDarkUserBubble
															? "bg-white/15 hover:bg-white/25 text-white border-white/80"
															: !isMeetday && thread.userRole === "HOST"
																? "bg-black/10 hover:bg-black/15 text-black border-black/40"
																: "bg-white hover:bg-neutral-50 text-black border-[#EE2C2C] border border-black/10"
												)}
												title="Click to jump to message"
											>
												<p className={cn(
													"text-[9px] font-black uppercase tracking-wider",
													(isBot || isDarkUserBubble) ? "text-white/80" : "text-black/60"
												)}>
													↩ Replying to {m.replyTo.senderType === "BOT" ? "Meetday" : m.replyTo.senderType === "ADMIN" ? "Meetday • Admin" : thread.userName}
												</p>
												{m.replyTo.hasMedia && (
													<p className={cn("text-xs font-semibold flex items-center gap-1 my-0.5", (isBot || isDarkUserBubble) ? "text-white/90" : "text-black/70")}>
														📷 Photo
													</p>
												)}
												{m.replyTo.content && (
													<p className={cn("text-xs font-medium break-words whitespace-pre-wrap leading-relaxed mt-0.5", (isBot || isDarkUserBubble) ? "text-white/90" : "text-black/80")}>
														{m.replyTo.content}
													</p>
												)}
											</button>
										)}
										{isDeleted && (
											<div className="flex items-center gap-1.5 text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-lg border border-dashed border-red-200 mb-1 w-fit">
												<span>🗑️</span>
												<span>This message was deleted</span>
											</div>
										)}
										{m.mediaUrl && (
											/* eslint-disable-next-line @next/next/no-img-element */
											<img
												src={m.mediaUrl}
												alt="Shared image"
												onClick={() => setViewingImage(m.mediaUrl!)}
												className="max-w-[220px] max-h-[220px] rounded-xl border border-black/15 object-cover cursor-pointer mb-1 shadow-sm"
											/>
										)}
										{m.content && (
											<div className={cn("px-1 py-0.5", isDeleted && "opacity-80")}>
												<LinkifiedText text={m.content} />
											</div>
										)}
									</div>
									{(m.content || m.mediaUrl) && (
										<div className={cn("flex items-center gap-1 mt-0.5 text-[9px] font-bold text-black/40 px-1", isMeetday ? "justify-end" : "justify-start")}>
											<span title={new Date(m.createdAt).toLocaleString()}>
												{formatMessageTimestamp(m.createdAt)}
											</span>
											{m.editedAt && !isDeleted && <span>(edited)</span>}
											{isMeetday && (() => {
												const isRead = thread.userRole === "BRAND" ? !!m.brandReadAt : !!m.hostReadAt
												return (
													<span className={cn("text-[10px] leading-none font-bold", isRead ? "text-red-500 font-black" : "text-gray-400")}>
														✓✓
													</span>
												)
											})()}
										</div>
									)}
								</div>
							</div>
						)
					})
				)}
				<div ref={bottomRef} />
			</div>

			{/* Input Bar */}
			<div className="p-2 sm:p-3 border-t border-black/10 md:border-t-[3px] md:border-black bg-white flex flex-col gap-2 shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
				{editingMessageId && (
					<div className="flex items-center justify-between px-1">
						<span className="text-[10px] font-black uppercase text-black/40">Editing message</span>
						<button type="button" onClick={handleEditCancel} className="text-[10px] font-bold text-[#EE2C2C] shrink-0">
							Cancel
						</button>
					</div>
				)}
				{replyingTo && !editingMessageId && (
					<div className="flex items-center justify-between gap-2 px-1">
						<div className="min-w-0 pl-2 border-l-2 border-[#EE2C2C]">
							<p className="text-[10px] font-black uppercase text-black/40">
								Replying to {replyingTo.senderType === "BOT" ? "Meetday" : replyingTo.senderType === "ADMIN" ? "Meetday • Admin" : thread.userName}
							</p>
							<p className="text-[11px] font-semibold text-black/60 truncate">
								{replyingTo.content?.trim() ? replyingTo.content : (replyingTo.mediaUrl ? "Photo" : "")}
							</p>
						</div>
						<button type="button" onClick={() => setReplyingTo(null)} className="text-[10px] font-bold text-[#EE2C2C] shrink-0">
							Cancel
						</button>
					</div>
				)}
				<div className="relative flex items-center gap-1.5 sm:gap-2">
					<MentionPicker
						suggestions={mentionSuggestions}
						query={mentionQuery}
						isOpen={isMentionOpen}
						onSelect={handleMentionSelect}
						onClose={() => setIsMentionOpen(false)}
					/>
					<input type="file" accept="image/*" ref={fileInputRef} onChange={handleImagePick} className="hidden" />
					<button
						type="button"
						onClick={() => fileInputRef.current?.click()}
						disabled={uploadingImage || !!editingMessageId}
						className="shrink-0 size-9 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center text-black/70 hover:text-black transition-colors disabled:opacity-50"
						aria-label="Attach image"
					>
						<ImageIcon size={18} />
					</button>
					<EmojiPicker onSelect={emoji => setInput(prev => prev + emoji)} />
					<input
						value={input}
						onChange={e => handleInputChange(e.target.value)}
						onKeyDown={e => {
							if (e.key === "Enter" && !e.shiftKey && input.trim() && !isMentionOpen) {
								e.preventDefault()
								if (editingMessageId) {
									editMutation.mutate({ messageId: editingMessageId, content: input.trim() })
								} else {
									sendMutation.mutate({ content: input.trim(), replyToId: replyingTo?.id })
								}
							}
							if (e.key === "Escape" && editingMessageId) handleEditCancel()
						}}
						placeholder={editingMessageId ? "Edit your message… (Enter to save)" : "Message as Meetday… (type @ to tag)"}
						className="flex-1 min-w-0 rounded-full border border-black/15 focus:border-black bg-neutral-100 focus:bg-white px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium outline-none transition-all"
					/>
					<button
						type="button"
						onClick={() => {
							if (!input.trim()) return
							if (editingMessageId) {
								editMutation.mutate({ messageId: editingMessageId, content: input.trim() })
							} else {
								sendMutation.mutate({ content: input.trim(), replyToId: replyingTo?.id })
							}
						}}
						disabled={sendMutation.isPending || editMutation.isPending || !input.trim()}
						className="h-9 px-3.5 sm:px-4 rounded-full bg-[#EE2C2C] hover:bg-[#D12525] text-white font-black text-xs uppercase tracking-wider disabled:opacity-40 transition-all shrink-0 flex items-center justify-center whitespace-nowrap"
					>
						{sendMutation.isPending || editMutation.isPending ? "…" : editingMessageId ? "Save" : "Send"}
					</button>
				</div>
			</div>

			{viewingImage && <ImageLightbox url={viewingImage} onClose={() => setViewingImage(null)} />}
		</div>
	)
}

// Chat window for a Brand/Community picked from search before any thread exists yet — a
// stripped-down version of MeetdayAdminChatPanel (text-only, no polling, nothing to show) that
// hands off to the real thread view the moment the first message creates it.
function PendingChatPanel({
	target,
	onBack,
	onThreadCreated,
}: {
	target: PendingChatTarget
	onBack?: () => void
	onThreadCreated: (threadId: string) => void
}) {
	const [input, setInput] = useState("")

	const sendMutation = useMutation({
		mutationFn: (content: string) => startMeetdayChatByUser(target.userId, { content }, toMeetdayChatContext(target.userRole)),
		onSuccess: (message) => onThreadCreated(message.threadId),
		onError: () => toast.error("Failed to send message."),
	})

	function handleSend() {
		const content = input.trim()
		if (!content) return
		sendMutation.mutate(content)
	}

	return (
		<div className="flex-1 min-h-0 flex flex-col h-full">
			<div className="px-3 sm:px-5 py-2.5 sm:py-3 border-b border-black/10 md:border-b-[3px] md:border-black bg-white shrink-0 flex items-center gap-2.5">
				{onBack && (
					<button
						type="button"
						onClick={onBack}
						className="md:hidden p-1.5 -ml-1 text-black/70 hover:text-black hover:bg-neutral-100 rounded-full shrink-0 transition-colors"
						aria-label="Back to chat list"
					>
						<ArrowLeft size={18} />
					</button>
				)}
				<div className="size-9 rounded-full border border-black/15 bg-neutral-100 flex items-center justify-center font-black text-xs text-black/60 shrink-0 overflow-hidden">
					{target.userLogoUrl ? (
						<img src={target.userLogoUrl} alt={target.userName} className="w-full h-full object-cover" />
					) : (
						target.userName.charAt(0).toUpperCase()
					)}
				</div>
				<div className="min-w-0 flex-1">
					<p className="text-xs sm:text-sm font-heading font-black text-black truncate leading-tight">{target.userName}</p>
					<p className="text-[10px] sm:text-[11px] font-semibold text-black/50 truncate">
						{roleLabel(target.userRole)} • {target.userEmail}
					</p>
				</div>
			</div>

			<div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 flex flex-col">
				<p className="text-caption text-text-tertiary text-center m-auto">
					No messages yet — send one to start the conversation.
				</p>
			</div>

			<div className="p-2 sm:p-3 border-t border-black/10 md:border-t-[3px] md:border-black bg-white flex items-center gap-1.5 sm:gap-2 shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
				<input
					value={input}
					onChange={e => setInput(e.target.value)}
					onKeyDown={e => {
						if (e.key === "Enter" && !e.shiftKey && input.trim()) {
							e.preventDefault()
							handleSend()
						}
					}}
					placeholder={`Message ${target.userName} as Meetday…`}
					className="flex-1 min-w-0 rounded-full border border-black/15 focus:border-black bg-neutral-100 focus:bg-white px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium outline-none transition-all"
				/>
				<button
					type="button"
					onClick={handleSend}
					disabled={sendMutation.isPending || !input.trim()}
					className="h-9 px-3.5 sm:px-4 rounded-full bg-[#EE2C2C] hover:bg-[#D12525] text-white font-black text-xs uppercase tracking-wider disabled:opacity-40 transition-all shrink-0 flex items-center justify-center whitespace-nowrap"
				>
					{sendMutation.isPending ? "…" : "Send"}
				</button>
			</div>
		</div>
	)
}

// Brand/Community search picker for starting a new admin-initiated support chat — mirrors the
// recipient-search UX already used on the Announcements page.
function NewSupportChatPicker({
	onClose,
	onPick,
}: {
	onClose: () => void
	onPick: (target: PendingChatTarget) => void
}) {
	const [tab, setTab] = useState<"BRAND" | "HOST" | "SPACE">("HOST")
	const [search, setSearch] = useState("")

	const brandsQuery = useQuery({
		queryKey: ["meetday-chat-picker", "brands"],
		queryFn: () => getBrands({ limit: 100 }).then(r => r.brands),
		enabled: tab === "BRAND",
	})
	const hostsQuery = useQuery({
		queryKey: ["meetday-chat-picker", "hosts"],
		queryFn: () => getHosts({ limit: 100 }).then(r => r.hosts),
		enabled: tab === "HOST",
	})
	const spacesQuery = useQuery({
		queryKey: ["meetday-chat-picker", "spaces"],
		queryFn: () => getSpacePartners(),
		enabled: tab === "SPACE",
	})

	const filteredBrands = useMemo(() => {
		const q = search.trim().toLowerCase()
		const list = brandsQuery.data ?? []
		if (!q) return list
		return list.filter((b: Brand) => b.brandName?.toLowerCase().includes(q) || b.user.email?.toLowerCase().includes(q))
	}, [brandsQuery.data, search])

	const filteredHosts = useMemo(() => {
		const q = search.trim().toLowerCase()
		const list = hostsQuery.data ?? []
		if (!q) return list
		return list.filter((h: Host) => h.displayName?.toLowerCase().includes(q) || h.user.email?.toLowerCase().includes(q))
	}, [hostsQuery.data, search])

	const filteredSpaces = useMemo(() => {
		const q = search.trim().toLowerCase()
		const list = spacesQuery.data ?? []
		if (!q) return list
		return list.filter((s: SpacePartnerListItem) => s.businessName?.toLowerCase().includes(q) || s.user.email?.toLowerCase().includes(q))
	}, [spacesQuery.data, search])

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
			<div
				className="w-full max-w-md bg-white border-[3px] border-black rounded-[24px] shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] flex flex-col max-h-[80vh]"
				onClick={e => e.stopPropagation()}
			>
				<div className="flex items-center justify-between px-5 py-4 border-b-[2px] border-black/10 shrink-0">
					<h2 className="font-heading font-black text-lg text-black">New Support Chat</h2>
					<button type="button" onClick={onClose} className="p-1 text-black/50 hover:text-black rounded-full transition-colors">
						<X size={18} />
					</button>
				</div>

				<div className="flex gap-2 px-5 pt-4 shrink-0">
					<button
						type="button"
						onClick={() => setTab("HOST")}
						className={cn(
							"flex-1 py-2 rounded-lg text-xs font-black uppercase tracking-wider border-2 border-black transition-colors",
							tab === "HOST" ? "bg-[#FFC940] text-black" : "bg-white text-black/50 hover:bg-neutral-50",
						)}
					>
						Community
					</button>
					<button
						type="button"
						onClick={() => setTab("BRAND")}
						className={cn(
							"flex-1 py-2 rounded-lg text-xs font-black uppercase tracking-wider border-2 border-black transition-colors",
							tab === "BRAND" ? "bg-[#FFC940] text-black" : "bg-white text-black/50 hover:bg-neutral-50",
						)}
					>
						Brand
					</button>
					<button
						type="button"
						onClick={() => setTab("SPACE")}
						className={cn(
							"flex-1 py-2 rounded-lg text-xs font-black uppercase tracking-wider border-2 border-black transition-colors",
							tab === "SPACE" ? "bg-[#FFC940] text-black" : "bg-white text-black/50 hover:bg-neutral-50",
						)}
					>
						Hubs
					</button>
				</div>

				<div className="px-5 pt-3 shrink-0">
					<div className="relative">
						<Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
						<input
							type="text"
							value={search}
							onChange={e => setSearch(e.target.value)}
							placeholder={tab === "HOST" ? "Search communities by name or email…" : tab === "BRAND" ? "Search brands by name or email…" : "Search hubs by name or email…"}
							className="w-full rounded-xl border-2 border-black bg-white pl-8 pr-3 py-2 text-xs font-semibold outline-none focus:bg-neutral-50 text-black placeholder:text-neutral-400"
						/>
					</div>
				</div>

				<div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-1">
					{tab === "HOST" ? (
						hostsQuery.isLoading ? (
							<p className="text-xs font-semibold text-neutral-500 py-4 text-center">Loading communities…</p>
						) : filteredHosts.length === 0 ? (
							<p className="text-xs font-semibold text-neutral-500 py-4 text-center">No communities found.</p>
						) : (
							filteredHosts.map((h: Host) => (
								<button
									key={h.id}
									type="button"
									onClick={() =>
										onPick({
											userId: h.user.id,
											userName: h.displayName,
											userEmail: h.user.email ?? "",
											userRole: "HOST",
											userLogoUrl: null,
										})
									}
									className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#FFC940]/15 text-left transition-colors"
								>
									<div className="size-8 rounded-full bg-neutral-100 border border-black/10 flex items-center justify-center font-black text-xs text-black/60 shrink-0">
										{h.displayName.charAt(0).toUpperCase()}
									</div>
									<span className="flex flex-col min-w-0 flex-1">
										<span className="text-xs font-bold text-black truncate">{h.displayName}</span>
										<span className="text-[11px] text-neutral-500 truncate">{h.user.email}</span>
									</span>
								</button>
							))
						)
					) : tab === "BRAND" ? (
						brandsQuery.isLoading ? (
							<p className="text-xs font-semibold text-neutral-500 py-4 text-center">Loading brands…</p>
						) : filteredBrands.length === 0 ? (
							<p className="text-xs font-semibold text-neutral-500 py-4 text-center">No brands found.</p>
						) : (
							filteredBrands.map((b: Brand) => (
								<button
									key={b.id}
									type="button"
									onClick={() =>
										onPick({
											userId: b.user.id,
											userName: b.brandName,
											userEmail: b.user.email ?? "",
											userRole: "BRAND",
											userLogoUrl: b.logoUrl,
										})
									}
									className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#FFC940]/15 text-left transition-colors"
								>
									<div className="size-8 rounded-full bg-neutral-100 border border-black/10 flex items-center justify-center font-black text-xs text-black/60 shrink-0 overflow-hidden">
										{b.logoUrl ? (
											<img src={b.logoUrl} alt={b.brandName} className="w-full h-full object-cover" />
										) : (
											b.brandName.charAt(0).toUpperCase()
										)}
									</div>
									<span className="flex flex-col min-w-0 flex-1">
										<span className="text-xs font-bold text-black truncate">{b.brandName}</span>
										<span className="text-[11px] text-neutral-500 truncate">{b.user.email}</span>
									</span>
								</button>
							))
						)
					) : spacesQuery.isLoading ? (
						<p className="text-xs font-semibold text-neutral-500 py-4 text-center">Loading hubs…</p>
					) : filteredSpaces.length === 0 ? (
						<p className="text-xs font-semibold text-neutral-500 py-4 text-center">No hubs found.</p>
					) : (
						filteredSpaces.map((s: SpacePartnerListItem) => (
							<button
								key={s.id}
								type="button"
								onClick={() =>
									onPick({
										userId: s.user.id,
										userName: s.businessName,
										userEmail: s.user.email ?? "",
										userRole: "SPACE_PARTNER",
										userLogoUrl: s.logoUrl,
									})
								}
								className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#FFC940]/15 text-left transition-colors"
							>
								<div className="size-8 rounded-full bg-neutral-100 border border-black/10 flex items-center justify-center font-black text-xs text-black/60 shrink-0 overflow-hidden">
									{s.logoUrl ? (
										<img src={s.logoUrl} alt={s.businessName} className="w-full h-full object-cover" />
									) : (
										s.businessName.charAt(0).toUpperCase()
									)}
								</div>
								<span className="flex flex-col min-w-0 flex-1">
									<span className="text-xs font-bold text-black truncate">{s.businessName}</span>
									<span className="text-[11px] text-neutral-500 truncate">{s.user.email}</span>
								</span>
							</button>
						))
					)}
				</div>
			</div>
		</div>
	)
}
