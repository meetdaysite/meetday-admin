import { apiClient } from "./client"

export type BrandCommunityCollaborationDomain = "SPONSORSHIP" | "BRANDED_CONTENT" | "SAMPLING"

export type BrandCommunityCollaborationThread = {
	id: string
	requesterBrandId: string
	targetCommunityId: string
	brandName: string
	communityName: string
	brandLogoUrl?: string | null
	communityLogoUrl?: string | null
	interestDomain: BrandCommunityCollaborationDomain
	chatStatus: "REQUESTED" | "ACCEPTED" | "DECLINED"
	createdAt: string
	chatAcceptedAt?: string | null
	lastMessageAt: string | null
	lastMessagePreview: string | null
	unreadCount: number
}

export type BrandCommunityCollaborationMessage = {
	id: string
	collaborationId: string
	senderType: "REQUESTER" | "TARGET" | "ADMIN"
	senderId: string
	content: string
	mediaKey?: string | null
	mediaUrl?: string | null
	messageType?: string
	replyToId?: string | null
	editedAt?: string | null
	deletedAt?: string | null
	createdAt: string
	sender?: {
		id: string
		firstName?: string | null
		lastName?: string | null
		avatarUrl?: string | null
	}
}

export type BrandCommunityCollaborationDealReport = {
	id: string
	dealId: string
	projectName: string
	eventDate: string
	venue: string
	time?: string | null
	guestCount?: string | null
	ageRange?: string | null
	deliverables?: any
	videoLinks?: string[]
	socialLinks?: string[]
	mediaKeys?: string[]
	proofUrls?: string[]
	summary?: string | null
	reportData?: any
	status: string
	revisionNote?: string | null
	createdAt: string
	updatedAt: string
}

export type BrandCommunityCollaborationDeal = {
	id: string
	collaborationInterestId: string
	collaborationType: BrandCommunityCollaborationDomain
	projectName: string
	startDate: string
	endDate?: string | null
	time?: string | null
	sponsorshipCategory?: string | null
	sponsorshipAmount: number | string
	venue: string
	barterElements?: string | null
	deliverables: string
	otherTerms?: string | null
	additionalNotes?: string | null
	dealData?: any
	status: "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "APPROVED"
	version: number
	changeRequestNote?: string | null
	createdById: string
	approvedAt?: string | null
	createdAt: string
	updatedAt: string
	report?: BrandCommunityCollaborationDealReport | null
}

export async function getBrandCommunityCollaborationChats(
	status?: string,
): Promise<BrandCommunityCollaborationThread[]> {
	const { data } = await apiClient.get<BrandCommunityCollaborationThread[]>("/admin/brand-community-collaboration-chats", {
		params: status ? { status } : undefined,
	})
	return data
}

export async function getBrandCommunityCollaborationChatMessages(interestId: string): Promise<{
	chatStatus: string
	interestDomain: BrandCommunityCollaborationDomain
	brandName: string
	communityName: string
	brandLogoUrl?: string | null
	communityLogoUrl?: string | null
	messages: BrandCommunityCollaborationMessage[]
}> {
	const { data } = await apiClient.get<{
		chatStatus: string
		interestDomain: BrandCommunityCollaborationDomain
		brandName: string
		communityName: string
		brandLogoUrl?: string | null
		communityLogoUrl?: string | null
		messages: BrandCommunityCollaborationMessage[]
	}>(`/admin/brand-community-collaboration-chats/${interestId}/messages`)
	return data
}

export async function sendBrandCommunityCollaborationChatMessage(
	interestId: string,
	payload: { content?: string; mediaKey?: string; replyToId?: string },
): Promise<BrandCommunityCollaborationMessage> {
	const { data } = await apiClient.post<BrandCommunityCollaborationMessage>(
		`/admin/brand-community-collaboration-chats/${interestId}/messages`,
		payload,
	)
	return data
}

export async function deleteBrandCommunityCollaborationChatMessage(
	interestId: string,
	messageId: string,
): Promise<{ message: string; deleted: boolean }> {
	const { data } = await apiClient.delete<{ message: string; deleted: boolean }>(
		`/admin/brand-community-collaboration-chats/${interestId}/messages/${messageId}`,
	)
	return data
}

export async function getBrandCommunityCollaborationDealsArchive(
	interestId: string,
): Promise<BrandCommunityCollaborationDeal[]> {
	const { data } = await apiClient.get<BrandCommunityCollaborationDeal[]>(
		`/admin/brand-community-collaboration-chats/${interestId}/deals-archive`,
	)
	return data
}

export async function getBrandCommunityCollaborationDeal(
	interestId: string,
): Promise<BrandCommunityCollaborationDeal | null> {
	const { data } = await apiClient.get<BrandCommunityCollaborationDeal | null>(
		`/admin/brand-community-collaboration-chats/${interestId}/deal`,
	)
	return data
}
