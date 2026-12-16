import { apiClient } from "./client"
import type {
	AdminScannerSession,
	AdminScannerStatus,
	Event,
	EventDetail,
	EventEligibility,
	EventKind,
	EventStatus,
	RevisionReviewDetail,
	RevisionsListResponse,
	TicketedEventCommunityReportsResponse,
	TicketedEventOrdersResponse,
} from "@/types"

export type GetEventsParams = {
	kind?: EventKind
	status?: EventStatus
	city?: string
	hostProfileId?: string
	categoryId?: string
	includeArchived?: boolean
	page?: number
	limit?: number
}

export type CreateEventTicketPayload = {
	name: string
	price: number
	totalCapacity: number
	description?: string
}

export type CreateEventPayload = {
	title: string
	description?: string
	eventDate: string
	endDate?: string
	startTime: string
	endTime: string
	venueName: string
	fullAddress?: string
	city: string
	latitude?: number
	longitude?: number
	slug: string
	posterKey?: string
	pdfBannerKey?: string
	tickets: CreateEventTicketPayload[]
}

export type EventsListResponse = {
	events: Event[]
	total: number
	page: number
	limit: number
}

export async function getPendingEvents(): Promise<EventsListResponse> {
	const { data } = await apiClient.get<EventsListResponse>("/admin/events/pending")
	return data
}

export async function getEvents(params?: GetEventsParams): Promise<EventsListResponse> {
	const { data } = await apiClient.get<EventsListResponse>("/admin/events", { params })
	return data
}

export type UpdateEventTicketPayload = CreateEventTicketPayload & {
	id?: string
}

export type UpdateEventPayload = Partial<
	Omit<
		CreateEventPayload,
		"tickets" | "description" | "endDate" | "fullAddress" | "latitude" | "longitude" | "posterKey" | "pdfBannerKey"
	>
> & {
	description?: string | null
	endDate?: string | null
	fullAddress?: string | null
	latitude?: number | null
	longitude?: number | null
	posterKey?: string | null
	pdfBannerKey?: string | null
	tickets?: UpdateEventTicketPayload[]
}

export async function createEvent(payload: CreateEventPayload): Promise<EventDetail> {
	const { data } = await apiClient.post<EventDetail>("/admin/events", payload)
	return data
}

export async function updateEvent(eventId: string, payload: UpdateEventPayload): Promise<EventDetail> {
	const { data } = await apiClient.patch<EventDetail>(`/admin/events/${eventId}`, payload)
	return data
}

export async function deleteEvent(eventId: string): Promise<void> {
	await apiClient.delete(`/admin/events/${eventId}`)
}

export async function getEventById(id: string): Promise<EventDetail> {
	const { data } = await apiClient.get<EventDetail>(`/admin/events/${id}`)
	return data
}

export async function approveEvent(id: string): Promise<void> {
	await apiClient.post(`/admin/events/${id}/approve`)
}

export async function rejectEvent(id: string, remark: string): Promise<void> {
	await apiClient.post(`/admin/events/${id}/reject`, { remark })
}

export async function forceCancelEvent(
	id: string,
	reason: string,
): Promise<{ message: string; pendingOrdersCancelled: number }> {
	const { data } = await apiClient.post<{ message: string; pendingOrdersCancelled: number }>(
		`/admin/events/${id}/force-cancel`,
		{ reason },
	)
	return data
}

export async function archiveEvent(id: string): Promise<{ message: string }> {
	const { data } = await apiClient.post<{ message: string }>(`/admin/events/${id}/archive`)
	return data
}

export async function unarchiveEvent(id: string): Promise<{ message: string }> {
	const { data } = await apiClient.post<{ message: string }>(`/admin/events/${id}/unarchive`)
	return data
}

export type GetPendingRevisionsParams = {
	page?: number
	limit?: number
}

export async function getPendingRevisions(
	params?: GetPendingRevisionsParams,
): Promise<RevisionsListResponse> {
	const { data } = await apiClient.get<RevisionsListResponse>("/admin/events/revisions/pending", {
		params,
	})
	return data
}

