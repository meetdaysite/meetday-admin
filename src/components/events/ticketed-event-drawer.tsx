"use client"

import { useEffect, useMemo, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { type ColumnDef } from "@tanstack/react-table"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import axios from "axios"
import {
	Archive,
	ArchiveRestore,
	Ban,
	BarChart3,
	Calendar,
	Check,
	ChevronLeft,
	ChevronRight,
	Clock,
	Copy,
	Download,
	ExternalLink,
	Link2,
	Loader2,
	MapPin,
	Pencil,
	Plus,
	QrCode,
	Receipt,
	RefreshCw,
	Search,
	ShieldOff,
	Ticket,
	Trash2,
	Users,
	X,
} from "lucide-react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { CreateEventDrawer } from "@/components/events/create-event-drawer"
import { ReasonDialog } from "@/components/events/event-review-drawer"
import { DataTable } from "@/components/ui/data-table"
import { Drawer, DrawerFooter } from "@/components/ui/drawer"
import { StatusBadge } from "@/components/ui/status-badge"
import { Switch } from "@/components/ui/Switch"
import {
	addEventEligibility,
	archiveEvent,
	createOrGetEventScannerSession,
	deleteEvent,
	exportTicketedEventOrdersCsv,
	forceCancelEvent,
	getEventById,
	getEventEligibility,
	getEventScannerStatus,
	getTicketedEventCommunityReports,
	getTicketedEventOrders,
	regenerateEligibilityCode,
	revokeEventScannerSession,
	unarchiveEvent,
	updateEventEligibility,
} from "@/lib/api/events"
import { getHosts } from "@/lib/api/hosts"
import { formatCurrency, formatDate, formatDateTime } from "@/lib/formatters"
import type {
	Event,
	EventEligibility,
	TicketedEventCommunityReportRow,
	TicketedEventOrder,
} from "@/types"

const FRONTEND_BASE_URL = (process.env.NEXT_PUBLIC_FRONTEND_URL ?? "https://app.meetday.ai").replace(/\/+$/, "")

function getApiErrorMessage(err: unknown): string {
	if (axios.isAxiosError(err)) {
		const msg = err.response?.data?.message
		if (Array.isArray(msg)) return msg.join(", ")
		if (typeof msg === "string") return msg
		return err.message
	}
	return err instanceof Error ? err.message : "Something went wrong"
}

export type TicketedEventDrawerProps = {
	open: boolean
	onClose: () => void
	event: Event | null
	onEventUpdated?: () => void
	onEventDeleted?: () => void
}

type DrawerTab = "communities" | "report" | "orders"

const ORDERS_PAGE_LIMIT = 20

export function TicketedEventDrawer({
	open,
	onClose,
	event,
	onEventUpdated,
	onEventDeleted,
}: TicketedEventDrawerProps) {
	const queryClient = useQueryClient()
	const eventId = event?.id

	const [activeTab, setActiveTab] = useState<DrawerTab>("communities")
	const [editDrawerOpen, setEditDrawerOpen] = useState(false)
	const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
	const [confirmDeleteEvent, setConfirmDeleteEvent] = useState(false)
	const [deletingEvent, setDeletingEvent] = useState(false)
	const [archivingEvent, setArchivingEvent] = useState(false)
	const [orderCommunityFilter, setOrderCommunityFilter] = useState("")
	const [orderStatusFilter, setOrderStatusFilter] = useState("")
	const [orderPage, setOrderPage] = useState(1)
	const [exportingCsv, setExportingCsv] = useState(false)

	useEffect(() => {
		setActiveTab("communities")
		setOrderCommunityFilter("")
		setOrderStatusFilter("")
		setOrderPage(1)
		setAddCommunitiesOpen(false)
		setHostSearch("")
		setHostCityFilter("")
		setHostStatusFilter("")
		setSelectedHostIds([])
		setTierCapInputs({})
		setManualCapTierIds([])
		setEditCapsTarget(null)
		setEditTierCapValues({})
	}, [eventId, open])

	const [addCommunitiesOpen, setAddCommunitiesOpen] = useState(false)
	const [hostSearch, setHostSearch] = useState("")
	const [hostCityFilter, setHostCityFilter] = useState("")
	const [hostStatusFilter, setHostStatusFilter] = useState("")
	const [selectedHostIds, setSelectedHostIds] = useState<string[]>([])
	const [customCodeInputs, setCustomCodeInputs] = useState<Record<string, string>>({})
	const [tierCapInputs, setTierCapInputs] = useState<Record<string, string>>({})
	const [manualCapTierIds, setManualCapTierIds] = useState<string[]>([])
	const [adding, setAdding] = useState(false)

	const [copiedId, setCopiedId] = useState<string | null>(null)
	const [editingCodeId, setEditingCodeId] = useState<string | null>(null)
	const [editingCodeValue, setEditingCodeValue] = useState("")
	const [savingCodeId, setSavingCodeId] = useState<string | null>(null)
	const [togglingId, setTogglingId] = useState<string | null>(null)
	const [editCapsTarget, setEditCapsTarget] = useState<EventEligibility | null>(null)
	const [editTierCapValues, setEditTierCapValues] = useState<Record<string, string>>({})
	const [savingCaps, setSavingCaps] = useState(false)

	const [regenTarget, setRegenTarget] = useState<EventEligibility | null>(null)
	const [regenerating, setRegenerating] = useState(false)

	const [launchingScanner, setLaunchingScanner] = useState(false)
	const [confirmRevokeScanner, setConfirmRevokeScanner] = useState(false)
	const [revokingScanner, setRevokingScanner] = useState(false)

	const {
		data: scannerStatus,
		refetch: refetchScannerStatus,
	} = useQuery({
		queryKey: ["admin", "events", eventId, "scanner-status"],
		queryFn: () => getEventScannerStatus(eventId!),
		enabled: open && !!eventId,
		refetchInterval: open && !!eventId ? 15_000 : false,
	})

	const { data: detail, isLoading: loadingDetail } = useQuery({
		queryKey: ["admin", "events", eventId, "ticketed-detail"],
		queryFn: () => getEventById(eventId!),
		enabled: open && !!eventId,
	})

	const {
		data: eligibilityRows = [],
		isLoading: loadingEligibility,
		refetch: refetchEligibility,
	} = useQuery({
		queryKey: ["admin", "events", eventId, "eligibility"],
		queryFn: () => getEventEligibility(eventId!),
		enabled: open && !!eventId,
	})

	const {
		data: hostsData,
		isLoading: loadingHosts,
		isError: hostsError,
		error: hostsErr,
		refetch: refetchHosts,
	} = useQuery({
		queryKey: ["admin", "hosts", "eligibility-picker", hostSearch],
		queryFn: async () => {
			const searchParam = hostSearch.trim() ? { search: hostSearch.trim() } : {}
			const first = await getHosts({ page: 1, limit: 100, ...searchParam })
			if (first.total <= 100 || first.hosts.length >= first.total) return first
			const totalPages = Math.min(Math.ceil(first.total / 100), 10)
			const rest = await Promise.all(
				Array.from({ length: totalPages - 1 }, (_, i) =>
					getHosts({ page: i + 2, limit: 100, ...searchParam }),
				),
			)
			return {
				...first,
				hosts: [...first.hosts, ...rest.flatMap((r) => r.hosts)],
			}
		},
		enabled: open && addCommunitiesOpen,
	})

	const {
		data: reportData,
		isLoading: loadingReport,
	} = useQuery({
		queryKey: ["admin", "events", eventId, "community-reports"],
		queryFn: () => getTicketedEventCommunityReports(eventId!),
		enabled: open && !!eventId && activeTab === "report",
	})

	const {
		data: ordersData,
		isLoading: loadingOrders,
	} = useQuery({
		queryKey: [
			"admin",
			"events",
			eventId,
			"orders",
			orderCommunityFilter,
			orderStatusFilter,
			orderPage,
		],
		queryFn: () =>
			getTicketedEventOrders(eventId!, {
				...(orderCommunityFilter ? { community: orderCommunityFilter } : {}),
				...(orderStatusFilter ? { status: orderStatusFilter } : {}),
				page: orderPage,
				limit: ORDERS_PAGE_LIMIT,
			}),
		enabled: open && !!eventId && activeTab === "orders",
	})

	const reportRows = useMemo<TicketedEventCommunityReportRow[]>(() => {
		if (!reportData) return []
		return [...reportData.communities, reportData.unattributed]
	}, [reportData])

	const reportColumns = useMemo<ColumnDef<TicketedEventCommunityReportRow>[]>(
		() => [
			{
				id: "community",
				header: "Community",
				accessorFn: (r) => r.communityName,
				cell: ({ row }) => {
					const item = row.original
					const isUnattributed = item.eligibilityId === null
					return (
						<div>
							<p className="font-semibold text-text-primary">{item.communityName}</p>
							{item.communityCode ? (
								<span className="inline-block mt-0.5 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] text-text-secondary">
									{item.communityCode}
								</span>
							) : (
								isUnattributed && (
									<span className="text-[11px] font-normal text-text-tertiary">
										Direct / no community code
									</span>
								)
							)}
						</div>
					)
				},
			},
			{
				id: "ticketsByTier",
				header: "Tickets by Tier",
				enableSorting: false,
				cell: ({ row }) => {
					const tierCaps = row.original.tierCaps ?? []
					const tiers = row.original.ticketsByTier
					if (tierCaps.length > 0) {
						const qtyByName = new Map(tiers.map((t) => [t.tierName, t.quantity]))
						return (
							<div className="space-y-0.5 text-xs">
								{tierCaps.map((cap) => {
									const qty = qtyByName.get(cap.tierName) ?? cap.soldCount
									return (
										<div key={cap.ticketId} className="whitespace-nowrap">
											<span className="text-text-secondary">{cap.tierName}:</span>{" "}
											<span className="font-semibold text-text-primary">{qty}</span>
											<span className="text-text-tertiary">
												{" / "}
												{cap.maxTickets !== null ? cap.maxTickets : "∞"}
											</span>
										</div>
									)
								})}
							</div>
						)
					}
					if (tiers.length === 0) {
						return <span className="text-xs font-normal text-text-tertiary">—</span>
					}
					return (
						<div className="space-y-0.5 text-xs">
							{tiers.map((t) => (
								<div key={t.tierName} className="whitespace-nowrap">
									<span className="text-text-secondary">{t.tierName}:</span>{" "}
									<span className="font-semibold text-text-primary">{t.quantity}</span>
								</div>
							))}
						</div>
					)
				},
			},
			{
				id: "totalTickets",
				header: "Total Sold",
				accessorFn: (r) => r.totalTickets,
				cell: ({ row }) => {
					const item = row.original
					return (
						<span className="whitespace-nowrap">
							{item.totalTickets}
							{item.maxTickets !== null ? (
								<span className="text-xs font-normal text-text-tertiary"> / {item.maxTickets}</span>
							) : null}
						</span>
					)
				},
			},
			{
				id: "grossAmount",
				header: "Gross",
				accessorFn: (r) => r.grossAmount,
				cell: ({ row }) => formatCurrency(row.original.grossAmount),
			},
			{
				id: "discountGiven",
				header: "Discount",
				accessorFn: (r) => r.discountGiven,
				cell: ({ row }) =>
					row.original.discountGiven > 0 ? (
						<span className="text-amber-700">-{formatCurrency(row.original.discountGiven)}</span>
					) : (
						<span className="text-text-tertiary">₹0</span>
					),
			},
			{
				id: "netAmount",
				header: "Net Paid",
				accessorFn: (r) => r.netAmount,
				cell: ({ row }) => formatCurrency(row.original.netAmount),
			},
			{
				id: "couponsUsed",
				header: "Coupons",
				enableSorting: false,
				cell: ({ row }) => {
					const assigned = row.original.assignedCoupons ?? []
					const usedOnly = (row.original.couponsUsed ?? []).filter(
						(u) => !assigned.some((a) => a.code === u.code),
					)
					if (assigned.length === 0 && usedOnly.length === 0) {
						return <span className="text-xs font-normal text-text-tertiary">—</span>
					}
					return (
						<div className="flex flex-wrap gap-1">
							{assigned.map((c) => {
								const disc = c.discountType === "PERCENTAGE" ? `${c.discountValue}%` : `₹${c.discountValue}`
								return (
									<span
										key={c.id}
										className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
											c.isActive
												? "bg-emerald-50 border-emerald-200 text-emerald-800"
												: "bg-neutral-100 border-border-subtle text-text-tertiary"
										}`}
									>
										{c.code} ({disc} · {c.usedCount} used)
									</span>
								)
							})}
							{usedOnly.map((c) => (
								<span
									key={c.code}
									className="rounded bg-neutral-100 border border-border-subtle px-1.5 py-0.5 font-mono text-[11px]"
								>
									{c.code} ×{c.count}
								</span>
							))}
						</div>
					)
				},
			},
			{
				id: "scanned",
				header: "Scanned / Issued",
				accessorFn: (r) => r.scannedCount,
				cell: ({ row }) => (
					<span className="whitespace-nowrap">
						{row.original.scannedCount} / {row.original.issued}
					</span>
				),
			},
		],
		[],
	)

	const orderColumns = useMemo<ColumnDef<TicketedEventOrder>[]>(
		() => [
			{
				id: "bookingId",
				header: "Booking",
				accessorFn: (r) => r.bookingId,
				cell: ({ row }) => (
					<div>
						<p className="font-mono text-xs font-bold text-text-primary">{row.original.bookingId}</p>
						<p className="text-[11px] font-normal text-text-tertiary whitespace-nowrap">
							{formatDateTime(row.original.createdAt)}
						</p>
					</div>
				),
			},
			{
				id: "buyer",
				header: "Buyer",
				accessorFn: (r) => r.buyerName,
				cell: ({ row }) => (
					<div className="min-w-0">
						<p className="text-xs font-semibold text-text-primary truncate">{row.original.buyerName}</p>
						<p className="text-[11px] font-normal text-text-tertiary truncate">{row.original.buyerEmail}</p>
						{row.original.buyerPhone && (
							<p className="text-[11px] font-normal text-text-tertiary">{row.original.buyerPhone}</p>
						)}
					</div>
				),
			},
			{
				id: "community",
				header: "Community",
				accessorFn: (r) => r.communityName,
				cell: ({ row }) => (
					<div>
						<p className="text-xs font-medium text-text-primary">{row.original.communityName}</p>
						{row.original.communityCode && (
							<span className="inline-block mt-0.5 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-text-secondary">
								{row.original.communityCode}
							</span>
						)}
					</div>
				),
			},
			{
				id: "tiers",
				header: "Tiers",
				enableSorting: false,
				cell: ({ row }) => (
					<div className="text-xs space-y-0.5">
						{row.original.ticketsByTier.map((t) => (
							<div key={t.tierName} className="whitespace-nowrap">
								{t.tierName} ×{t.quantity}
							</div>
						))}
					</div>
				),
			},
			{
				id: "coupon",
				header: "Coupon",
				accessorFn: (r) => r.couponCode ?? "",
				cell: ({ row }) =>
					row.original.couponCode ? (
						<span className="rounded bg-neutral-100 border border-border-subtle px-1.5 py-0.5 font-mono text-[11px]">
							{row.original.couponCode}
						</span>
					) : (
						<span className="text-xs font-normal text-text-tertiary">—</span>
					),
			},
			{
				id: "discount",
				header: "Discount",
				accessorFn: (r) => r.discountAmount,
				cell: ({ row }) =>
					row.original.discountAmount > 0 ? (
						<span className="text-xs text-amber-700">
							-{formatCurrency(row.original.discountAmount)}
						</span>
					) : (
						<span className="text-xs font-normal text-text-tertiary">—</span>
					),
			},
			{
				id: "amountPaid",
				header: "Paid",
				accessorFn: (r) => r.amountPaid,
				cell: ({ row }) => (
					<span className="text-xs font-semibold whitespace-nowrap">
						{formatCurrency(row.original.amountPaid)}
					</span>
				),
			},
			{
				id: "status",
				header: "Status",
				accessorFn: (r) => r.status,
				cell: ({ row }) => <StatusBadge status={row.original.status} />,
			},
		],
		[],
	)

	async function handleExportOrdersCsv() {
		if (!eventId) return
		setExportingCsv(true)
		try {
			await exportTicketedEventOrdersCsv(eventId, {
				...(orderCommunityFilter ? { community: orderCommunityFilter } : {}),
				...(orderStatusFilter ? { status: orderStatusFilter } : {}),
			})
			toast.success("Orders CSV downloaded")
		} catch (err) {
			toast.error("Failed to export orders CSV", { description: getApiErrorMessage(err) })
		} finally {
			setExportingCsv(false)
		}
	}

	async function handleDeleteEvent() {
		if (!eventId) return
		setDeletingEvent(true)
		try {
			await deleteEvent(eventId)
			toast.success("Ticketed event deleted")
			setConfirmDeleteEvent(false)
			onClose()
			onEventDeleted?.()
		} catch (err) {
			toast.error("Failed to delete event", { description: getApiErrorMessage(err) })
		} finally {
			setDeletingEvent(false)
		}
	}

	async function handleCancelEvent(reason: string) {
		if (!eventId) return
		try {
			await forceCancelEvent(eventId, reason)
			toast.success("Ticketed event cancelled")
			setCancelDialogOpen(false)
			queryClient.invalidateQueries({ queryKey: ["admin", "events", eventId] })
			onEventUpdated?.()
		} catch (err) {
			toast.error("Failed to cancel event", { description: getApiErrorMessage(err) })
			throw err
		}
	}

	const assignedHostIds = new Set(eligibilityRows.map((r) => r.hostProfileId))
	const unassignedHosts = (hostsData?.hosts ?? []).filter((h) => !assignedHostIds.has(h.id))
	const availableCityOptions = useMemo(() => {
		const cities = new Set<string>()
		for (const h of unassignedHosts) {
			for (const c of h.operatingCities ?? []) {
				if (c) cities.add(c)
			}
		}
		return Array.from(cities).sort((a, b) => a.localeCompare(b))
	}, [unassignedHosts])
	const availableHosts = useMemo(() => {
		return unassignedHosts.filter((h) => {
			if (hostCityFilter && !(h.operatingCities ?? []).includes(hostCityFilter)) return false
			if (hostStatusFilter && h.approvalStatus !== hostStatusFilter) return false
			return true
		})
	}, [unassignedHosts, hostCityFilter, hostStatusFilter])

	async function handleArchiveToggle() {
		if (!eventId) return
		const isArchived = Boolean((detail as { archivedAt?: string | null } | undefined)?.archivedAt ?? (event as { archivedAt?: string | null } | null)?.archivedAt)
		setArchivingEvent(true)
		try {
			if (isArchived) {
				await unarchiveEvent(eventId)
				toast.success("Event restored from archive")
			} else {
				await archiveEvent(eventId)
				toast.success("Event archived")
			}
			queryClient.invalidateQueries({ queryKey: ["admin", "events", eventId] })
			onClose()
			onEventUpdated?.()
		} catch (err) {
			toast.error(isArchived ? "Failed to restore event" : "Failed to archive event", {
				description: getApiErrorMessage(err),
			})
		} finally {
			setArchivingEvent(false)
		}
	}

	const isFirstCommunityBatch = eligibilityRows.length === 0

	useEffect(() => {
		if (!addCommunitiesOpen || !isFirstCommunityBatch) return
		const tickets = detail?.tickets ?? []
		if (tickets.length === 0) return
		const count = selectedHostIds.length
		setTierCapInputs((prev) => {
			const next = { ...prev }
			for (const tier of tickets) {
				if (manualCapTierIds.includes(tier.id)) continue
				next[tier.id] = count > 0 ? String(Math.floor(tier.totalCapacity / count)) : ""
			}
			return next
		})
	}, [addCommunitiesOpen, isFirstCommunityBatch, selectedHostIds.length, detail?.tickets, manualCapTierIds])

	const allocatedByTicketId = useMemo(() => {
		const map = new Map<string, number>()
		for (const row of eligibilityRows) {
			for (const cap of row.tierCaps ?? []) {
				if (cap.maxTickets !== null) {
					map.set(cap.ticketId, (map.get(cap.ticketId) ?? 0) + cap.maxTickets)
				}
			}
		}
		return map
	}, [eligibilityRows])

	const addCommunityCapValidation = useMemo(() => {
		const count = Math.max(1, selectedHostIds.length)
		const errors: Record<string, string> = {}
		for (const tier of detail?.tickets ?? []) {
			const raw = (tierCapInputs[tier.id] ?? "").trim()
			if (!raw) continue
			const parsed = Number(raw)
			if (!Number.isInteger(parsed) || parsed < 0) {
				errors[tier.id] = "Whole number >= 0 required"
				continue
			}
			const existingAllocated = allocatedByTicketId.get(tier.id) ?? 0
			const totalNeeded = existingAllocated + parsed * count
			if (totalNeeded > tier.totalCapacity) {
				errors[tier.id] = `Exceeds capacity (${totalNeeded}/${tier.totalCapacity})`
			}
		}
		return errors
	}, [detail?.tickets, tierCapInputs, allocatedByTicketId, selectedHostIds.length])

	const eventHasSoldTickets =
		(detail?.tickets ?? []).some((t) => (t.soldCount ?? 0) > 0) ||
		eligibilityRows.some((r) => r.soldCount > 0)

	const editCapValidation = useMemo(() => {
		const errors: Record<string, string> = {}
		if (!editCapsTarget) return errors
		const currentMap = new Map((editCapsTarget.tierCaps ?? []).map((c) => [c.ticketId, c]))
		for (const tier of detail?.tickets ?? []) {
			const current = currentMap.get(tier.id)
			const raw = (editTierCapValues[tier.id] ?? "").trim()
			if (!raw) continue
			const parsed = Number(raw)
			if (!Number.isInteger(parsed) || parsed < 0) {
				errors[tier.id] = "Whole number >= 0 required"
				continue
			}
			const sold = current?.soldCount ?? 0
			if (parsed < sold) {
				errors[tier.id] = `Below sold (${sold})`
				continue
			}
			if (eventHasSoldTickets && current) {
				if (current.maxTickets === null) {
					errors[tier.id] = "Cannot limit Unlimited cap after sales"
					continue
				}
				if (parsed < current.maxTickets) {
					errors[tier.id] = `Increase only (min ${current.maxTickets})`
					continue
				}
			}
			const totalAllocatedAll = allocatedByTicketId.get(tier.id) ?? 0
			const currentAllocated = current?.maxTickets ?? 0
			const otherAllocated = Math.max(0, totalAllocatedAll - currentAllocated)
			if (otherAllocated + parsed > tier.totalCapacity) {
				errors[tier.id] = `Total ${otherAllocated + parsed} exceeds ${tier.totalCapacity}`
			}
		}
		return errors
	}, [editCapsTarget, detail?.tickets, editTierCapValues, allocatedByTicketId, eventHasSoldTickets])

	function toggleHostSelection(id: string) {
		setSelectedHostIds((prev) =>
			prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
		)
	}

	async function handleAddCommunities() {
		if (!eventId || selectedHostIds.length === 0) return

		const firstCapErr = Object.values(addCommunityCapValidation)[0]
		if (firstCapErr) {
			toast.error("Invalid ticket category cap", { description: firstCapErr })
			return
		}

		const tierCaps = (detail?.tickets ?? []).map((t) => {
			const raw = (tierCapInputs[t.id] ?? "").trim()
			return {
				ticketId: t.id,
				maxTickets: raw === "" ? null : Number(raw),
			}
		})

		const customCodes: Record<string, string> = {}
		for (const id of selectedHostIds) {
			const trimmed = (customCodeInputs[id] ?? "").trim().toUpperCase()
			if (!trimmed) continue
			if (!/^[A-Z0-9_-]{3,32}$/.test(trimmed)) {
				toast.error("Invalid community code", {
					description: `"${trimmed}" must be 3–32 chars (A-Z, 0-9, -, _)`,
				})
				return
			}
			customCodes[id] = trimmed
		}

		setAdding(true)
		try {
			const added = await addEventEligibility(eventId, {
				hostProfileIds: selectedHostIds,
				...(tierCaps.length > 0 ? { tierCaps } : {}),
				...(Object.keys(customCodes).length > 0 ? { customCodes } : {}),
			})
			toast.success(
				added.length > 0
					? `Added ${added.length} eligible ${added.length === 1 ? "community" : "communities"}`
					: "Selected communities were already eligible",
			)
			setSelectedHostIds([])
			setCustomCodeInputs({})
			setTierCapInputs({})
			setManualCapTierIds([])
			setHostSearch("")
			setHostCityFilter("")
			setHostStatusFilter("")
			setAddCommunitiesOpen(false)
			await refetchEligibility()
			queryClient.invalidateQueries({ queryKey: ["admin", "events", eventId] })
		} catch (err) {
			toast.error("Failed to add eligible communities", { description: getApiErrorMessage(err) })
		} finally {
			setAdding(false)
		}
	}

	async function handleToggleActive(row: EventEligibility) {
		if (!eventId) return
		setTogglingId(row.id)
		try {
			await updateEventEligibility(eventId, row.id, { isActive: !row.isActive })
			toast.success(`${row.communityName} is now ${!row.isActive ? "active" : "inactive"}`)
			await refetchEligibility()
		} catch (err) {
			toast.error("Failed to update community status", { description: getApiErrorMessage(err) })
		} finally {
			setTogglingId(null)
		}
	}

	function openEditCapsModal(row: EventEligibility) {
		const initialValues: Record<string, string> = {}
		const capByTicketId = new Map((row.tierCaps ?? []).map((c) => [c.ticketId, c]))
		for (const tier of detail?.tickets ?? []) {
			const existingCap = capByTicketId.get(tier.id)
			initialValues[tier.id] =
				existingCap && existingCap.maxTickets !== null ? String(existingCap.maxTickets) : ""
		}
		setEditTierCapValues(initialValues)
		setEditCapsTarget(row)
	}

	async function handleSaveCaps() {
		if (!eventId || !editCapsTarget) return
		const firstCapErr = Object.values(editCapValidation)[0]
		if (firstCapErr) {
			toast.error("Invalid ticket category cap", { description: firstCapErr })
			return
		}

		const tierCaps = (detail?.tickets ?? []).map((t) => {
			const raw = (editTierCapValues[t.id] ?? "").trim()
			return {
				ticketId: t.id,
				maxTickets: raw === "" ? null : Number(raw),
			}
		})

		setSavingCaps(true)
		try {
			await updateEventEligibility(eventId, editCapsTarget.id, { tierCaps })
			toast.success("Category ticket caps updated")
			setEditCapsTarget(null)
			await refetchEligibility()
			queryClient.invalidateQueries({ queryKey: ["admin", "events", eventId] })
		} catch (err) {
			toast.error("Failed to update category caps", { description: getApiErrorMessage(err) })
		} finally {
			setSavingCaps(false)
		}
	}

	async function handleConfirmRegenerate() {
		if (!eventId || !regenTarget) return
		setRegenerating(true)
		try {
			const updated = await regenerateEligibilityCode(eventId, regenTarget.id)
			toast.success("Code regenerated", {
				description: `${updated.communityName}: ${updated.communityCode}`,
			})
			setRegenTarget(null)
			await refetchEligibility()
		} catch (err) {
			toast.error("Failed to regenerate code", { description: getApiErrorMessage(err) })
		} finally {
			setRegenerating(false)
		}
	}

	async function handleSaveCommunityCode(row: EventEligibility) {
		if (!eventId) return
		const normalized = editingCodeValue.trim().toUpperCase()
		if (!/^[A-Z0-9_-]{3,32}$/.test(normalized)) {
			toast.error("Invalid community code", {
				description: "Code must be 3–32 characters using only A-Z, 0-9, -, or _.",
			})
			return
		}
		if (normalized === row.communityCode) {
			setEditingCodeId(null)
			return
		}
		setSavingCodeId(row.id)
		try {
			const updated = await updateEventEligibility(eventId, row.id, { communityCode: normalized })
			toast.success("Community code updated", {
				description: `${updated.communityName}: ${updated.communityCode}`,
			})
			setEditingCodeId(null)
			await refetchEligibility()
			queryClient.invalidateQueries({ queryKey: ["admin", "events", eventId] })
		} catch (err) {
			toast.error("Failed to update community code", { description: getApiErrorMessage(err) })
		} finally {
			setSavingCodeId(null)
		}
	}

	async function copyText(id: string, value: string, label: string) {
		try {
			await navigator.clipboard.writeText(value)
			setCopiedId(id)
			toast.success(`${label} copied`)
			window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500)
		} catch {
			toast.error("Failed to copy to clipboard")
		}
	}

	async function handleLaunchScanner() {
		if (!eventId) return
		let url = scannerStatus?.session?.scannerUrl
		if (!url) {
			setLaunchingScanner(true)
			try {
				const session = await createOrGetEventScannerSession(eventId)
				url = session.scannerUrl
				await refetchScannerStatus()
			} catch (err) {
				toast.error("Failed to create scanner session", { description: getApiErrorMessage(err) })
				return
			} finally {
				setLaunchingScanner(false)
			}
		}
		window.open(url, "_blank", "noopener,noreferrer")
	}

	async function handleRevokeScanner() {
		if (!eventId) return
		setRevokingScanner(true)
		try {
			await revokeEventScannerSession(eventId)
			toast.success("Scanner link revoked")
			setConfirmRevokeScanner(false)
			await refetchScannerStatus()
		} catch (err) {
			toast.error("Failed to revoke scanner link", { description: getApiErrorMessage(err) })
		} finally {
			setRevokingScanner(false)
		}
	}

	const slug = detail?.slug ?? event?.slug
	const publicUrl = slug ? `${FRONTEND_BASE_URL}/t/${slug}` : null
	const currentStatus = detail?.status ?? event?.status
	const canCancelEvent = currentStatus === "PUBLISHED" || currentStatus === "UNDER_REVIEW"
	const isArchived = Boolean((detail as { archivedAt?: string | null } | undefined)?.archivedAt ?? (event as { archivedAt?: string | null } | null)?.archivedAt)
	const canArchiveEvent = currentStatus === "CANCELLED" || currentStatus === "COMPLETED"

	return (
		<>
			<Drawer
				open={open}
				onClose={onClose}
				title={detail?.title ?? event?.title ?? ""}
				description={slug ? `Ticketed Event · /t/${slug}` : "Ticketed Event"}
				width="max-w-5xl"
			>
				{loadingDetail ? (
					<div className="flex items-center justify-center py-16">
						<Loader2 size={22} className="animate-spin text-text-tertiary" />
					</div>
				) : (
					<div className="space-y-6">
						{/* Status & link */}
						<div className="flex flex-wrap items-center justify-between gap-3">
							<div className="flex items-center gap-2">
								<StatusBadge status={detail?.status ?? event?.status ?? "PUBLISHED"} />
								<span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800 border border-amber-200">
									Ticketed Event
								</span>
							</div>
							{publicUrl && (
								<button
									type="button"
									onClick={() => copyText("public-url", publicUrl, "Public link")}
									className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-neutral-50 px-2.5 py-1.5 text-xs font-mono text-text-secondary hover:bg-neutral-100 transition-colors"
								>
									<Link2 size={12} />
									<span className="max-w-xs truncate">{publicUrl}</span>
									{copiedId === "public-url" ? (
										<Check size={12} className="text-green-600" />
									) : (
										<Copy size={12} />
									)}
								</button>
							)}
						</div>

						{/* Core summary (+ optional cover poster thumbnail) */}
						{(() => {
							const coverMedia =
								detail?.media?.find((m) => m.type === "COVER") ?? detail?.media?.[0]
							return (
								<div className="flex flex-col sm:flex-row gap-3.5 items-stretch">
									{coverMedia?.url && (
										<img
											src={coverMedia.url}
											alt={`${detail?.title ?? "Event"} poster`}
											className="aspect-[2/1] w-48 sm:w-56 rounded-xl border border-border-default object-cover shrink-0 bg-neutral-100 self-start sm:self-center"
										/>
									)}
									<div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-border-subtle bg-neutral-50/60 p-3.5 text-xs">
										<div className="flex items-start gap-2">
											<Calendar size={14} className="mt-0.5 text-text-tertiary shrink-0" />
											<div>
												<p className="text-[11px] text-text-tertiary">Date</p>
												<p className="font-medium text-text-primary">
													{detail?.eventDate ? formatDate(detail.eventDate) : "—"}
												</p>
											</div>
										</div>
										<div className="flex items-start gap-2">
											<Clock size={14} className="mt-0.5 text-text-tertiary shrink-0" />
											<div>
												<p className="text-[11px] text-text-tertiary">Time</p>
												<p className="font-medium text-text-primary">
													{[detail?.startTime, detail?.endTime].filter(Boolean).join(" – ") || "—"}
												</p>
											</div>
										</div>
										<div className="flex items-start gap-2">
											<MapPin size={14} className="mt-0.5 text-text-tertiary shrink-0" />
											<div className="min-w-0">
												<p className="text-[11px] text-text-tertiary">Venue</p>
												<p className="font-medium text-text-primary truncate">
													{[detail?.venueName, detail?.city].filter(Boolean).join(", ") || "—"}
												</p>
											</div>
										</div>
									</div>
								</div>
							)
						})()}

						{/* Tabs */}
						<div className="flex items-center gap-1 border-b border-border-subtle">
							{[
								{ id: "communities" as const, label: "Communities", icon: Users },
								{ id: "report" as const, label: "Report", icon: BarChart3 },
								{ id: "orders" as const, label: "Orders", icon: Receipt },
							].map(({ id, label, icon: Icon }) => {
								const isActive = activeTab === id
								return (
									<button
										key={id}
										type="button"
										onClick={() => setActiveTab(id)}
										className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
											isActive
												? "border-black text-text-primary"
												: "border-transparent text-text-tertiary hover:text-text-primary"
										}`}
									>
										<Icon size={13} />
										{label}
									</button>
								)
							})}
						</div>

						{activeTab === "communities" && (
							<>
						{/* Ticket Tiers */}
						<div>
							<p className="text-[11px] font-semibold uppercase tracking-wider text-text-tertiary mb-2 flex items-center gap-1.5">
								<Ticket size={12} />
								Ticket Tiers
							</p>
							<div className="rounded-xl border border-border-subtle overflow-hidden">
								<table className="w-full text-xs">
									<thead className="bg-neutral-50 border-b border-border-subtle text-text-tertiary">
										<tr>
											<th className="px-3 py-2 text-left font-medium">Tier</th>
											<th className="px-3 py-2 text-right font-medium">Price</th>
											<th className="px-3 py-2 text-right font-medium">Sold / Capacity</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-border-subtle">
										{(detail?.tickets ?? []).map((t) => (
											<tr key={t.id}>
												<td className="px-3 py-2">
													<p className="font-medium text-text-primary">{t.name}</p>
													{t.description && (
														<p className="text-[11px] text-text-tertiary">{t.description}</p>
													)}
												</td>
												<td className="px-3 py-2 text-right font-medium text-text-primary">
													{Number(t.price) === 0 ? "Free" : `₹${Number(t.price)}`}
												</td>
												<td className="px-3 py-2 text-right text-text-secondary">
													{t.soldCount} / {t.totalCapacity}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</div>

						{/* Scanner */}
						<div className="space-y-3 border-t border-border-subtle pt-5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div>
									<h3 className="text-sm font-semibold text-text-primary flex items-center gap-1.5">
										<QrCode size={15} />
										Scanner
									</h3>
									<p className="text-xs text-text-tertiary mt-0.5">
										Entry check-in link for this Ticketed Event (reuses the MeetDay scanner).
									</p>
								</div>
								<div className="rounded-lg border border-border-subtle bg-neutral-50 px-3 py-1.5 text-xs">
									<span className="text-text-tertiary">Checked in: </span>
									<span className="font-semibold text-text-primary">
										{scannerStatus?.stats.checkedIn ?? 0} / {scannerStatus?.stats.totalIssued ?? 0}
									</span>
								</div>
							</div>

							<div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-neutral-50/60 p-3.5">
								<button
									type="button"
									disabled={launchingScanner}
									onClick={handleLaunchScanner}
									className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-3 py-1.5 text-xs font-bold text-black hover:bg-[#f5be2e] disabled:opacity-50 transition-colors"
								>
									{launchingScanner ? (
										<Loader2 size={12} className="animate-spin" />
									) : (
										<ExternalLink size={12} />
									)}
									Launch Scanner
								</button>

								{scannerStatus?.session && (
									<>
										<button
											type="button"
											onClick={() =>
												copyText(
													"scanner-url",
													scannerStatus.session!.scannerUrl,
													"Scanner link",
												)
											}
											className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-surface-canvas px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-neutral-50 transition-colors"
										>
											{copiedId === "scanner-url" ? (
												<Check size={12} className="text-green-600" />
											) : (
												<Copy size={12} />
											)}
											Copy Scanner Link
										</button>

										<button
											type="button"
											onClick={() => setConfirmRevokeScanner(true)}
											className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-surface-canvas px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors ml-auto"
										>
											<ShieldOff size={12} />
											Revoke scanner link
										</button>
									</>
								)}
							</div>
						</div>

						{/* Eligible Communities */}
						<div className="space-y-4 border-t border-border-subtle pt-5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div>
									<h3 className="text-sm font-semibold text-text-primary flex items-center gap-1.5">
										<Users size={15} />
										Eligible Communities ({eligibilityRows.length})
									</h3>
									<p className="text-xs text-text-tertiary mt-0.5">
										Communities allowed to sell/promote this event. Each gets a unique shared code.
									</p>
								</div>
								<button
									type="button"
									onClick={() => setAddCommunitiesOpen(true)}
									className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-3 py-1.5 text-xs font-bold text-black hover:bg-[#f5be2e] transition-colors"
								>
									<Plus size={12} />
									Add Eligible Communities
								</button>
							</div>

							{/* Assigned communities table */}
							<div className="rounded-xl border border-border-subtle overflow-x-auto">
								<table className="w-full text-xs">
									<thead className="bg-neutral-50 border-b border-border-subtle text-text-tertiary">
										<tr>
											<th className="px-3 py-2.5 text-left font-medium">Community</th>
											<th className="px-3 py-2.5 text-left font-medium">Code</th>
											<th className="px-3 py-2.5 text-left font-medium">Category Caps</th>
											<th className="px-3 py-2.5 text-right font-medium">Sold</th>
											<th className="px-3 py-2.5 text-center font-medium">Active</th>
											<th className="px-3 py-2.5 text-right font-medium">Code</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-border-subtle">
										{loadingEligibility ? (
											<tr>
												<td colSpan={6} className="py-8 text-center text-text-tertiary">
													<Loader2 size={15} className="inline animate-spin mr-1.5" />
													Loading eligible communities…
												</td>
											</tr>
										) : eligibilityRows.length === 0 ? (
											<tr>
												<td colSpan={6} className="py-8 text-center text-text-tertiary">
													No communities assigned yet. Select communities above to generate codes.
												</td>
											</tr>
										) : (
											eligibilityRows.map((row) => {
												const tierCaps = row.tierCaps ?? []
												return (
													<tr key={row.id}>
														<td className="px-3 py-2.5">
															<p className="font-medium text-text-primary">{row.communityName}</p>
															<p className="text-[11px] text-text-tertiary">
																{row.hostProfile.user.email}
															</p>
														</td>
														<td className="px-3 py-2.5">
															{editingCodeId === row.id ? (
																<div className="inline-flex items-center gap-1">
																	<input
																		type="text"
																		autoFocus
																		maxLength={32}
																		disabled={savingCodeId === row.id}
																		value={editingCodeValue}
																		onChange={(e) =>
																			setEditingCodeValue(
																				e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
																			)
																		}
																		onKeyDown={(e) => {
																			if (e.key === "Enter") {
																				e.preventDefault()
																				void handleSaveCommunityCode(row)
																			} else if (e.key === "Escape") {
																				setEditingCodeId(null)
																			}
																		}}
																		className="w-32 rounded-md border border-border-focus bg-white px-2 py-1 font-mono text-xs font-semibold uppercase text-text-primary focus:outline-none"
																	/>
																	<button
																		type="button"
																		disabled={savingCodeId === row.id}
																		onClick={() => void handleSaveCommunityCode(row)}
																		className="rounded border border-green-300 bg-green-50 p-1 text-green-700 hover:bg-green-100 disabled:opacity-40"
																		title="Save code"
																	>
																		{savingCodeId === row.id ? (
																			<Loader2 size={12} className="animate-spin" />
																		) : (
																			<Check size={12} />
																		)}
																	</button>
																	<button
																		type="button"
																		disabled={savingCodeId === row.id}
																		onClick={() => setEditingCodeId(null)}
																		className="rounded border border-border-default bg-white p-1 text-text-tertiary hover:text-text-primary disabled:opacity-40"
																		title="Cancel"
																	>
																		<X size={12} />
																	</button>
																</div>
															) : (
																<div className="inline-flex items-center gap-1.5 rounded-md border border-border-default bg-neutral-50 px-2 py-1 font-mono font-semibold text-text-primary">
																	<span>{row.communityCode}</span>
																	<button
																		type="button"
																		onClick={() => copyText(row.id, row.communityCode, "Code")}
																		className="text-text-tertiary hover:text-text-primary"
																		title="Copy code"
																	>
																		{copiedId === row.id ? (
																			<Check size={12} className="text-green-600" />
																		) : (
																			<Copy size={12} />
																		)}
																	</button>
																	<button
																		type="button"
																		onClick={() => {
																			setEditingCodeId(row.id)
																			setEditingCodeValue(row.communityCode)
																		}}
																		className="text-text-tertiary hover:text-text-primary"
																		title="Edit code manually"
																	>
																		<Pencil size={11} />
																	</button>
																</div>
															)}
														</td>
														<td className="px-3 py-2.5">
															<div className="flex flex-wrap items-center gap-1.5">
																{tierCaps.length > 0 ? (
																	tierCaps.map((cap) => (
																		<span
																			key={cap.ticketId}
																			className={`rounded-md border px-1.5 py-0.5 text-[11px] ${
																				cap.maxTickets === 0
																					? "bg-red-50 border-red-200 text-red-700"
																					: "bg-neutral-50 border-border-subtle text-text-secondary"
																			}`}
																		>
																			{cap.tierName}:{" "}
																			<strong className="text-text-primary">
																				{cap.soldCount}
																			</strong>
																			/
																			{cap.maxTickets !== null ? cap.maxTickets : "∞"}
																		</span>
																	))
																) : (
																	<span className="text-text-tertiary">
																		{row.maxTickets ?? "∞"}
																	</span>
																)}
																<button
																	type="button"
																	onClick={() => openEditCapsModal(row)}
																	className="inline-flex items-center gap-1 rounded border border-border-default px-1.5 py-0.5 text-[11px] font-medium text-text-secondary hover:bg-neutral-50 hover:text-text-primary"
																	title="Edit category ticket caps"
																>
																	<Pencil size={10} />
																	Edit
																</button>
															</div>
														</td>
														<td className="px-3 py-2.5 text-right font-medium text-text-primary">
															{row.soldCount}
														</td>
														<td className="px-3 py-2.5 text-center">
															<div className="inline-flex justify-center">
																<Switch
																	size="sm"
																	checked={row.isActive}
																	disabled={togglingId === row.id}
																	onCheckedChange={() => handleToggleActive(row)}
																/>
															</div>
														</td>
														<td className="px-3 py-2.5 text-right">
															<button
																type="button"
																onClick={() => setRegenTarget(row)}
																className="inline-flex items-center gap-1 rounded-md border border-border-default px-2 py-1 text-[11px] font-medium text-text-secondary hover:bg-neutral-50"
																title="Regenerate code"
															>
																<RefreshCw size={11} />
																Regenerate
															</button>
														</td>
													</tr>
												)
											})
										)}
									</tbody>
								</table>
							</div>
						</div>
							</>
						)}

						{activeTab === "report" && (
							<div className="space-y-4">
								<div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
									<div className="rounded-xl border border-border-subtle bg-neutral-50/70 p-3.5">
										<p className="text-[11px] font-medium text-text-tertiary">Total Tickets Sold</p>
										<p className="mt-1 text-xl font-black text-text-primary">
											{loadingReport ? "—" : (reportData?.totals.totalTickets ?? 0)}
										</p>
									</div>
									<div className="rounded-xl border border-border-subtle bg-neutral-50/70 p-3.5">
										<p className="text-[11px] font-medium text-text-tertiary">Net Revenue</p>
										<p className="mt-1 text-xl font-black text-text-primary">
											{loadingReport ? "—" : formatCurrency(reportData?.totals.netAmount ?? 0)}
										</p>
									</div>
									<div className="rounded-xl border border-border-subtle bg-neutral-50/70 p-3.5">
										<p className="text-[11px] font-medium text-text-tertiary">Discount Given</p>
										<p className="mt-1 text-xl font-black text-text-primary">
											{loadingReport
												? "—"
												: formatCurrency(reportData?.totals.discountGiven ?? 0)}
										</p>
									</div>
									<div className="rounded-xl border border-border-subtle bg-neutral-50/70 p-3.5">
										<p className="text-[11px] font-medium text-text-tertiary">Scanned / Issued</p>
										<p className="mt-1 text-xl font-black text-text-primary">
											{loadingReport
												? "—"
												: `${reportData?.totals.scannedCount ?? 0} / ${reportData?.totals.issued ?? 0}`}
										</p>
									</div>
								</div>

								{reportData && reportData.totals.orderCount === 0 && (
									<div className="rounded-xl border border-border-subtle bg-neutral-50/60 px-4 py-3 text-xs text-text-secondary">
										No confirmed sales yet for this event. Communities appear below with zero totals until checkout purchases are confirmed.
									</div>
								)}

								<DataTable
									columns={reportColumns}
									data={reportRows}
									isLoading={loadingReport}
									skeletonRows={4}
									emptyState={
										<div className="py-10 text-center text-xs text-text-tertiary">
											No eligible communities or sales recorded yet.
										</div>
									}
									footer={
										reportData ? (
											<tr className="text-xs font-black text-text-primary">
												<td className="px-4 py-3">Event Total</td>
												<td className="px-4 py-3 text-text-tertiary font-normal">—</td>
												<td className="px-4 py-3">{reportData.totals.totalTickets}</td>
												<td className="px-4 py-3">{formatCurrency(reportData.totals.grossAmount)}</td>
												<td className="px-4 py-3">
													{reportData.totals.discountGiven > 0
														? `-${formatCurrency(reportData.totals.discountGiven)}`
														: "₹0"}
												</td>
												<td className="px-4 py-3">{formatCurrency(reportData.totals.netAmount)}</td>
												<td className="px-4 py-3 text-text-tertiary font-normal">—</td>
												<td className="px-4 py-3">
													{reportData.totals.scannedCount} / {reportData.totals.issued}
												</td>
											</tr>
										) : undefined
									}
								/>
							</div>
						)}

						{activeTab === "orders" && (
							<div className="space-y-4">
								<div className="flex flex-wrap items-center gap-2.5">
									<select
										value={orderCommunityFilter}
										onChange={(e) => {
											setOrderCommunityFilter(e.target.value)
											setOrderPage(1)
										}}
										className="rounded-lg border border-border-default bg-surface-canvas px-3 py-2 text-xs text-text-primary focus:border-border-focus focus:outline-none"
									>
										<option value="">All communities</option>
										<option value="UNATTRIBUTED">Unattributed / direct</option>
										{eligibilityRows.map((el) => (
											<option key={el.id} value={el.id}>
												{el.communityName} ({el.communityCode})
											</option>
										))}
									</select>

									<select
										value={orderStatusFilter}
										onChange={(e) => {
											setOrderStatusFilter(e.target.value)
											setOrderPage(1)
										}}
										className="rounded-lg border border-border-default bg-surface-canvas px-3 py-2 text-xs text-text-primary focus:border-border-focus focus:outline-none"
									>
										<option value="">All statuses</option>
										<option value="CONFIRMED">Confirmed</option>
										<option value="PENDING_PAYMENT">Pending payment</option>
										<option value="PARTIALLY_REFUNDED">Partially refunded</option>
										<option value="CANCELLED">Cancelled</option>
										<option value="REFUNDED">Refunded</option>
									</select>

									<button
										type="button"
										disabled={exportingCsv}
										onClick={handleExportOrdersCsv}
										className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-surface-canvas px-3 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 disabled:opacity-50 transition-colors"
									>
										{exportingCsv ? (
											<Loader2 size={13} className="animate-spin" />
										) : (
											<Download size={13} />
										)}
										Export CSV
									</button>
								</div>

								<DataTable
									columns={orderColumns}
									data={ordersData?.orders ?? []}
									isLoading={loadingOrders}
									skeletonRows={5}
									emptyState={
										<div className="py-12 text-center space-y-1">
											<p className="text-sm font-semibold text-text-primary">No orders yet</p>
											<p className="text-xs text-text-tertiary">
												{orderCommunityFilter || orderStatusFilter
													? "No orders match the selected filters."
													: "Orders for this Ticketed Event will appear here once buyers purchase tickets."}
											</p>
										</div>
									}
								/>

								{ordersData && ordersData.total > ORDERS_PAGE_LIMIT && (
									<div className="flex items-center justify-between text-xs text-text-secondary">
										<span>
											Showing {(orderPage - 1) * ORDERS_PAGE_LIMIT + 1}–
											{Math.min(orderPage * ORDERS_PAGE_LIMIT, ordersData.total)} of{" "}
											{ordersData.total}
										</span>
										<div className="flex items-center gap-1.5">
											<button
												type="button"
												disabled={orderPage <= 1}
												onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
												className="inline-flex items-center gap-1 rounded-lg border border-border-default px-2.5 py-1 font-medium hover:bg-neutral-50 disabled:opacity-40"
											>
												<ChevronLeft size={13} />
												Prev
											</button>
											<button
												type="button"
												disabled={orderPage * ORDERS_PAGE_LIMIT >= ordersData.total}
												onClick={() => setOrderPage((p) => p + 1)}
												className="inline-flex items-center gap-1 rounded-lg border border-border-default px-2.5 py-1 font-medium hover:bg-neutral-50 disabled:opacity-40"
											>
												Next
												<ChevronRight size={13} />
											</button>
										</div>
									</div>
								)}
							</div>
						)}
					</div>
				)}

				<DrawerFooter>
					<div className="flex items-center gap-2 mr-auto">
						<button
							type="button"
							disabled={loadingDetail || !detail}
							onClick={() => setEditDrawerOpen(true)}
							className="inline-flex items-center gap-1.5 rounded-lg border border-border-default px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 disabled:opacity-40 transition-colors"
						>
							<Pencil size={12} />
							Edit Event
						</button>
						{canCancelEvent && (
							<button
								type="button"
								disabled={loadingDetail}
								onClick={() => setCancelDialogOpen(true)}
								className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-40 transition-colors"
							>
								<Ban size={12} />
								Cancel Event
							</button>
						)}
						{canArchiveEvent && (
							<button
								type="button"
								disabled={loadingDetail || archivingEvent}
								onClick={() => void handleArchiveToggle()}
								className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-neutral-50 px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-100 disabled:opacity-40 transition-colors"
							>
								{archivingEvent ? (
									<Loader2 size={12} className="animate-spin" />
								) : isArchived ? (
									<ArchiveRestore size={12} />
								) : (
									<Archive size={12} />
								)}
								{isArchived ? "Restore Event" : "Archive Event"}
							</button>
						)}
						<button
							type="button"
							disabled={loadingDetail}
							onClick={() => setConfirmDeleteEvent(true)}
							className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 transition-colors"
						>
							<Trash2 size={12} />
							Delete Event
						</button>
					</div>
					<button
						type="button"
						onClick={onClose}
						className="rounded-lg border border-border-default px-4 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 transition-colors"
					>
						Close
					</button>
				</DrawerFooter>
			</Drawer>

			<CreateEventDrawer
				open={editDrawerOpen}
				event={detail ?? null}
				onClose={() => setEditDrawerOpen(false)}
				onSuccess={() => {
					queryClient.invalidateQueries({ queryKey: ["admin", "events", eventId] })
					onEventUpdated?.()
				}}
			/>

			<ReasonDialog
				open={cancelDialogOpen}
				title="Cancel Ticketed Event"
				description={`Cancelling "${detail?.title ?? event?.title ?? "this event"}" takes the public link offline, releases pending holds, and triggers refunds for paid orders.`}
				placeholder="e.g. Event rescheduled or cancelled by organizer"
				confirmLabel="Cancel Event"
				confirmClassName="bg-amber-600 hover:bg-amber-700"
				onClose={() => setCancelDialogOpen(false)}
				onConfirm={handleCancelEvent}
			/>

			<ConfirmDialog
				open={confirmDeleteEvent}
				onClose={() => setConfirmDeleteEvent(false)}
				onConfirm={handleDeleteEvent}
				title="Delete Ticketed Event"
				description={`Permanently delete "${detail?.title ?? event?.title ?? "this event"}"? Events with existing orders cannot be deleted.`}
				confirmLabel="Delete Event"
				destructive
				isLoading={deletingEvent}
			/>

			<ConfirmDialog
				open={!!regenTarget}
				onClose={() => setRegenTarget(null)}
				onConfirm={handleConfirmRegenerate}
				title="Regenerate community code"
				description={
					regenTarget
						? `Generate a new code for ${regenTarget.communityName}? The old code (${regenTarget.communityCode}) will stop working immediately.`
						: ""
				}
				confirmLabel="Regenerate"
				destructive
				isLoading={regenerating}
			/>

				<ConfirmDialog
				open={confirmRevokeScanner}
				onClose={() => setConfirmRevokeScanner(false)}
				onConfirm={handleRevokeScanner}
				title="Revoke scanner link"
				description="Disable the current scanner link? Staff currently using this link will be blocked immediately until a new link is generated."
				confirmLabel="Revoke"
				destructive
				isLoading={revokingScanner}
			/>

			<Dialog.Root
				open={addCommunitiesOpen}
				onOpenChange={(nextOpen) => {
					setAddCommunitiesOpen(nextOpen)
					if (!nextOpen) {
						setSelectedHostIds([])
						setTierCapInputs({})
						setManualCapTierIds([])
						setHostSearch("")
						setHostCityFilter("")
						setHostStatusFilter("")
					}
				}}
			>
				<Dialog.Portal>
					<Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
					<Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-2xl max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface-card p-6 shadow-2xl border border-border-default focus:outline-none">
						<div className="flex items-start justify-between gap-3">
							<div>
								<Dialog.Title className="text-base font-semibold text-text-primary flex items-center gap-2">
									<Users size={16} />
									Add Eligible Communities
								</Dialog.Title>
								<Dialog.Description className="mt-1 text-xs text-text-secondary">
									Filter and select communities to grant access, and optionally limit each ticket category per community.
								</Dialog.Description>
							</div>
							<button
								type="button"
								onClick={() => setAddCommunitiesOpen(false)}
								className="rounded-lg p-1.5 text-text-tertiary hover:bg-neutral-100 hover:text-text-primary transition-colors"
								aria-label="Close dialog"
							>
								<X size={16} />
							</button>
						</div>

						<div className="mt-4 space-y-3">
							{/* Filters row */}
							<div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
								<div className="sm:col-span-6 relative">
									<Search
										size={13}
										className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary"
									/>
									<input
										type="text"
										value={hostSearch}
										onChange={(e) => setHostSearch(e.target.value)}
										placeholder="Search name or email…"
										className="w-full rounded-lg border border-border-default bg-surface-canvas pl-8 pr-3 py-2 text-xs placeholder:text-text-tertiary focus:border-border-focus focus:outline-none"
									/>
								</div>
								<div className="sm:col-span-3">
									<select
										value={hostCityFilter}
										onChange={(e) => setHostCityFilter(e.target.value)}
										className="w-full rounded-lg border border-border-default bg-surface-canvas px-2.5 py-2 text-xs text-text-primary focus:border-border-focus focus:outline-none"
									>
										<option value="">All cities</option>
										{availableCityOptions.map((c) => (
											<option key={c} value={c}>
												{c}
											</option>
										))}
									</select>
								</div>
								<div className="sm:col-span-3">
									<select
										value={hostStatusFilter}
										onChange={(e) => setHostStatusFilter(e.target.value)}
										className="w-full rounded-lg border border-border-default bg-surface-canvas px-2.5 py-2 text-xs text-text-primary focus:border-border-focus focus:outline-none"
									>
										<option value="">All statuses</option>
										<option value="APPROVED">Approved</option>
										<option value="PENDING">Pending</option>
										<option value="SUSPENDED">Suspended</option>
										<option value="REJECTED">Rejected</option>
									</select>
								</div>
							</div>

							{/* Selection bar */}
							<div className="flex items-center justify-between text-[11px] text-text-secondary">
								<span>
									Showing {availableHosts.length} unassigned{" "}
									{availableHosts.length === 1 ? "community" : "communities"} ·{" "}
									<strong className="text-text-primary">{selectedHostIds.length} selected</strong>
								</span>
								<div className="flex items-center gap-3">
									{availableHosts.length > 0 && (
										<button
											type="button"
											onClick={() =>
												setSelectedHostIds((prev) =>
													Array.from(new Set([...prev, ...availableHosts.map((h) => h.id)])),
												)
											}
											className="font-semibold text-text-primary hover:underline"
										>
											Select all visible
										</button>
									)}
									{selectedHostIds.length > 0 && (
										<button
											type="button"
											onClick={() => setSelectedHostIds([])}
											className="text-text-tertiary hover:text-text-primary hover:underline"
										>
											Clear
										</button>
									)}
								</div>
							</div>

							{/* Scrollable communities list */}
							<div className="max-h-72 overflow-y-auto rounded-lg border border-border-default bg-surface-canvas divide-y divide-border-subtle">
								{loadingHosts ? (
									<div className="flex items-center justify-center py-8 text-xs text-text-tertiary gap-1.5">
										<Loader2 size={14} className="animate-spin" />
										Loading communities…
									</div>
								) : hostsError ? (
									<div className="py-8 px-4 text-center space-y-2">
										<p className="text-xs text-red-600">
											Failed to load communities: {getApiErrorMessage(hostsErr)}
										</p>
										<button
											type="button"
											onClick={() => refetchHosts()}
											className="rounded-md border border-border-default px-2.5 py-1 text-xs font-medium text-text-primary hover:bg-neutral-50"
										>
											Retry
										</button>
									</div>
								) : availableHosts.length === 0 ? (
									<p className="py-8 text-center text-xs text-text-tertiary">
										{hostSearch.trim() || hostCityFilter || hostStatusFilter
											? "No matching unassigned communities found for these filters."
											: "All loaded communities are already eligible."}
									</p>
								) : (
									availableHosts.map((h) => {
										const checked = selectedHostIds.includes(h.id)
										const label = h.communityName || h.displayName || h.user.email
										return (
											<label
												key={h.id}
												className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs cursor-pointer hover:bg-neutral-50"
											>
												<div className="flex items-center gap-2.5 min-w-0">
													<input
														type="checkbox"
														checked={checked}
														onChange={() => toggleHostSelection(h.id)}
														className="h-3.5 w-3.5 accent-brand-red shrink-0"
													/>
													<div className="min-w-0">
														<p className="font-medium text-text-primary truncate">{label}</p>
														<p className="text-[11px] text-text-tertiary truncate">
															{h.user.email}
															{h.operatingCities?.[0] ? ` · ${h.operatingCities.join(", ")}` : ""}
														</p>
													</div>
												</div>
												<span className="text-[10px] font-medium uppercase text-text-tertiary shrink-0">
													{h.approvalStatus}
												</span>
											</label>
										)
									})
								)}
							</div>
						</div>

						{selectedHostIds.length > 0 && (
							<div className="mt-4 rounded-xl border border-border-subtle bg-neutral-50/70 p-3.5 space-y-2">
								<div>
									<p className="text-xs font-semibold text-text-primary">
										Community Access Codes (optional)
									</p>
									<p className="text-[11px] text-text-tertiary">
										Enter custom codes manually (3–32 chars: A-Z, 0-9, -, _) or leave blank to auto-generate.
									</p>
								</div>
								<div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
									{selectedHostIds.map((hostId) => {
										const host = (hostsData?.hosts ?? []).find((h) => h.id === hostId)
										const label = host?.communityName || host?.displayName || host?.user.email || hostId
										return (
											<div
												key={hostId}
												className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-white px-3 py-1.5"
											>
												<span className="text-xs font-medium text-text-primary truncate">{label}</span>
												<input
													type="text"
													maxLength={32}
													value={customCodeInputs[hostId] ?? ""}
													onChange={(e) =>
														setCustomCodeInputs((prev) => ({
															...prev,
															[hostId]: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
														}))
													}
													placeholder="Auto-generate"
													className="w-36 rounded-md border border-border-default bg-surface-canvas px-2 py-1 font-mono text-xs uppercase text-text-primary focus:border-border-focus focus:outline-none"
												/>
											</div>
										)
									})}
								</div>
							</div>
						)}

						{(detail?.tickets ?? []).length > 0 && (
							<div className="mt-4 rounded-xl border border-border-subtle bg-neutral-50/70 p-3.5 space-y-2.5">
								<div>
									<p className="text-xs font-semibold text-text-primary">
										Ticket Category Caps (per community)
									</p>
									<p className="text-[11px] text-text-tertiary">
										{isFirstCommunityBatch
											? "Auto-divided equally among selected communities on first setup (fractions stay unallocated). Edit below anytime or per community later."
											: "Subsequent additions are manual. Adjust existing community caps or increase tier capacity in Edit Event if no tickets remain unallocated."}
									</p>
								</div>
								<div className="space-y-2">
									{(detail?.tickets ?? []).map((tier) => {
										const alreadyAllocated = allocatedByTicketId.get(tier.id) ?? 0
										const unallocated = Math.max(0, tier.totalCapacity - alreadyAllocated)
										const capErr = addCommunityCapValidation[tier.id]
										return (
											<div
												key={tier.id}
												className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-white px-3 py-2"
											>
												<div className="min-w-0">
													<p className="text-xs font-semibold text-text-primary">
														{tier.name}{" "}
														<span className="font-normal text-text-tertiary">
															({Number(tier.price) === 0 ? "Free" : `₹${Number(tier.price)}`})
														</span>
													</p>
													<p className="text-[11px] text-text-tertiary">
														Allocated: {alreadyAllocated} / {tier.totalCapacity} ·{" "}
														{unallocated} unallocated
													</p>
												</div>
												<div className="flex flex-col items-end gap-0.5">
													<input
														type="number"
														min={0}
														step={1}
														value={tierCapInputs[tier.id] ?? ""}
														onChange={(e) => {
															const nextVal = e.target.value
															setManualCapTierIds((prev) =>
																prev.includes(tier.id) ? prev : [...prev, tier.id],
															)
															setTierCapInputs((prev) => ({
																...prev,
																[tier.id]: nextVal,
															}))
														}}
														placeholder="∞ Unlimited"
														className={`w-28 rounded-md border px-2 py-1 text-right text-xs focus:outline-none ${
															capErr
																? "border-red-400 bg-red-50/40 text-red-700"
																: "border-border-default bg-surface-canvas text-text-primary focus:border-border-focus"
														}`}
													/>
													{capErr && <span className="text-[10px] text-red-600">{capErr}</span>}
												</div>
											</div>
										)
									})}
								</div>
							</div>
						)}

						<div className="mt-5 flex items-center justify-end gap-2.5">
							<button
								type="button"
								disabled={adding}
								onClick={() => setAddCommunitiesOpen(false)}
								className="rounded-lg border border-border-default px-4 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 disabled:opacity-50 transition-colors"
							>
								Cancel
							</button>
							<button
								type="button"
								disabled={
									selectedHostIds.length === 0 ||
									adding ||
									Object.keys(addCommunityCapValidation).length > 0
								}
								onClick={handleAddCommunities}
								className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-4 py-2 text-xs font-bold text-black hover:bg-[#f5be2e] disabled:opacity-40 transition-colors"
							>
								{adding ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
								Add {selectedHostIds.length > 0 ? `${selectedHostIds.length} ` : ""}Eligible{" "}
								{selectedHostIds.length === 1 ? "Community" : "Communities"}
							</button>
						</div>
					</Dialog.Content>
				</Dialog.Portal>
			</Dialog.Root>

			<Dialog.Root
				open={!!editCapsTarget}
				onOpenChange={(nextOpen) => {
					if (!nextOpen) {
						setEditCapsTarget(null)
						setEditTierCapValues({})
					}
				}}
			>
				<Dialog.Portal>
					<Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
					<Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-lg max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-xl bg-surface-card p-6 shadow-2xl border border-border-default focus:outline-none">
						<div className="flex items-start justify-between gap-3">
							<div>
								<Dialog.Title className="text-base font-semibold text-text-primary">
									Edit Category Ticket Caps
								</Dialog.Title>
								<Dialog.Description className="mt-1 text-xs text-text-secondary">
									{editCapsTarget?.communityName} ({editCapsTarget?.communityCode}) ·{" "}
									{eventHasSoldTickets
										? "Tickets have already been sold, so caps can only be increased."
										: "Leave blank for unlimited or enter 0 to block a tier."}
								</Dialog.Description>
							</div>
							<button
								type="button"
								onClick={() => setEditCapsTarget(null)}
								className="rounded-lg p-1.5 text-text-tertiary hover:bg-neutral-100 hover:text-text-primary"
								aria-label="Close dialog"
							>
								<X size={16} />
							</button>
						</div>

						<div className="mt-4 space-y-2.5">
							{(detail?.tickets ?? []).map((tier) => {
								const existingCap = (editCapsTarget?.tierCaps ?? []).find(
									(c) => c.ticketId === tier.id,
								)
								const soldByCommunity = existingCap?.soldCount ?? 0
								const totalAllocatedAll = allocatedByTicketId.get(tier.id) ?? 0
								const otherAllocated = Math.max(
									0,
									totalAllocatedAll - (existingCap?.maxTickets ?? 0),
								)
								const minAllowable =
									eventHasSoldTickets &&
									existingCap &&
									existingCap.maxTickets !== null
										? Math.max(soldByCommunity, existingCap.maxTickets)
										: soldByCommunity
								const maxAllowable = Math.max(minAllowable, tier.totalCapacity - otherAllocated)
								const err = editCapValidation[tier.id]

								return (
									<div
										key={tier.id}
										className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-neutral-50/70 px-3 py-2.5"
									>
										<div>
											<p className="text-xs font-semibold text-text-primary">{tier.name}</p>
											<p className="text-[11px] text-text-tertiary">
												Sold: {soldByCommunity} · Other communities: {otherAllocated} ·{" "}
												{eventHasSoldTickets && existingCap?.maxTickets !== null && existingCap?.maxTickets !== undefined
													? `Min: ${minAllowable} · `
													: ""}
												Max available: {maxAllowable} / {tier.totalCapacity}
											</p>
										</div>
										<div className="flex flex-col items-end gap-0.5">
											<input
												type="number"
												min={minAllowable}
												step={1}
												value={editTierCapValues[tier.id] ?? ""}
												onChange={(e) =>
													setEditTierCapValues((prev) => ({
														...prev,
														[tier.id]: e.target.value,
													}))
												}
												placeholder="∞ Unlimited"
												className={`w-28 rounded-md border px-2 py-1 text-right text-xs focus:outline-none ${
													err
														? "border-red-400 bg-red-50/40 text-red-700"
														: "border-border-default bg-white text-text-primary focus:border-border-focus"
												}`}
											/>
											{err && <span className="text-[10px] text-red-600">{err}</span>}
										</div>
									</div>
								)
							})}
						</div>

						<div className="mt-5 flex items-center justify-end gap-2.5">
							<button
								type="button"
								disabled={savingCaps}
								onClick={() => setEditCapsTarget(null)}
								className="rounded-lg border border-border-default px-4 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 disabled:opacity-50"
							>
								Cancel
							</button>
							<button
								type="button"
								disabled={savingCaps || Object.keys(editCapValidation).length > 0}
								onClick={handleSaveCaps}
								className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-4 py-2 text-xs font-bold text-black hover:bg-[#f5be2e] disabled:opacity-40"
							>
								{savingCaps && <Loader2 size={13} className="animate-spin" />}
								Save Caps
							</button>
						</div>
					</Dialog.Content>
				</Dialog.Portal>
			</Dialog.Root>
		</>
	)
}
