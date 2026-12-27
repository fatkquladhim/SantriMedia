'use client'

import { useState } from 'react'
import { useApi } from '@/hooks/useApi'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { safeExternalUrl } from '@/lib/safeUrl'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { Skeleton } from '@/components/ui/Skeleton'
import { PortfolioDetailModal } from '@/components/portfolio/PortfolioGallery'
import {
    getGoogleDriveDownloadUrl,
    getGoogleDriveThumbnailUrl,
    isDirectImageUrl,
} from '@/lib/googleDrive'
import {
    Download, Eye, Film, FileText, Image as ImageIcon, Images, Search, ExternalLink
} from 'lucide-react'
import type { ApiListResponse, DivisionSummary, KaryaItemApi } from '@/types/api'

const TYPE_OPTIONS = [
    { value: '', label: 'Semua Tipe' },
    { value: 'desain', label: 'Desain' },
    { value: 'foto', label: 'Foto' },
    { value: 'video', label: 'Video' },
    { value: 'dokumen', label: 'Dokumen' },
    { value: 'lainnya', label: 'Lainnya' },
] as const

export default function GaleriKaryaPage() {
    const [search, setSearch] = useState('')
    const debouncedSearch = useDebouncedValue(search, 300)
    const [divisiId, setDivisiId] = useState('')
    const [evidenceType, setEvidenceType] = useState('')
    const [page, setPage] = useState(1)
    const [selectedItem, setSelectedItem] = useState<KaryaItemApi | null>(null)
    const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({})

    const endpoint = `/tasks/karya?page=${page}&limit=24`
        + (divisiId ? `&divisi_id=${divisiId}` : '')
        + (evidenceType ? `&evidence_type=${evidenceType}` : '')
        + (debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : '')

    const { data: karyaRes, isLoading } = useApi<ApiListResponse<KaryaItemApi>>(endpoint, { immediate: true })
    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: true })

    const items = karyaRes?.data || []
    const pagination = karyaRes?.pagination
    const divisions = divisiRes?.data || []

    return (
        <div className="space-y-5 sm:space-y-6 pb-32 lg:pb-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="hidden sm:flex h-12 w-12 shrink-0 rounded-2xl bg-brand-600 items-center justify-center text-white shadow-xs">
                        <Images size={22} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
                            Galeri Karya Internal
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            Arsip hasil tugas selesai lintas divisi yang dapat dilihat dan diunduh anggota aktif.
                        </p>
                    </div>
                </div>
                {typeof pagination?.total === 'number' && (
                    <Badge variant="outline" className="w-fit text-xs font-bold px-3 py-1.5 rounded-xl bg-white">
                        {pagination.total} Karya Selesai
                    </Badge>
                )}
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1 sm:max-w-xs">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
                    <input
                        type="text"
                        aria-label="Cari judul karya"
                        placeholder="Cari judul karya..."
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                        className="pl-10 h-11 w-full rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 shadow-xs"
                    />
                </div>
                <select
                    aria-label="Filter divisi karya"
                    value={divisiId}
                    onChange={(e) => { setDivisiId(e.target.value); setPage(1) }}
                    className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 shadow-xs"
                >
                    <option value="">Semua Divisi</option>
                    {divisions.map((d) => (
                        <option key={d.id} value={d.id}>{d.nama}</option>
                    ))}
                </select>
                <select
                    aria-label="Filter tipe karya"
                    value={evidenceType}
                    onChange={(e) => { setEvidenceType(e.target.value); setPage(1) }}
                    className="h-11 px-3 rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 shadow-xs"
                >
                    {TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                </select>
            </div>

            {isLoading ? (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <Skeleton key={i} className="h-48 sm:h-64 rounded-2xl" />
                    ))}
                </div>
            ) : items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 px-4 text-center">
                    <Images size={36} className="mx-auto text-slate-300 mb-3" aria-hidden="true" />
                    <p className="text-sm font-semibold text-slate-600">Belum ada karya selesai yang cocok dengan filter ini.</p>
                </div>
            ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                    {items.map((item) => {
                        const driveThumb = getGoogleDriveThumbnailUrl(item.evidence_url, 600)
                        const directImg = isDirectImageUrl(item.evidence_url) ? item.evidence_url : null
                        const thumbSrc = !brokenThumbs[item.id] ? (driveThumb || directImg) : null
                        const downloadUrl = getGoogleDriveDownloadUrl(item.evidence_url)
                        const creatorName = item.assigned_user?.full_name || item.assigned_name || 'Anggota'

                        return (
                            <article key={item.id} className="rounded-xl sm:rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden flex flex-col min-w-0">
                                <button
                                    type="button"
                                    onClick={() => setSelectedItem(item)}
                                    className="aspect-[4/3] sm:aspect-video w-full bg-slate-100 border-b border-slate-100 dark:border-slate-800 relative overflow-hidden flex items-center justify-center group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                >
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
                                        <div className="flex flex-col items-center gap-1 text-slate-400">
                                            {item.evidence_type === 'video' ? <Film size={24} aria-hidden="true" /> :
                                                item.evidence_type === 'dokumen' ? <FileText size={24} aria-hidden="true" /> :
                                                    <ImageIcon size={24} aria-hidden="true" />}
                                            <span className="text-[10px] sm:text-xs font-semibold uppercase">{item.evidence_type || 'Karya'}</span>
                                        </div>
                                    )}
                                    {item.divisi?.nama && (
                                        <Badge className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 bg-white/95 text-slate-700 border-slate-200 text-[10px] sm:text-xs px-1.5 sm:px-2 py-0.5 max-w-[85%] truncate">
                                            {item.divisi.nama}
                                        </Badge>
                                    )}
                                </button>

                                <div className="p-2.5 sm:p-4 flex-1 flex flex-col gap-2">
                                    <div>
                                        <h2 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">{item.judul}</h2>
                                        {item.evidence_note && (
                                            <p className="hidden sm:line-clamp-2 text-xs text-slate-500 mt-1">{item.evidence_note}</p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2 mt-auto pt-2 border-t border-slate-100">
                                        <UserAvatar src={item.assigned_user?.avatar_url} name={creatorName} size="xs" />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-slate-800 truncate">{creatorName}</p>
                                            <p className="text-[11px] text-slate-500">
                                                {new Date(item.completed_at || item.updated_at).toLocaleDateString('id-ID', {
                                                    day: 'numeric',
                                                    month: 'short',
                                                    year: 'numeric',
                                                })}
                                            </p>
                                        </div>
                                        {item.social_media_status === 'sudah_tayang' && safeExternalUrl(item.social_media_url) && (
                                            <a
                                                href={safeExternalUrl(item.social_media_url)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg shrink-0"
                                            >
                                                Tayang <ExternalLink size={10} aria-hidden="true" />
                                            </a>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 sm:gap-2 pt-1">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setSelectedItem(item)}
                                            className="flex-1 min-w-0 h-10 sm:h-9 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs gap-1"
                                        >
                                            <Eye size={14} className="shrink-0" aria-hidden="true" />
                                            <span className="truncate">Pratinjau</span>
                                        </Button>
                                        {downloadUrl && (
                                            <a
                                                href={downloadUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                aria-label={`Unduh ${item.judul}`}
                                                title={`Unduh ${item.judul}`}
                                                className="inline-flex h-10 w-10 sm:w-auto sm:flex-1 sm:h-9 sm:px-3 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-colors"
                                            >
                                                <Download size={15} className="shrink-0" aria-hidden="true" />
                                                <span className="hidden sm:inline">Unduh</span>
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </article>
                        )
                    })}
                </div>
            )}

            {pagination && pagination.totalPages > 1 && (
                <div className="flex items-center justify-between gap-3 pt-2">
                    <p className="text-xs text-slate-500">
                        Halaman {pagination.page} dari {pagination.totalPages} ({pagination.total} karya)
                    </p>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-10 rounded-xl">
                            Sebelumnya
                        </Button>
                        <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} className="h-10 rounded-xl">
                            Berikutnya
                        </Button>
                    </div>
                </div>
            )}

            <PortfolioDetailModal
                item={selectedItem}
                onClose={() => setSelectedItem(null)}
                allowDownload
            />
        </div>
    )
}
