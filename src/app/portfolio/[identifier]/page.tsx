'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Star, CheckCircle2, Layers } from 'lucide-react'
import { BrandMark } from '@/components/brand/Logo'
import { Badge } from '@/components/ui/Badge'
import { PortfolioGrid, PortfolioDetailModal } from '@/components/portfolio/PortfolioGallery'
import type { ApiDataResponse, PublicPortfolioApi, PublicPortfolioItemApi } from '@/types/api'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1'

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
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-5">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-48 sm:h-64 rounded-xl sm:rounded-2xl bg-white border border-slate-200 animate-pulse" />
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
                                            <span className="inline-flex items-center rounded-full bg-brand-500/25 text-brand-100 border border-brand-400/40 px-2.5 py-0.5 text-xs font-semibold">
                                                {portfolio.profile.divisi.nama}
                                            </span>
                                        )}
                                        {portfolio.profile.nomor_induk && (
                                            <span className="inline-flex items-center rounded-full bg-white/15 text-white border border-white/25 px-2.5 py-0.5 font-mono text-xs font-semibold">
                                                {/^NIS/i.test(portfolio.profile.nomor_induk) ? portfolio.profile.nomor_induk : `NIS ${portfolio.profile.nomor_induk}`}
                                            </span>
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
                                    <Layers size={18} className="text-brand-600" aria-hidden="true" />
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

                            <PortfolioGrid
                                items={filteredItems}
                                badgeMode="division"
                                onSelectDetail={setPreviewItem}
                            />
                        </section>
                    </>
                )}
            </main>

            <PortfolioDetailModal
                item={previewItem}
                onClose={() => setPreviewItem(null)}
            />
        </div>
    )
}
