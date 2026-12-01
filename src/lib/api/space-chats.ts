import { apiClient } from "./client"

export type SpaceChatStatus = "REQUESTED" | "ACCEPTED" | "DECLINED"
export type SpaceChatSenderType = "SPACE" | "BRAND" | "COMMUNITY" | "ADMIN"
export type SpaceRequesterType = "BRAND" | "COMMUNITY"

export type SpaceChatThread = {
	id: string
	spaceCommunityProfileId: string
	spaceName: string
	spaceLogoUrl?: string | null
	requesterType: SpaceRequesterType
	requesterName: string
	requesterLogoUrl?: string | null
	interestType?: string | null
	chatStatus: SpaceChatStatus
	createdAt: string
	chatAcceptedAt: string | null
	lastMessageAt: string | null
	lastMessagePreview: string | null
	unreadCount: number
	hasUnreadMention?: boolean
}

export type SpaceChatReplyTo = {
	id: string
	senderType: SpaceChatSenderType
	content: string
	hasMedia: boolean
}

export type SpaceChatMessage = {
	id: string
	senderType: SpaceChatSenderType
	senderId: string
	content: string
	mediaUrl?: string | null
	messageType?: string
	deletedAt?: string | null
	createdAt: string
	replyTo?: SpaceChatReplyTo | null
}

export async function getSpaceChats(status?: SpaceChatStatus): Promise<SpaceChatThread[]> {
	const { data } = await apiClient.get<SpaceChatThread[]>("/admin/space-chats", {
		params: status ? { status } : undefined,
	})
	return data
}

export async function getPendingSpaceChatsCount(): Promise<number> {
	const { data } = await apiClient.get<number>("/admin/space-chats/pending-count")
	return data
}

export async function getSpaceChatMessages(
	interestId: string,
): Promise<{ messages: SpaceChatMessage[]; chatStatus: SpaceChatStatus }> {
	const { data } = await apiClient.get<{ messages: SpaceChatMessage[]; chatStatus: SpaceChatStatus }>(
		`/admin/space-chats/${interestId}/messages`,
	)
	return data
}

export async function sendSpaceChatMessage(
	interestId: string,
	payload: { content?: string; mediaKey?: string; replyToId?: string },
): Promise<SpaceChatMessage> {
	const { data } = await apiClient.post<SpaceChatMessage>(`/admin/space-chats/${interestId}/messages`, payload)
	return data
}

export async function deleteSpaceChatMessage(
	interestId: string,
	messageId: string,
): Promise<{ message: string; deleted: boolean }> {
	const { data } = await apiClient.delete<{ message: string; deleted: boolean }>(
		`/admin/space-chats/${interestId}/messages/${messageId}`,
	)
	return data
}

export type SpaceDealReport = {
	id: string
	spaceDealId: string
	projectName: string
	eventDate: string
	endDate?: string | null
	venue: string
	time?: string | null
	guestCount?: string | null
	ageRange?: string | null
	deliverables?: any
	videoLinks?: string[]
	socialLinks?: string[]
	status: string
	revisionNote?: string | null
	summary: string
	proofKeys?: string[]
	proofUrls?: string[]
	notes?: string | null
}

export type SpaceDeal = {
	id: string
	spaceInterestId: string
	collaborationType?: string | null
	dealData?: any
	projectName: string
	goals?: string[] | string | null
	venue?: string | null
	time?: string | null
	targetAudience?: string[] | string | null
	startDate: string
	endDate?: string | null
	sponsorshipAmount: number | string
	barterElements?: string | null
	deliverables: string
	otherTerms?: string | null
	additionalNotes?: string | null
	status: "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "APPROVED"
	changeRequestNote?: string | null
	approvedAt?: string | null
	report?: SpaceDealReport | null
	createdAt: string
	updatedAt: string
}

export async function getSpaceChatDealsArchive(interestId: string): Promise<SpaceDeal[]> {
	const { data } = await apiClient.get<SpaceDeal[]>(`/admin/space-chats/${interestId}/deals-archive`)
	return data
}

export async function getSpaceChatDeal(interestId: string): Promise<SpaceDeal | null> {
	const { data } = await apiClient.get<SpaceDeal | null>(`/admin/space-chats/${interestId}/deal`)
	return data
}
