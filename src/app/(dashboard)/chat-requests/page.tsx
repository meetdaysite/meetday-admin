"use client"

import { useState, useMemo, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
	Clock,
	RotateCw,
	Search,
	X,
	ArrowRight,
	Inbox,
	Eye,
	CheckCircle2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { getThreadSortTime } from "@/lib/chat-date"
import PageHeader from "@/components/ui/PageHeader"
import { Button } from "@/components/ui/Button"
import {
	getSponsorshipChats,
	getSponsorshipChatMessages,
	type SponsorshipChatThread,
} from "@/lib/api/sponsorship-chats"
import {
	getSpaceChats,
	getSpaceChatMessages,
	type SpaceChatThread,
} from "@/lib/api/space-chats"
import {
	getBrandCommunityCollaborationChats,
	getBrandCommunityCollaborationChatMessages,
	type BrandCommunityCollaborationThread,
} from "@/lib/api/brand-community-collaboration-chats"
import {
	getCommunityCollaborationChats,
	getCommunityCollaborationChatMessages,
	type CommunityCollaborationChatThread,
} from "@/lib/api/community-collaboration-chats"
import { Drawer } from "@/components/ui/drawer"

const POLL_MS = 8000

function formatDateTime(iso: string | null) {
	if (!iso) return "—"
	return new Date(iso).toLocaleString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

function timeAgo(iso: string | null) {
	if (!iso) return ""
	const diffMs = Date.now() - new Date(iso).getTime()
	const mins = Math.floor(diffMs / 60000)
	if (mins < 1) return "just now"
	if (mins < 60) return `${mins}m ago`
	const hours = Math.floor(mins / 60)
	if (hours < 24) return `${hours}h ago`
	const days = Math.floor(hours / 24)
	return `${days}d ago`
}

type MainTab = "SPONSORSHIP" | "CAMPAIGN" | "COMMUNITY" | "SPACES"
type SpaceSubTab = "BRAND" | "COMMUNITY"
type CommunitySubTab = "BRAND" | "COMMUNITY"

function SponsorshipRequestDetailDrawer({
	thread,
	onClose,
}: {
	thread: SponsorshipChatThread
	onClose: () => void
}) {
	const messagesQuery = useQuery({
		queryKey: ["admin-sponsorship-chat-messages", thread.id],
		queryFn: () => getSponsorshipChatMessages(thread.id),
	})
	const messages = messagesQuery.data?.messages ?? []

	const isCampaign = thread.type === "CAMPAIGN" || Boolean(thread.campaignId)

	const senderName = thread.senderName ?? (isCampaign ? thread.communityName : thread.brandName)
	const senderRole = thread.senderRole ?? (isCampaign ? "HOST" : "BRAND")
	const senderLogoUrl = thread.senderLogoUrl ?? (isCampaign ? thread.communityLogoUrl : thread.brandLogoUrl)

	const receiverName = thread.receiverName ?? (isCampaign ? thread.brandName : thread.communityName)
	const receiverRole = thread.receiverRole ?? (isCampaign ? "BRAND" : "HOST")
	const receiverLogoUrl = thread.receiverLogoUrl ?? (isCampaign ? thread.brandLogoUrl : thread.communityLogoUrl)

	const targetTitle = thread.targetName || (isCampaign ? thread.campaignName : thread.proposalName) || "—"

	return (
		<Drawer
			open={true}
			onClose={onClose}
			title={isCampaign ? "Campaign Application" : "Sponsorship Request"}
			description={`Requested on ${formatDateTime(thread.createdAt)}`}
			width="max-w-lg"
		>
			<div className="space-y-5 p-6 text-body-sm">
				{/* Sender & Receiver Card */}
				<div className="rounded-2xl border-[2px] border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
					<div className="flex items-center justify-between">
						<span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
							Connection Request
						</span>
						<span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-full border border-amber-200">
							<Clock className="size-3" />
							<span>Pending Acceptance</span>
						</span>
					</div>

					<div className="flex items-center justify-between gap-3 pt-1">
						{/* Sender */}
						<div className="flex items-center gap-2.5 min-w-0">
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{senderLogoUrl ? (
									<img src={senderLogoUrl} alt={senderName ?? "Sender"} className="w-full h-full object-cover" />
								) : (
									(senderName ?? "S").charAt(0).toUpperCase()
								)}
							</div>
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									{senderRole === "BRAND" ? "Brand (Sender)" : "Community (Applicant)"}
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{senderName}</p>
							</div>
						</div>

						{/* Direction */}
						<div className="size-8 rounded-full bg-neutral-200/80 text-neutral-600 flex items-center justify-center shrink-0">
							<ArrowRight className="size-4" />
						</div>

						{/* Receiver */}
						<div className="flex items-center gap-2.5 min-w-0 justify-end text-right">
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									{receiverRole === "BRAND" ? "Brand (Recipient)" : receiverRole === "SPACE" ? "Space (Recipient)" : "Community (Recipient)"}
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{receiverName}</p>
							</div>
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{receiverLogoUrl ? (
									<img src={receiverLogoUrl} alt={receiverName ?? "Receiver"} className="w-full h-full object-cover" />
								) : (
									(receiverName ?? "R").charAt(0).toUpperCase()
								)}
							</div>
						</div>
					</div>
				</div>

				{/* Target Campaign / Proposal */}
				<div className="rounded-xl border border-border-default bg-white p-4 space-y-1">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						{isCampaign ? "Target Campaign" : "Target Proposal"}
					</p>
					<p className="text-body-md font-bold text-text-primary">
						{targetTitle}
					</p>
				</div>

				{/* Initial Messages / Pitch */}
				<div className="space-y-2">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						Message History ({messages.length})
					</p>
					{messagesQuery.isLoading ? (
						<p className="text-caption text-text-tertiary py-4 text-center">Loading message history…</p>
					) : messages.length === 0 ? (
						<div className="rounded-xl border border-border-subtle bg-neutral-50 p-4 text-center text-caption text-text-tertiary">
							No introductory messages sent with this request.
						</div>
					) : (
						<div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
							{messages.map((m) => (
								<div key={m.id} className="rounded-xl border border-border-default bg-white p-3 space-y-1">
									<div className="flex items-center justify-between text-caption text-text-tertiary">
										<span className="font-semibold text-text-primary">{m.senderType}</span>
										<span>{formatDateTime(m.createdAt)}</span>
									</div>
									<p className="text-body-sm text-text-primary whitespace-pre-wrap">{m.content}</p>
								</div>
							))}
						</div>
					)}
				</div>

				{/* Info note */}
				<div className="rounded-xl bg-blue-50 border border-blue-200/80 p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
					<CheckCircle2 className="size-4 text-blue-600 shrink-0 mt-0.5" />
					<p>
						Once accepted by the recipient, this chat automatically transitions into <strong>Ongoing Chats</strong> where live multi-party messaging and deal locking occur.
					</p>
				</div>
			</div>
		</Drawer>
	)
}

function BrandCommunityRequestDetailDrawer({
	thread,
	onClose,
}: {
	thread: BrandCommunityCollaborationThread
	onClose: () => void
}) {
	const messagesQuery = useQuery({
		queryKey: ["admin-brand-community-messages", thread.id],
		queryFn: () => getBrandCommunityCollaborationChatMessages(thread.id),
	})
	const messages = messagesQuery.data?.messages ?? []

	const domain = thread.interestDomain || "SPONSORSHIP"
	const domainLabel =
		domain === "BRANDED_CONTENT" ? "Branded Content" : domain === "SAMPLING" ? "Sampling" : "Sponsorship"

	return (
		<Drawer
			open={true}
			onClose={onClose}
			title="Brand Collaboration Request"
			description={`Requested on ${formatDateTime(thread.createdAt)}`}
			width="max-w-lg"
		>
			<div className="space-y-5 p-6 text-body-sm">
				{/* Sender & Receiver Card */}
				<div className="rounded-2xl border-[2px] border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
					<div className="flex items-center justify-between">
						<span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
							Connection Request
						</span>
						<span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-full border border-amber-200">
							<Clock className="size-3" />
							<span>Pending Acceptance</span>
						</span>
					</div>

					<div className="flex items-center justify-between gap-3 pt-1">
						{/* Sender (Brand) */}
						<div className="flex items-center gap-2.5 min-w-0">
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{thread.brandLogoUrl ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={thread.brandLogoUrl} alt={thread.brandName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									(thread.brandName ?? "B").charAt(0).toUpperCase()
								)}
							</div>
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									Brand (Sender)
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{thread.brandName}</p>
							</div>
						</div>

						{/* Direction */}
						<div className="size-8 rounded-full bg-neutral-200/80 text-neutral-600 flex items-center justify-center shrink-0">
							<ArrowRight className="size-4" />
						</div>

						{/* Receiver (Community) */}
						<div className="flex items-center gap-2.5 min-w-0 justify-end text-right">
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									Community (Recipient)
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{thread.communityName}</p>
							</div>
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{thread.communityLogoUrl ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={thread.communityLogoUrl} alt={thread.communityName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									(thread.communityName ?? "C").charAt(0).toUpperCase()
								)}
							</div>
						</div>
					</div>
				</div>

				{/* Category Details */}
				<div className="rounded-xl border border-border-default bg-white p-4 space-y-1">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						Collaboration Category
					</p>
					<div className="flex items-center gap-2">
						<span
							className={cn(
								"px-2.5 py-0.5 rounded text-xs font-black uppercase tracking-wider",
								domain === "SPONSORSHIP" && "bg-[#EE2C2C] text-white",
								domain === "BRANDED_CONTENT" && "bg-[#7C3AED] text-white",
								domain === "SAMPLING" && "bg-[#FFC940] text-black",
							)}
						>
							{domainLabel}
						</span>
						<span className="text-xs text-text-secondary font-medium">Brand Collaboration</span>
					</div>
				</div>

				{/* Initial Messages / Pitch */}
				<div className="space-y-2">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						Message History ({messages.length})
					</p>
					{messagesQuery.isLoading ? (
						<p className="text-caption text-text-tertiary py-4 text-center">Loading message history…</p>
					) : messages.length === 0 ? (
						<div className="rounded-xl border border-border-subtle bg-neutral-50 p-4 text-center text-caption text-text-tertiary">
							No introductory messages sent with this request.
						</div>
					) : (
						<div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
							{messages.map((m) => (
								<div key={m.id} className="rounded-xl border border-border-default bg-white p-3 space-y-1">
									<div className="flex items-center justify-between text-caption text-text-tertiary">
										<span className="font-semibold text-text-primary">{m.senderType}</span>
										<span>{formatDateTime(m.createdAt)}</span>
									</div>
									<p className="text-body-sm text-text-primary whitespace-pre-wrap">{m.content}</p>
								</div>
							))}
						</div>
					)}
				</div>

				{/* Info note */}
				<div className="rounded-xl bg-blue-50 border border-blue-200/80 p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
					<CheckCircle2 className="size-4 text-blue-600 shrink-0 mt-0.5" />
					<p>
						Once accepted by the Community, this chat automatically transitions into <strong>Ongoing Chats</strong> under <strong>Community &gt; Brand</strong>.
					</p>
				</div>
			</div>
		</Drawer>
	)
}

function CommunityCollabRequestDetailDrawer({
	thread,
	onClose,
}: {
	thread: CommunityCollaborationChatThread
	onClose: () => void
}) {
	const messagesQuery = useQuery({
		queryKey: ["admin-community-collab-messages", thread.id],
		queryFn: () => getCommunityCollaborationChatMessages(thread.id),
	})
	const messages = messagesQuery.data?.messages ?? []

	return (
		<Drawer
			open={true}
			onClose={onClose}
			title="Community Collaboration Request"
			description={`Requested on ${formatDateTime(thread.createdAt)}`}
			width="max-w-lg"
		>
			<div className="space-y-5 p-6 text-body-sm">
				{/* Sender & Receiver Card */}
				<div className="rounded-2xl border-[2px] border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
					<div className="flex items-center justify-between">
						<span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
							Connection Request
						</span>
						<span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-full border border-amber-200">
							<Clock className="size-3" />
							<span>Pending Acceptance</span>
						</span>
					</div>

					<div className="flex items-center justify-between gap-3 pt-1">
						{/* Sender (Community) */}
						<div className="flex items-center gap-2.5 min-w-0">
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{thread.requesterLogoUrl ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={thread.requesterLogoUrl} alt={thread.requesterCommunityName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									(thread.requesterCommunityName ?? "C").charAt(0).toUpperCase()
								)}
							</div>
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									Community (Sender)
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{thread.requesterCommunityName}</p>
							</div>
						</div>

						{/* Direction */}
						<div className="size-8 rounded-full bg-neutral-200/80 text-neutral-600 flex items-center justify-center shrink-0">
							<ArrowRight className="size-4" />
						</div>

						{/* Receiver (Community) */}
						<div className="flex items-center gap-2.5 min-w-0 justify-end text-right">
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									Community (Recipient)
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{thread.targetCommunityName}</p>
							</div>
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{thread.targetLogoUrl ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={thread.targetLogoUrl} alt={thread.targetCommunityName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									(thread.targetCommunityName ?? "C").charAt(0).toUpperCase()
								)}
							</div>
						</div>
					</div>
				</div>

				{/* Target Details */}
				<div className="rounded-xl border border-border-default bg-white p-4 space-y-1">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						Collaboration Type
					</p>
					<p className="text-body-md font-bold text-text-primary">
						Community ↔ Community Partnership
					</p>
				</div>

				{/* Initial Messages / Pitch */}
				<div className="space-y-2">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						Message History ({messages.length})
					</p>
					{messagesQuery.isLoading ? (
						<p className="text-caption text-text-tertiary py-4 text-center">Loading message history…</p>
					) : messages.length === 0 ? (
						<div className="rounded-xl border border-border-subtle bg-neutral-50 p-4 text-center text-caption text-text-tertiary">
							{thread.lastMessagePreview || "No introductory messages sent with this request."}
						</div>
					) : (
						<div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
							{messages.map((m) => (
								<div key={m.id} className="rounded-xl border border-border-default bg-white p-3 space-y-1">
									<div className="flex items-center justify-between text-caption text-text-tertiary">
										<span className="font-semibold text-text-primary">{m.senderType}</span>
										<span>{formatDateTime(m.createdAt)}</span>
									</div>
									<p className="text-body-sm text-text-primary whitespace-pre-wrap">{m.content}</p>
								</div>
							))}
						</div>
					)}
				</div>

				{/* Info note */}
				<div className="rounded-xl bg-blue-50 border border-blue-200/80 p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
					<CheckCircle2 className="size-4 text-blue-600 shrink-0 mt-0.5" />
					<p>
						Once accepted by the Community, this chat automatically transitions into <strong>Ongoing Chats</strong> under <strong>Community &gt; Community</strong>.
					</p>
				</div>
			</div>
		</Drawer>
	)
}

function SpaceRequestDetailDrawer({
	thread,
	onClose,
}: {
	thread: SpaceChatThread
	onClose: () => void
}) {
	const messagesQuery = useQuery({
		queryKey: ["admin-space-chat-messages", thread.id],
		queryFn: () => getSpaceChatMessages(thread.id),
	})
	const messages = messagesQuery.data?.messages ?? []

	return (
		<Drawer
			open={true}
			onClose={onClose}
			title="Space Interest Request"
			description={`Requested on ${formatDateTime(thread.createdAt)}`}
			width="max-w-lg"
		>
			<div className="space-y-5 p-6 text-body-sm">
				{/* Sender & Receiver Card */}
				<div className="rounded-2xl border-[2px] border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
					<div className="flex items-center justify-between">
						<span className="text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
							Connection Request
						</span>
						<span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-full border border-amber-200">
							<Clock className="size-3" />
							<span>Pending Acceptance</span>
						</span>
					</div>

					<div className="flex items-center justify-between gap-3 pt-1">
						{/* Sender (Brand or Community) */}
						<div className="flex items-center gap-2.5 min-w-0">
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{thread.requesterLogoUrl ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={thread.requesterLogoUrl} alt={thread.requesterName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									thread.requesterName.charAt(0).toUpperCase()
								)}
							</div>
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									{thread.requesterType === "BRAND" ? "Brand (Requester)" : "Community (Requester)"}
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{thread.requesterName}</p>
							</div>
						</div>

						{/* Direction */}
						<div className="size-8 rounded-full bg-neutral-200/80 text-neutral-600 flex items-center justify-center shrink-0">
							<ArrowRight className="size-4" />
						</div>

						{/* Receiver (Community Space) */}
						<div className="flex items-center gap-2.5 min-w-0 justify-end text-right">
							<div className="min-w-0">
								<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
									Space (Recipient)
								</p>
								<p className="font-bold text-text-primary text-body-sm truncate">{thread.spaceName}</p>
							</div>
							<div className="size-10 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs">
								{thread.spaceLogoUrl ? (
									// eslint-disable-next-line @next/next/no-img-element
									<img src={thread.spaceLogoUrl} alt={thread.spaceName} className="w-full h-full object-contain p-0.5 bg-white" />
								) : (
									thread.spaceName.charAt(0).toUpperCase()
								)}
							</div>
						</div>
					</div>
				</div>

				{/* Target Community Space */}
				<div className="rounded-xl border border-border-default bg-white p-4 space-y-1">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						Target Community Space
					</p>
					<p className="text-body-md font-bold text-text-primary">
						{thread.spaceName}
					</p>
				</div>

				{/* Initial Messages / Pitch */}
				<div className="space-y-2">
					<p className="text-caption font-bold text-text-tertiary uppercase tracking-wider">
						Message History ({messages.length})
					</p>
					{messagesQuery.isLoading ? (
						<p className="text-caption text-text-tertiary py-4 text-center">Loading message history…</p>
					) : messages.length === 0 ? (
						<div className="rounded-xl border border-border-subtle bg-neutral-50 p-4 text-center text-caption text-text-tertiary">
							No introductory messages sent with this request.
						</div>
					) : (
						<div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
							{messages.map((m) => (
								<div key={m.id} className="rounded-xl border border-border-default bg-white p-3 space-y-1">
									<div className="flex items-center justify-between text-caption text-text-tertiary">
										<span className="font-semibold text-text-primary">{m.senderType}</span>
										<span>{formatDateTime(m.createdAt)}</span>
									</div>
									<p className="text-body-sm text-text-primary whitespace-pre-wrap">{m.content}</p>
								</div>
							))}
						</div>
					)}
				</div>

				{/* Info note */}
				<div className="rounded-xl bg-blue-50 border border-blue-200/80 p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
					<CheckCircle2 className="size-4 text-blue-600 shrink-0 mt-0.5" />
					<p>
						Once accepted by the Hub partner, this chat automatically transitions into <strong>Ongoing Chats</strong> under <strong>Hubs</strong>.
					</p>
				</div>
			</div>
		</Drawer>
	)
}

function ChatRequestsContent() {
	const queryClient = useQueryClient()
	const searchParams = useSearchParams()
	const tabParam = searchParams.get("tab")?.toUpperCase()
	const initialTab: MainTab =
		tabParam === "CAMPAIGN"
			? "CAMPAIGN"
			: tabParam === "COMMUNITY"
				? "COMMUNITY"
				: tabParam === "SPACES" || tabParam === "SPACE"
					? "SPACES"
					: "SPONSORSHIP"

	const [activeTab, setActiveTab] = useState<MainTab>(initialTab)
	const [spaceSubTab, setSpaceSubTab] = useState<SpaceSubTab>("BRAND")
	const [communitySubTab, setCommunitySubTab] = useState<CommunitySubTab>("BRAND")
	const [searchQuery, setSearchQuery] = useState("")
	const [inspectSponsorshipThread, setInspectSponsorshipThread] = useState<SponsorshipChatThread | null>(null)
	const [inspectSpaceThread, setInspectSpaceThread] = useState<SpaceChatThread | null>(null)
	const [inspectBrandCommunityThread, setInspectBrandCommunityThread] = useState<BrandCommunityCollaborationThread | null>(null)
	const [inspectCommunityCollabThread, setInspectCommunityCollabThread] = useState<CommunityCollaborationChatThread | null>(null)

	// Fetch all pending sponsorship/campaign requests
	const requestsQuery = useQuery({
		queryKey: ["admin-sponsorship-chat-requests"],
		queryFn: () => getSponsorshipChats("REQUESTED"),
		refetchInterval: POLL_MS,
	})

	// Fetch all pending space requests
	const spaceRequestsQuery = useQuery({
		queryKey: ["admin-space-chat-requests"],
		queryFn: () => getSpaceChats("REQUESTED"),
		refetchInterval: POLL_MS,
	})

	// Fetch all pending brand-community requests
	const brandCommunityRequestsQuery = useQuery({
		queryKey: ["admin-brand-community-chat-requests"],
		queryFn: () => getBrandCommunityCollaborationChats("REQUESTED"),
		refetchInterval: POLL_MS,
	})

	// Fetch all pending community-community requests
	const communityCollabRequestsQuery = useQuery({
		queryKey: ["admin-community-collab-chat-requests"],
		queryFn: () => getCommunityCollaborationChats("REQUESTED"),
		refetchInterval: POLL_MS,
	})

	const allSponsorshipRequests = requestsQuery.data ?? []
	const allSpaceRequests = spaceRequestsQuery.data ?? []
	const allBrandCommunityRequests = brandCommunityRequestsQuery.data ?? []
	const allCommunityCollabRequests = communityCollabRequestsQuery.data ?? []

	// Counts
	const sponsorshipCount = allSponsorshipRequests.filter(
		(t) => !(t.type === "CAMPAIGN" || Boolean(t.campaignId) || (!t.proposalId && !t.proposalName && Boolean(t.campaignName)))
	).length

	const campaignCount = allSponsorshipRequests.filter(
		(t) => t.type === "CAMPAIGN" || Boolean(t.campaignId) || (!t.proposalId && !t.proposalName && Boolean(t.campaignName))
	).length

	const spacesCount = allSpaceRequests.length
	const spacesBrandCount = allSpaceRequests.filter((t) => t.requesterType === "BRAND").length
	const spacesCommunityCount = allSpaceRequests.filter((t) => t.requesterType === "COMMUNITY").length

	const communityBrandCount = allBrandCommunityRequests.length
	const communityCollabCount = allCommunityCollabRequests.length
	const communityTotalCount = communityBrandCount + communityCollabCount

	// Categorize into Sponsorships vs Campaigns
	const tabSponsorshipRequests = useMemo(() => {
		return allSponsorshipRequests.filter((t) => {
			const isCampaign = t.type === "CAMPAIGN" || Boolean(t.campaignId) || (!t.proposalId && !t.proposalName && Boolean(t.campaignName))
			return activeTab === "CAMPAIGN" ? isCampaign : !isCampaign
		})
	}, [allSponsorshipRequests, activeTab])

	// Filter sponsorship by search query
	const filteredSponsorshipRequests = useMemo(() => {
		return tabSponsorshipRequests
			.filter((t) => {
				if (!searchQuery.trim()) return true
				const q = searchQuery.toLowerCase()
				return (
					t.brandName?.toLowerCase().includes(q) ||
					t.communityName?.toLowerCase().includes(q) ||
					(t.senderName && t.senderName.toLowerCase().includes(q)) ||
					(t.receiverName && t.receiverName.toLowerCase().includes(q)) ||
					(t.proposalName && t.proposalName.toLowerCase().includes(q)) ||
					(t.campaignName && t.campaignName.toLowerCase().includes(q)) ||
					(t.targetName && t.targetName.toLowerCase().includes(q))
				)
			})
			.sort((a, b) => getThreadSortTime(b) - getThreadSortTime(a))
	}, [tabSponsorshipRequests, searchQuery])

	// Filter space by sub-tab and search query
	const filteredSpaceRequests = useMemo(() => {
		return allSpaceRequests
			.filter((t) => t.requesterType === spaceSubTab)
			.filter((t) => {
				if (!searchQuery.trim()) return true
				const q = searchQuery.toLowerCase()
				return t.spaceName?.toLowerCase().includes(q) || t.requesterName?.toLowerCase().includes(q)
			})
			.sort((a, b) => getThreadSortTime(b) - getThreadSortTime(a))
	}, [allSpaceRequests, spaceSubTab, searchQuery])

	// Filter brand-community requests by search query
	const filteredBrandCommunityRequests = useMemo(() => {
		return allBrandCommunityRequests
			.filter((t) => {
				if (!searchQuery.trim()) return true
				const q = searchQuery.toLowerCase()
				return (
					t.brandName?.toLowerCase().includes(q) ||
					t.communityName?.toLowerCase().includes(q) ||
					t.interestDomain?.toLowerCase().includes(q)
				)
			})
			.sort((a, b) => getThreadSortTime(b) - getThreadSortTime(a))
	}, [allBrandCommunityRequests, searchQuery])

	// Filter community-community requests by search query
	const filteredCommunityCollabRequests = useMemo(() => {
		return allCommunityCollabRequests
			.filter((t) => {
				if (!searchQuery.trim()) return true
				const q = searchQuery.toLowerCase()
				return (
					t.requesterCommunityName?.toLowerCase().includes(q) ||
					t.targetCommunityName?.toLowerCase().includes(q) ||
					t.lastMessagePreview?.toLowerCase().includes(q)
				)
			})
			.sort((a, b) => getThreadSortTime(b) - getThreadSortTime(a))
	}, [allCommunityCollabRequests, searchQuery])

	const isAnyFetching =
		requestsQuery.isFetching ||
		spaceRequestsQuery.isFetching ||
		brandCommunityRequestsQuery.isFetching ||
		communityCollabRequestsQuery.isFetching

	return (
		<div className="p-6 space-y-5 max-w-7xl mx-auto w-full">
			{/* Page Header */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
				<div>
					<h1 className="text-xl font-bold text-text-primary tracking-tight">Chat Requests</h1>
					<p className="text-xs text-text-secondary mt-0.5">
						Inbound connection requests between Communities, Brands, and Space Partners awaiting acceptance.
					</p>
				</div>
				<div className="flex items-center gap-2 shrink-0">
					<Button
						variant="secondary"
						size="sm"
						onClick={() => {
							queryClient.invalidateQueries({ queryKey: ["admin-sponsorship-chat-requests"] })
							queryClient.invalidateQueries({ queryKey: ["admin-space-chat-requests"] })
							queryClient.invalidateQueries({ queryKey: ["admin-brand-community-chat-requests"] })
							queryClient.invalidateQueries({ queryKey: ["admin-community-collab-chat-requests"] })
						}}
						disabled={isAnyFetching}
						leftIcon={<RotateCw className={cn("size-3.5", isAnyFetching && "animate-spin")} />}
					>
						Refresh
					</Button>
				</div>
			</div>

			{/* Main Card Container */}
			<div className="border border-border-default rounded-action overflow-hidden bg-surface-card w-full">
				{/* Main Tabs & Search Toolbar */}
				<div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between border-b border-border-default bg-neutral-50/60 px-4 py-2.5 gap-3 w-full">
					{/* Main Tabs: Sponsorships, Campaigns, Community, Hubs */}
					<div className="flex items-center gap-1.5 flex-wrap">
						{(
							[
								{ key: "SPONSORSHIP", label: "Sponsorships", count: sponsorshipCount },
								{ key: "CAMPAIGN", label: "Campaigns", count: campaignCount },
								{ key: "COMMUNITY", label: "Community", count: communityTotalCount },
								{ key: "SPACES", label: "Hubs", count: spacesCount },
							] as const
						).map((tab) => {
							const isActive = activeTab === tab.key
							return (
								<button
									key={tab.key}
									onClick={() => setActiveTab(tab.key)}
									className={cn(
										"inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer",
										isActive
											? "bg-[#FFC940] text-black border border-black/80 shadow-2xs"
											: "bg-white text-text-secondary hover:text-text-primary hover:bg-neutral-100/80 border border-border-default",
									)}
								>
									<span>{tab.label}</span>
									<span className={cn(
										"px-1.5 py-0.2 rounded-full text-[10px] font-black",
										isActive ? "bg-black text-white" : "bg-neutral-200 text-neutral-700",
									)}>
										{tab.count}
									</span>
								</button>
							)
						})}
					</div>

					{/* Search Box */}
					<div className="relative">
						<Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-text-tertiary pointer-events-none" />
						<input
							type="text"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							placeholder={
								activeTab === "COMMUNITY"
									? `Search ${communitySubTab === "BRAND" ? "brand" : "community"} collaboration requests…`
									: activeTab === "SPACES"
										? `Search ${spaceSubTab === "BRAND" ? "brand" : "community"} hub requests…`
										: activeTab === "SPONSORSHIP"
											? "Search sender, proposal…"
											: "Search applicant, campaign…"
							}
							className="pl-8 pr-7 py-1 text-xs rounded-md border border-border-default bg-white text-text-primary placeholder:text-text-muted focus:outline-none focus:border-border-focused w-full sm:w-64"
						/>
						{searchQuery && (
							<button
								onClick={() => setSearchQuery("")}
								className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
							>
								<X className="size-3" />
							</button>
						)}
					</div>
				</div>

				{/* Community Sub-tabs (Brand / Community) */}
				{activeTab === "COMMUNITY" && (
					<div className="flex items-center gap-2 border-b border-border-default bg-neutral-100/60 px-4 py-2">
						{(
							[
								{ key: "BRAND", label: "Brand", count: communityBrandCount },
								{ key: "COMMUNITY", label: "Community", count: communityCollabCount },
							] as const
						).map((sub) => {
							const isSubActive = communitySubTab === sub.key
							return (
								<button
									key={sub.key}
									onClick={() => setCommunitySubTab(sub.key)}
									className={cn(
										"inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer",
										isSubActive
											? "bg-black text-white shadow-xs"
											: "bg-white text-neutral-600 hover:text-black border border-neutral-200",
									)}
								>
									<span>{sub.label}</span>
									<span className={cn(
										"px-1.5 py-0.2 rounded-full text-[9px] font-black",
										isSubActive ? "bg-[#FFC940] text-black" : "bg-neutral-100 text-neutral-600",
									)}>
										{sub.count}
									</span>
								</button>
							)
						})}
					</div>
				)}

				{/* Hubs Sub-tabs (Brand / Community) */}
				{activeTab === "SPACES" && (
					<div className="flex items-center gap-2 border-b border-border-default bg-neutral-100/60 px-4 py-2">
						{(
							[
								{ key: "BRAND", label: "Brand Requests", count: spacesBrandCount },
								{ key: "COMMUNITY", label: "Community Requests", count: spacesCommunityCount },
							] as const
						).map((sub) => {
							const isSubActive = spaceSubTab === sub.key
							return (
								<button
									key={sub.key}
									onClick={() => setSpaceSubTab(sub.key)}
									className={cn(
										"inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer",
										isSubActive
											? "bg-black text-white shadow-xs"
											: "bg-white text-neutral-600 hover:text-black border border-neutral-200",
									)}
								>
									<span>{sub.label}</span>
									<span className={cn(
										"px-1.5 py-0.2 rounded-full text-[9px] font-black",
										isSubActive ? "bg-[#FFC940] text-black" : "bg-neutral-100 text-neutral-600",
									)}>
										{sub.count}
									</span>
								</button>
							)
						})}
					</div>
				)}

				{/* Table / List View */}
				<div className="overflow-x-auto w-full">
					{activeTab === "COMMUNITY" ? (
						communitySubTab === "BRAND" ? (
							<table className="w-full min-w-full text-left table-auto">
								<thead>
									<tr className="border-b border-border-default text-caption text-text-tertiary bg-neutral-50/40">
										<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent By (Brand)</th>
										<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent To (Community)</th>
										<th className="px-4 py-2.5 font-semibold min-w-[200px]">Collaboration Category</th>
										<th className="px-4 py-2.5 font-semibold min-w-[140px]">Date &amp; Time</th>
										<th className="px-4 py-2.5 font-semibold min-w-[140px]">Status</th>
										<th className="px-4 py-2.5 font-semibold min-w-[100px] text-right">Action</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-border-subtle">
									{brandCommunityRequestsQuery.isLoading ? (
										<tr>
											<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
												Loading brand collaboration requests…
											</td>
										</tr>
									) : filteredBrandCommunityRequests.length === 0 ? (
										<tr>
											<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
												<div className="flex flex-col items-center justify-center gap-1.5">
													<Inbox className="size-8 text-neutral-300" />
													<p className="font-semibold text-text-secondary text-xs">
														{searchQuery
															? "No collaboration requests match your search."
															: "No pending brand collaboration requests."}
													</p>
													<p className="text-[11px] text-text-tertiary">
														Inbound collaboration requests from brands to communities will appear here.
													</p>
												</div>
											</td>
										</tr>
									) : (
										filteredBrandCommunityRequests.map((row) => {
											const domain = row.interestDomain || "SPONSORSHIP"
											const domainLabel =
												domain === "BRANDED_CONTENT" ? "Branded Content" : domain === "SAMPLING" ? "Sampling" : "Sponsorship"

											return (
												<tr key={row.id} className="hover:bg-neutral-50/70 transition-colors group">
													{/* Sent By */}
													<td className="px-4 py-3 text-xs">
														<div className="flex items-center gap-2.5">
															<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
																{row.brandLogoUrl ? (
																	// eslint-disable-next-line @next/next/no-img-element
																	<img src={row.brandLogoUrl} alt={row.brandName} className="w-full h-full object-contain p-0.5 bg-white" />
																) : (
																	(row.brandName ?? "B").charAt(0).toUpperCase()
																)}
															</div>
															<div className="min-w-0">
																<p className="font-semibold text-text-primary truncate">{row.brandName}</p>
																<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-neutral-100 text-text-secondary">
																	Brand
																</span>
															</div>
														</div>
													</td>

													{/* Sent To */}
													<td className="px-4 py-3 text-xs">
														<div className="flex items-center gap-2.5">
															<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
																{row.communityLogoUrl ? (
																	// eslint-disable-next-line @next/next/no-img-element
																	<img src={row.communityLogoUrl} alt={row.communityName} className="w-full h-full object-contain p-0.5 bg-white" />
																) : (
																	(row.communityName ?? "C").charAt(0).toUpperCase()
																)}
															</div>
															<div className="min-w-0">
																<p className="font-semibold text-text-primary truncate">{row.communityName}</p>
																<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-[#FFC940]/40 text-black font-semibold">
																	Community
																</span>
															</div>
														</div>
													</td>

													{/* Target Category */}
													<td className="px-4 py-3 text-xs max-w-[240px]">
														<div className="flex items-center gap-1.5">
															<span
																className={cn(
																	"px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider",
																	domain === "SPONSORSHIP" && "bg-[#EE2C2C] text-white",
																	domain === "BRANDED_CONTENT" && "bg-[#7C3AED] text-white",
																	domain === "SAMPLING" && "bg-[#FFC940] text-black",
																)}
															>
																{domainLabel}
															</span>
														</div>
														<p className="text-[11px] text-text-tertiary mt-0.5">
															Brand Collaboration
														</p>
													</td>

													{/* Timestamp */}
													<td className="px-4 py-3 text-xs">
														<div className="flex flex-col">
															<span className="font-medium text-text-primary">{formatDateTime(row.createdAt)}</span>
															<span className="text-[11px] text-text-tertiary">{timeAgo(row.createdAt)}</span>
														</div>
													</td>

													{/* Status */}
													<td className="px-4 py-3 text-xs">
														<span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
															<Clock className="size-3 shrink-0" />
															<span>Awaiting Accept</span>
														</span>
													</td>

													{/* Action */}
													<td className="px-4 py-3 text-right whitespace-nowrap">
														<button
															type="button"
															onClick={() => setInspectBrandCommunityThread(row)}
															className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md text-text-primary bg-white hover:bg-neutral-100 border border-border-default transition-colors shadow-2xs cursor-pointer"
														>
															<Eye className="size-3.5 text-text-secondary" />
															<span>View Details</span>
														</button>
													</td>
												</tr>
											)
										})
									)}
								</tbody>
							</table>
						) : (
							<table className="w-full min-w-full text-left table-auto">
								<thead>
									<tr className="border-b border-border-default text-caption text-text-tertiary bg-neutral-50/40">
										<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent By (Requester)</th>
										<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent To (Recipient)</th>
										<th className="px-4 py-2.5 font-semibold min-w-[200px]">Collaboration Type</th>
										<th className="px-4 py-2.5 font-semibold min-w-[140px]">Date &amp; Time</th>
										<th className="px-4 py-2.5 font-semibold min-w-[140px]">Status</th>
										<th className="px-4 py-2.5 font-semibold min-w-[100px] text-right">Action</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-border-subtle">
									{communityCollabRequestsQuery.isLoading ? (
										<tr>
											<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
												Loading community collaboration requests…
											</td>
										</tr>
									) : filteredCommunityCollabRequests.length === 0 ? (
										<tr>
											<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
												<div className="flex flex-col items-center justify-center gap-1.5">
													<Inbox className="size-8 text-neutral-300" />
													<p className="font-semibold text-text-secondary text-xs">
														{searchQuery
															? "No collaboration requests match your search."
															: "No pending community collaboration requests."}
													</p>
													<p className="text-[11px] text-text-tertiary">
														Inbound collaboration requests between communities will appear here.
													</p>
												</div>
											</td>
										</tr>
									) : (
										filteredCommunityCollabRequests.map((row) => (
											<tr key={row.id} className="hover:bg-neutral-50/70 transition-colors group">
												{/* Sent By */}
												<td className="px-4 py-3 text-xs">
													<div className="flex items-center gap-2.5">
														<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
															{row.requesterLogoUrl ? (
																// eslint-disable-next-line @next/next/no-img-element
																<img src={row.requesterLogoUrl} alt={row.requesterCommunityName} className="w-full h-full object-contain p-0.5 bg-white" />
															) : (
																(row.requesterCommunityName ?? "C").charAt(0).toUpperCase()
															)}
														</div>
														<div className="min-w-0">
															<p className="font-semibold text-text-primary truncate">{row.requesterCommunityName}</p>
															<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-neutral-100 text-text-secondary">
																Community
															</span>
														</div>
													</div>
												</td>

												{/* Sent To */}
												<td className="px-4 py-3 text-xs">
													<div className="flex items-center gap-2.5">
														<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
															{row.targetLogoUrl ? (
																// eslint-disable-next-line @next/next/no-img-element
																<img src={row.targetLogoUrl} alt={row.targetCommunityName} className="w-full h-full object-contain p-0.5 bg-white" />
															) : (
																(row.targetCommunityName ?? "C").charAt(0).toUpperCase()
															)}
														</div>
														<div className="min-w-0">
															<p className="font-semibold text-text-primary truncate">{row.targetCommunityName}</p>
															<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-[#FFC940]/40 text-black font-semibold">
																Community
															</span>
														</div>
													</div>
												</td>

												{/* Collaboration Type */}
												<td className="px-4 py-3 text-xs max-w-[240px]">
													<p className="font-semibold text-text-primary truncate">
														Community Partnership
													</p>
													<p className="text-[11px] text-text-tertiary">
														Cross-Community Collaboration
													</p>
												</td>

												{/* Timestamp */}
												<td className="px-4 py-3 text-xs">
													<div className="flex flex-col">
														<span className="font-medium text-text-primary">{formatDateTime(row.createdAt)}</span>
														<span className="text-[11px] text-text-tertiary">{timeAgo(row.createdAt)}</span>
													</div>
												</td>

												{/* Status */}
												<td className="px-4 py-3 text-xs">
													<span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
														<Clock className="size-3 shrink-0" />
														<span>Awaiting Accept</span>
													</span>
												</td>

												{/* Action */}
												<td className="px-4 py-3 text-right whitespace-nowrap">
													<button
														type="button"
														onClick={() => setInspectCommunityCollabThread(row)}
														className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md text-text-primary bg-white hover:bg-neutral-100 border border-border-default transition-colors shadow-2xs cursor-pointer"
													>
														<Eye className="size-3.5 text-text-secondary" />
														<span>View Details</span>
													</button>
												</td>
											</tr>
										))
									)}
								</tbody>
							</table>
						)
					) : activeTab === "SPACES" ? (
						<table className="w-full min-w-full text-left table-auto">
							<thead>
								<tr className="border-b border-border-default text-caption text-text-tertiary bg-neutral-50/40">
									<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent By (Requester)</th>
									<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent To (Community Space)</th>
									<th className="px-4 py-2.5 font-semibold min-w-[200px]">Target Space</th>
									<th className="px-4 py-2.5 font-semibold min-w-[140px]">Date &amp; Time</th>
									<th className="px-4 py-2.5 font-semibold min-w-[140px]">Status</th>
									<th className="px-4 py-2.5 font-semibold min-w-[100px] text-right">Action</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-border-subtle">
								{spaceRequestsQuery.isLoading ? (
									<tr>
										<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
											Loading space requests…
										</td>
									</tr>
								) : filteredSpaceRequests.length === 0 ? (
									<tr>
										<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
											<div className="flex flex-col items-center justify-center gap-1.5">
												<Inbox className="size-8 text-neutral-300" />
												<p className="font-semibold text-text-secondary text-xs">
													{searchQuery
														? "No space requests match your search."
														: `No pending ${spaceSubTab === "BRAND" ? "brand" : "community"} hub requests.`}
												</p>
												<p className="text-[11px] text-text-tertiary">
													Inbound connection requests from {spaceSubTab === "BRAND" ? "brands" : "communities"} to Community Hubs will appear here.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredSpaceRequests.map((row) => (
										<tr key={row.id} className="hover:bg-neutral-50/70 transition-colors group">
											{/* Sent By */}
											<td className="px-4 py-3 text-xs">
												<div className="flex items-center gap-2.5">
													<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
														{row.requesterLogoUrl ? (
															// eslint-disable-next-line @next/next/no-img-element
															<img src={row.requesterLogoUrl} alt={row.requesterName} className="w-full h-full object-contain p-0.5 bg-white" />
														) : (
															row.requesterName.charAt(0).toUpperCase()
														)}
													</div>
													<div className="min-w-0">
														<p className="font-semibold text-text-primary truncate">{row.requesterName}</p>
														<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-neutral-100 text-text-secondary">
															{row.requesterType === "BRAND" ? "Brand" : "Community"}
														</span>
													</div>
												</div>
											</td>

											{/* Sent To */}
											<td className="px-4 py-3 text-xs">
												<div className="flex items-center gap-2.5">
													<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
														{row.spaceLogoUrl ? (
															// eslint-disable-next-line @next/next/no-img-element
															<img src={row.spaceLogoUrl} alt={row.spaceName} className="w-full h-full object-contain p-0.5 bg-white" />
														) : (
															row.spaceName.charAt(0).toUpperCase()
														)}
													</div>
													<div className="min-w-0">
														<p className="font-semibold text-text-primary truncate">{row.spaceName}</p>
														<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-[#FFC940]/40 text-black font-semibold">
															Community Space
														</span>
													</div>
												</div>
											</td>

											{/* Target Space */}
											<td className="px-4 py-3 text-xs max-w-[240px]">
												<p className="font-semibold text-text-primary truncate" title={row.spaceName}>
													{row.spaceName}
												</p>
												<p className="text-[11px] text-text-tertiary">
													Space Booking / Partnership
												</p>
											</td>

											{/* Timestamp */}
											<td className="px-4 py-3 text-xs">
												<div className="flex flex-col">
													<span className="font-medium text-text-primary">{formatDateTime(row.createdAt)}</span>
													<span className="text-[11px] text-text-tertiary">{timeAgo(row.createdAt)}</span>
												</div>
											</td>

											{/* Status */}
											<td className="px-4 py-3 text-xs">
												<span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
													<Clock className="size-3 shrink-0" />
													<span>Awaiting Accept</span>
												</span>
											</td>

											{/* Action */}
											<td className="px-4 py-3 text-right whitespace-nowrap">
												<button
													type="button"
													onClick={() => setInspectSpaceThread(row)}
													className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md text-text-primary bg-white hover:bg-neutral-100 border border-border-default transition-colors shadow-2xs cursor-pointer"
												>
													<Eye className="size-3.5 text-text-secondary" />
													<span>View Details</span>
												</button>
											</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					) : (
						<table className="w-full min-w-full text-left table-auto">
							<thead>
								<tr className="border-b border-border-default text-caption text-text-tertiary bg-neutral-50/40">
									<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent By (Sender)</th>
									<th className="px-4 py-2.5 font-semibold min-w-[200px]">Sent To (Recipient)</th>
									<th className="px-4 py-2.5 font-semibold min-w-[200px]">
										{activeTab === "SPONSORSHIP" ? "Target Proposal" : "Target Campaign"}
									</th>
									<th className="px-4 py-2.5 font-semibold min-w-[140px]">Date &amp; Time</th>
									<th className="px-4 py-2.5 font-semibold min-w-[140px]">Status</th>
									<th className="px-4 py-2.5 font-semibold min-w-[100px] text-right">Action</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-border-subtle">
								{requestsQuery.isLoading ? (
									<tr>
										<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
											Loading requests…
										</td>
									</tr>
								) : filteredSponsorshipRequests.length === 0 ? (
									<tr>
										<td colSpan={6} className="text-center py-12 text-caption text-text-tertiary">
											<div className="flex flex-col items-center justify-center gap-1.5">
												<Inbox className="size-8 text-neutral-300" />
												<p className="font-semibold text-text-secondary text-xs">
													{searchQuery
														? "No chat requests match your search."
														: `No pending ${activeTab === "SPONSORSHIP" ? "sponsorship" : "campaign"} requests.`}
												</p>
												<p className="text-[11px] text-text-tertiary">
													New connection requests sent between brands and communities will appear here.
												</p>
											</div>
										</td>
									</tr>
								) : (
									filteredSponsorshipRequests.map((row) => {
										const isCampaign = row.type === "CAMPAIGN" || Boolean(row.campaignId)

										const senderName = row.senderName ?? (isCampaign ? row.communityName : row.brandName)
										const senderRole = row.senderRole ?? (isCampaign ? "HOST" : "BRAND")
										const senderLogoUrl = row.senderLogoUrl ?? (isCampaign ? row.communityLogoUrl : row.brandLogoUrl)

										const receiverName = row.receiverName ?? (isCampaign ? row.brandName : row.communityName)
										const receiverRole = row.receiverRole ?? (isCampaign ? "BRAND" : "HOST")
										const receiverLogoUrl = row.receiverLogoUrl ?? (isCampaign ? row.brandLogoUrl : row.communityLogoUrl)

										const targetTitle = row.targetName || (isCampaign ? row.campaignName : row.proposalName) || "—"

										return (
											<tr key={row.id} className="hover:bg-neutral-50/70 transition-colors group">
												{/* Sent By */}
												<td className="px-4 py-3 text-xs">
													<div className="flex items-center gap-2.5">
														<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
															{senderLogoUrl ? (
																// eslint-disable-next-line @next/next/no-img-element
																<img src={senderLogoUrl} alt={senderName ?? "Sender"} className="w-full h-full object-contain p-0.5 bg-white" />
															) : (
																(senderName ?? "S").charAt(0).toUpperCase()
															)}
														</div>
														<div className="min-w-0">
															<p className="font-semibold text-text-primary truncate">{senderName}</p>
															<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-neutral-100 text-text-secondary">
																{senderRole === "BRAND" ? "Brand" : "Community"}
															</span>
														</div>
													</div>
												</td>

												{/* Sent To */}
												<td className="px-4 py-3 text-xs">
													<div className="flex items-center gap-2.5">
														<div className="size-9 rounded-xl border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs font-bold text-xs text-text-secondary">
															{receiverLogoUrl ? (
																// eslint-disable-next-line @next/next/no-img-element
																<img src={receiverLogoUrl} alt={receiverName ?? "Receiver"} className="w-full h-full object-contain p-0.5 bg-white" />
															) : (
																(receiverName ?? "R").charAt(0).toUpperCase()
															)}
														</div>
														<div className="min-w-0">
															<p className="font-semibold text-text-primary truncate">{receiverName}</p>
															<span className="inline-block text-[10px] font-medium px-1.5 py-0.2 rounded bg-neutral-100 text-text-secondary">
																{receiverRole === "BRAND" ? "Brand" : receiverRole === "SPACE" ? "Space" : "Community"}
															</span>
														</div>
													</div>
												</td>

												{/* Target Item */}
												<td className="px-4 py-3 text-xs max-w-[240px]">
													<p className="font-semibold text-text-primary truncate" title={targetTitle}>
														{targetTitle}
													</p>
													<p className="text-[11px] text-text-tertiary">
														{isCampaign ? "Campaign Application" : "Proposal Sponsorship"}
													</p>
												</td>

												{/* Timestamp */}
												<td className="px-4 py-3 text-xs">
													<div className="flex flex-col">
														<span className="font-medium text-text-primary">{formatDateTime(row.createdAt)}</span>
														<span className="text-[11px] text-text-tertiary">{timeAgo(row.createdAt)}</span>
													</div>
												</td>

												{/* Status */}
												<td className="px-4 py-3 text-xs">
													<span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
														<Clock className="size-3 shrink-0" />
														<span>Awaiting Accept</span>
													</span>
												</td>

												{/* Action */}
												<td className="px-4 py-3 text-right whitespace-nowrap">
													<button
														type="button"
														onClick={() => setInspectSponsorshipThread(row)}
														className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md text-text-primary bg-white hover:bg-neutral-100 border border-border-default transition-colors shadow-2xs cursor-pointer"
													>
														<Eye className="size-3.5 text-text-secondary" />
														<span>View Details</span>
													</button>
												</td>
											</tr>
										)
									})
								)}
							</tbody>
						</table>
					)}
				</div>
			</div>

			{/* Detail Drawer for Brand-Community Requests */}
			{inspectBrandCommunityThread && (
				<BrandCommunityRequestDetailDrawer
					thread={inspectBrandCommunityThread}
					onClose={() => setInspectBrandCommunityThread(null)}
				/>
			)}

			{/* Detail Drawer for Community-Community Requests */}
			{inspectCommunityCollabThread && (
				<CommunityCollabRequestDetailDrawer
					thread={inspectCommunityCollabThread}
					onClose={() => setInspectCommunityCollabThread(null)}
				/>
			)}

			{/* Detail Drawer for Sponsorship / Campaign */}
			{inspectSponsorshipThread && (
				<SponsorshipRequestDetailDrawer
					thread={inspectSponsorshipThread}
					onClose={() => setInspectSponsorshipThread(null)}
				/>
			)}

			{/* Detail Drawer for Hubs */}
			{inspectSpaceThread && (
				<SpaceRequestDetailDrawer
					thread={inspectSpaceThread}
					onClose={() => setInspectSpaceThread(null)}
				/>
			)}
		</div>
	)
}

export default function ChatRequestsPage() {
	return (
		<Suspense fallback={null}>
			<ChatRequestsContent />
		</Suspense>
	)
}
