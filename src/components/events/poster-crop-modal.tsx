"use client"

import { useEffect, useRef, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { ArrowLeft, ArrowRight, Check, Crop, Loader2, Move, RotateCcw, Upload, X, ZoomIn } from "lucide-react"

// Exact dimensions & aspect ratios matching public hero (4:5) and TicketPdfService .poster-wrap (396px x 164px)
export const POSTER_ASPECT = 4 / 5
export const PDF_BANNER_ASPECT = 396 / 164

const POSTER_FRAME_W = 260
const POSTER_FRAME_H = 325 // exact 4:5 (260 / 325 = 0.8)
const BANNER_FRAME_W = 297
const BANNER_FRAME_H = 123 // exact 396:164 (297 / 123 == 396 / 164)
const POSTER_OUT_W = 1080
const POSTER_OUT_H = 1350

const BANNER_OUT_W = 990
const BANNER_OUT_H = 410 // exact 396:164 (990 / 410 == 396 / 164)

export type PosterCropResult = {
	posterFile: File
	posterPreviewUrl: string
	bannerFile: File
	bannerPreviewUrl: string
}

export type BannerOnlyCropResult = {
	bannerFile: File
	bannerPreviewUrl: string
}

type PosterCropModalProps = {
	open: boolean
	sourceFile: File | null
	bannerOnlyFile?: File | null
	onClose: () => void
	onComplete: (result: PosterCropResult) => void
	onBannerComplete?: (result: BannerOnlyCropResult) => void
}

function clamp(val: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, val))
}

function getImageBounds(
	imgW: number,
	imgH: number,
	frameW: number,
	frameH: number,
	zoom: number,
) {
	const baseScale = Math.max(frameW / imgW, frameH / imgH)
	const scale = baseScale * zoom
	const drawW = imgW * scale
	const drawH = imgH * scale
	const maxOffsetX = Math.max(0, (drawW - frameW) / 2)
	const maxOffsetY = Math.max(0, (drawH - frameH) / 2)
	return { scale, drawW, drawH, maxOffsetX, maxOffsetY }
}

function canvasToFile(canvas: HTMLCanvasElement, fileName: string): Promise<File> {
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (!blob) {
					reject(new Error("Could not export cropped image"))
					return
				}
				resolve(new File([blob], fileName, { type: "image/jpeg" }))
			},
			"image/jpeg",
			0.92,
		)
	})
}

