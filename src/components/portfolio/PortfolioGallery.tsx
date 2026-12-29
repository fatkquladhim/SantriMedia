'use client'

import { useState } from 'react'
import { ArrowUpRight, Calendar, Download, Eye, FileText, Film, Image as ImageIcon, Layers } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { DriveMediaPreview } from '@/components/drive/DriveMediaPreview'
import {
    getGoogleDriveDownloadUrl,
    getGoogleDriveEmbedUrl,
    getGoogleDriveThumbnailUrl,
    isDirectImageUrl,
    isGoogleDriveUrl,
} from '@/lib/googleDrive'
import { getGradeBadgeClass } from '@/lib/grading'
import { safeExternalUrl } from '@/lib/safeUrl'

export interface PortfolioWorkItem {
    id: string
    judul: string
    deskripsi?: string | null
    poin?: number | null
    awarded_points?: number | null
    grade?: string | null
    evidence_url?: string | null
    evidence_note?: string | null
    evidence_type?: string | null
    completed_at?: string | null
    updated_at: string
    divisi?: { id?: string; nama?: string } | null
}

function formatEvidenceType(type?: string | null): string {
    const normalized = String(type || '').toLowerCase()
    if (normalized === 'desain') return 'Desain'
    if (normalized === 'foto') return 'Foto'
    if (normalized === 'video') return 'Video'
    if (normalized === 'dokumen') return 'Dokumen'
    return 'Karya'
}

function EvidenceTypeIcon({
    type,
    size,
    className,
}: {
    type?: string | null
    size: number
    className?: string
}) {
    if (type === 'video') return <Film size={size} className={className} aria-hidden="true" />
    if (type === 'dokumen') return <FileText size={size} className={className} aria-hidden="true" />
    return <ImageIcon size={size} className={className} aria-hidden="true" />
}

interface PortfolioGridProps<T extends PortfolioWorkItem> {
    items: T[]
    badgeMode: 'division' | 'xp'
    onSelectDetail: (item: T) => void
    emptyTitle?: string
    emptySubtitle?: string
}

