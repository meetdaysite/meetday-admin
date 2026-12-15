"use client"

import { useEffect, useId, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { RefreshCw, Loader2 } from "lucide-react"
import { Drawer, DrawerFooter } from "@/components/ui/drawer"
import { createCoupon, setCouponCommunities, updateCoupon } from "@/lib/api/coupons"
import { getEventById, getEventEligibility, getEvents } from "@/lib/api/events"
import type { Coupon, CouponTarget, DiscountType } from "@/types"
import axios from "axios"
import { toast } from "sonner"

function getLocalTodayDateTimeMin(): string {
	const d = new Date()
	const pad = (n: number) => String(n).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00`
}

//  Helpers

function generateCode(): string {
	const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	const suffix = Array.from({ length: 6 }, () =>
		chars[Math.floor(Math.random() * chars.length)],
	).join("")
	return `MEET-${suffix}`
}

function inputCls(hasError?: boolean) {
	return `w-full rounded-lg border ${
		hasError ? "border-red-300" : "border-border-default"
	} bg-surface-canvas px-3 py-2.5 text-sm placeholder:text-text-tertiary focus:border-border-focus focus:outline-none focus:ring-2 focus:ring-border-focus/10 transition-colors`
}

function getApiErrorMessage(err: unknown): string {
	if (axios.isAxiosError(err)) {
		const msg = err.response?.data?.message
		if (Array.isArray(msg)) return msg.join(", ")
		if (typeof msg === "string") return msg
		return err.message
	}
	return err instanceof Error ? err.message : "Something went wrong"
}

//  Types

export type CreateCouponDrawerProps = {
	open: boolean
	onClose: () => void
	onSuccess: () => void
	defaultEventId?: string
	coupon?: Coupon | null
}

function toDateTimeLocal(iso?: string | null): string {
	if (!iso) return ""
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return ""
	const pad = (n: number) => String(n).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

//  Component

export function CreateCouponDrawer({
	open,
	onClose,
	onSuccess,
	defaultEventId,
	coupon,
}: CreateCouponDrawerProps) {
	const uid = useId()
	const isEditMode = !!coupon

	//  Form state 
	const [code, setCode]                         = useState("")
	const [autoGenerate, setAutoGenerate]         = useState(false)
	const [description, setDescription]           = useState("")
	const [target, setTarget]                     = useState<CouponTarget>("ATTENDEE")
	const [isCommunityCoupon, setIsCommunityCoupon] = useState(true)
	const [eventId, setEventId]                   = useState("")
	const [discountType, setDiscountType]         = useState<DiscountType>("PERCENTAGE")
	const [discountValue, setDiscountValue]       = useState("")
	const [maxUsages, setMaxUsages]               = useState("")
	const [maxUsagesPerUser, setMaxUsagesPerUser] = useState("")
	const [validFrom, setValidFrom]               = useState("")
	const [validUntil, setValidUntil]             = useState("")
	const [selectedHostIds, setSelectedHostIds]   = useState<string[]>([])
	const [communitySearch, setCommunitySearch]   = useState("")

	//  UI state 
	const [errors, setErrors]       = useState<Record<string, string>>({})
	const [isSubmitting, setSubmitting] = useState(false)

	const { data: ticketedEventsData, isLoading: loadingEvents } = useQuery({
		queryKey: ["admin", "events", "TICKETED_ONLY", "coupon-select"],
		queryFn: () => getEvents({ kind: "TICKETED_ONLY", limit: 100 }),
		enabled: open && target === "ATTENDEE",
	})

	const { data: selectedEventDetail } = useQuery({
		queryKey: ["admin", "events", eventId, "detail-for-coupon"],
		queryFn: () => getEventById(eventId),
		enabled: open && target === "ATTENDEE" && isCommunityCoupon && !!eventId,
	})

	const { data: eligibleCommunities = [], isLoading: loadingEligibleCommunities } = useQuery({
		queryKey: ["admin", "events", eventId, "eligibility-for-coupon"],
		queryFn: () => getEventEligibility(eventId),
		enabled: open && target === "ATTENDEE" && isCommunityCoupon && !!eventId,
	})

	const filteredEligibleCommunities = useMemo(() => {
		const q = communitySearch.trim().toLowerCase()
		if (!q) return eligibleCommunities
		return eligibleCommunities.filter(
			(c) =>
				c.communityName.toLowerCase().includes(q) ||
				(c.hostProfile.user.email ?? "").toLowerCase().includes(q),
		)
	}, [eligibleCommunities, communitySearch])

	const { minPaidTierPrice, hasOnlyFreeTiers } = useMemo(() => {
		const tickets = selectedEventDetail?.tickets ?? []
		if (tickets.length === 0) {
			return { minPaidTierPrice: null as number | null, hasOnlyFreeTiers: false }
		}
		const paidPrices = tickets.map((t) => Number(t.price)).filter((p) => Number.isFinite(p) && p > 0)
		if (paidPrices.length === 0) {
			return { minPaidTierPrice: null as number | null, hasOnlyFreeTiers: true }
		}
		return { minPaidTierPrice: Math.min(...paidPrices), hasOnlyFreeTiers: false }
	}, [selectedEventDetail])

	// Sync coupon / defaultEventId / reset form when drawer opens/closes
	useEffect(() => {
		if (open) {
			if (coupon) {
				setCode(coupon.code)
				setAutoGenerate(false)
				setDescription(coupon.description ?? "")
				setTarget(coupon.target)
				setIsCommunityCoupon(coupon.target === "ATTENDEE" && !!coupon.eventId)
				setEventId(coupon.eventId ?? "")
				setDiscountType(coupon.discountType)
				setDiscountValue(String(coupon.discountValue))
				setMaxUsages(coupon.maxUsages != null ? String(coupon.maxUsages) : "")
				setMaxUsagesPerUser(coupon.maxUsagesPerUser != null ? String(coupon.maxUsagesPerUser) : "")
				setValidFrom(toDateTimeLocal(coupon.validFrom))
				setValidUntil(toDateTimeLocal(coupon.validUntil))
				setSelectedHostIds((coupon.communityEligibilities ?? []).map((c) => c.hostProfileId))
				setCommunitySearch("")
				setErrors({})
				return
			}
			if (defaultEventId) {
				setTarget("ATTENDEE")
				setIsCommunityCoupon(true)
				setEventId(defaultEventId)
			}
			return
		}
		setCode("")
		setAutoGenerate(false)
		setDescription("")
		setTarget("ATTENDEE")
		setIsCommunityCoupon(true)
		setEventId("")
		setDiscountType("PERCENTAGE")
		setDiscountValue("")
		setMaxUsages("")
		setMaxUsagesPerUser("")
		setValidFrom("")
		setValidUntil("")
		setSelectedHostIds([])
		setCommunitySearch("")
		setErrors({})
	}, [open, defaultEventId, coupon])

	function handleAutoGenerate() {
		setCode(generateCode())
		setAutoGenerate(true)
	}

	function handleCodeEdit(value: string) {
		setCode(value.toUpperCase())
		setAutoGenerate(false)
	}

	function validate(): boolean {
		const errs: Record<string, string> = {}

		if (!code.trim()) {
			errs.code = "Coupon code is required."
		} else if (!/^[A-Z0-9_-]{3,30}$/.test(code.trim())) {
			errs.code = "Code must be 3-30 chars: uppercase letters, numbers, - or _."
		}

		if (target === "ATTENDEE" && isCommunityCoupon && !eventId) {
			errs.eventId = "Select a Ticketed Event for this community coupon."
		}

		const val = Number(discountValue)
		if (!discountValue || isNaN(val) || val <= 0) {
			errs.discountValue = "Enter a valid positive number."
		} else if (discountType === "PERCENTAGE") {
			if (val < 1 || val > 100) {
				errs.discountValue = "Percentage must be between 1 and 100."
			}
		} else if (
			discountType === "FLAT" &&
			target === "ATTENDEE" &&
			isCommunityCoupon &&
			hasOnlyFreeTiers
		) {
			errs.discountValue = "All tiers on this event are free (₹0). Add a paid tier or use Percentage."
		} else if (discountType === "FLAT" && minPaidTierPrice !== null && val > minPaidTierPrice) {
			errs.discountValue = `Flat discount cannot exceed the cheapest paid tier price (₹${minPaidTierPrice}).`
		}

		if (maxUsages) {
			const v = Number(maxUsages)
			if (isNaN(v) || v < 1 || !Number.isInteger(v))
				errs.maxUsages = "Enter a valid positive integer, or leave blank for unlimited."
		}

		if (maxUsagesPerUser) {
			const v = Number(maxUsagesPerUser)
			if (isNaN(v) || v < 1 || !Number.isInteger(v))
				errs.maxUsagesPerUser = "Enter a valid positive integer, or leave blank for unlimited."
		}

		if (validFrom && validUntil && new Date(validFrom) >= new Date(validUntil)) {
			errs.validUntil = "End date/time must be after start date/time."
		}

		setErrors(errs)
		return Object.keys(errs).length === 0
	}

	async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault()
		if (!validate()) return

		const attachTicketedEvent = target === "ATTENDEE" && isCommunityCoupon

		setSubmitting(true)
		try {
			if (isEditMode && coupon) {
				const updated = await updateCoupon(coupon.id, {
					...(coupon.usageCount === 0 ? { code: code.trim() } : {}),
					description: description.trim() || null,
					discountType,
					discountValue: Number(discountValue),
					maxUsages: maxUsages ? Number(maxUsages) : null,
					maxUsagesPerUser: maxUsagesPerUser ? Number(maxUsagesPerUser) : null,
					validFrom: validFrom ? new Date(validFrom).toISOString() : null,
					validUntil: validUntil ? new Date(validUntil).toISOString() : null,
				})
				if (attachTicketedEvent && eventId) {
					await setCouponCommunities(updated.id, selectedHostIds)
				}
				toast.success("Coupon updated", {
					description: `${updated.code} changes saved.`,
				})
			} else {
				const created = await createCoupon({
					code: code.trim(),
					...(description.trim() && { description: description.trim() }),
					target,
					discountType,
					discountValue: Number(discountValue),
					maxUsages: maxUsages ? Number(maxUsages) : null,
					maxUsagesPerUser: maxUsagesPerUser ? Number(maxUsagesPerUser) : null,
					...(validFrom ? { validFrom: new Date(validFrom).toISOString() } : {}),
					...(validUntil ? { validUntil: new Date(validUntil).toISOString() } : {}),
					...(attachTicketedEvent ? { eventId, forTicketedEvent: true } : {}),
				})
				if (attachTicketedEvent && selectedHostIds.length > 0) {
					await setCouponCommunities(created.id, selectedHostIds)
				}
				toast.success("Coupon created", {
					description: `${created.code} is now live and can be redeemed.`,
				})
			}
			onClose()
			onSuccess()
		} catch (err) {
			const message = getApiErrorMessage(err)
			if (axios.isAxiosError(err) && err.response?.status === 409) {
				setErrors({ code: message || "A coupon with this code already exists." })
			} else {
				toast.error(isEditMode ? "Failed to update coupon" : "Failed to create coupon", {
					description: message,
				})
			}
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<Drawer
			open={open}
			onClose={onClose}
			title={isEditMode ? `Edit Coupon · ${coupon?.code ?? ""}` : "New Coupon"}
			description={
				isEditMode
					? "Update coupon discount, limits, validity, or linked communities."
					: "Create a new discount coupon for hosts or attendees."
			}
			width="max-w-md"
		>
			<form id="create-coupon-form" noValidate onSubmit={handleSubmit} className="space-y-5">
				{/*  Code  */}
				<div className="space-y-1.5">
					<label htmlFor={`${uid}-code`} className="block text-xs font-medium text-text-primary">
						Coupon Code *
					</label>
					<div className="flex gap-2">
						<input
							id={`${uid}-code`}
							value={code}
							onChange={(e) => handleCodeEdit(e.target.value)}
							disabled={isEditMode && (coupon?.usageCount ?? 0) > 0}
							placeholder="e.g. SUMMER20"
							maxLength={30}
							className={`${inputCls(!!errors.code)} flex-1 font-mono tracking-wide disabled:opacity-60`}
						/>
						{!isEditMode && (
							<button
								type="button"
								onClick={handleAutoGenerate}
								title="Auto-generate code"
								className="inline-flex items-center gap-1.5 shrink-0 rounded-lg border border-border-default px-3 py-2.5 text-xs font-semibold text-text-secondary hover:bg-neutral-50 transition-colors"
							>
								<RefreshCw size={12} className={autoGenerate ? "text-text-brand" : ""} />
								Auto
							</button>
						)}
					</div>
					{isEditMode && (coupon?.usageCount ?? 0) > 0 && (
						<p className="text-[11px] text-text-tertiary">Code cannot be renamed after redemptions.</p>
					)}
					{autoGenerate && (
						<p className="text-[11px] text-text-tertiary">Auto-generated. You can still edit it.</p>
					)}
					{errors.code && (
						<p className="text-[11px] text-red-600">{errors.code}</p>
					)}
				</div>

				{/*  Description  */}
				<div className="space-y-1.5">
					<label htmlFor={`${uid}-desc`} className="block text-xs font-medium text-text-primary">
						Description
					</label>
					<input
						id={`${uid}-desc`}
						value={description}
						onChange={(e) => setDescription(e.target.value)}
						placeholder="Internal note about this coupon's purpose"
						className={inputCls()}
					/>
				</div>

				{/*  Target  */}
				<div className="space-y-1.5">
					<label htmlFor={`${uid}-target`} className="block text-xs font-medium text-text-primary">
						Target *
					</label>
					<div className="grid grid-cols-2 gap-2">
						{(["ATTENDEE", "HOST"] as CouponTarget[]).map((t) => (
							<label
								key={t}
								className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 transition-colors ${
									target === t
										? "border-border-focus bg-surface-brand-soft"
										: "border-border-default hover:border-border-strong hover:bg-neutral-50"
								}`}
							>
								<input
									type="radio"
									checked={target === t}
									disabled={isEditMode}
									onChange={() => {
										setTarget(t)
										if (t === "HOST") {
											setEventId("")
										}
									}}
									className="accent-brand-red"
								/>
								<div>
									<p className="text-xs font-semibold text-text-primary">
										{t === "ATTENDEE" ? "Attendee" : "Host"}
									</p>
									<p className="text-[11px] text-text-tertiary leading-relaxed">
										{t === "ATTENDEE" ? "Applied to attendee tickets" : "Applied to host fees"}
									</p>
								</div>
							</label>
						))}
					</div>
				</div>

				{/*  Community / Ticketed Event scope  */}
				{target === "ATTENDEE" && (
					<div className="space-y-3 rounded-xl border border-border-subtle bg-neutral-50/60 p-3.5">
						<div className="flex items-center justify-between gap-2">
							<div>
								<p className="text-xs font-semibold text-text-primary">
									Community Coupon (Ticketed Events)
								</p>
								<p className="text-[11px] text-text-tertiary">
									Tie this coupon to a specific Ticketed Event.
								</p>
							</div>
							<input
								type="checkbox"
								checked={isCommunityCoupon}
								disabled={isEditMode}
								onChange={(e) => {
									setIsCommunityCoupon(e.target.checked)
									if (!e.target.checked) {
										setEventId("")
									}
								}}
								className="h-4 w-4 accent-brand-red cursor-pointer"
							/>
						</div>

						{isCommunityCoupon && (
							<div className="space-y-1.5">
								<label htmlFor={`${uid}-eventId`} className="block text-xs font-medium text-text-primary">
									Ticketed Event *
								</label>
								<select
									id={`${uid}-eventId`}
									value={eventId}
									onChange={(e) => {
										setEventId(e.target.value)
										setSelectedHostIds([])
									}}
									disabled={loadingEvents || isEditMode}
									className={inputCls(!!errors.eventId)}
								>
									<option value="">
										{loadingEvents ? "Loading Ticketed Events…" : "Select a Ticketed Event…"}
									</option>
									{(ticketedEventsData?.events ?? []).map((ev) => (
										<option key={ev.id} value={ev.id}>
											{ev.title} ({ev.city})
										</option>
									))}
								</select>
								{errors.eventId && (
									<p className="text-[11px] text-red-600">{errors.eventId}</p>
								)}

								{eventId && (
									<div className="space-y-2 pt-2">
										<div className="flex items-center justify-between">
											<label className="block text-xs font-medium text-text-primary">
												Linked Communities (Eligible Only)
											</label>
											<span className="text-[11px] text-text-tertiary">
												{selectedHostIds.length} selected
											</span>
										</div>
										<input
											type="text"
											value={communitySearch}
											onChange={(e) => setCommunitySearch(e.target.value)}
											placeholder="Filter eligible communities…"
											className={inputCls()}
										/>
										<div className="max-h-36 overflow-y-auto rounded-lg border border-border-default bg-surface-canvas divide-y divide-border-subtle">
											{loadingEligibleCommunities ? (
												<p className="py-3 text-center text-xs text-text-tertiary">
													Loading eligible communities…
												</p>
											) : filteredEligibleCommunities.length === 0 ? (
												<p className="py-3 text-center text-xs text-text-tertiary">
													No eligible communities for this event yet.
												</p>
											) : (
												filteredEligibleCommunities.map((c) => {
													const checked = selectedHostIds.includes(c.hostProfileId)
													return (
														<label
															key={c.hostProfileId}
															className="flex items-center gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-neutral-50"
														>
															<input
																type="checkbox"
																checked={checked}
																onChange={() =>
																	setSelectedHostIds((prev) =>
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
											Only linked communities can use this coupon. A coupon with no links cannot be used.
										</p>
									</div>
								)}
							</div>
						)}
					</div>
				)}

				{/*  Discount  */}
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-type`} className="block text-xs font-medium text-text-primary">
							Discount Type *
						</label>
						<select
							id={`${uid}-type`}
							value={discountType}
							onChange={(e) => {
								setDiscountType(e.target.value as DiscountType)
								setErrors((prev) => ({ ...prev, discountValue: "" }))
							}}
							className={inputCls()}
						>
							<option value="PERCENTAGE">Percentage (%)</option>
							<option value="FLAT">Flat amount (₹)</option>
						</select>
					</div>
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-value`} className="block text-xs font-medium text-text-primary">
							{discountType === "PERCENTAGE" ? "Percentage *" : "Amount (₹) *"}
						</label>
						<input
							id={`${uid}-value`}
							type="number"
							min={discountType === "PERCENTAGE" ? 1 : 0.01}
							step={discountType === "PERCENTAGE" ? 1 : "any"}
							value={discountValue}
							onChange={(e) => setDiscountValue(e.target.value)}
							placeholder={discountType === "PERCENTAGE" ? "e.g. 20" : "e.g. 100"}
							className={inputCls(!!errors.discountValue)}
						/>
						{discountType === "FLAT" && hasOnlyFreeTiers && (
							<p className="text-[11px] text-amber-700">
								All tiers on the selected event are ₹0; add a paid tier or switch to Percentage.
							</p>
						)}
						{discountType === "FLAT" && minPaidTierPrice !== null && (
							<p className="text-[11px] text-text-tertiary">
								Max allowed: ₹{minPaidTierPrice} (cheapest paid tier).
							</p>
						)}
						{errors.discountValue && (
							<p className="text-[11px] text-red-600">{errors.discountValue}</p>
						)}
					</div>
				</div>

				{/*  Usage limits  */}
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-maxUsages`} className="block text-xs font-medium text-text-primary">
							Total Usage Limit
						</label>
						<input
							id={`${uid}-maxUsages`}
							type="number"
							min={1}
							step={1}
							value={maxUsages}
							onChange={(e) => setMaxUsages(e.target.value)}
							placeholder="Unlimited"
							className={inputCls(!!errors.maxUsages)}
						/>
						{errors.maxUsages && (
							<p className="text-[11px] text-red-600">{errors.maxUsages}</p>
						)}
						<p className="text-[11px] text-text-tertiary">Max total redemptions.</p>
					</div>
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-maxUsagesPerUser`} className="block text-xs font-medium text-text-primary">
							Limit Per User
						</label>
						<input
							id={`${uid}-maxUsagesPerUser`}
							type="number"
							min={1}
							step={1}
							value={maxUsagesPerUser}
							onChange={(e) => setMaxUsagesPerUser(e.target.value)}
							placeholder="Unlimited"
							className={inputCls(!!errors.maxUsagesPerUser)}
						/>
						{errors.maxUsagesPerUser && (
							<p className="text-[11px] text-red-600">{errors.maxUsagesPerUser}</p>
						)}
						<p className="text-[11px] text-text-tertiary">Max per single user.</p>
					</div>
				</div>

				{/*  Validity window  */}
				{(() => {
					const todayMin = getLocalTodayDateTimeMin()
					return (
						<div className="grid grid-cols-2 gap-3">
							<div className="space-y-1.5">
								<label htmlFor={`${uid}-validFrom`} className="block text-xs font-medium text-text-primary">
									Valid From
								</label>
								<input
									id={`${uid}-validFrom`}
									type="datetime-local"
									min={todayMin}
									value={validFrom}
									onChange={(e) => {
										const nextFrom = e.target.value
										setValidFrom(nextFrom)
										if (nextFrom && validUntil && validUntil < nextFrom) {
											setValidUntil("")
										}
									}}
									className={inputCls(!!errors.validFrom)}
								/>
								{errors.validFrom && (
									<p className="text-[11px] text-red-600">{errors.validFrom}</p>
								)}
							</div>
							<div className="space-y-1.5">
								<label htmlFor={`${uid}-validUntil`} className="block text-xs font-medium text-text-primary">
									Valid Until
								</label>
								<input
									id={`${uid}-validUntil`}
									type="datetime-local"
									min={validFrom || todayMin}
									value={validUntil}
									onChange={(e) => setValidUntil(e.target.value)}
									className={inputCls(!!errors.validUntil)}
								/>
								{errors.validUntil && (
									<p className="text-[11px] text-red-600">{errors.validUntil}</p>
								)}
							</div>
						</div>
					)
				})()}
			</form>

			<DrawerFooter>
				<button
					type="button"
					onClick={onClose}
					disabled={isSubmitting}
					className="rounded-lg border border-border-default px-4 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 transition-colors disabled:opacity-50"
				>
					Cancel
				</button>
				<button
					type="submit"
					form="create-coupon-form"
					disabled={isSubmitting}
					className="flex items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-xs font-semibold text-white hover:bg-action-primary-hover transition-colors disabled:opacity-70"
				>
					{isSubmitting && <Loader2 size={13} className="animate-spin" />}
					{isEditMode ? "Save Changes" : "Create Coupon"}
				</button>
			</DrawerFooter>
		</Drawer>
	)
}
