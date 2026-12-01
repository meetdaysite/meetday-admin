"use client"

import { useState } from "react"
import {
	type BrandCommunityCollaborationDeal,
	type BrandCommunityCollaborationDealReport,
	type BrandCommunityCollaborationDomain,
} from "@/lib/api/brand-community-collaboration-chats"
import { ImageLightbox } from "@/components/ui/ImageLightbox"
import { isPdfMediaUrl, cn } from "@/lib/utils"

const DOMAIN_LABELS: Record<BrandCommunityCollaborationDomain, string> = {
	SPONSORSHIP: "Sponsorship",
	BRANDED_CONTENT: "Branded Content",
	SAMPLING: "Sampling",
}

function formatAmount(amount: string | number) {
	return `₹${Number(amount).toLocaleString("en-IN")}`
}

function Row({ label, value }: { label: string; value?: string | number | null }) {
	if (!value) return null
	return (
		<div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-black/10 text-xs">
			<span className="font-bold text-black/60 uppercase text-[10px] tracking-wider">{label}</span>
			<span className="font-black text-black sm:text-right mt-0.5 sm:mt-0">{value}</span>
		</div>
	)
}

// ── Brand-Community Deal Details Modal (Admin read-only) ────────────────

export function BrandCommunityDealDetailsModal({
	deal,
	onClose,
}: {
	deal: BrandCommunityCollaborationDeal
	onClose: () => void
}) {
	const dealData = (deal.dealData as any) || {}
	const domain = deal.collaborationType || "SPONSORSHIP"
	const domainLabel = DOMAIN_LABELS[domain] || domain

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
			onClick={(e) => {
				if (e.target === e.currentTarget) onClose()
			}}
		>
			<div className="bg-white rounded-2xl border-[3px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] w-full max-w-md flex flex-col max-h-[85vh] overflow-hidden">
				{/* Modal Header */}
				<div className="flex items-center justify-between px-4 py-2.5 border-b-2 border-black shrink-0 bg-neutral-50">
					<div className="flex items-center gap-2">
						<h2 className="text-sm sm:text-base font-black text-black">Collaboration Deal Details</h2>
						<span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase border border-black bg-black text-white">
							🔒 Locked
						</span>
					</div>
					<button
						onClick={onClose}
						className="text-xl font-black text-black/40 hover:text-black transition-colors leading-none"
						aria-label="Close"
					>
						×
					</button>
				</div>

				<div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2.5 text-xs">
					{/* Domain Pill */}
					<div className="p-2.5 bg-neutral-50 rounded-xl border border-black/20 flex items-center justify-between">
						<span className="font-bold text-black/60 uppercase text-[10px]">Collaboration Category</span>
						<span
							className={cn(
								"font-black text-[10px] uppercase px-2 py-0.5 rounded-lg border border-black shadow-xs",
								domain === "SPONSORSHIP" && "bg-[#EE2C2C] text-white",
								domain === "BRANDED_CONTENT" && "bg-[#7C3AED] text-white",
								domain === "SAMPLING" && "bg-[#FFC940] text-black",
							)}
						>
							{domainLabel}
						</span>
					</div>

					<Row label="Deal / Project Name" value={deal.projectName} />

					<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
						<Row
							label="Start Date"
							value={
								deal.startDate
									? new Date(deal.startDate).toLocaleDateString("en-IN", {
											day: "numeric",
											month: "short",
											year: "numeric",
									  })
									: null
							}
						/>
						<Row
							label="End Date"
							value={
								deal.endDate
									? new Date(deal.endDate).toLocaleDateString("en-IN", {
											day: "numeric",
											month: "short",
											year: "numeric",
									  })
									: null
							}
						/>
					</div>

					{deal.venue && <Row label="Venue / Platform" value={deal.venue} />}
					{deal.sponsorshipAmount ? (
						<Row label="Deal Amount" value={formatAmount(deal.sponsorshipAmount)} />
					) : null}
					{deal.barterElements && <Row label="Barter Elements" value={deal.barterElements} />}

					{domain === "BRANDED_CONTENT" && dealData.platforms && (
						<Row label="Platforms" value={dealData.platforms} />
					)}
					{domain === "SAMPLING" && dealData.cities && <Row label="Cities" value={dealData.cities} />}

					{deal.deliverables && (
						<div className="py-2 border-b border-black/10">
							<span className="font-bold text-black/60 uppercase text-[10px] tracking-wider block mb-1">
								Deliverables
							</span>
							<p className="text-xs font-semibold text-black whitespace-pre-wrap">{deal.deliverables}</p>
						</div>
					)}

					{deal.otherTerms && (
						<div className="py-2 border-b border-black/10">
							<span className="font-bold text-black/60 uppercase text-[10px] tracking-wider block mb-1">
								Other Terms
							</span>
							<p className="text-xs font-semibold text-black whitespace-pre-wrap">{deal.otherTerms}</p>
						</div>
					)}
				</div>

				<div className="px-4 py-2.5 border-t-2 border-black shrink-0 bg-neutral-50 flex justify-end">
					<button
						type="button"
						onClick={onClose}
						className="px-3.5 py-1.5 rounded-xl bg-black text-white font-black text-xs hover:bg-neutral-800 transition-colors cursor-pointer"
					>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}

