"use client"

import { useState, useRef, useEffect } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { ArrowLeft, Paperclip, Trash2 } from "lucide-react"
import {
	getBrandCommunityCollaborationChatMessages,
	sendBrandCommunityCollaborationChatMessage,
	deleteBrandCommunityCollaborationChatMessage,
	getBrandCommunityCollaborationDealsArchive,
	type BrandCommunityCollaborationThread,
	type BrandCommunityCollaborationDeal,
	type BrandCommunityCollaborationDealReport,
	type BrandCommunityCollaborationDomain,
} from "@/lib/api/brand-community-collaboration-chats"
import {
	BrandCommunityDealsArchiveView,
	BrandCommunityDealDetailsModal,
	BrandCommunityDealReportModal,
} from "@/components/community/BrandCommunityDealsArchive"
import { ImageLightbox } from "@/components/ui/ImageLightbox"
import { uploadSpaceChatImage } from "@/lib/api/storage"
import { cn, isPdfMediaUrl } from "@/lib/utils"
import { ChatDateDivider } from "@/components/chat/ChatDateDivider"
import { isSameDay, formatMessageTimestamp } from "@/lib/chat-date"

const DOMAIN_LABELS: Record<BrandCommunityCollaborationDomain, string> = {
	SPONSORSHIP: "Sponsorship",
	BRANDED_CONTENT: "Branded Content",
	SAMPLING: "Sampling",
}

