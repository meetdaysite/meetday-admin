"use client"

import { CreateEventDrawer } from "@/components/events/create-event-drawer"
import { EventReviewDrawer, type EventAction } from "@/components/events/event-review-drawer"
import { TicketedEventDrawer } from "@/components/events/ticketed-event-drawer"
import { Button } from "@/components/ui/Button"
import { ClearableInput } from "@/components/ui/clearable-input"
import { DataView } from "@/components/ui/data-view"
import { FilterSelect } from "@/components/ui/filter-select"
import { FilterTabs } from "@/components/ui/filter-tabs"
import { ChipCell, DateCell, StatusCell, TwoLineCell } from "@/components/ui/table-cells"
import PageHeader from "@/components/ui/PageHeader"
import { PermissionGuard } from "@/components/ui/permission-guard"
import { SearchInput } from "@/components/ui/search-input"
import {
	approveEvent,
	forceCancelEvent,
	getEvents,
	rejectEvent,
	type GetEventsParams,
} from "@/lib/api/events"
import { formatDate } from "@/lib/formatters"
import { useDrawer } from "@/lib/hooks/use-drawer"
import { usePaginatedFetch } from "@/lib/hooks/use-paginated-fetch"
import { usePermission } from "@/lib/hooks/use-permission"
import type { Event, EventKind, EventStatus } from "@/types"
import { type ColumnDef } from "@tanstack/react-table"
import { Plus } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

// Constants

const PAGE_LIMIT = 20

type StatusFilter = EventStatus | "ALL"
type KindFilter = EventKind | "ALL"

const KIND_TABS: { label: string; value: KindFilter }[] = [
	{ label: "All Events", value: "ALL" },
	{ label: "Host Events", value: "HOST_EVENT" },
	{ label: "Ticketed Events", value: "TICKETED_ONLY" },
]

const STATUS_TABS: { label: string; value: StatusFilter }[] = [
	{ label: "All", value: "ALL" },
	{ label: "Under Review", value: "UNDER_REVIEW" },
	{ label: "Published", value: "PUBLISHED" },
	{ label: "Draft", value: "DRAFT" },
	{ label: "Completed", value: "COMPLETED" },
	{ label: "Cancelled", value: "CANCELLED" },
]

// Helpers

// Page