// ── Brand-Community Deal Report Modal (Admin read-only) ─────────────────

export function BrandCommunityDealReportModal({
	report,
	onClose,
}: {
	report: BrandCommunityCollaborationDealReport
	onClose: () => void
}) {
	const [activeProofIndex, setActiveProofIndex] = useState<number | null>(null)
	const proofs = report.proofUrls || []

	return (
		<>
			<div
				className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
				onClick={(e) => {
					if (e.target === e.currentTarget) onClose()
				}}
			>
				<div className="bg-white rounded-2xl border-[3px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] w-full max-w-md flex flex-col max-h-[85vh] overflow-hidden">
					{/* Modal Header */}
					<div className="flex items-center justify-between px-4 py-2.5 border-b-2 border-black shrink-0 bg-neutral-50">
						<div className="flex items-center gap-2">
							<h2 className="text-sm sm:text-base font-black text-black">Deliverables Report</h2>
							<span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase border border-black bg-emerald-100 text-emerald-900">
								✓ Approved
							</span>
						</div>
						<button
							onClick={onClose}
							className="text-xl font-black text-black/40 hover:text-black transition-colors leading-none"
							aria-label="Close"
						>
							×
						</button>
					</div>

					<div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2.5 text-xs">
						<Row label="Project" value={report.projectName} />
						<Row label="Event Date" value={report.eventDate} />
						{report.venue && <Row label="Venue / Location" value={report.venue} />}
						{report.guestCount && <Row label="Guest Count" value={report.guestCount} />}

						{report.summary && (
							<div className="p-2.5 bg-neutral-50 rounded-xl border border-black/15">
								<span className="font-bold text-black/60 uppercase text-[9px] tracking-wider block mb-1">
									Executive Summary
								</span>
								<p className="text-xs font-semibold text-black leading-relaxed whitespace-pre-wrap">
									{report.summary}
								</p>
							</div>
						)}

						{/* Proofs & Attachments */}
						{proofs.length > 0 && (
							<div className="space-y-1.5">
								<span className="font-bold text-black/60 uppercase text-[9px] tracking-wider block">
									Proof of Execution ({proofs.length})
								</span>
								<div className="grid grid-cols-3 gap-2">
									{proofs.map((url, idx) => {
										const isPdf = isPdfMediaUrl(url)
										return (
											<div
												key={url || idx}
												className="aspect-video bg-neutral-100 rounded-lg border-2 border-black overflow-hidden relative group cursor-pointer shadow-xs"
												onClick={() => {
													if (isPdf) {
														window.open(url, "_blank")
													} else {
														setActiveProofIndex(idx)
													}
												}}
											>
												{isPdf ? (
													<div className="w-full h-full flex flex-col items-center justify-center p-1 bg-neutral-50 text-center">
														<span className="text-lg mb-0.5">📄</span>
														<span className="text-[9px] font-black uppercase text-black/60 truncate w-full">
															PDF
														</span>
													</div>
												) : (
													// eslint-disable-next-line @next/next/no-img-element
													<img
														src={url}
														alt={`Proof ${idx + 1}`}
														className="w-full h-full object-cover group-hover:scale-105 transition-transform"
													/>
												)}
											</div>
										)
									})}
								</div>
							</div>
						)}

						{/* Video links */}
						{report.videoLinks && report.videoLinks.length > 0 && (
							<div className="space-y-1">
								<span className="font-bold text-black/60 uppercase text-[9px] tracking-wider block">
									Video Links
								</span>
								<div className="flex flex-col gap-0.5">
									{report.videoLinks.map((link, idx) => (
										<a
											key={idx}
											href={link}
											target="_blank"
											rel="noopener noreferrer"
											className="text-[11px] text-blue-600 hover:underline truncate"
										>
											🔗 {link}
										</a>
									))}
								</div>
							</div>
						)}

						{/* Social links */}
						{report.socialLinks && report.socialLinks.length > 0 && (
							<div className="space-y-1">
								<span className="font-bold text-black/60 uppercase text-[9px] tracking-wider block">
									Social Media Links
								</span>
								<div className="flex flex-col gap-0.5">
									{report.socialLinks.map((link, idx) => (
										<a
											key={idx}
											href={link}
											target="_blank"
											rel="noopener noreferrer"
											className="text-[11px] text-blue-600 hover:underline truncate"
										>
											🔗 {link}
										</a>
									))}
								</div>
							</div>
						)}
					</div>

					<div className="px-4 py-2.5 border-t-2 border-black shrink-0 bg-neutral-50 flex justify-end">
						<button
							type="button"
							onClick={onClose}
							className="px-3.5 py-1.5 rounded-xl bg-black text-white font-black text-xs hover:bg-neutral-800 transition-colors cursor-pointer"
						>
							Close
						</button>
					</div>
				</div>
			</div>

			{activeProofIndex !== null && proofs[activeProofIndex] && (
				<ImageLightbox
					url={proofs[activeProofIndex]}
					onClose={() => setActiveProofIndex(null)}
				/>
			)}
		</>
	)
}