export function AdminBrandCommunityChatPanel({
	thread,
	onBack,
}: {
	thread: BrandCommunityCollaborationThread
	onBack?: () => void
}) {
	const queryClient = useQueryClient()
	const [activeSubView, setActiveSubView] = useState<"chat" | "archive">("chat")
	const [inspectingDeal, setInspectingDeal] = useState<BrandCommunityCollaborationDeal | null>(null)
	const [inspectingReport, setInspectingReport] = useState<BrandCommunityCollaborationDealReport | null>(null)
	const [input, setInput] = useState("")
	const [viewingImage, setViewingImage] = useState<string | null>(null)
	const [uploadingImage, setUploadingImage] = useState(false)
	const fileInputRef = useRef<HTMLInputElement>(null)
	const bottomRef = useRef<HTMLDivElement>(null)

	// Fetch messages
	const messagesQuery = useQuery({
		queryKey: ["admin-brand-community-messages", thread.id],
		queryFn: () => getBrandCommunityCollaborationChatMessages(thread.id),
		refetchInterval: 4000,
	})

	// Fetch archive deals
	const dealsArchiveQuery = useQuery({
		queryKey: ["admin-brand-community-deals-archive", thread.id],
		queryFn: () => getBrandCommunityCollaborationDealsArchive(thread.id),
		enabled: activeSubView === "archive",
	})

	const messages = messagesQuery.data?.messages ?? []
	const pastDeals = dealsArchiveQuery.data ?? []

	useEffect(() => {
		if (activeSubView === "chat") {
			bottomRef.current?.scrollIntoView({ behavior: "smooth" })
		}
	}, [messages.length, activeSubView])

	const sendMutation = useMutation({
		mutationFn: (payload: { content?: string; mediaKey?: string }) =>
			sendBrandCommunityCollaborationChatMessage(thread.id, payload),
		onSuccess: () => {
			setInput("")
			void queryClient.invalidateQueries({ queryKey: ["admin-brand-community-messages", thread.id] })
			void queryClient.invalidateQueries({ queryKey: ["admin-brand-community-chats"] })
		},
		onError: () => toast.error("Failed to send message."),
	})

	const deleteMutation = useMutation({
		mutationFn: (messageId: string) => deleteBrandCommunityCollaborationChatMessage(thread.id, messageId),
		onSuccess: () => {
			toast.success("Message deleted.")
			void queryClient.invalidateQueries({ queryKey: ["admin-brand-community-messages", thread.id] })
		},
		onError: () => toast.error("Failed to delete message."),
	})

	async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0]
		if (!file) return
		if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
			toast.error("Only images or PDFs can be attached.")
			return
		}
		if (file.size > 10 * 1024 * 1024) {
			toast.error("File must be under 10 MB.")
			return
		}
		setUploadingImage(true)
		try {
			const key = await uploadSpaceChatImage(file, thread.id)
			sendMutation.mutate({ mediaKey: key })
		} catch {
			toast.error("Upload failed.")
		} finally {
			setUploadingImage(false)
			if (fileInputRef.current) fileInputRef.current.value = ""
		}
	}

	const domain = thread.interestDomain || "SPONSORSHIP"
	const domainLabel = DOMAIN_LABELS[domain] || domain

	const brandLogo = messagesQuery.data?.brandLogoUrl || thread.brandLogoUrl
	const communityLogo = messagesQuery.data?.communityLogoUrl || thread.communityLogoUrl
	const brandName = messagesQuery.data?.brandName || thread.brandName || "Brand"
	const communityName = messagesQuery.data?.communityName || thread.communityName || "Community"

	return (
		<div className="flex flex-col h-full bg-white relative">
			{/* Top Bar */}
			<div className="px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-black/10 md:border-b-[3px] md:border-black flex items-center justify-between gap-2.5 sm:gap-4 shrink-0 bg-white">
				<div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
					{onBack && (
						<button
							onClick={onBack}
							className="md:hidden p-1.5 -ml-1 rounded-full hover:bg-neutral-100 text-black cursor-pointer transition-colors shrink-0"
							aria-label="Back to chat list"
						>
							<ArrowLeft size={18} />
						</button>
					)}
					<div
						className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 cursor-pointer group select-none"
						onClick={() => setActiveSubView((prev) => (prev === "archive" ? "chat" : "archive"))}
						title={activeSubView === "archive" ? "Click to return to chat" : "Click to view past deals archive"}
					>
						{/* Counterpart logos */}
						<div className="flex items-center gap-1.5 shrink-0">
							<div className="size-9 sm:size-10 rounded-xl border-2 border-black bg-white flex items-center justify-center overflow-hidden shadow-xs" title={brandName}>
								{brandLogo ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={brandLogo} alt={brandName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									<span className="font-heading font-black text-xs sm:text-sm text-black">
										{brandName.charAt(0).toUpperCase()}
									</span>
								)}
							</div>
							<span className="text-black/40 font-bold text-xs sm:text-sm">↔</span>
							<div className="size-9 sm:size-10 rounded-xl border-2 border-black bg-[#FFC940] flex items-center justify-center overflow-hidden shadow-xs" title={communityName}>
								{communityLogo ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={communityLogo} alt={communityName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									<span className="font-heading font-black text-xs sm:text-sm text-black">
										{communityName.charAt(0).toUpperCase()}
									</span>
								)}
							</div>
						</div>
						<div className="min-w-0 flex-1">
							<div className="flex items-center gap-2">
								<p className="text-xs sm:text-sm font-black text-black truncate leading-tight group-hover:underline">
									{brandName} ↔ {communityName}
								</p>
								<span
									className={cn(
										"px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shrink-0",
										domain === "SPONSORSHIP" && "bg-[#EE2C2C] text-white",
										domain === "BRANDED_CONTENT" && "bg-[#7C3AED] text-white",
										domain === "SAMPLING" && "bg-[#FFC940] text-black",
									)}
								>
									{domainLabel}
								</span>
							</div>
							<p className="text-[10px] sm:text-xs font-bold text-black/50 truncate">
								{activeSubView === "archive" ? "Viewing Deals Archive • Click name to return to chat" : "Brand Collaboration • Click name to view past deals"}
							</p>
						</div>
					</div>
				</div>
			</div>

			{/* Subview Render */}
			{activeSubView === "archive" ? (
				<BrandCommunityDealsArchiveView
					counterpartName={`${thread.brandName} & ${thread.communityName}`}
					deals={pastDeals}
					loading={dealsArchiveQuery.isLoading}
					onBack={() => setActiveSubView("chat")}
					onViewDeal={(deal) => setInspectingDeal(deal)}
					onViewReport={(report) => setInspectingReport(report)}
				/>
			) : (
				<>
					{/* Messages list */}
					<div className="flex-1 p-3 sm:p-6 overflow-y-auto flex flex-col gap-2.5 sm:gap-3 min-h-0 bg-white">
						{messagesQuery.isLoading ? (
							<p className="text-center py-8 text-xs font-bold text-black/40">Loading messages…</p>
						) : messages.length === 0 ? (
							<p className="text-center py-8 text-xs font-bold text-black/40">No messages yet.</p>
						) : (
							messages.map((m, idx) => {
								const prevMessage = idx > 0 ? messages[idx - 1] : null
								const showDateDivider = !prevMessage || !isSameDay(prevMessage.createdAt, m.createdAt)
								const isAdmin = m.senderType === "ADMIN"
								const isBrand = m.senderType === "REQUESTER"
								const isDeleted = Boolean(m.deletedAt)

								return (
									<div key={m.id} className="contents">
										{showDateDivider && <ChatDateDivider date={m.createdAt} />}
										<div
											className={cn(
												"flex flex-col max-w-[85%] sm:max-w-[75%] md:max-w-[70%] rounded-2xl p-1",
												isAdmin ? "self-end items-end" : "self-start items-start",
											)}
										>
											{/* Role label & delete */}
											<div
												className={cn(
													"flex items-center gap-2 mb-0.5 px-1 select-none",
													isAdmin ? "flex-row-reverse" : "flex-row",
												)}
											>
												{!isAdmin && (
													<div className="size-4 rounded-md border border-black/20 overflow-hidden bg-white shrink-0 flex items-center justify-center">
														{isBrand ? (
															brandLogo ? (
																// eslint-disable-next-line @next/next/no-img-element
																<img src={brandLogo} alt={brandName} className="w-full h-full object-contain p-0.2" />
															) : (
																<span className="text-[7px] font-black text-black">{brandName[0]}</span>
															)
														) : communityLogo ? (
															// eslint-disable-next-line @next/next/no-img-element
															<img src={communityLogo} alt={communityName} className="w-full h-full object-contain p-0.2" />
														) : (
															<span className="text-[7px] font-black text-black">{communityName[0]}</span>
														)}
													</div>
												)}
												<span className="text-[10px] font-bold uppercase tracking-wide text-neutral-400">
													{isAdmin
														? "Meetday Admin"
														: isBrand
															? `${brandName} (Brand)`
															: `${communityName} (Community)`}
												</span>
												{!isDeleted && (
													<button
														type="button"
														onClick={() => {
															if (confirm("Delete this message?")) {
																deleteMutation.mutate(m.id)
															}
														}}
														className="text-neutral-400 hover:text-[#EE2C2C] transition-colors cursor-pointer"
														title="Delete message"
													>
														<Trash2 size={12} />
													</button>
												)}
											</div>

											{/* Message bubble */}
											<div
												className={cn(
													"px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-xs sm:text-sm font-semibold border-2 border-black break-words max-w-full",
													isAdmin
														? "bg-[#FFC940] text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
														: "bg-white text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]",
												)}
											>
												{isDeleted ? (
													<span className="italic text-black/40">This message was deleted</span>
												) : (
													<>
														{m.content && <p className="whitespace-pre-wrap">{m.content}</p>}
														{m.mediaUrl && (
															<div className="mt-2">
																{isPdfMediaUrl(m.mediaUrl) ? (
																	<a
																		href={m.mediaUrl}
																		target="_blank"
																		rel="noopener noreferrer"
																		className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-bold border border-black/20"
																	>
																		📄 View PDF attachment
																	</a>
																) : (
																	// eslint-disable-next-line @next/next/no-img-element
																	<img
																		src={m.mediaUrl}
																		alt="Attached media"
																		onClick={() => setViewingImage(m.mediaUrl!)}
																		className="max-h-60 rounded-lg border border-black/20 cursor-pointer object-cover"
																	/>
																)}
															</div>
														)}
													</>
												)}
											</div>
											<span className="text-[9px] font-bold text-black/40 mt-0.5 px-1" title={new Date(m.createdAt).toLocaleString()}>
												{formatMessageTimestamp(m.createdAt)}
											</span>
										</div>
									</div>
								)
							})
						)}
						<div ref={bottomRef} />
					</div>

					{/* Chat input */}
					<div className="p-2.5 sm:p-3 border-t border-black/10 md:border-t-[3px] md:border-black bg-white shrink-0">
						<form
							onSubmit={(e) => {
								e.preventDefault()
								if (!input.trim() || sendMutation.isPending) return
								sendMutation.mutate({ content: input.trim() })
							}}
							className="flex items-center gap-2"
						>
							<input
								ref={fileInputRef}
								type="file"
								accept="image/*,application/pdf"
								className="hidden"
								onChange={handleFileSelect}
							/>
							<button
								type="button"
								onClick={() => fileInputRef.current?.click()}
								disabled={uploadingImage || sendMutation.isPending}
								className="p-2 sm:p-2.5 rounded-xl border-2 border-black hover:bg-neutral-100 text-black cursor-pointer transition-colors disabled:opacity-50 shrink-0"
								title="Attach image or PDF"
							>
								<Paperclip size={16} />
							</button>
							<input
								value={input}
								onChange={(e) => setInput(e.target.value)}
								placeholder="Send a message as Meetday…"
								className="flex-1 px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold rounded-xl border-2 border-black bg-white placeholder:text-black/40 focus:outline-none"
							/>
							<button
								type="submit"
								disabled={!input.trim() || sendMutation.isPending}
								className="px-4 py-2 sm:py-2.5 rounded-xl border-2 border-black bg-[#FFC940] hover:bg-[#ffbe1a] text-black font-black text-xs sm:text-sm shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] transition-all disabled:opacity-50 shrink-0 cursor-pointer"
							>
								Send
							</button>
						</form>
					</div>
				</>
			)}

			{/* Lightbox */}
			{viewingImage && (
				<ImageLightbox
					url={viewingImage}
					onClose={() => setViewingImage(null)}
				/>
			)}

			{/* Modals for Inspecting Historical Deal / Report */}
			{inspectingDeal && (
				<BrandCommunityDealDetailsModal
					deal={inspectingDeal}
					onClose={() => setInspectingDeal(null)}
				/>
			)}

			{inspectingReport && (
				<BrandCommunityDealReportModal
					report={inspectingReport}
					onClose={() => setInspectingReport(null)}
				/>
			)}
		</div>
	)
}
