"use client"

import { useEffect, useState } from "react"
import { Tag, Percent, IndianRupee, Users, Clock, AlertCircle, Loader2, Pencil, Trash2 } from "lucide-react"
import { Drawer, DrawerFooter } from "@/components/ui/drawer"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { getCouponById, disableCoupon, deleteCoupon, setCouponCommunities } from "@/lib/api/coupons"
import { getEventEligibility } from "@/lib/api/events"
import type { Coupon, CouponRedemption, EventEligibility } from "@/types"
import axios from "axios"
import { toast } from "sonner"
import { StatusBadge } from "../ui/status-badge"

//  Helpers

function formatDateTime(iso: string): string {
	const d = new Date(iso)
	return (
		d.toLocaleDateString("en-IN", {
			day: "numeric",
			month: "short",
			year: "numeric",
		}) +
		" · " +
		d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
	)
}

function fmtRate(rate: number): string {
	// Rates may be fractional (e.g. 0.15 = 15%) or whole numbers
	if (rate > 0 && rate <= 1) return `${(rate * 100).toFixed(1)}%`
	return `${rate}%`
}

function getApiErrorMessage(err: unknown): string {
	if (axios.isAxiosError(err)) {
		return err.response?.data?.message ?? err.message
	}
	return err instanceof Error ? err.message : "Something went wrong"
}

//  Summary stat”€