function EventsPageContent() {
	const router = useRouter()
	const searchParams = useSearchParams()
	const kindParam = searchParams.get("kind")
	const canApprove = usePermission("event.approve")

	const [page, setPage] = useState(1)
	const [kindFilter, setKindFilter] = useState<KindFilter>(() =>
		kindParam === "TICKETED_ONLY" || kindParam === "HOST_EVENT" ? kindParam : "ALL",
	)

	useEffect(() => {
		const nextKind: KindFilter =
			kindParam === "TICKETED_ONLY" || kindParam === "HOST_EVENT" ? kindParam : "ALL"
		setKindFilter(nextKind)
		setPage(1)
	}, [kindParam])
	const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL")
	const [cityInput, setCityInput] = useState("")
	const [cityFilter, setCityFilter] = useState("")
	const [includeArchived, setIncludeArchived] = useState(false)
	const [search, setSearch] = useState("")
	const [createDrawerOpen, setCreateDrawerOpen] = useState(false)
	const [ticketedEvent, setTicketedEvent] = useState<Event | null>(null)
	const [ticketedDrawerOpen, setTicketedDrawerOpen] = useState(false)

	const { item: selectedEvent, open: drawerOpen, openDrawer, closeDrawer } = useDrawer<Event>()

	function handleRowClick(ev: Event) {
		if (ev.kind === "TICKETED_ONLY") {
			setTicketedEvent(ev)
			setTicketedDrawerOpen(true)
			return
		}
		openDrawer(ev)
	}

	const fetcher = useCallback(() => {
		const params: GetEventsParams = { page, limit: PAGE_LIMIT }
		if (kindFilter !== "ALL") params.kind = kindFilter
		if (statusFilter !== "ALL") params.status = statusFilter
		if (cityFilter) params.city = cityFilter
		if (includeArchived) params.includeArchived = true
		return getEvents(params).then(r => ({ items: r.events, total: r.total ?? r.events.length }))
	}, [page, kindFilter, statusFilter, cityFilter, includeArchived])

	const {
		items: events,
		total,
		isLoading,
		error,
		refresh: fetchEvents,
	} = usePaginatedFetch(fetcher, "Failed to load events")

	const filtered = useMemo(() => {
		const q = search.toLowerCase()
		if (!q) return events
		return events.filter(
			e =>
				e.title.toLowerCase().includes(q) ||
				(e.hostProfile?.displayName ?? "").toLowerCase().includes(q) ||
				(e.hostProfile?.user?.email ?? "").toLowerCase().includes(q) ||
				(e.slug ?? "").toLowerCase().includes(q),
		)
	}, [events, search])

	function handleCitySearch(e: React.FormEvent) {
		e.preventDefault()
		setPage(1)
		setCityFilter(cityInput.trim())
	}

	async function handleAction(eventId: string, action: EventAction, message?: string) {
		try {
			if (action === "approve") await approveEvent(eventId)
			else if (action === "reject") await rejectEvent(eventId, message!)
			else if (action === "forceCancel") await forceCancelEvent(eventId, message!)

			const labels: Record<EventAction, string> = {
				approve: "Event approved",
				reject: "Event rejected",
				forceCancel: "Event cancelled",
			}
			toast.success(labels[action])
			fetchEvents()
		} catch (err: unknown) {
			const axiosErr = err as { response?: { status?: number; data?: { message?: string } } }
			const status = axiosErr?.response?.status
			if (status === 401) {
				router.replace("/login")
				throw err
			}
			if (status === 403) {
				toast.error("Permission denied", {
					description: `You don't have permission to ${action} events.`,
				})
			} else if (status === 404) {
				toast.error("Event not found")
			} else if (status === 400) {
				const msg = axiosErr?.response?.data?.message
				toast.error(`Cannot ${action} event`, {
					description: msg ?? "Event is not in the required state.",
				})
			} else {
				toast.error(`Failed to ${action} event`, {
					description: "Something went wrong. Please try again.",
				})
			}
			throw err
		}
	}

	const totalPages = Math.ceil(total / PAGE_LIMIT)

	const columns = useMemo<ColumnDef<Event>[]>(
		() => [
			{
				id: "event",
				header: "Event",
				cell: ({ row }) => (
					<TwoLineCell
						primary={row.original.title}
						secondary={
							row.original.hostProfile?.displayName ??
							(row.original.kind === "TICKETED_ONLY"
								? row.original.slug
									? `/t/${row.original.slug}`
									: "MeetDay Ticketed"
								: "—")
						}
					/>
				),
			},
			{
				id: "type",
				header: "Type",
				cell: ({ row }) => (
					<ChipCell>
						{row.original.kind === "TICKETED_ONLY"
							? "Ticketed Event"
							: (row.original.eventType ?? "—")}
					</ChipCell>
				),
			},
			{
				id: "city",
				header: "City",
				cell: ({ row }) => <DateCell value={row.original.city} format={v => v} />,
			},
			{
				id: "eventDate",
				header: "Event Date",
				cell: ({ row }) => <DateCell value={row.original.eventDate} format={formatDate} />,
			},
			{
				id: "created",
				header: "Created",
				cell: ({ row }) => <DateCell value={row.original.createdAt} format={formatDate} secondary />,
			},
			{
				id: "status",
				header: "Status",
				cell: ({ row }) => <StatusCell status={row.original.status} />,
			},
		],
		[],
	)

	if (!canApprove) return <PermissionGuard message="You don't have permission to view events." />

	return (
		<div className="p-6 space-y-5 max-w-7xl mx-auto">
			{/* Header */}
			<PageHeader
				title="Events"
				description="Manage and review all events on the platform."
				buttons={
					<Button
						size="sm"
						leftIcon={<Plus size={15} />}
						onClick={() => setCreateDrawerOpen(true)}
					>
						Create Event
					</Button>
				}
			/>

			<FilterTabs
				options={KIND_TABS}
				value={kindFilter}
				onChange={v => {
					setKindFilter(v)
					setPage(1)
				}}
			/>

			{/* Filters */}
			<div className="flex items-center gap-2 flex-wrap">
				<SearchInput
					value={search}
					onChange={setSearch}
					placeholder="Search by title or host…"
					className="flex-1 min-w-48 max-w-xs"
				/>
				<FilterSelect
					options={STATUS_TABS}
					value={statusFilter}
					onChange={v => {
						setStatusFilter(v as StatusFilter)
						setPage(1)
					}}
				/>
				<form onSubmit={handleCitySearch}>
					<ClearableInput
						value={cityInput}
						onChange={setCityInput}
						showClear={!!cityFilter}
						onClear={() => {
							setCityInput("")
							setCityFilter("")
							setPage(1)
						}}
						placeholder="Filter by city…"
					/>
				</form>
				<label className="inline-flex items-center gap-2 rounded-lg border border-border-default bg-surface-canvas px-3 py-2 text-xs font-medium text-text-secondary cursor-pointer select-none">
					<input
						type="checkbox"
						checked={includeArchived}
						onChange={(e) => {
							setIncludeArchived(e.target.checked)
							setPage(1)
						}}
						className="h-3.5 w-3.5 accent-black"
					/>
					Show archived
				</label>
			</div>

			<DataView
				error={error}
				isLoading={isLoading}
				columns={columns}
				data={filtered}
				emptyMessage="No events match the current filters."
				onRowClick={handleRowClick}
				pagination={{ page, totalPages, total, pageSize: PAGE_LIMIT, onPageChange: setPage }}
			/>

			<EventReviewDrawer
				open={drawerOpen}
				onClose={closeDrawer}
				event={selectedEvent}
				onAction={handleAction}
			/>

			<TicketedEventDrawer
				open={ticketedDrawerOpen}
				onClose={() => {
					setTicketedDrawerOpen(false)
					setTicketedEvent(null)
				}}
				event={ticketedEvent}
				onEventUpdated={fetchEvents}
				onEventDeleted={fetchEvents}
			/>

			<CreateEventDrawer
				open={createDrawerOpen}
				onClose={() => setCreateDrawerOpen(false)}
				onSuccess={fetchEvents}
			/>
		</div>
	)
}

export default function EventsPage() {
	return (
		<Suspense fallback={null}>
			<EventsPageContent />
		</Suspense>
	)
}
