'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { TabNav, type TabItem } from '@/components/ui/TabNav'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PortfolioDetailModal } from '@/components/portfolio/PortfolioGallery'
import { getGoogleDriveDownloadUrl } from '@/lib/googleDrive'
import {
    AlertCircle, Check, CheckCircle2, Copy, Download, ExternalLink, Eye, Search, Share2, X
} from 'lucide-react'
import type { ApiListResponse, KaryaItemApi } from '@/types/api'

type SosmedTab = 'belum_tayang' | 'terjadwal' | 'sudah_tayang' | 'all'

const STATUS_BADGE: Record<KaryaItemApi['social_media_status'], { label: string; className: string }> = {
    belum_tayang: { label: 'Belum Tayang', className: 'bg-amber-50 text-amber-700 border-amber-200' },
    terjadwal: { label: 'Terjadwal', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    sudah_tayang: { label: 'Sudah Tayang', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

export default function PublikasiSosmedPage() {
    const { user, hasPermission } = useAuthStore()
    const [tab, setTab] = useState<SosmedTab>('belum_tayang')
    const [search, setSearch] = useState('')
    const [previewItem, setPreviewItem] = useState<KaryaItemApi | null>(null)
    const [editItem, setEditItem] = useState<KaryaItemApi | null>(null)
    const [formStatus, setFormStatus] = useState<KaryaItemApi['social_media_status']>('sudah_tayang')
    const [formUrl, setFormUrl] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)

    const canManageSosmed = Boolean(user && (user.baseRole === 'admin' || hasPermission('staf_sosmed')))

    const endpoint = `/tasks/karya?limit=50`
        + (tab !== 'all' ? `&social_media_status=${tab}` : '')
        + (search.trim() ? `&search=${encodeURIComponent(search.trim())}` : '')

    const { data: karyaRes, isLoading, fetchData } = useApi<ApiListResponse<KaryaItemApi>>(endpoint, {
        immediate: canManageSosmed,
    })

    if (!user) {
        return <div className="h-48 rounded-2xl bg-slate-100 animate-pulse" aria-busy="true" />
    }

    if (!canManageSosmed) {
        return (
            <div className="flex flex-col items-center justify-center h-[65vh] text-center space-y-4">
                <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100">
                    <X size={32} aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Akses Ditolak</h2>
                <p className="text-sm text-slate-500 max-w-sm">
                    Halaman ini khusus Admin atau anggota yang memiliki izin Staf Sosmed.
                </p>
                <Link href="/dashboard">
                    <Button className="rounded-xl px-6 bg-slate-800 text-white">Kembali ke Dashboard</Button>
                </Link>
            </div>
        )
    }

    const items = karyaRes?.data || []

    const tabs: TabItem<SosmedTab>[] = [
        { id: 'belum_tayang', label: 'Belum Tayang' },
        { id: 'terjadwal', label: 'Terjadwal' },
        { id: 'sudah_tayang', label: 'Sudah Tayang' },
        { id: 'all', label: 'Semua' },
    ]

    const openEditModal = (item: KaryaItemApi) => {
        setEditItem(item)
        setFormStatus(item.social_media_status === 'belum_tayang' ? 'sudah_tayang' : item.social_media_status)
        setFormUrl(item.social_media_url || '')
        setFeedback(null)
    }

    const handleCopyCaption = (item: KaryaItemApi) => {
        const creator = item.assigned_user?.full_name || item.assigned_name || 'Tim Santri Media'
        const lines = [
            item.judul,
            item.evidence_note || item.deskripsi || '',
            `Karya: ${creator} (${item.divisi?.nama || 'Santri Media'})`,
        ].filter(Boolean)
        navigator.clipboard?.writeText(lines.join('\n\n')).then(() => {
            setCopiedId(item.id)
            setTimeout(() => setCopiedId(null), 2000)
        }).catch(() => {})
    }

    const handleSaveSosmed = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!editItem) return
        setIsSaving(true)
        setFeedback(null)
        try {
            await apiFetch(`/tasks/${editItem.id}/social-media`, {
                method: 'PATCH',
                body: JSON.stringify({
                    social_media_status: formStatus,
                    social_media_url: formUrl.trim() || null,
                }),
            })
            setEditItem(null)
            setFeedback({ type: 'success', message: 'Status publikasi sosmed diperbarui.' })
            fetchData()
        } catch (err) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal memperbarui status sosmed.') })
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="hidden sm:flex h-12 w-12 shrink-0 rounded-2xl bg-slate-900 items-center justify-center text-white shadow-xs">
                        <Share2 size={22} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
                            Publikasi Media Sosial
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            Unduh hasil karya ACC lintas divisi, salin caption, dan catat tautan tayang IG/TikTok/YouTube.
                        </p>
                    </div>
                </div>
            </div>

            {feedback && (
                <div className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
                    feedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}>
                    {feedback.type === 'success'
                        ? <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
                        : <AlertCircle size={16} className="shrink-0" aria-hidden="true" />}
                    <span>{feedback.message}</span>
                </div>
            )}

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <TabNav tabs={tabs} activeTab={tab} variant="pills" onChange={setTab} ariaLabel="Filter status publikasi sosmed" />
                <div className="relative w-full md:w-64">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
                    <input
                        type="text"
                        aria-label="Cari karya untuk sosmed"
                        placeholder="Cari judul karya..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-10 h-11 sm:h-10 w-full rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    />
                </div>
            </div>

            {isLoading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map((i) => <div key={i} className="h-32 rounded-2xl bg-slate-100 animate-pulse" />)}
                </div>
            ) : items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-sm text-slate-500">
                    Tidak ada karya pada tab ini.
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((item) => {
                        const badge = STATUS_BADGE[item.social_media_status] || STATUS_BADGE.belum_tayang
                        const downloadUrl = getGoogleDriveDownloadUrl(item.evidence_url)
                        const creatorName = item.assigned_user?.full_name || item.assigned_name || 'Anggota'

                        return (
                            <div key={item.id} className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                    <div className="flex items-start gap-3 min-w-0">
                                        <UserAvatar src={item.assigned_user?.avatar_url} name={creatorName} size="md" />
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                                <Badge variant="outline" className="text-xs">{item.divisi?.nama || 'General'}</Badge>
                                                {item.evidence_type && (
                                                    <Badge variant="outline" className="text-xs uppercase">{item.evidence_type}</Badge>
                                                )}
                                                <Badge className={`text-xs border ${badge.className}`}>{badge.label}</Badge>
                                            </div>
                                            <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">{item.judul}</h2>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Kreator: <strong className="text-slate-700">{creatorName}</strong>
                                                {' · '}
                                                ACC {new Date(item.completed_at || item.updated_at).toLocaleDateString('id-ID', {
                                                    day: 'numeric', month: 'short', year: 'numeric',
                                                })}
                                            </p>
                                        </div>
                                    </div>
                                    {item.social_media_url && (
                                        <a
                                            href={item.social_media_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline shrink-0"
                                        >
                                            Lihat Postingan <ExternalLink size={12} aria-hidden="true" />
                                        </a>
                                    )}
                                </div>

                                {(item.evidence_note || item.deskripsi) && (
                                    <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100 line-clamp-2">
                                        {item.evidence_note || item.deskripsi}
                                    </p>
                                )}

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <Button type="button" variant="outline" size="sm" onClick={() => setPreviewItem(item)} className="h-10 sm:h-9 rounded-xl text-xs gap-1.5">
                                        <Eye size={14} aria-hidden="true" /> Pratinjau
                                    </Button>
                                    {downloadUrl && (
                                        <a
                                            href={downloadUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex h-10 sm:h-9 items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
                                        >
                                            <Download size={14} aria-hidden="true" /> Unduh Aset
                                        </a>
                                    )}
                                    <Button type="button" variant="outline" size="sm" onClick={() => handleCopyCaption(item)} className="h-10 sm:h-9 rounded-xl text-xs gap-1.5">
                                        {copiedId === item.id ? <Check size={14} className="text-emerald-600" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                                        {copiedId === item.id ? 'Caption Tersalin' : 'Salin Caption'}
                                    </Button>
                                    <Button type="button" size="sm" onClick={() => openEditModal(item)} className="h-10 sm:h-9 rounded-xl text-xs bg-brand-600 hover:bg-brand-700 text-white ml-auto">
                                        Atur Status Tayang
                                    </Button>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}

            <Modal
                isOpen={!!editItem}
                onClose={() => setEditItem(null)}
                title="Perbarui Status Publikasi Sosmed"
                description={editItem?.judul}
                size="md"
            >
                <form onSubmit={handleSaveSosmed} className="space-y-4">
                    <Select
                        label="Status Publikasi"
                        value={formStatus}
                        onChange={(e) => setFormStatus(e.target.value as KaryaItemApi['social_media_status'])}
                        options={[
                            { value: 'belum_tayang', label: 'Belum Tayang' },
                            { value: 'terjadwal', label: 'Terjadwal' },
                            { value: 'sudah_tayang', label: 'Sudah Tayang' },
                        ]}
                    />
                    <Input
                        label="Link Postingan Sosmed (Opsional)"
                        type="url"
                        placeholder="https://instagram.com/p/... atau https://youtube.com/..."
                        value={formUrl}
                        onChange={(e) => setFormUrl(e.target.value)}
                    />
                    <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setEditItem(null)}>Batal</Button>
                        <Button type="submit" isLoading={isSaving} className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl">
                            Simpan Status
                        </Button>
                    </div>
                </form>
            </Modal>

            <PortfolioDetailModal
                item={previewItem}
                onClose={() => setPreviewItem(null)}
                allowDownload
            />
        </div>
    )
}