function Stat({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
	return (
		<div className="flex items-start gap-2.5">
			<div className="mt-0.5 w-7 h-7 rounded-md bg-neutral-100 flex items-center justify-center shrink-0">
				<Icon size={13} className="text-text-secondary" />
			</div>
			<div>
				<p className="text-[11px] text-text-tertiary">{label}</p>
				<p className="text-sm font-medium text-text-primary">{value}</p>
			</div>
		</div>
	)
}

//  Redemption timeline item

function RedemptionItem({ redemption, isLast }: { redemption: CouponRedemption; isLast: boolean }) {
	const userName = redemption.user
		? `${redemption.user.firstName} ${redemption.user.lastName}`
		: "Unknown user"
	const userEmail = redemption.user?.email ?? "â€”"

	return (
		<div className="flex gap-3">
			{/* Dot + line */}
			<div className="flex flex-col items-center">
				<div className="w-2 h-2 rounded-full bg-action-primary mt-1.5 shrink-0" />
				{!isLast && <div className="w-px flex-1 bg-border-default mt-1" />}
			</div>

			{/* Content */}
			<div className="pb-5 flex-1 min-w-0">
				<div className="flex items-start justify-between gap-2">
					<div className="min-w-0">
						<p className="text-xs font-semibold text-text-primary truncate">{userName}</p>
						<p className="text-[11px] text-text-tertiary truncate">{userEmail}</p>
					</div>
					<div className="text-right shrink-0">
						<p className="text-xs font-semibold text-green-700">
							{fmtRate(redemption.discountedFeeRate)}
						</p>
						<p className="text-[11px] text-text-tertiary">
							from {fmtRate(redemption.originalFeeRate)}
						</p>
					</div>
				</div>

				<div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-text-tertiary">
					<Clock size={10} />
					{formatDateTime(redemption.createdAt)}
				</div>
			</div>
		</div>
	)
}

//  Props

export type CouponUsageDrawerProps = {
	open: boolean
	onClose: () => void
	coupon: Coupon | null
	onDisableSuccess?: (id: string) => void
	onEditClick?: (coupon: Coupon) => void
	onDeleteSuccess?: (id: string) => void
	onCommunitiesUpdated?: () => void
}

//  Component

export function CouponUsageDrawer({
	open,
	onClose,
	coupon,
	onDisableSuccess,
	onEditClick,
	onDeleteSuccess,
	onCommunitiesUpdated,
}: CouponUsageDrawerProps) {
	const [detail, setDetail] = useState<Coupon | null>(null)
	const [isLoadingDetail, setLoadingDetail] = useState(false)
	const [detailError, setDetailError] = useState<string | null>(null)

	const [eligibleCommunities, setEligibleCommunities] = useState<EventEligibility[]>([])
	const [linkedHostIds, setLinkedHostIds] = useState<string[]>([])
	const [savingCommunities, setSavingCommunities] = useState(false)

	const [confirmDisable, setConfirmDisable] = useState(false)
	const [isDisabling, setIsDisabling] = useState(false)
	const [confirmDelete, setConfirmDelete] = useState(false)
	const [isDeleting, setIsDeleting] = useState(false)

	// Fetch full detail whenever a coupon is opened
	useEffect(() => {
		if (!open || !coupon?.id) {
			setDetail(null)
			setDetailError(null)
			setEligibleCommunities([])
			setLinkedHostIds([])
			return
		}

		let cancelled = false
		setLoadingDetail(true)
		setDetailError(null)

		getCouponById(coupon.id)
			.then(async (data) => {
				if (cancelled) return
				setDetail(data)
				setLinkedHostIds((data.communityEligibilities ?? []).map((c) => c.hostProfileId))
				if (data.event?.kind === "TICKETED_ONLY" && data.eventId) {
					const elig = await getEventEligibility(data.eventId).catch(() => [])
					if (!cancelled) setEligibleCommunities(elig)
				}
			})
			.catch(err => {
				if (cancelled) return
				if (axios.isAxiosError(err) && err.response?.status === 404) {
					setDetailError("This coupon no longer exists.")
				} else {
					setDetailError("Failed to load coupon details.")
				}
			})
			.finally(() => {
				if (!cancelled) setLoadingDetail(false)
			})

		return () => {
			cancelled = true
		}
	}, [open, coupon?.id])

	async function handleDisable() {
		if (!detail) return
		setIsDisabling(true)
		try {
			await disableCoupon(detail.id)
			const updated = { ...detail, isActive: false }
			setDetail(updated)
			setConfirmDisable(false)
			toast.success("Coupon disabled", {
				description: `${detail.code} has been disabled and can no longer be redeemed.`,
			})
			onDisableSuccess?.(detail.id)
		} catch (err) {
			const message = getApiErrorMessage(err)
			toast.error("Failed to disable coupon", { description: message })
		} finally {
			setIsDisabling(false)
		}
	}

	async function handleDelete() {
		if (!detail) return
		setIsDeleting(true)
		try {
			await deleteCoupon(detail.id)
			toast.success("Coupon deleted", {
				description: `${detail.code} was removed.`,
			})
			setConfirmDelete(false)
			onClose()
			onDeleteSuccess?.(detail.id)
		} catch (err) {
			toast.error("Failed to delete coupon", { description: getApiErrorMessage(err) })
		} finally {
			setIsDeleting(false)
		}
	}

	async function handleSaveCommunities() {
		if (!detail) return
		setSavingCommunities(true)
		try {
			await setCouponCommunities(detail.id, linkedHostIds)
			toast.success("Linked communities updated")
			onCommunitiesUpdated?.()
		} catch (err) {
			toast.error("Failed to update linked communities", { description: getApiErrorMessage(err) })
		} finally {
			setSavingCommunities(false)
		}
	}

	const displayCoupon = detail ?? coupon
	const usageCount = detail?.usageCount ?? detail?.redemptions?.length ?? coupon?.usageCount ?? 0
	const redemptions = detail?.redemptions ?? []

	return (
		<>
			<Drawer
				open={open}
				onClose={onClose}
				title={displayCoupon?.code ?? ""}
				description={displayCoupon?.description ?? "Coupon details & usage history"}
				width="max-w-lg"
			>
				{/* Loading state */}
				{isLoadingDetail && (
					<div className="flex items-center justify-center py-12">
						<Loader2 size={20} className="animate-spin text-text-tertiary" />
					</div>
				)}

				{/* Error state */}
				{detailError && !isLoadingDetail && (
					<div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 flex items-center gap-2.5">
						<AlertCircle size={14} className="text-red-600 shrink-0" />
						<p className="text-xs text-red-700">{detailError}</p>
					</div>
				)}

				{/* Content */}
				{!isLoadingDetail && !detailError && displayCoupon && (
					<div className="space-y-6">
						{/* Status badge */}
						<StatusBadge
							status={
								displayCoupon.isActive ? "Active".toUpperCase() : "Inactive".toUpperCase()
							}
						/>

						{/* Summary grid */}
						<div className="grid grid-cols-2 gap-4">
							<Stat
								icon={displayCoupon.discountType === "PERCENTAGE" ? Percent : IndianRupee}
								label="Discount"
								value={
									displayCoupon.discountType === "PERCENTAGE"
										? `${displayCoupon.discountValue}% off`
										: `र ${displayCoupon.discountValue} flat`
								}
							/>
							<Stat
								icon={Tag}
								label="Target"
								value={displayCoupon.target === "HOST" ? "Host" : "Attendee"}
							/>
							<Stat
								icon={Users}
								label="Total Uses"
								value={
									displayCoupon.maxUsages != null
										? `${usageCount} / ${displayCoupon.maxUsages}`
										: `${usageCount} / âˆž`
								}
							/>
							{displayCoupon.maxUsagesPerUser != null && (
								<Stat
									icon={Users}
									label="Per-User Limit"
									value={String(displayCoupon.maxUsagesPerUser)}
								/>
							)}
						</div>

						{/* Linked communities (Ticketed Event coupons) */}
						{displayCoupon.event?.kind === "TICKETED_ONLY" && (
							<div className="space-y-2.5 border-t border-border-subtle pt-4">
								<div className="flex items-center justify-between">
									<p className="text-[11px] font-semibold tracking-wider uppercase text-text-tertiary">
										Linked Communities ({linkedHostIds.length})
									</p>
									<button
										type="button"
										disabled={savingCommunities}
										onClick={handleSaveCommunities}
										className="inline-flex items-center gap-1 rounded-md bg-action-primary px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-action-primary-hover disabled:opacity-50"
									>
										{savingCommunities && <Loader2 size={11} className="animate-spin" />}
										Save Links
									</button>
								</div>
								<div className="max-h-40 overflow-y-auto rounded-lg border border-border-default divide-y divide-border-subtle">
									{eligibleCommunities.length === 0 ? (
										<p className="py-3 text-center text-xs text-text-tertiary">
											No eligible communities found for this event.
										</p>
									) : (
										eligibleCommunities.map((c) => {
											const checked = linkedHostIds.includes(c.hostProfileId)
											return (
												<label
													key={c.hostProfileId}
													className="flex items-center gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-neutral-50"
												>
													<input
														type="checkbox"
														checked={checked}
														onChange={() =>
															setLinkedHostIds((prev) =>
																prev.includes(c.hostProfileId)
																	? prev.filter((id) => id !== c.hostProfileId)
																	: [...prev, c.hostProfileId],
															)
														}
														className="h-3.5 w-3.5 accent-brand-red"
													/>
													<span className="truncate font-medium text-text-primary">
														{c.communityName}
													</span>
													<span className="ml-auto text-[11px] font-mono text-text-tertiary">
														{c.communityCode}
													</span>
												</label>
											)
										})
									)}
								</div>
								<p className="text-[11px] text-text-tertiary">
									Only linked communities can use this coupon. A coupon with no links is unusable.
								</p>
							</div>
						)}

						{/* Redemptions */}
						<div>
							<p className="text-[11px] font-semibold tracking-wider uppercase text-text-tertiary mb-3">
								Redemption History
							</p>

							{redemptions.length === 0 ? (
								<p className="text-xs text-text-tertiary py-4 text-center">
									No redemptions recorded yet.
								</p>
							) : (
								<div>
									{redemptions.map((r, i) => (
										<RedemptionItem
											key={r.id}
											redemption={r}
											isLast={i === redemptions.length - 1}
										/>
									))}
								</div>
							)}
						</div>
					</div>
				)}

				<DrawerFooter>
					{!isLoadingDetail && !detailError && displayCoupon && (
						<>
							{onEditClick && (
								<button
									type="button"
									onClick={() => onEditClick(detail ?? displayCoupon)}
									className="inline-flex items-center gap-1.5 rounded-lg border border-border-default px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 transition-colors"
								>
									<Pencil size={12} />
									Edit
								</button>
							)}
							{usageCount === 0 && (
								<button
									type="button"
									onClick={() => setConfirmDelete(true)}
									className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
								>
									<Trash2 size={12} />
									Delete
								</button>
							)}
						</>
					)}
					{!isLoadingDetail && !detailError && displayCoupon?.isActive && (
						<button
							onClick={() => setConfirmDisable(true)}
							className="rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
						>
							Disable Coupon
						</button>
					)}
					<button
						onClick={onClose}
						className="rounded-lg border border-border-default px-4 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 transition-colors"
					>
						Close
					</button>
				</DrawerFooter>
			</Drawer>

			<ConfirmDialog
				open={confirmDisable}
				onClose={() => setConfirmDisable(false)}
				onConfirm={handleDisable}
				title="Disable coupon"
				description={
					detail
						? `Disable ${detail.code}? It will immediately stop being accepted at checkout and cannot be re-enabled from this panel.`
						: ""
				}
				confirmLabel="Disable"
				destructive
				isLoading={isDisabling}
			/>

			<ConfirmDialog
				open={confirmDelete}
				onClose={() => setConfirmDelete(false)}
				onConfirm={handleDelete}
				title="Delete coupon"
				description={
					detail
						? `Permanently delete unused coupon ${detail.code}? This action cannot be undone.`
						: ""
				}
				confirmLabel="Delete"
				destructive
				isLoading={isDeleting}
			/>
		</>
	)
}
