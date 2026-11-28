'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
    ArrowUpRight, Eye, FileText, Film, Image as ImageIcon,
    Sparkles, Star, CheckCircle2, Layers
} from 'lucide-react'
import { BrandMark } from '@/components/brand/Logo'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import {
    getGoogleDriveEmbedUrl,
    getGoogleDriveThumbnailUrl,
    isDirectImageUrl,
    isGoogleDriveUrl,
} from '@/lib/googleDrive'
import type { ApiDataResponse, PublicPortfolioApi, PublicPortfolioItemApi } from '@/types/api'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1'

const TYPE_OPTIONS = [
    { id: 'all', label: 'Semua' },
    { id: 'desain', label: 'Desain' },
    { id: 'foto', label: 'Foto' },
    { id: 'video', label: 'Video' },
    { id: 'dokumen', label: 'Dokumen' },
] as const

export default function PublicPortfolioPage() {
    const params = useParams<{ identifier: string }>()
    const identifier = params?.identifier || ''

    const [portfolio, setPortfolio] = useState<PublicPortfolioApi | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [selectedType, setSelectedType] = useState<string>('all')
    const [previewItem, setPreviewItem] = useState<PublicPortfolioItemApi | null>(null)
    const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({})

    useEffect(() => {
        if (!identifier) return
        let cancelled = false

        fetch(`${API_BASE}/portfolio/${encodeURIComponent(identifier)}`)
            .then(async (res) => {
                const payload = (await res.json().catch(() => null)) as ApiDataResponse<PublicPortfolioApi> & { message?: string } | null
                if (!res.ok || !payload?.data) {
                    throw new Error(payload?.message || 'Portofolio tidak ditemukan.')
                }
                if (!cancelled) {
                    setPortfolio(payload.data)
                    setError(null)
                }
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : 'Gagal memuat portofolio.')
                }
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false)
            })

        return () => { cancelled = true }
    }, [identifier])

    const filteredItems = useMemo(() => {
        const list = portfolio?.items || []
        if (selectedType === 'all') return list
        return list.filter((item) => item.evidence_type === selectedType)
    }, [portfolio, selectedType])

    const previewEmbedUrl = getGoogleDriveEmbedUrl(previewItem?.evidence_url)
    const previewDirectImg = isDirectImageUrl(previewItem?.evidence_url)

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                    <Link href="/login" className="flex items-center gap-2.5">
                        <BrandMark size={30} />
                        <span className="font-bold text-sm sm:text-base text-slate-900">Santri Media</span>
                    </Link>
                    <Badge variant="outline" className="text-xs font-semibold">
                        Portofolio Publik
                    </Badge>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
                {isLoading ? (
                    <div className="space-y-6">
                        <div className="h-44 rounded-3xl bg-white border border-slate-200 animate-pulse" />
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                            ))}
                        </div>
                    </div>
                ) : error || !portfolio ? (
                    <div className="py-20 px-6 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
                        <Layers size={36} className="mx-auto text-slate-300" aria-hidden="true" />
                        <h1 className="text-xl font-bold text-slate-900">Portofolio Tidak Ditemukan</h1>
                        <p className="text-sm text-slate-500 max-w-md mx-auto">
                            {error || 'Tautan portofolio ini tidak tersedia atau akun santri belum aktif.'}
                        </p>
                    </div>
                ) : (
                    <>
                        <section className="rounded-3xl bg-slate-900 text-white p-6 sm:p-8 shadow-sm">
                            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
                                <div className="w-24 h-24 rounded-2xl overflow-hidden bg-white/10 border border-white/15 shrink-0 flex items-center justify-center">
                                    {portfolio.profile.avatar_url ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={portfolio.profile.avatar_url}
                                            alt={portfolio.profile.full_name}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <span className="text-3xl font-black text-brand-300">
                                            {portfolio.profile.full_name.charAt(0)}
                                        </span>
                                    )}
                                </div>

                                <div className="flex-1 min-w-0 space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                        {portfolio.profile.divisi?.nama && (
                                            <Badge className="bg-brand-500/20 text-brand-200 border-brand-400/30 text-xs">
                                                {portfolio.profile.divisi.nama}
                                            </Badge>
                                        )}
                                        {portfolio.profile.nomor_induk && (
                                            <Badge className="bg-white/10 text-slate-200 border-white/15 font-mono text-xs">
                                                NIS {portfolio.profile.nomor_induk}
                                            </Badge>
                                        )}
                                    </div>
                                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                                        {portfolio.profile.full_name}
                                    </h1>
                                    <p className="text-sm text-slate-300 max-w-2xl">
                                        {portfolio.profile.bio || 'Anggota aktif tim kreatif & multimedia Santri Media.'}
                                    </p>
                                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 pt-1 text-xs font-semibold text-slate-200">
                                        <span className="inline-flex items-center gap-1.5">
                                            <CheckCircle2 size={15} className="text-emerald-400" aria-hidden="true" />
                                            {portfolio.stats.total_karya} Karya Terverifikasi
                                        </span>
                                        <span className="inline-flex items-center gap-1.5">
                                            <Star size={15} className="text-amber-400" aria-hidden="true" />
                                            {portfolio.stats.total_poin} Poin XP
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section className="space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <Sparkles size={18} className="text-brand-600" aria-hidden="true" />
                                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">Galeri Karya</h2>
                                </div>

                                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                                    {TYPE_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setSelectedType(opt.id)}
                                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                                                selectedType === opt.id
                                                    ? 'bg-slate-900 text-white border-slate-900'
                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {filteredItems.length === 0 ? (
                                <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                                    <p className="text-sm font-semibold text-slate-500">Belum ada karya untuk kategori ini.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                                    {filteredItems.map((item) => {
                                        const driveThumb = getGoogleDriveThumbnailUrl(item.evidence_url, 800)
                                        const directImg = isDirectImageUrl(item.evidence_url) ? item.evidence_url : null
                                        const thumbSrc = !brokenThumbs[item.id] ? (driveThumb || directImg) : null
                                        const isDrive = isGoogleDriveUrl(item.evidence_url)
                                        const TypeIcon = item.evidence_type === 'video' ? Film : item.evidence_type === 'dokumen' ? FileText : ImageIcon

                                        return (
                                            <article
                                                key={item.id}
                                                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col"
                                            >
                                                <div className="aspect-video w-full bg-slate-100 relative overflow-hidden flex items-center justify-center">
                                                    {thumbSrc ? (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img
                                                            src={thumbSrc}
                                                            alt={item.judul}
                                                            onError={() => setBrokenThumbs((prev) => ({ ...prev, [item.id]: true }))}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="flex flex-col items-center gap-1.5 text-slate-400">
                                                            <TypeIcon size={28} aria-hidden="true" />
                                                            <span className="text-[11px] font-semibold uppercase tracking-wider">
                                                                {item.evidence_type || (isDrive ? 'Google Drive' : 'Karya')}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {item.divisi?.nama && (
                                                        <Badge className="absolute top-2.5 left-2.5 bg-white/95 text-slate-700 border-slate-200 text-[11px]">
                                                            {item.divisi.nama}
                                                        </Badge>
                                                    )}
                                                </div>

                                                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                                                    <div>
                                                        <h3 className="font-bold text-slate-900 line-clamp-2 text-sm sm:text-base">
                                                            {item.judul}
                                                        </h3>
                                                        {item.evidence_note && (
                                                            <p className="text-xs text-slate-500 line-clamp-2 mt-1">{item.evidence_note}</p>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                                                        <span className="text-xs text-slate-500">
                                                            {new Date(item.completed_at || item.updated_at).toLocaleDateString('id-ID', {
                                                                day: 'numeric',
                                                                month: 'short',
                                                                year: 'numeric',
                                                            })}
                                                        </span>
                                                        {item.evidence_url && (
                                                            <div className="flex items-center gap-2.5">
                                                                {(getGoogleDriveEmbedUrl(item.evidence_url) || isDirectImageUrl(item.evidence_url)) && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setPreviewItem(item)}
                                                                        className="text-xs font-bold text-slate-700 hover:text-brand-600 inline-flex items-center gap-1 cursor-pointer"
                                                                    >
                                                                        <Eye size={13} aria-hidden="true" /> Pratinjau
                                                                    </button>
                                                                )}
                                                                <a
                                                                    href={item.evidence_url}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="text-xs font-bold text-brand-600 inline-flex items-center gap-1 hover:underline"
                                                                >
                                                                    Buka <ArrowUpRight size={13} aria-hidden="true" />
                                                                </a>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </article>
                                        )
                                    })}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </main>

            <Modal
                isOpen={!!previewItem}
                onClose={() => setPreviewItem(null)}
                title={previewItem?.judul || 'Pratinjau Karya'}
                size="lg"
            >
                {previewItem && (
                    <div className="space-y-4">
                        {previewEmbedUrl ? (
                            <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                                <iframe
                                    src={previewEmbedUrl}
                                    title={previewItem.judul}
                                    className="w-full h-full border-0"
                                    allow="autoplay"
                                />
                            </div>
                        ) : previewDirectImg && previewItem.evidence_url ? (
                            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-[60vh] flex items-center justify-center">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={previewItem.evidence_url} alt={previewItem.judul} className="max-h-[60vh] w-auto object-contain" />
                            </div>
                        ) : null}
                        {previewItem.evidence_note && (
                            <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                {previewItem.evidence_note}
                            </p>
                        )}
                        {previewItem.evidence_url && (
                            <div className="flex justify-end">
                                <a
                                    href={previewItem.evidence_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                                >
                                    Buka di Google Drive <ArrowUpRight size={14} aria-hidden="true" />
                                </a>
                            </div>
                        )}
                    </div>
                )}
            </Modal>
        </div>
    )
}
