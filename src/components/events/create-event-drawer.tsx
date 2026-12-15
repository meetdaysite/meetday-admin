"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Controller, useFieldArray, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import axios from "axios"
import { Loader2, Plus, Trash2, Link2, MapPin, Upload, Pencil, X } from "lucide-react"
import { toast } from "sonner"
import { Drawer, DrawerFooter } from "@/components/ui/drawer"
import { PosterCropModal, type BannerOnlyCropResult, type PosterCropResult } from "@/components/events/poster-crop-modal"
import { VenueAutocompleteInput } from "@/components/sponsorships/venue-autocomplete-input"
import { createEvent, updateEvent } from "@/lib/api/events"
import { uploadTicketedEventPoster } from "@/lib/api/storage"
import type { EventDetail } from "@/types"

const TIME_PATTERN = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i
const SLUG_PATTERN = /^[a-z0-9-]+$/
const FRONTEND_BASE_URL = (process.env.NEXT_PUBLIC_FRONTEND_URL ?? "https://app.meetday.ai").replace(/\/+$/, "")

const tierSchema = z.object({
	id: z.string().optional(),
	soldCount: z.number().optional(),
	name: z.string().trim().min(1, "Tier name is required").max(100, "Max 100 chars"),
	price: z.number({ message: "Enter a valid price" }).min(0, "Price must be 0 or more"),
	totalCapacity: z
		.number({ message: "Enter a valid capacity" })
		.int("Capacity must be a whole number")
		.min(1, "At least 1 ticket required"),
	description: z.string().trim().max(500, "Max 500 chars").optional(),
})

const createEventSchema = z
	.object({
		title: z.string().trim().min(1, "Event name is required").max(200, "Max 200 chars"),
		description: z.string().trim().optional(),
		eventDate: z.string().min(1, "Event date is required"),
		endDate: z.string().optional(),
		startTime: z
			.string()
			.trim()
			.min(1, "Start time is required")
			.regex(TIME_PATTERN, "Use e.g. 6:00 PM or 18:00"),
		endTime: z
			.string()
			.trim()
			.min(1, "End time is required")
			.regex(TIME_PATTERN, "Use e.g. 10:00 PM or 22:00"),
		venueName: z.string().trim().min(1, "Venue is required").max(200, "Max 200 chars"),
		fullAddress: z.string().trim().max(500).optional(),
		city: z.string().trim().min(1, "City is required").max(100, "Max 100 chars"),
		latitude: z.number().optional(),
		longitude: z.number().optional(),
		slug: z
			.string()
			.trim()
			.min(3, "Slug must be at least 3 characters")
			.max(40, "Slug must be at most 40 characters")
			.regex(SLUG_PATTERN, "Only lowercase letters, digits, and hyphens"),
		tickets: z.array(tierSchema).min(1, "Add at least one ticket tier"),
	})
	.refine((v) => !v.endDate || v.endDate >= v.eventDate, {
		message: "End date cannot be before start date",
		path: ["endDate"],
	})

type FormValues = z.infer<typeof createEventSchema>

function slugifyTitle(value: string): string {
	return value
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 40)
}

