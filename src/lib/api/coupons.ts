import { apiClient } from "./client"
import type {
	Coupon,
	CouponCommunitiesResponse,
	CouponTarget,
	DiscountType,
} from "@/types"

// ─── Params & responses ───────────────────────────────────────────────────────

export type GetCouponsParams = {
	page?: number
	limit?: number
	target?: CouponTarget
	isActive?: boolean
	eventId?: string
}

export type CouponsListResponse = {
	coupons: Coupon[]
	total: number
	page: number
	limit: number
}

export type CreateCouponPayload = {
	code: string
	description?: string
	target: CouponTarget
	discountType: DiscountType
	discountValue: number
	maxUsages?: number | null
	maxUsagesPerUser?: number | null
	validFrom?: string
	validUntil?: string
	eventId?: string
	forTicketedEvent?: boolean
}

// ─── API functions ────────────────────────────────────────────────────────────

export async function getCoupons(params?: GetCouponsParams): Promise<CouponsListResponse> {
	const { data } = await apiClient.get<CouponsListResponse>("/admin/coupons", { params })
	return data
}

export async function getCouponById(id: string): Promise<Coupon> {
	const { data } = await apiClient.get<Coupon>(`/admin/coupons/${id}`)
	return data
}

export type UpdateCouponPayload = {
	code?: string
	description?: string | null
	discountType?: DiscountType
	discountValue?: number
	maxUsages?: number | null
	maxUsagesPerUser?: number | null
	validFrom?: string | null
	validUntil?: string | null
}

export async function createCoupon(payload: CreateCouponPayload): Promise<Coupon> {
	const { data } = await apiClient.post<Coupon>("/admin/coupons", payload)
	return data
}

export async function updateCoupon(id: string, payload: UpdateCouponPayload): Promise<Coupon> {
	const { data } = await apiClient.patch<Coupon>(`/admin/coupons/${id}`, payload)
	return data
}

export async function deleteCoupon(id: string): Promise<void> {
	await apiClient.delete(`/admin/coupons/${id}`)
}

export async function disableCoupon(id: string): Promise<void> {
	await apiClient.patch(`/admin/coupons/${id}/disable`)
}

export async function enableCoupon(id: string): Promise<void> {
	await apiClient.patch(`/admin/coupons/${id}/enable`)
}

export async function getCouponCommunities(couponId: string): Promise<CouponCommunitiesResponse> {
	const { data } = await apiClient.get<CouponCommunitiesResponse>(`/admin/coupons/${couponId}/communities`)
	return data
}

export async function setCouponCommunities(
	couponId: string,
	hostProfileIds: string[],
): Promise<CouponCommunitiesResponse> {
	const { data } = await apiClient.put<CouponCommunitiesResponse>(
		`/admin/coupons/${couponId}/communities`,
		{ hostProfileIds },
	)
	return data
}