export function PosterCropModal({
	open,
	sourceFile,
	bannerOnlyFile = null,
	onClose,
	onComplete,
	onBannerComplete,
}: PosterCropModalProps) {
	const isBannerOnlyMode = Boolean(bannerOnlyFile && !sourceFile)
	const [step, setStep] = useState<"poster" | "banner">("poster")
	const customBannerInputRef = useRef<HTMLInputElement | null>(null)

	// Source image for Step 1 (4:5 poster)
	const [srcUrl, setSrcUrl] = useState<string | null>(null)
	const [srcDims, setSrcDims] = useState<{ w: number; h: number } | null>(null)
	const srcImgRef = useRef<HTMLImageElement | null>(null)
	const [posterZoom, setPosterZoom] = useState(1)
	const [posterOffset, setPosterOffset] = useState({ x: 0, y: 0 })

	// Intermediate cropped 4:5 poster for Step 2 (PDF banner selection)
	const [croppedPosterFile, setCroppedPosterFile] = useState<File | null>(null)
	const [croppedPosterUrl, setCroppedPosterUrl] = useState<string | null>(null)
	const croppedPosterImgRef = useRef<HTMLImageElement | null>(null)

	// Step 2 banner selection rectangle inside POSTER_FRAME_W x POSTER_FRAME_H
	const [bannerZoom, setBannerZoom] = useState(1)
	const [bannerCenter, setBannerCenter] = useState({
		x: POSTER_FRAME_W / 2,
		y: POSTER_FRAME_H / 2,
	})

	// Optional separate uploaded image for PDF banner (396:164)
	const [customBannerFile, setCustomBannerFile] = useState<File | null>(null)
	const [customBannerUrl, setCustomBannerUrl] = useState<string | null>(null)
	const [customBannerDims, setCustomBannerDims] = useState<{ w: number; h: number } | null>(null)
	const customBannerImgRef = useRef<HTMLImageElement | null>(null)
	const [customBannerZoom, setCustomBannerZoom] = useState(1)
	const [customBannerOffset, setCustomBannerOffset] = useState({ x: 0, y: 0 })

	const [bannerLivePreviewUrl, setBannerLivePreviewUrl] = useState<string | null>(null)
	const [exporting, setExporting] = useState(false)

	const dragRef = useRef<{
		mode: "poster" | "banner" | "custom-banner"
		startX: number
		startY: number
		origX: number
		origY: number
	} | null>(null)

	// Load uploaded poster file or standalone banner file when modal opens
	useEffect(() => {
		if (!open || (!sourceFile && !bannerOnlyFile)) {
			setStep("poster")
			setSrcDims(null)
			srcImgRef.current = null
			setPosterZoom(1)
			setPosterOffset({ x: 0, y: 0 })
			setCroppedPosterFile(null)
			setCroppedPosterUrl((prev) => {
				if (prev) URL.revokeObjectURL(prev)
				return null
			})
			croppedPosterImgRef.current = null
			setBannerZoom(1)
			setBannerCenter({ x: POSTER_FRAME_W / 2, y: POSTER_FRAME_H / 2 })
			setCustomBannerFile(null)
			setCustomBannerUrl((prev) => {
				if (prev) URL.revokeObjectURL(prev)
				return null
			})
			setCustomBannerDims(null)
			customBannerImgRef.current = null
			setCustomBannerZoom(1)
			setCustomBannerOffset({ x: 0, y: 0 })
			setBannerLivePreviewUrl(null)
			return
		}

		if (bannerOnlyFile && !sourceFile) {
			setStep("banner")
			setCustomBannerFile(bannerOnlyFile)
			return
		}

		if (!sourceFile) return

		const objectUrl = URL.createObjectURL(sourceFile)
		setSrcUrl(objectUrl)
		setStep("poster")
		setPosterZoom(1)
		setPosterOffset({ x: 0, y: 0 })
		setCustomBannerFile(null)

		const img = new window.Image()
		img.onload = () => {
			srcImgRef.current = img
			setSrcDims({ w: img.naturalWidth, h: img.naturalHeight })
		}
		img.src = objectUrl

		return () => {
			URL.revokeObjectURL(objectUrl)
		}
	}, [open, sourceFile, bannerOnlyFile])

	// Load optional separate banner image when selected
	useEffect(() => {
		if (!open || !customBannerFile) {
			setCustomBannerDims(null)
			customBannerImgRef.current = null
			setCustomBannerUrl((prev) => {
				if (prev) URL.revokeObjectURL(prev)
				return null
			})
			return
		}

		const objectUrl = URL.createObjectURL(customBannerFile)
		setCustomBannerUrl(objectUrl)
		setCustomBannerZoom(1)
		setCustomBannerOffset({ x: 0, y: 0 })

		const img = new window.Image()
		img.onload = () => {
			customBannerImgRef.current = img
			setCustomBannerDims({ w: img.naturalWidth, h: img.naturalHeight })
		}
		img.src = objectUrl

		return () => {
			URL.revokeObjectURL(objectUrl)
		}
	}, [open, customBannerFile])

	const posterBounds = srcDims
		? getImageBounds(srcDims.w, srcDims.h, POSTER_FRAME_W, POSTER_FRAME_H, posterZoom)
		: null

	const clampedPosterOffset = posterBounds
		? {
				x: clamp(posterOffset.x, -posterBounds.maxOffsetX, posterBounds.maxOffsetX),
				y: clamp(posterOffset.y, -posterBounds.maxOffsetY, posterBounds.maxOffsetY),
		  }
		: { x: 0, y: 0 }

	const customBannerBounds = customBannerDims
		? getImageBounds(
				customBannerDims.w,
				customBannerDims.h,
				BANNER_FRAME_W,
				BANNER_FRAME_H,
				customBannerZoom,
		  )
		: null

	const clampedCustomBannerOffset = customBannerBounds
		? {
				x: clamp(
					customBannerOffset.x,
					-customBannerBounds.maxOffsetX,
					customBannerBounds.maxOffsetX,
				),
				y: clamp(
					customBannerOffset.y,
					-customBannerBounds.maxOffsetY,
					customBannerBounds.maxOffsetY,
				),
		  }
		: { x: 0, y: 0 }

	// Step 2 banner box dimensions inside the 260x325 4:5 poster preview
	const bannerBoxW = POSTER_FRAME_W / bannerZoom
	const bannerBoxH = bannerBoxW / PDF_BANNER_ASPECT
	const clampedBannerCenter = {
		x: clamp(bannerCenter.x, bannerBoxW / 2, POSTER_FRAME_W - bannerBoxW / 2),
		y: clamp(bannerCenter.y, bannerBoxH / 2, POSTER_FRAME_H - bannerBoxH / 2),
	}

	const usingCustomBanner = Boolean(customBannerFile)

	// Render live mini-preview of the PDF banner whenever Step 2 selection changes
	useEffect(() => {
		if (step !== "banner") return

		const canvas = document.createElement("canvas")
		canvas.width = 396
		canvas.height = 164
		const ctx = canvas.getContext("2d")
		if (!ctx) return

		if (usingCustomBanner) {
			const customImg = customBannerImgRef.current
			if (!customImg || !customBannerBounds) return
			const ratioX = canvas.width / BANNER_FRAME_W
			const ratioY = canvas.height / BANNER_FRAME_H
			const dx =
				(BANNER_FRAME_W / 2 - customBannerBounds.drawW / 2 + clampedCustomBannerOffset.x) *
				ratioX
			const dy =
				(BANNER_FRAME_H / 2 - customBannerBounds.drawH / 2 + clampedCustomBannerOffset.y) *
				ratioY
			const dw = customBannerBounds.drawW * ratioX
			const dh = customBannerBounds.drawH * ratioY

			ctx.fillStyle = "#1E1B4B"
			ctx.fillRect(0, 0, canvas.width, canvas.height)
			ctx.drawImage(customImg, dx, dy, dw, dh)
			setBannerLivePreviewUrl(canvas.toDataURL("image/jpeg", 0.85))
			return
		}

		const img = croppedPosterImgRef.current
		if (!img) return

		const scaleX = img.naturalWidth / POSTER_FRAME_W
		const scaleY = img.naturalHeight / POSTER_FRAME_H
		const sx = (clampedBannerCenter.x - bannerBoxW / 2) * scaleX
		const sy = (clampedBannerCenter.y - bannerBoxH / 2) * scaleY
		const sw = bannerBoxW * scaleX
		const sh = bannerBoxH * scaleY

		ctx.fillStyle = "#1E1B4B"
		ctx.fillRect(0, 0, canvas.width, canvas.height)
		ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
		setBannerLivePreviewUrl(canvas.toDataURL("image/jpeg", 0.85))
	}, [
		step,
		usingCustomBanner,
		customBannerDims,
		customBannerZoom,
		clampedCustomBannerOffset.x,
		clampedCustomBannerOffset.y,
		clampedBannerCenter.x,
		clampedBannerCenter.y,
		bannerBoxW,
		bannerBoxH,
	])

	async function handleProceedToBanner() {
		const img = srcImgRef.current
		if (!img || !posterBounds) return

		setExporting(true)
		try {
			const canvas = document.createElement("canvas")
			canvas.width = POSTER_OUT_W
			canvas.height = POSTER_OUT_H
			const ctx = canvas.getContext("2d")
			if (!ctx) throw new Error("Canvas unavailable")

			ctx.fillStyle = "#FFFFFF"
			ctx.fillRect(0, 0, POSTER_OUT_W, POSTER_OUT_H)

			const ratioX = POSTER_OUT_W / POSTER_FRAME_W
			const ratioY = POSTER_OUT_H / POSTER_FRAME_H
			const dx = (POSTER_FRAME_W / 2 - posterBounds.drawW / 2 + clampedPosterOffset.x) * ratioX
			const dy = (POSTER_FRAME_H / 2 - posterBounds.drawH / 2 + clampedPosterOffset.y) * ratioY
			const dw = posterBounds.drawW * ratioX
			const dh = posterBounds.drawH * ratioY

			ctx.drawImage(img, dx, dy, dw, dh)

			const file = await canvasToFile(canvas, "event-poster-4x5.jpg")
			const nextUrl = URL.createObjectURL(file)
			setCroppedPosterFile(file)
			setCroppedPosterUrl((prev) => {
				if (prev) URL.revokeObjectURL(prev)
				return nextUrl
			})

			await new Promise<void>((resolve, reject) => {
				const croppedImg = new window.Image()
				croppedImg.onload = () => {
					croppedPosterImgRef.current = croppedImg
					resolve()
				}
				croppedImg.onerror = () => reject(new Error("Could not load cropped poster"))
				croppedImg.src = nextUrl
			})

			setBannerZoom(1)
			setBannerCenter({ x: POSTER_FRAME_W / 2, y: POSTER_FRAME_H / 2 })
			setStep("banner")
		} finally {
			setExporting(false)
		}
	}

	async function handleFinishCrop() {
		setExporting(true)
		try {
			const canvas = document.createElement("canvas")
			canvas.width = BANNER_OUT_W
			canvas.height = BANNER_OUT_H
			const ctx = canvas.getContext("2d")
			if (!ctx) throw new Error("Canvas unavailable")

			ctx.fillStyle = "#1E1B4B"
			ctx.fillRect(0, 0, BANNER_OUT_W, BANNER_OUT_H)

			if (usingCustomBanner) {
				const customImg = customBannerImgRef.current
				if (!customImg || !customBannerBounds) return
				const ratioX = BANNER_OUT_W / BANNER_FRAME_W
				const ratioY = BANNER_OUT_H / BANNER_FRAME_H
				const dx =
					(BANNER_FRAME_W / 2 - customBannerBounds.drawW / 2 + clampedCustomBannerOffset.x) *
					ratioX
				const dy =
					(BANNER_FRAME_H / 2 - customBannerBounds.drawH / 2 + clampedCustomBannerOffset.y) *
					ratioY
				const dw = customBannerBounds.drawW * ratioX
				const dh = customBannerBounds.drawH * ratioY
				ctx.drawImage(customImg, dx, dy, dw, dh)
			} else {
				const img = croppedPosterImgRef.current
				if (!img) return
				const scaleX = img.naturalWidth / POSTER_FRAME_W
				const scaleY = img.naturalHeight / POSTER_FRAME_H
				const sx = (clampedBannerCenter.x - bannerBoxW / 2) * scaleX
				const sy = (clampedBannerCenter.y - bannerBoxH / 2) * scaleY
				const sw = bannerBoxW * scaleX
				const sh = bannerBoxH * scaleY
				ctx.drawImage(img, sx, sy, sw, sh, 0, 0, BANNER_OUT_W, BANNER_OUT_H)
			}

			const bannerFile = await canvasToFile(canvas, "ticket-pdf-banner.jpg")
			const bannerPreviewUrl = URL.createObjectURL(bannerFile)

			if (isBannerOnlyMode) {
				onBannerComplete?.({ bannerFile, bannerPreviewUrl })
				return
			}

			if (!croppedPosterFile || !croppedPosterUrl) return
			onComplete({
				posterFile: croppedPosterFile,
				posterPreviewUrl: croppedPosterUrl,
				bannerFile,
				bannerPreviewUrl,
			})
		} finally {
			setExporting(false)
		}
	}

	function handleSelectCustomBanner(file: File | undefined) {
		if (!file) return
		if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
			return
		}
		if (file.size > 10 * 1024 * 1024) {
			return
		}
		setCustomBannerFile(file)
	}

	function handlePointerDown(mode: "poster" | "banner" | "custom-banner", e: React.PointerEvent) {
		e.currentTarget.setPointerCapture(e.pointerId)
		dragRef.current = {
			mode,
			startX: e.clientX,
			startY: e.clientY,
			origX:
				mode === "poster"
					? clampedPosterOffset.x
					: mode === "custom-banner"
						? clampedCustomBannerOffset.x
						: clampedBannerCenter.x,
			origY:
				mode === "poster"
					? clampedPosterOffset.y
					: mode === "custom-banner"
						? clampedCustomBannerOffset.y
						: clampedBannerCenter.y,
		}
	}

	function handlePointerMove(e: React.PointerEvent) {
		const drag = dragRef.current
		if (!drag) return
		const dx = e.clientX - drag.startX
		const dy = e.clientY - drag.startY
		if (drag.mode === "poster" && posterBounds) {
			setPosterOffset({
				x: clamp(drag.origX + dx, -posterBounds.maxOffsetX, posterBounds.maxOffsetX),
				y: clamp(drag.origY + dy, -posterBounds.maxOffsetY, posterBounds.maxOffsetY),
			})
		} else if (drag.mode === "custom-banner" && customBannerBounds) {
			setCustomBannerOffset({
				x: clamp(
					drag.origX + dx,
					-customBannerBounds.maxOffsetX,
					customBannerBounds.maxOffsetX,
				),
				y: clamp(
					drag.origY + dy,
					-customBannerBounds.maxOffsetY,
					customBannerBounds.maxOffsetY,
				),
			})
		} else if (drag.mode === "banner") {
			setBannerCenter({
				x: clamp(drag.origX + dx, bannerBoxW / 2, POSTER_FRAME_W - bannerBoxW / 2),
				y: clamp(drag.origY + dy, bannerBoxH / 2, POSTER_FRAME_H - bannerBoxH / 2),
			})
		}
	}

	function handlePointerUp() {
		dragRef.current = null
	}

	return (
		<Dialog.Root open={open} onOpenChange={(v) => !v && !exporting && onClose()}>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-60 bg-black/50 backdrop-blur-xs" />
				<Dialog.Content className="fixed left-1/2 top-1/2 z-60 w-[94vw] max-w-2xl max-h-[92vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-surface-card p-5 sm:p-6 shadow-2xl border border-border-default focus:outline-none">
					<div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-3.5">
						<div>
							<Dialog.Title className="text-base font-semibold text-text-primary flex items-center gap-2">
								<Crop size={16} />
								{step === "poster"
									? "Step 1 of 2: Crop Event Poster (4:5)"
									: isBannerOnlyMode
										? "Crop Ticket PDF Banner (396:164)"
										: "Step 2 of 2: Select Ticket PDF Banner"}
							</Dialog.Title>
							<Dialog.Description className="mt-1 text-xs text-text-secondary">
								{step === "poster"
									? "Drag and zoom your image to frame the 4:5 portrait poster shown on the public event page."
									: usingCustomBanner
										? "Drag and zoom your uploaded banner image to frame the 396:164 strip shown on the Ticket PDF."
										: "Drag the highlighted banner frame over your 4:5 poster, or upload a separate banner image."}
							</Dialog.Description>
						</div>
						<button
							type="button"
							disabled={exporting}
							onClick={onClose}
							className="rounded-lg p-1.5 text-text-tertiary hover:bg-neutral-100 hover:text-text-primary transition-colors"
							aria-label="Close crop dialog"
						>
							<X size={16} />
						</button>
					</div>

					{step === "poster" ? (
						<div className="mt-5 flex flex-col items-center gap-4">
							<div
								style={{ width: POSTER_FRAME_W, height: POSTER_FRAME_H }}
								onPointerDown={(e) => handlePointerDown("poster", e)}
								onPointerMove={handlePointerMove}
								onPointerUp={handlePointerUp}
								onPointerCancel={handlePointerUp}
								className="relative overflow-hidden rounded-xl border-2 border-black bg-neutral-900 shadow-lg select-none touch-none cursor-grab active:cursor-grabbing"
							>
								{srcUrl && posterBounds && (
									// eslint-disable-next-line @next/next/no-img-element
									<img
										src={srcUrl}
										alt="Crop 4:5 poster"
										draggable={false}
										style={{
											position: "absolute",
											width: posterBounds.drawW,
											height: posterBounds.drawH,
											maxWidth: "none",
											left: POSTER_FRAME_W / 2 - posterBounds.drawW / 2 + clampedPosterOffset.x,
											top: POSTER_FRAME_H / 2 - posterBounds.drawH / 2 + clampedPosterOffset.y,
										}}
									/>
								)}

								{/* Subtle 4:5 rule-of-thirds guides */}
								<div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
									{Array.from({ length: 9 }).map((_, i) => (
										<div key={i} className="border border-white/15" />
									))}
								</div>
								<div className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-white">
									4:5 Poster
								</div>
							</div>

							<div className="w-full max-w-xs flex items-center gap-3">
								<ZoomIn size={14} className="text-text-tertiary shrink-0" />
								<input
									type="range"
									min={1}
									max={3}
									step={0.02}
									value={posterZoom}
									onChange={(e) => setPosterZoom(Number(e.target.value))}
									className="flex-1 accent-black"
								/>
								<button
									type="button"
									onClick={() => {
										setPosterZoom(1)
										setPosterOffset({ x: 0, y: 0 })
									}}
									className="inline-flex items-center gap-1 rounded-md border border-border-default px-2 py-1 text-[11px] font-medium text-text-secondary hover:bg-neutral-50"
								>
									<RotateCcw size={11} />
									Reset
								</button>
							</div>
						</div>
					) : (
						<div className="mt-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
							<input
								ref={customBannerInputRef}
								type="file"
								accept="image/jpeg,image/png,image/webp"
								className="hidden"
								onChange={(e) => {
									handleSelectCustomBanner(e.target.files?.[0])
									e.target.value = ""
								}}
							/>

							{/* Left: Either 4:5 Poster with draggable 396:164 window OR separate 396:164 banner uploader */}
							<div className="sm:col-span-6 flex flex-col items-center gap-3">
								{usingCustomBanner ? (
									<>
										<div
											style={{ width: BANNER_FRAME_W, height: BANNER_FRAME_H }}
											onPointerDown={(e) => handlePointerDown("custom-banner", e)}
											onPointerMove={handlePointerMove}
											onPointerUp={handlePointerUp}
											onPointerCancel={handlePointerUp}
											className="relative overflow-hidden rounded-xl border-2 border-black bg-[#1E1B4B] shadow-lg select-none touch-none cursor-grab active:cursor-grabbing"
										>
											{customBannerUrl && customBannerBounds && (
												// eslint-disable-next-line @next/next/no-img-element
												<img
													src={customBannerUrl}
													alt="Custom PDF banner"
													draggable={false}
													style={{
														position: "absolute",
														width: customBannerBounds.drawW,
														height: customBannerBounds.drawH,
														maxWidth: "none",
														left:
															BANNER_FRAME_W / 2 -
															customBannerBounds.drawW / 2 +
															clampedCustomBannerOffset.x,
														top:
															BANNER_FRAME_H / 2 -
															customBannerBounds.drawH / 2 +
															clampedCustomBannerOffset.y,
													}}
												/>
											)}
											<div className="pointer-events-none absolute inset-0 border border-white/25" />
											<div className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-[#FFC940]">
												396:164 Custom Banner
											</div>
										</div>

										<div className="w-full max-w-[297px] flex items-center gap-2.5">
											<ZoomIn size={14} className="text-text-tertiary shrink-0" />
											<input
												type="range"
												min={1}
												max={3}
												step={0.02}
												value={customBannerZoom}
												onChange={(e) => setCustomBannerZoom(Number(e.target.value))}
												className="flex-1 accent-black"
											/>
											<span className="text-[11px] font-mono text-text-tertiary w-9 text-right">
												{customBannerZoom.toFixed(1)}×
											</span>
										</div>

										<div className="flex flex-wrap items-center justify-center gap-2">
											<button
												type="button"
												onClick={() => customBannerInputRef.current?.click()}
												className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-white px-2.5 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-neutral-50"
											>
												<Upload size={11} />
												Choose Different File
											</button>
											{croppedPosterUrl && !isBannerOnlyMode && (
												<button
													type="button"
													onClick={() => setCustomBannerFile(null)}
													className="inline-flex items-center gap-1 rounded-lg border border-border-default bg-white px-2.5 py-1.5 text-[11px] font-medium text-text-secondary hover:bg-neutral-50"
												>
													<RotateCcw size={11} />
													Crop from Poster Instead
												</button>
											)}
										</div>
									</>
								) : (
									<>
										<div
											style={{ width: POSTER_FRAME_W, height: POSTER_FRAME_H }}
											onPointerDown={(e) => handlePointerDown("banner", e)}
											onPointerMove={handlePointerMove}
											onPointerUp={handlePointerUp}
											onPointerCancel={handlePointerUp}
											className="relative overflow-hidden rounded-xl border-2 border-black bg-black shadow-lg select-none touch-none cursor-grab active:cursor-grabbing"
										>
											{croppedPosterUrl && (
												// eslint-disable-next-line @next/next/no-img-element
												<img
													src={croppedPosterUrl}
													alt="Cropped 4:5 poster"
													draggable={false}
													className="h-full w-full object-cover"
												/>
											)}

											{/* Selected PDF Banner cutout window with dim outside via box-shadow */}
											<div
												style={{
													position: "absolute",
													left: clampedBannerCenter.x - bannerBoxW / 2,
													top: clampedBannerCenter.y - bannerBoxH / 2,
													width: bannerBoxW,
													height: bannerBoxH,
													boxShadow: "0 0 0 999px rgba(0, 0, 0, 0.58)",
												}}
												className="border-2 border-[#FFC940] flex items-center justify-center"
											>
												<span className="inline-flex items-center gap-1 rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-bold text-[#FFC940]">
													<Move size={10} />
													Drag PDF Banner
												</span>
											</div>
										</div>

										<div className="w-full max-w-[260px] flex items-center gap-2.5">
											<ZoomIn size={14} className="text-text-tertiary shrink-0" />
											<input
												type="range"
												min={1}
												max={2}
												step={0.02}
												value={bannerZoom}
												onChange={(e) => setBannerZoom(Number(e.target.value))}
												className="flex-1 accent-black"
											/>
											<span className="text-[11px] font-mono text-text-tertiary w-9 text-right">
												{bannerZoom.toFixed(1)}×
											</span>
										</div>

										<button
											type="button"
											onClick={() => customBannerInputRef.current?.click()}
											className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-black/35 bg-neutral-50 px-3 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-neutral-100"
										>
											<Upload size={12} />
											Or Upload Separate Banner Image
										</button>
									</>
								)}
							</div>

							{/* Right: Live Ticket PDF Pass Header Preview */}
							<div className="sm:col-span-6 space-y-2.5">
								<p className="text-xs font-semibold text-text-primary">
									Live Ticket PDF Banner Preview
								</p>
								<div className="rounded-2xl border-[2.5px] border-black bg-white overflow-hidden shadow-md">
									<div className="h-8 px-3 border-b-2 border-black flex items-center justify-between bg-white">
										<span className="text-[11px] font-black tracking-tight text-[#EE2C2C]">
											meetday
										</span>
										<span className="rounded-full bg-[#16A34A] border border-black px-2 py-0.5 text-[8px] font-black text-white">
											E-TICKET
										</span>
									</div>
									<div className="relative aspect-[396/164] w-full bg-[#1E1B4B] overflow-hidden border-b-2 border-black">
										{bannerLivePreviewUrl && (
											// eslint-disable-next-line @next/next/no-img-element
											<img
												src={bannerLivePreviewUrl}
												alt="Ticket PDF banner preview"
												className="h-full w-full object-cover"
											/>
										)}
										<div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-black/15 to-black/60" />
										<span className="pointer-events-none absolute left-2.5 bottom-2 rounded-full bg-[#6C32D1] border border-black px-2 py-0.5 text-[8px] font-extrabold text-white">
											COMMUNITY &bull; ELIGIBLE PASS
										</span>
									</div>
									<div className="px-3 py-2 bg-white">
										<p className="text-[10px] font-black text-black/45 uppercase">
											Pass Title &amp; Details appear below
										</p>
									</div>
								</div>
								<p className="text-[11px] text-text-tertiary leading-relaxed">
									Exact <span className="font-mono">396:164</span> aspect ratio used on portrait mobile passes.
								</p>
							</div>
						</div>
					)}

					<div className="mt-5 flex items-center justify-between gap-2 border-t border-border-subtle pt-4">
						{step === "banner" && !isBannerOnlyMode ? (
							<button
								type="button"
								disabled={exporting}
								onClick={() => setStep("poster")}
								className="inline-flex items-center gap-1.5 rounded-lg border border-border-default px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50 disabled:opacity-40"
							>
								<ArrowLeft size={13} />
								Back to 4:5 Crop
							</button>
						) : (
							<button
								type="button"
								disabled={exporting}
								onClick={onClose}
								className="rounded-lg border border-border-default px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50"
							>
								Cancel
							</button>
						)}

						{step === "poster" ? (
							<button
								type="button"
								disabled={exporting || !posterBounds}
								onClick={() => void handleProceedToBanner()}
								className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-4 py-2 text-xs font-bold text-black hover:bg-[#f5be2e] disabled:opacity-40"
							>
								{exporting ? <Loader2 size={13} className="animate-spin" /> : null}
								Next: Select PDF Banner
								<ArrowRight size={13} />
							</button>
						) : (
							<button
								type="button"
								disabled={exporting || (usingCustomBanner && !customBannerBounds)}
								onClick={() => void handleFinishCrop()}
								className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-4 py-2 text-xs font-bold text-black hover:bg-[#f5be2e] disabled:opacity-40"
							>
								{exporting ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
								{isBannerOnlyMode ? "Save Banner" : "Save Poster & Banner"}
							</button>
						)}
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	)
}
