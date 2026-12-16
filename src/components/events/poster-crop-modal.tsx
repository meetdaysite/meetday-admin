"use client"

import { useEffect, useRef, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Check, Crop, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react"

// Standard ticketing landscape event poster/banner aspect ratio (2:1, e.g. 1920x960)
export const POSTER_ASPECT = 2 / 1

const POSTER_FRAME_W = 360
const POSTER_FRAME_H = 180 // exact 2:1 (360 / 180 = 2.0)
const POSTER_OUT_W = 1920
const POSTER_OUT_H = 960

export type PosterCropResult = {
	posterFile: File
	posterPreviewUrl: string
}

type PosterCropModalProps = {
	open: boolean
	sourceFile: File | null
	onClose: () => void
	onComplete: (result: PosterCropResult) => void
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

export function PosterCropModal({ open, sourceFile, onClose, onComplete }: PosterCropModalProps) {
	const [srcUrl, setSrcUrl] = useState<string | null>(null)
	const [srcDims, setSrcDims] = useState<{ w: number; h: number } | null>(null)
	const srcImgRef = useRef<HTMLImageElement | null>(null)
	const [posterZoom, setPosterZoom] = useState(1)
	const [posterOffset, setPosterOffset] = useState({ x: 0, y: 0 })
	const [exporting, setExporting] = useState(false)

	const dragRef = useRef<{
		startX: number
		startY: number
		origX: number
		origY: number
	} | null>(null)

	useEffect(() => {
		if (!open || !sourceFile) {
			setSrcDims(null)
			srcImgRef.current = null
			setPosterZoom(1)
			setPosterOffset({ x: 0, y: 0 })
			return
		}

		const objectUrl = URL.createObjectURL(sourceFile)
		setSrcUrl(objectUrl)
		setPosterZoom(1)
		setPosterOffset({ x: 0, y: 0 })

		const img = new window.Image()
		img.onload = () => {
			srcImgRef.current = img
			setSrcDims({ w: img.naturalWidth, h: img.naturalHeight })
		}
		img.src = objectUrl

		return () => {
			URL.revokeObjectURL(objectUrl)
		}
	}, [open, sourceFile])

	const minZoom = srcDims
		? Math.max(
				0.35,
				Math.min(
					1,
					Math.min(POSTER_FRAME_W / srcDims.w, POSTER_FRAME_H / srcDims.h) /
						Math.max(POSTER_FRAME_W / srcDims.w, POSTER_FRAME_H / srcDims.h),
				),
		  )
		: 1

	const effectiveZoom = clamp(posterZoom, minZoom, 3)

	const posterBounds = srcDims
		? getImageBounds(srcDims.w, srcDims.h, POSTER_FRAME_W, POSTER_FRAME_H, effectiveZoom)
		: null

	const clampedPosterOffset = posterBounds
		? {
				x: clamp(posterOffset.x, -posterBounds.maxOffsetX, posterBounds.maxOffsetX),
				y: clamp(posterOffset.y, -posterBounds.maxOffsetY, posterBounds.maxOffsetY),
		  }
		: { x: 0, y: 0 }

	async function handleSaveCrop() {
		const img = srcImgRef.current
		if (!img || !posterBounds) return

		setExporting(true)
		try {
			const canvas = document.createElement("canvas")
			canvas.width = POSTER_OUT_W
			canvas.height = POSTER_OUT_H
			const ctx = canvas.getContext("2d")
			if (!ctx) throw new Error("Canvas unavailable")

			ctx.fillStyle = "#111111"
			ctx.fillRect(0, 0, POSTER_OUT_W, POSTER_OUT_H)

			const ratioX = POSTER_OUT_W / POSTER_FRAME_W
			const ratioY = POSTER_OUT_H / POSTER_FRAME_H
			const dx = (POSTER_FRAME_W / 2 - posterBounds.drawW / 2 + clampedPosterOffset.x) * ratioX
			const dy = (POSTER_FRAME_H / 2 - posterBounds.drawH / 2 + clampedPosterOffset.y) * ratioY
			const dw = posterBounds.drawW * ratioX
			const dh = posterBounds.drawH * ratioY

			ctx.drawImage(img, dx, dy, dw, dh)

			const posterFile = await canvasToFile(canvas, "event-poster-2x1.jpg")
			const posterPreviewUrl = URL.createObjectURL(posterFile)
			onComplete({ posterFile, posterPreviewUrl })
		} finally {
			setExporting(false)
		}
	}

	function handlePointerDown(e: React.PointerEvent) {
		e.currentTarget.setPointerCapture(e.pointerId)
		dragRef.current = {
			startX: e.clientX,
			startY: e.clientY,
			origX: clampedPosterOffset.x,
			origY: clampedPosterOffset.y,
		}
	}

	function handlePointerMove(e: React.PointerEvent) {
		const drag = dragRef.current
		if (!drag || !posterBounds) return
		const dx = e.clientX - drag.startX
		const dy = e.clientY - drag.startY
		setPosterOffset({
			x: clamp(drag.origX + dx, -posterBounds.maxOffsetX, posterBounds.maxOffsetX),
			y: clamp(drag.origY + dy, -posterBounds.maxOffsetY, posterBounds.maxOffsetY),
		})
	}

	function handlePointerUp() {
		dragRef.current = null
	}

	function handleWheel(e: React.WheelEvent) {
		e.preventDefault()
		const step = e.deltaY < 0 ? 0.08 : -0.08
		setPosterZoom((z) => clamp(Math.round((z + step) * 100) / 100, minZoom, 3))
	}

	return (
		<Dialog.Root open={open} onOpenChange={(v) => !v && !exporting && onClose()}>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-60 bg-black/50 backdrop-blur-xs" />
				<Dialog.Content className="fixed left-1/2 top-1/2 z-60 w-[94vw] max-w-lg max-h-[92vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-surface-card p-5 sm:p-6 shadow-2xl border border-border-default focus:outline-none">
					<div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-3.5">
						<div>
							<Dialog.Title className="text-base font-semibold text-text-primary flex items-center gap-2">
								<Crop size={16} />
								Crop Event Poster (2:1 Landscape)
							</Dialog.Title>
							<Dialog.Description className="mt-1 text-xs text-text-secondary">
								Drag and zoom your landscape image to frame the 2:1 event poster used across the event card and ticket PDF.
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

					<div className="mt-5 flex flex-col items-center gap-4">
						<div
							style={{ width: POSTER_FRAME_W, height: POSTER_FRAME_H }}
							onPointerDown={handlePointerDown}
							onPointerMove={handlePointerMove}
							onPointerUp={handlePointerUp}
							onPointerCancel={handlePointerUp}
							onWheel={handleWheel}
							className="relative max-w-full overflow-hidden rounded-xl border-2 border-black bg-neutral-900 shadow-lg select-none touch-none cursor-grab active:cursor-grabbing"
						>
							{srcUrl && posterBounds && (
								// eslint-disable-next-line @next/next/no-img-element
								<img
									src={srcUrl}
									alt="Crop 2:1 landscape poster"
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

							<div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
								{Array.from({ length: 9 }).map((_, i) => (
									<div key={i} className="border border-white/15" />
								))}
							</div>
							<div className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-white">
								2:1 Landscape · 1920×960
							</div>
						</div>

						<div className="w-full max-w-[360px] flex items-center gap-2">
							<button
								type="button"
								disabled={effectiveZoom <= minZoom}
								onClick={() => setPosterZoom((z) => clamp(Math.round((z - 0.1) * 100) / 100, minZoom, 3))}
								className="rounded-md border border-border-default p-1.5 text-text-secondary hover:bg-neutral-50 disabled:opacity-40"
								aria-label="Zoom out"
								title="Zoom out"
							>
								<ZoomOut size={14} />
							</button>
							<input
								type="range"
								min={minZoom}
								max={3}
								step={0.01}
								value={effectiveZoom}
								onChange={(e) => setPosterZoom(Number(e.target.value))}
								className="flex-1 accent-black"
							/>
							<button
								type="button"
								disabled={effectiveZoom >= 3}
								onClick={() => setPosterZoom((z) => clamp(Math.round((z + 0.1) * 100) / 100, minZoom, 3))}
								className="rounded-md border border-border-default p-1.5 text-text-secondary hover:bg-neutral-50 disabled:opacity-40"
								aria-label="Zoom in"
								title="Zoom in"
							>
								<ZoomIn size={14} />
							</button>
							<span className="w-10 text-right font-mono text-[11px] text-text-tertiary">
								{effectiveZoom.toFixed(1)}×
							</span>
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

					<div className="mt-5 flex items-center justify-between gap-2 border-t border-border-subtle pt-4">
						<button
							type="button"
							disabled={exporting}
							onClick={onClose}
							className="rounded-lg border border-border-default px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-neutral-50"
						>
							Cancel
						</button>

						<button
							type="button"
							disabled={exporting || !posterBounds}
							onClick={() => void handleSaveCrop()}
							className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC940] border-2 border-black px-4 py-2 text-xs font-bold text-black hover:bg-[#f5be2e] disabled:opacity-40"
						>
							{exporting ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
							Save Poster
						</button>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	)
}