export function PortfolioGrid<T extends PortfolioWorkItem>({
    items,
    badgeMode,
    onSelectDetail,
    emptyTitle = 'Belum ada karya untuk kategori ini.',
    emptySubtitle,
}: PortfolioGridProps<T>) {
    const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({})

    if (items.length === 0) {
        return (
            <div className="col-span-full py-14 px-4 text-center bg-white/80 dark:bg-slate-900/60 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-300">{emptyTitle}</p>
                {emptySubtitle && (
                    <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">{emptySubtitle}</p>
                )}
            </div>
        )
    }

    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-5">
            {items.map((item) => {
                const driveThumb = getGoogleDriveThumbnailUrl(item.evidence_url, 800)
                const directImg = isDirectImageUrl(item.evidence_url) ? item.evidence_url : null
                const thumbSrc = !brokenThumbs[item.id] ? (driveThumb || directImg) : null
                const isDrive = isGoogleDriveUrl(item.evidence_url)
                const dateSource = item.completed_at || item.updated_at

                return (
                    <article
                        key={item.id}
                        className="bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col min-w-0"
                    >
                        <button
                            type="button"
                            onClick={() => onSelectDetail(item)}
                            className="w-full text-left flex-1 flex flex-col cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        >
                            <div className="aspect-[4/3] sm:aspect-video w-full bg-slate-100 dark:bg-slate-800 relative overflow-hidden flex items-center justify-center">
                                {thumbSrc ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={thumbSrc}
                                        alt={item.judul}
                                        loading="lazy"
                                        decoding="async"
                                        onError={() => setBrokenThumbs((prev) => ({ ...prev, [item.id]: true }))}
                                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    />
                                ) : (
                                    <div className="flex flex-col items-center gap-1 text-slate-400 dark:text-slate-500 px-2 text-center">
                                        <EvidenceTypeIcon type={item.evidence_type} size={24} className="sm:w-7 sm:h-7" />
                                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">
                                            {item.evidence_type || (isDrive ? 'Google Drive' : 'Karya')}
                                        </span>
                                    </div>
                                )}

                                {badgeMode === 'division' && item.divisi?.nama ? (
                                    <Badge className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 bg-white/95 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 text-[10px] sm:text-[11px] px-1.5 sm:px-2 py-0.5 max-w-[85%] truncate">
                                        {item.divisi.nama}
                                    </Badge>
                                ) : null}

                                {badgeMode === 'xp' && typeof (item.awarded_points ?? item.poin) === 'number' && (item.awarded_points ?? item.poin)! > 0 ? (
                                    <Badge className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 bg-white/95 dark:bg-slate-900/90 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-700/50 font-bold text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 shadow-xs">
                                        +{item.awarded_points ?? item.poin} Poin{item.grade ? ` · ${item.grade}` : ''}
                                    </Badge>
                                ) : null}
                            </div>

                            <div className="p-2.5 sm:p-4 flex-1 flex flex-col gap-1.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                                        {formatEvidenceType(item.evidence_type)}
                                    </span>
                                </div>
                                <h3 className="font-bold text-slate-900 dark:text-slate-100 line-clamp-2 text-xs sm:text-sm leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                                    {item.judul}
                                </h3>
                                {item.evidence_note && (
                                    <p className="hidden sm:line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                                        {item.evidence_note}
                                    </p>
                                )}
                            </div>
                        </button>

                        <div className="px-2.5 py-1.5 sm:px-4 sm:py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5">
                            <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                                <span className="sm:hidden">
                                    {new Date(dateSource).toLocaleDateString('id-ID', {
                                        day: 'numeric',
                                        month: 'short',
                                        year: '2-digit',
                                    })}
                                </span>
                                <span className="hidden sm:inline">
                                    {new Date(dateSource).toLocaleDateString('id-ID', {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                    })}
                                </span>
                            </span>

                            <div className="flex items-center gap-1 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => onSelectDetail(item)}
                                    className="inline-flex min-h-[40px] sm:min-h-[32px] items-center gap-1 text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 px-2 rounded-lg cursor-pointer"
                                >
                                    <Eye size={13} aria-hidden="true" /> Detail
                                </button>
                                {safeExternalUrl(item.evidence_url) && (
                                    <a
                                        href={safeExternalUrl(item.evidence_url)!}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`Buka ${item.judul} di tab baru`}
                                        className="inline-flex min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/30 rounded-lg"
                                    >
                                        <ArrowUpRight size={15} aria-hidden="true" />
                                    </a>
                                )}
                            </div>
                        </div>
                    </article>
                )
            })}
        </div>
    )
}

interface PortfolioDetailModalProps {
    item: PortfolioWorkItem | null
    onClose: () => void
    allowDownload?: boolean
}