function inputCls(hasError?: boolean) {
	return `w-full rounded-lg border ${
		hasError ? "border-red-300" : "border-border-default"
	} bg-surface-canvas px-3 py-2 text-sm placeholder:text-text-tertiary focus:border-border-focus focus:outline-none focus:ring-2 focus:ring-border-focus/10 transition-colors`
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

export type CreateEventDrawerProps = {
	open: boolean
	onClose: () => void
	onSuccess: () => void
	event?: EventDetail | null
}

function toDateInputValue(iso?: string | null): string {
	if (!iso) return ""
	return iso.slice(0, 10)
}

function getLocalTodayDateStr(): string {
	const d = new Date()
	const pad = (n: number) => String(n).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function toOptionalNumber(val: unknown): number | undefined {
	if (val === null || val === undefined || val === "") return undefined
	const n = Number(val)
	return Number.isFinite(n) ? n : undefined
}

export function CreateEventDrawer({ open, onClose, onSuccess, event }: CreateEventDrawerProps) {
	const uid = useId()
	const fileInputRef = useRef<HTMLInputElement>(null)
	const bannerFileInputRef = useRef<HTMLInputElement>(null)
	const isEditMode = !!event
	const [slugManuallyEdited, setSlugManuallyEdited] = useState(false)
	const [posterKey, setPosterKey] = useState<string | null>(null)
	const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null)
	const [pdfBannerKey, setPdfBannerKey] = useState<string | null>(null)
	const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null)
	const [cropSourceFile, setCropSourceFile] = useState<File | null>(null)
	const [bannerOnlyCropFile, setBannerOnlyCropFile] = useState<File | null>(null)
	const [cropModalOpen, setCropModalOpen] = useState(false)
	const [uploadingPoster, setUploadingPoster] = useState(false)

	const {
		register,
		control,
		handleSubmit,
		watch,
		setValue,
		setError,
		reset,
		formState: { errors, isSubmitting },
	} = useForm<FormValues>({
		resolver: zodResolver(createEventSchema),
		defaultValues: {
			title: "",
			description: "",
			eventDate: "",
			endDate: "",
			startTime: "6:00 PM",
			endTime: "10:00 PM",
			venueName: "",
			fullAddress: "",
			city: "",
			latitude: undefined,
			longitude: undefined,
			slug: "",
			tickets: [{ name: "General Admission", price: 0, totalCapacity: 50, description: "" }],
		},
	})

	const { fields, append, remove } = useFieldArray({
		control,
		name: "tickets",
	})

	const titleValue = watch("title")
	const slugValue = watch("slug")
	const eventDateValue = watch("eventDate")
	const endDateValue = watch("endDate")
	const fullAddressValue = watch("fullAddress")
	const latitudeValue = watch("latitude")
	const longitudeValue = watch("longitude")
	const todayStr = getLocalTodayDateStr()

	useEffect(() => {
		if (eventDateValue && endDateValue && endDateValue < eventDateValue) {
			setValue("endDate", "", { shouldValidate: true })
		}
	}, [eventDateValue, endDateValue, setValue])

	useEffect(() => {
		if (!slugManuallyEdited && !isEditMode) {
			setValue("slug", slugifyTitle(titleValue), { shouldValidate: false })
		}
	}, [titleValue, slugManuallyEdited, isEditMode, setValue])

	useEffect(() => {
		if (!open) {
			reset({
				title: "",
				description: "",
				eventDate: "",
				endDate: "",
				startTime: "6:00 PM",
				endTime: "10:00 PM",
				venueName: "",
				fullAddress: "",
				city: "",
				latitude: undefined,
				longitude: undefined,
				slug: "",
				tickets: [{ name: "General Admission", price: 0, totalCapacity: 50, description: "" }],
			})
			setSlugManuallyEdited(false)
			setPosterKey(null)
			setPosterPreviewUrl(null)
			setPdfBannerKey(null)
			setBannerPreviewUrl(null)
			setCropSourceFile(null)
			setBannerOnlyCropFile(null)
			setCropModalOpen(false)
			return
		}
		if (event) {
			setSlugManuallyEdited(true)
			const coverMedia = event.media?.find((m) => m.type === "COVER") ?? event.media?.[0]
			const bannerMedia = event.media?.find((m) => m.type === "GALLERY")
			setPosterKey(coverMedia?.key ?? null)
			setPosterPreviewUrl(coverMedia?.url ?? null)
			setPdfBannerKey(bannerMedia?.key ?? null)
			setBannerPreviewUrl(bannerMedia?.url ?? null)
			reset({
				title: event.title ?? "",
				description: event.description ?? "",
				eventDate: toDateInputValue(event.eventDate),
				endDate: toDateInputValue(event.endDate),
				startTime: event.startTime ?? "6:00 PM",
				endTime: event.endTime ?? "10:00 PM",
				venueName: event.venueName ?? "",
				fullAddress: event.fullAddress ?? "",
				city: event.city ?? "",
				latitude: toOptionalNumber(event.latitude),
				longitude: toOptionalNumber(event.longitude),
				slug: event.slug ?? "",
				tickets:
					event.tickets && event.tickets.length > 0
						? event.tickets.map((t) => ({
								id: t.id,
								soldCount: t.soldCount,
								name: t.name,
								price: Number(t.price),
								totalCapacity: t.totalCapacity,
								description: t.description ?? "",
						  }))
						: [{ name: "General Admission", price: 0, totalCapacity: 50, description: "" }],
			})
		}
	}, [open, event, reset])

	function validateImageFile(file: File | undefined): File | null {
		if (!file) return null
		if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
			toast.error("Only JPEG, PNG, or WebP images are allowed")
			return null
		}
		if (file.size > 10 * 1024 * 1024) {
			toast.error("Image must be under 10 MB")
			return null
		}
		return file
	}

	function handleSelectPosterFile(file: File | undefined) {
		const valid = validateImageFile(file)
		if (!valid) return
		setBannerOnlyCropFile(null)
		setCropSourceFile(valid)
		setCropModalOpen(true)
	}

	function handleSelectBannerFile(file: File | undefined) {
		const valid = validateImageFile(file)
		if (!valid) return
		setCropSourceFile(null)
		setBannerOnlyCropFile(valid)
		setCropModalOpen(true)
	}

	async function handleCropComplete(result: PosterCropResult) {
		setCropModalOpen(false)
		setCropSourceFile(null)
		setBannerOnlyCropFile(null)
		setUploadingPoster(true)
		try {
			const [nextPosterKey, nextBannerKey] = await Promise.all([
				uploadTicketedEventPoster(result.posterFile, event?.id, "COVER"),
				uploadTicketedEventPoster(result.bannerFile, event?.id, "GALLERY"),
			])
			setPosterKey(nextPosterKey)
			setPosterPreviewUrl(result.posterPreviewUrl)
			setPdfBannerKey(nextBannerKey)
			setBannerPreviewUrl(result.bannerPreviewUrl)
			toast.success("4:5 poster and PDF banner uploaded")
		} catch (err) {
			URL.revokeObjectURL(result.posterPreviewUrl)
			URL.revokeObjectURL(result.bannerPreviewUrl)
			toast.error(getApiErrorMessage(err))
		} finally {
			setUploadingPoster(false)
		}
	}

	async function handleBannerOnlyComplete(result: BannerOnlyCropResult) {
		setCropModalOpen(false)
		setBannerOnlyCropFile(null)
		setUploadingPoster(true)
		try {
			const nextBannerKey = await uploadTicketedEventPoster(result.bannerFile, event?.id, "GALLERY")
			setPdfBannerKey(nextBannerKey)
			setBannerPreviewUrl(result.bannerPreviewUrl)
			toast.success("Custom Ticket PDF banner uploaded")
		} catch (err) {
			URL.revokeObjectURL(result.bannerPreviewUrl)
			toast.error(getApiErrorMessage(err))
		} finally {
			setUploadingPoster(false)
		}
	}

	async function onSubmit(values: FormValues) {
		if (!isEditMode && values.eventDate < todayStr) {
			setError("eventDate", { message: "Start date cannot be in the past" })
			return
		}
		try {
			const payload = {
				title: values.title.trim(),
				description: values.description?.trim() || undefined,
				eventDate: new Date(`${values.eventDate}T00:00:00.000Z`).toISOString(),
				endDate: values.endDate ? new Date(`${values.endDate}T00:00:00.000Z`).toISOString() : null,
				startTime: values.startTime.trim(),
				endTime: values.endTime.trim(),
				venueName: values.venueName.trim(),
				fullAddress: values.fullAddress?.trim() || null,
				city: values.city.trim(),
				latitude:
					typeof values.latitude === "number" && !Number.isNaN(values.latitude)
						? values.latitude
						: null,
				longitude:
					typeof values.longitude === "number" && !Number.isNaN(values.longitude)
						? values.longitude
						: null,
				slug: values.slug.trim().toLowerCase(),
				tickets: values.tickets.map((t) => ({
					...(t.id ? { id: t.id } : {}),
					name: t.name.trim(),
					price: Number(t.price),
					totalCapacity: Number(t.totalCapacity),
					...(t.description?.trim() ? { description: t.description.trim() } : {}),
				})),
			}

			if (isEditMode && event) {
				const updated = await updateEvent(event.id, {
					...payload,
					posterKey,
					pdfBannerKey,
				})
				toast.success("Ticketed event updated", {
					description: `${updated.title} saved.`,
				})
			} else {
				const created = await createEvent({
					...payload,
					description: payload.description,
					endDate: payload.endDate ?? undefined,
					fullAddress: payload.fullAddress ?? undefined,
					latitude: payload.latitude ?? undefined,
					longitude: payload.longitude ?? undefined,
					...(posterKey ? { posterKey } : {}),
					...(pdfBannerKey ? { pdfBannerKey } : {}),
				})
				toast.success("Ticketed event created", {
					description: `${created.title} is now published.`,
				})
			}
			onClose()
			onSuccess()
		} catch (err) {
			const message = getApiErrorMessage(err)
			if (axios.isAxiosError(err) && (err.response?.status === 409 || message.toLowerCase().includes("slug"))) {
				setError("slug", { message })
			} else {
				toast.error(isEditMode ? "Failed to update ticketed event" : "Failed to create ticketed event", {
					description: message,
				})
			}
		}
	}

	const previewSlug = slugValue?.trim() || "your-event-slug"

	return (
		<>
		<Drawer
			open={open}
			onClose={onClose}
			title={isEditMode ? "Edit Ticketed Event" : "New Ticketed Event"}
			description={
				isEditMode
					? "Update event details, venue, slug, or ticket tiers."
					: "Create a MeetDay-managed ticketed event and configure ticket tiers."
			}
			width="max-w-xl"
		>
			<form id="create-ticketed-event-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5">
				{/* Title */}
				<div className="space-y-1.5">
					<label htmlFor={`${uid}-title`} className="block text-xs font-medium text-text-primary">
						Event Name *
					</label>
					<input
						id={`${uid}-title`}
						type="text"
						placeholder="e.g. Indie Music Night"
						className={inputCls(!!errors.title)}
						{...register("title")}
					/>
					{errors.title && <p className="text-xs text-red-500">{errors.title.message}</p>}
				</div>

				{/* Slug + Preview */}
				<div className="space-y-1.5">
					<label htmlFor={`${uid}-slug`} className="block text-xs font-medium text-text-primary">
						Public URL Slug *
					</label>
					<input
						id={`${uid}-slug`}
						type="text"
						placeholder="indie-music-night"
						className={inputCls(!!errors.slug)}
						{...register("slug", {
							onChange: (e) => {
								setSlugManuallyEdited(true)
								e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")
							},
						})}
					/>
					<div className="flex items-center gap-1.5 text-[11px] text-text-tertiary">
						<Link2 size={12} className="shrink-0" />
						<span className="truncate font-mono">
							{FRONTEND_BASE_URL}/t/{previewSlug}
						</span>
					</div>
					{errors.slug && <p className="text-xs text-red-500">{errors.slug.message}</p>}
				</div>

				{/* Optional 4:5 Event Poster + PDF Banner Cropper */}
				<div className="space-y-2">
					<div className="flex items-center justify-between">
						<span className="text-xs font-medium text-text-primary">
							Event Poster (4:5 · optional)
						</span>
						<span className="text-[11px] text-text-tertiary">
							Includes PDF banner slice selection
						</span>
					</div>
					<input
						ref={fileInputRef}
						type="file"
						accept="image/jpeg,image/png,image/webp"
						className="hidden"
						onChange={(e) => {
							handleSelectPosterFile(e.target.files?.[0])
							e.target.value = ""
						}}
					/>
					<input
						ref={bannerFileInputRef}
						type="file"
						accept="image/jpeg,image/png,image/webp"
						className="hidden"
						onChange={(e) => {
							handleSelectBannerFile(e.target.files?.[0])
							e.target.value = ""
						}}
					/>
					{posterPreviewUrl ? (
						<div className="rounded-xl border border-border-default bg-neutral-50/70 p-3 flex flex-col sm:flex-row gap-4 items-start">
							<div className="relative aspect-[4/5] w-28 shrink-0 overflow-hidden rounded-lg border border-border-default bg-black">
								{/* eslint-disable-next-line @next/next/no-img-element */}
								<img
									src={posterPreviewUrl}
									alt="4:5 event poster"
									className="h-full w-full object-cover"
								/>
								{uploadingPoster && (
									<div className="absolute inset-0 flex items-center justify-center bg-black/50">
										<Loader2 size={18} className="animate-spin text-white" />
									</div>
								)}
							</div>
							<div className="flex-1 min-w-0 space-y-2.5 w-full">
								<div>
									<p className="text-[11px] font-semibold text-text-secondary mb-1">
										Ticket PDF Banner Selection (396:164)
									</p>
									{bannerPreviewUrl ? (
										<div className="aspect-[396/164] w-full max-w-xs overflow-hidden rounded-lg border border-border-default bg-neutral-900">
											{/* eslint-disable-next-line @next/next/no-img-element */}
											<img
												src={bannerPreviewUrl}
												alt="Selected PDF banner"
												className="h-full w-full object-cover"
											/>
										</div>
									) : (
										<p className="text-[11px] text-text-tertiary">
											Using default center crop of the poster; replace poster to select a custom PDF banner slice.
										</p>
									)}
								</div>
								<div className="flex flex-wrap items-center gap-2">
									<button
										type="button"
										disabled={uploadingPoster}
										onClick={() => fileInputRef.current?.click()}
										className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-white px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-neutral-50 disabled:opacity-40"
									>
										<Pencil size={12} />
										Replace Poster
									</button>
									<button
										type="button"
										disabled={uploadingPoster}
										onClick={() => bannerFileInputRef.current?.click()}
										className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-white px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-neutral-50 disabled:opacity-40"
									>
										<Upload size={12} />
										Upload New Banner
									</button>
									<button
										type="button"
										disabled={uploadingPoster}
										onClick={() => {
											setPosterKey(null)
											setPosterPreviewUrl(null)
											setPdfBannerKey(null)
											setBannerPreviewUrl(null)
										}}
										className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
									>
										<X size={12} />
										Remove
									</button>
								</div>
							</div>
						</div>
					) : (
						<button
							type="button"
							disabled={uploadingPoster}
							onClick={() => fileInputRef.current?.click()}
							onDragOver={(e) => e.preventDefault()}
							onDrop={(e) => {
								e.preventDefault()
								handleSelectPosterFile(e.dataTransfer.files?.[0])
							}}
							className="w-full rounded-xl border-2 border-dashed border-border-default bg-surface-canvas px-4 py-6 flex flex-col items-center justify-center gap-2 hover:border-border-strong hover:bg-surface-card transition-colors cursor-pointer disabled:opacity-50"
						>
							{uploadingPoster ? (
								<Loader2 size={20} className="animate-spin text-text-secondary" />
							) : (
								<Upload size={20} className="text-text-tertiary" />
							)}
							<span className="text-xs font-semibold text-text-primary">
								{uploadingPoster ? "Uploading cropped poster & banner…" : "Upload Event Poster (4:5)"}
							</span>
							<span className="text-[11px] text-text-tertiary text-center">
								Crop to 4:5 and select the Ticket PDF banner slice · JPEG, PNG, or WebP · max 10 MB
							</span>
						</button>
					)}
				</div>

				{/* Date & Time */}
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-eventDate`} className="block text-xs font-medium text-text-primary">
							Event Date *
						</label>
						<input
							id={`${uid}-eventDate`}
							type="date"
							min={todayStr}
							className={inputCls(!!errors.eventDate)}
							{...register("eventDate")}
						/>
						{errors.eventDate && <p className="text-xs text-red-500">{errors.eventDate.message}</p>}
					</div>
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-endDate`} className="block text-xs font-medium text-text-primary">
							End Date (optional)
						</label>
						<input
							id={`${uid}-endDate`}
							type="date"
							min={eventDateValue || todayStr}
							className={inputCls(!!errors.endDate)}
							{...register("endDate")}
						/>
						{errors.endDate && <p className="text-xs text-red-500">{errors.endDate.message}</p>}
					</div>
				</div>

				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-startTime`} className="block text-xs font-medium text-text-primary">
							Start Time *
						</label>
						<input
							id={`${uid}-startTime`}
							type="text"
							placeholder="6:00 PM"
							className={inputCls(!!errors.startTime)}
							{...register("startTime")}
						/>
						{errors.startTime && <p className="text-xs text-red-500">{errors.startTime.message}</p>}
					</div>
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-endTime`} className="block text-xs font-medium text-text-primary">
							End Time *
						</label>
						<input
							id={`${uid}-endTime`}
							type="text"
							placeholder="10:00 PM"
							className={inputCls(!!errors.endTime)}
							{...register("endTime")}
						/>
						{errors.endTime && <p className="text-xs text-red-500">{errors.endTime.message}</p>}
					</div>
				</div>

				{/* Venue (Google Places) & City */}
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-venueName`} className="block text-xs font-medium text-text-primary">
							Venue *
						</label>
						<Controller
							control={control}
							name="venueName"
							render={({ field }) => (
								<VenueAutocompleteInput
									id={`${uid}-venueName`}
									value={field.value}
									placeholder="Search venue…"
									className={inputCls(!!errors.venueName)}
									onChange={(val) => {
										field.onChange(val)
										setValue("fullAddress", "", { shouldValidate: false })
										setValue("latitude", undefined, { shouldValidate: false })
										setValue("longitude", undefined, { shouldValidate: false })
									}}
									onPlaceSelect={(places) => {
										field.onChange(places.venueName || places.fullAddress)
										setValue("fullAddress", places.fullAddress, { shouldValidate: false })
										if (places.city) {
											setValue("city", places.city, { shouldValidate: true })
										}
										setValue("latitude", places.latitude, { shouldValidate: false })
										setValue("longitude", places.longitude, { shouldValidate: false })
									}}
								/>
							)}
						/>
						{errors.venueName && <p className="text-xs text-red-500">{errors.venueName.message}</p>}
					</div>
					<div className="space-y-1.5">
						<label htmlFor={`${uid}-city`} className="block text-xs font-medium text-text-primary">
							City *
						</label>
						<input
							id={`${uid}-city`}
							type="text"
							placeholder="Autofilled or enter city"
							className={inputCls(!!errors.city)}
							{...register("city")}
						/>
						{errors.city && <p className="text-xs text-red-500">{errors.city.message}</p>}
					</div>
				</div>
				{(fullAddressValue ||
					(toOptionalNumber(latitudeValue) !== undefined &&
						toOptionalNumber(longitudeValue) !== undefined)) && (
					<div className="flex items-start gap-1.5 rounded-lg bg-neutral-50 border border-border-subtle px-3 py-2 text-[11px] text-text-tertiary">
						<MapPin size={12} className="mt-0.5 shrink-0 text-text-secondary" />
						<div className="min-w-0">
							{fullAddressValue && <p className="truncate text-text-secondary">{fullAddressValue}</p>}
							{toOptionalNumber(latitudeValue) !== undefined &&
								toOptionalNumber(longitudeValue) !== undefined && (
									<p className="font-mono">
										{toOptionalNumber(latitudeValue)!.toFixed(5)},{" "}
										{toOptionalNumber(longitudeValue)!.toFixed(5)}
									</p>
								)}
						</div>
					</div>
				)}

				{/* Description */}
				<div className="space-y-1.5">
					<label htmlFor={`${uid}-description`} className="block text-xs font-medium text-text-primary">
						Description (optional)
					</label>
					<textarea
						id={`${uid}-description`}
						rows={2}
						placeholder="Brief notes about this ticketed event…"
						className={inputCls(!!errors.description)}
						{...register("description")}
					/>
				</div>

				{/* Ticket Tiers */}
				<div className="space-y-2.5">
					<div className="flex items-center justify-between">
						<label className="block text-xs font-medium text-text-primary">Ticket Tiers *</label>
						<button
							type="button"
							onClick={() => append({ name: "", price: 0, totalCapacity: 50, description: "" })}
							className="inline-flex items-center gap-1 rounded-lg border border-border-default px-2.5 py-1 text-xs font-medium text-text-primary hover:bg-surface-card-muted transition-colors"
						>
							<Plus size={12} />
							Add Tier
						</button>
					</div>

					<div className="space-y-2.5">
						{fields.map((field, index) => {
							const tierErr = errors.tickets?.[index]
							return (
								<div
									key={field.id}
									className="rounded-xl border border-border-subtle bg-neutral-50/60 p-3 space-y-2"
								>
									<div className="grid grid-cols-12 gap-2 items-start">
										<div className="col-span-5 space-y-1">
											<span className="block text-[11px] font-medium text-text-tertiary">
												Tier Name *
											</span>
											<input
												type="text"
												placeholder="e.g. Early Bird"
												className={inputCls(!!tierErr?.name)}
												{...register(`tickets.${index}.name`)}
											/>
											{tierErr?.name && (
												<p className="text-[11px] text-red-500">{tierErr.name.message}</p>
											)}
										</div>
										<div className="col-span-3 space-y-1">
											<span className="block text-[11px] font-medium text-text-tertiary">
												Price (₹) *
											</span>
											<input
												type="number"
												min={0}
												step="0.01"
												className={inputCls(!!tierErr?.price)}
												{...register(`tickets.${index}.price`, { valueAsNumber: true })}
											/>
											{tierErr?.price && (
												<p className="text-[11px] text-red-500">{tierErr.price.message}</p>
											)}
										</div>
										<div className="col-span-3 space-y-1">
											<span className="block text-[11px] font-medium text-text-tertiary">
												Available *
											</span>
											<input
												type="number"
												min={1}
												step={1}
												className={inputCls(!!tierErr?.totalCapacity)}
												{...register(`tickets.${index}.totalCapacity`, { valueAsNumber: true })}
											/>
											{tierErr?.totalCapacity && (
												<p className="text-[11px] text-red-500">
													{tierErr.totalCapacity.message}
												</p>
											)}
										</div>
										<div className="col-span-1 pt-6 flex justify-end">
											<button
												type="button"
												disabled={fields.length <= 1 || (fields[index]?.soldCount ?? 0) > 0}
												onClick={() => remove(index)}
												title={
													(fields[index]?.soldCount ?? 0) > 0
														? "Cannot remove tier with sold tickets"
														: "Remove tier"
												}
												className="rounded-lg p-1.5 text-text-tertiary hover:bg-red-50 hover:text-red-600 disabled:opacity-30 disabled:pointer-events-none transition-colors"
												aria-label="Remove tier"
											>
												<Trash2 size={14} />
											</button>
										</div>
									</div>
									<div className="space-y-1">
										<input
											type="text"
											placeholder="Tier description (optional, e.g. Includes welcome drink)"
											className={inputCls(!!tierErr?.description)}
											{...register(`tickets.${index}.description`)}
										/>
										{tierErr?.description && (
											<p className="text-[11px] text-red-500">{tierErr.description.message}</p>
										)}
									</div>
								</div>
							)
						})}
					</div>
					{errors.tickets?.root && (
						<p className="text-xs text-red-500">{errors.tickets.root.message}</p>
					)}
				</div>

				<DrawerFooter>
					<button
						type="button"
						onClick={onClose}
						disabled={isSubmitting}
						className="rounded-lg border border-border-default px-4 py-2 text-xs font-medium text-text-primary hover:bg-surface-card-muted transition-colors disabled:opacity-50"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={isSubmitting || uploadingPoster}
						className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-4 py-2 text-xs font-bold text-black hover:bg-[#f5be2e] transition-colors disabled:opacity-50"
					>
						{(isSubmitting || uploadingPoster) && <Loader2 size={13} className="animate-spin" />}
						{isEditMode ? "Save Changes" : "Create Ticketed Event"}
					</button>
				</DrawerFooter>
			</form>
		</Drawer>

		<PosterCropModal
			open={cropModalOpen}
			sourceFile={cropSourceFile}
			bannerOnlyFile={bannerOnlyCropFile}
			onClose={() => {
				setCropModalOpen(false)
				setCropSourceFile(null)
				setBannerOnlyCropFile(null)
			}}
			onComplete={(result) => void handleCropComplete(result)}
			onBannerComplete={(result) => void handleBannerOnlyComplete(result)}
		/>
	</>
	)
}