export async function getRevisionForReview(eventId: string): Promise<RevisionReviewDetail> {
	const { data } = await apiClient.get<RevisionReviewDetail>(`/admin/events/${eventId}/revision`)
	return data
}

export async function approveRevision(eventId: string): Promise<void> {
	await apiClient.post(`/admin/events/${eventId}/revision/approve`)
}

export async function rejectRevision(eventId: string, remark: string): Promise<void> {
	await apiClient.post(`/admin/events/${eventId}/revision/reject`, { remark })
}

export async function getEventEligibility(eventId: string): Promise<EventEligibility[]> {
	const { data } = await apiClient.get<EventEligibility[]>(`/admin/events/${eventId}/eligibility`)
	return data
}

export type CommunityTierCapInput = {
	ticketId: string
	maxTickets: number | null
}

export async function addEventEligibility(
	eventId: string,
	payload: {
		hostProfileIds: string[]
		maxTickets?: number | null
		tierCaps?: CommunityTierCapInput[]
		customCodes?: Record<string, string>
	},
): Promise<EventEligibility[]> {
	const { data } = await apiClient.post<EventEligibility[]>(
		`/admin/events/${eventId}/eligibility`,
		payload,
	)
	return data
}

export async function updateEventEligibility(
	eventId: string,
	eligibilityId: string,
	payload: {
		isActive?: boolean
		maxTickets?: number | null
		tierCaps?: CommunityTierCapInput[]
		communityCode?: string
	},
): Promise<EventEligibility> {
	const { data } = await apiClient.patch<EventEligibility>(
		`/admin/events/${eventId}/eligibility/${eligibilityId}`,
		payload,
	)
	return data
}

export async function regenerateEligibilityCode(
	eventId: string,
	eligibilityId: string,
): Promise<EventEligibility> {
	const { data } = await apiClient.post<EventEligibility>(
		`/admin/events/${eventId}/eligibility/${eligibilityId}/regenerate-code`,
	)
	return data
}

export async function getEventScannerStatus(eventId: string): Promise<AdminScannerStatus> {
	const { data } = await apiClient.get<AdminScannerStatus>(`/admin/events/${eventId}/scanner-session`)
	return data
}

export async function createOrGetEventScannerSession(eventId: string): Promise<AdminScannerSession> {
	const { data } = await apiClient.post<AdminScannerSession>(`/admin/events/${eventId}/scanner-session`)
	return data
}

export async function revokeEventScannerSession(eventId: string): Promise<{ revokedCount: number }> {
	const { data } = await apiClient.delete<{ revokedCount: number }>(`/admin/events/${eventId}/scanner-session`)
	return data
}

export async function getTicketedEventCommunityReports(
	eventId: string,
): Promise<TicketedEventCommunityReportsResponse> {
	const { data } = await apiClient.get<TicketedEventCommunityReportsResponse>(
		`/admin/events/${eventId}/community-reports`,
	)
	return data
}

export type GetTicketedEventOrdersParams = {
	community?: string
	status?: string
	page?: number
	limit?: number
}

export async function getTicketedEventOrders(
	eventId: string,
	params: GetTicketedEventOrdersParams = {},
): Promise<TicketedEventOrdersResponse> {
	const { data } = await apiClient.get<TicketedEventOrdersResponse>(`/admin/events/${eventId}/orders`, {
		params,
	})
	return data
}

export async function exportTicketedEventOrdersCsv(
	eventId: string,
	params: Omit<GetTicketedEventOrdersParams, "page" | "limit"> = {},
): Promise<void> {
	const { data } = await apiClient.get<Blob>(`/admin/events/${eventId}/orders`, {
		params: { ...params, format: "csv" },
		responseType: "blob",
	})
	const url = URL.createObjectURL(new Blob([data], { type: "text/csv;charset=utf-8" }))
	const a = document.createElement("a")
	a.href = url
	a.download = `event-${eventId}-orders.csv`
	document.body.appendChild(a)
	a.click()
	document.body.removeChild(a)
	URL.revokeObjectURL(url)
}