export function PortfolioDetailModal({ item, onClose, allowDownload = false }: PortfolioDetailModalProps) {
    const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({})
    const previewEmbedUrl = getGoogleDriveEmbedUrl(item?.evidence_url)
    const downloadUrl = getGoogleDriveDownloadUrl(item?.evidence_url)
    const previewDirectImg = isDirectImageUrl(item?.evidence_url)
    const isDrive = isGoogleDriveUrl(item?.evidence_url)
    const normalizedType = String(item?.evidence_type || '').toLowerCase()
    const driveHighResImage = (normalizedType === 'foto' || normalizedType === 'desain') && item && !failedImageIds[item.id]
        ? getGoogleDriveThumbnailUrl(item.evidence_url, 1600)
        : null
    const dateSource = item?.completed_at || item?.updated_at

    return (
        <Modal
            isOpen={!!item}
            onClose={onClose}
            title="Detail Karya"
            size="lg"
        >
            {item && (
                <div className="space-y-4">
                    {driveHighResImage ? (
                        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 max-h-[55vh] flex items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={driveHighResImage}
                                alt={item.judul}
                                loading="lazy"
                                decoding="async"
                                onError={() => setFailedImageIds((prev) => ({ ...prev, [item.id]: true }))}
                                className="max-h-[55vh] w-full object-contain"
                            />
                        </div>
                    ) : previewEmbedUrl ? (
                        <DriveMediaPreview
                            key={item.id}
                            url={item.evidence_url}
                            embedUrl={previewEmbedUrl}
                            title={item.judul}
                            mediaType={item.evidence_type}
                            ctaLabel={item.evidence_type === 'video' ? 'Putar Video Karya' : 'Buka Pratinjau Karya'}
                        />
                    ) : previewDirectImg && item.evidence_url ? (
                        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 max-h-[55vh] flex items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={item.evidence_url} alt={item.judul} loading="lazy" decoding="async" className="max-h-[55vh] w-auto object-contain" />
                        </div>
                    ) : (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4 sm:p-5 flex items-center gap-3 text-slate-600 dark:text-slate-300">
                            <EvidenceTypeIcon type={item.evidence_type} size={22} className="text-brand-600 dark:text-brand-400 shrink-0" />
                            <p className="text-xs sm:text-sm leading-relaxed">
                                Pratinjau langsung tidak tersedia untuk format tautan ini. Gunakan tombol buka di bawah untuk melihat file asli.
                            </p>
                        </div>
                    )}

                    <div className="space-y-2">
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">
                            {item.judul}
                        </h3>

                        <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="info">{formatEvidenceType(item.evidence_type)}</Badge>
                            {item.divisi?.nama && (
                                <Badge variant="outline" className="gap-1">
                                    <Layers size={11} aria-hidden="true" />
                                    {item.divisi.nama}
                                </Badge>
                            )}
                            {typeof (item.awarded_points ?? item.poin) === 'number' && (item.awarded_points ?? item.poin)! > 0 && (
                                <Badge variant="success">+{item.awarded_points ?? item.poin} Poin</Badge>
                            )}
                            {item.grade && (
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${getGradeBadgeClass(item.grade)}`}>
                                    Grade {item.grade}
                                </span>
                            )}
                        </div>

                        {dateSource && (
                            <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <Calendar size={13} aria-hidden="true" />
                                <span>
                                    {new Date(dateSource).toLocaleDateString('id-ID', {
                                        day: 'numeric',
                                        month: 'long',
                                        year: 'numeric',
                                    })}
                                </span>
                            </p>
                        )}
                    </div>

                    {item.deskripsi && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Deskripsi Tugas
                            </p>
                            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line break-words leading-relaxed">
                                {item.deskripsi}
                            </p>
                        </div>
                    )}

                    {item.evidence_note && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Catatan Karya
                            </p>
                            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line break-words leading-relaxed">
                                {item.evidence_note}
                            </p>
                        </div>
                    )}

                    {!item.deskripsi && !item.evidence_note && (
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                            Karya ini telah disetujui dan diverifikasi ke dalam portofolio anggota.
                        </p>
                    )}

                    {/* Symmetrical mobile-first footer */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] rounded-xl"
                        >
                            Tutup
                        </Button>
                        <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                            {allowDownload && downloadUrl && (
                                <a
                                    href={downloadUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex w-full sm:w-auto min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 transition-colors"
                                >
                                    <Download size={15} aria-hidden="true" />
                                    Unduh File
                                </a>
                            )}
                            {safeExternalUrl(item.evidence_url) && (
                                <a
                                    href={safeExternalUrl(item.evidence_url)!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex w-full sm:w-auto min-h-[44px] sm:min-h-[40px] items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs sm:text-sm font-bold hover:bg-brand-700 transition-colors"
                                >
                                    {isDrive ? 'Buka di Google Drive' : 'Buka Tautan'}
                                    <ArrowUpRight size={15} aria-hidden="true" />
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    )
}