// ── Brand-Community Deals Archive View ──────────────────────────────────

export function BrandCommunityDealsArchiveView({
	counterpartName,
	deals,
	loading,
	onBack,
	onViewDeal,
	onViewReport,
}: {
	counterpartName: string
	deals: BrandCommunityCollaborationDeal[]
	loading?: boolean
	onBack?: () => void
	onViewDeal: (deal: BrandCommunityCollaborationDeal) => void
	onViewReport: (report: BrandCommunityCollaborationDealReport) => void
}) {
	return (
		<div className="flex-1 flex flex-col min-h-0 bg-[#FFFDFC] overflow-hidden">
			{/* Top Bar for Archive */}
			<div className="px-4 sm:px-6 py-2.5 border-b-2 border-black/10 flex items-center justify-between shrink-0 bg-neutral-50">
				<h3 className="text-xs sm:text-sm font-black text-black">
					Deals Archive with {counterpartName}
				</h3>
				<span className="text-xs font-bold text-black/50">
					{deals.length} {deals.length === 1 ? "Deal" : "Deals"}
				</span>
			</div>

			{/* Archive Content */}
			<div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-4 min-h-0">
				{loading ? (
					<div className="m-auto text-center py-12">
						<span className="size-3 rounded-full bg-black animate-ping inline-block mb-3" />
						<p className="text-xs font-bold text-black/50">Loading past deals archive…</p>
					</div>
				) : deals.length === 0 ? (
					<div className="m-auto text-center max-w-sm p-6 bg-white border-[3px] border-black rounded-2xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
						<div className="size-12 rounded-2xl bg-[#FFC940] border-2 border-black flex items-center justify-center mx-auto mb-3 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] text-xl">
							📦
						</div>
						<h4 className="text-sm font-black text-black font-heading mb-1">No Completed Deals Yet</h4>
						<p className="text-xs font-semibold text-black/50 leading-relaxed">
							Completed deals and deliverables reports for this Brand-Community collaboration will appear here.
						</p>
					</div>
				) : (
					deals.map((d) => {
						const dealData = (d.dealData as any) || {}
						const amount = d.sponsorshipAmount || dealData.projectCost || dealData.samplingCost || dealData.sponsorshipCost
						const formattedStartDate = d.startDate
							? new Date(d.startDate).toLocaleDateString("en-IN", {
									day: "numeric",
									month: "short",
									year: "numeric",
							  })
							: "—"
						const formattedEndDate = d.endDate
							? new Date(d.endDate).toLocaleDateString("en-IN", {
									day: "numeric",
									month: "short",
									year: "numeric",
							  })
							: "—"
						const domain = d.collaborationType || "SPONSORSHIP"
						const domainLabel = DOMAIN_LABELS[domain] || domain

						return (
							<div
								key={d.id}
								className="bg-white border-[3px] border-black rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex flex-col gap-3.5 transition-all"
							>
								{/* Card Header */}
								<div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-black/10 pb-3">
									<div className="flex items-center gap-2">
										<span
											className={cn(
												"px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border-2 border-black shadow-[1.5px_1.5px_0px_0px_rgba(0,0,0,1)]",
												domain === "SPONSORSHIP" && "bg-[#EE2C2C] text-white",
												domain === "BRANDED_CONTENT" && "bg-[#7C3AED] text-white",
												domain === "SAMPLING" && "bg-[#FFC940] text-black",
											)}
										>
											{domainLabel}
										</span>
										<span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-900">
											<span className="size-1.5 rounded-full bg-emerald-600" />
											Deal Completed & Archived
										</span>
									</div>
									<span className="text-[11px] font-bold text-black/40">
										Completed{" "}
										{d.report?.createdAt
											? new Date(d.report.createdAt).toLocaleDateString("en-IN", {
													day: "numeric",
													month: "short",
													year: "numeric",
											  })
											: ""}
									</span>
								</div>

								{/* Deal Details Grid */}
								<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
									<div className="min-w-0">
										<h4 className="text-sm sm:text-base font-black text-black font-heading truncate">
											{d.projectName}
										</h4>
										<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-black/60 mt-1">
											<span>📅 {formattedStartDate} – {formattedEndDate}</span>
											{amount ? <span>💰 {formatAmount(amount)}</span> : null}
											{domain === "BRANDED_CONTENT" && dealData.platforms && (
												<span>📱 {dealData.platforms}</span>
											)}
											{domain === "SAMPLING" && dealData.cities && (
												<span>📍 {dealData.cities}</span>
											)}
										</div>
									</div>

									{/* Action Buttons */}
									<div className="flex items-center gap-2 shrink-0">
										<button
											type="button"
											onClick={() => onViewDeal(d)}
											className="px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-100 text-black font-black text-xs border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] transition-all cursor-pointer"
										>
											View Terms
										</button>
										{d.report && (
											<button
												type="button"
												onClick={() => onViewReport(d.report!)}
												className="px-3 py-1.5 rounded-xl bg-[#FFC940] hover:bg-[#ffbe1a] text-black font-black text-xs border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] transition-all cursor-pointer"
											>
												View Report
											</button>
										)}
									</div>
								</div>
							</div>
						)
					})
				)}
			</div>
		</div>
	)
}
