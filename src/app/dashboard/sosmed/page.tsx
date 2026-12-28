'use client'

import { useState } from 'react'
import Link from 'next/link'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { safeExternalUrl } from '@/lib/safeUrl'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { TabNav, type TabItem } from '@/components/ui/TabNav'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PortfolioDetailModal } from '@/components/portfolio/PortfolioGallery'
import {
    getGoogleDriveDownloadUrl,
    getGoogleDriveThumbnailUrl,
    isDirectImageUrl,
} from '@/lib/googleDrive'
import {
    AlertCircle, Calendar, Check, CheckCircle2, Copy, Download, ExternalLink,
    Eye, Film, FileText, Image as ImageIcon, MessageSquare, Search, Share2, X
} from 'lucide-react'
import type { ApiListResponse, DivisionSummary, KaryaItemApi } from '@/types/api'

type SosmedTab = 'belum_tayang' | 'terjadwal' | 'sudah_tayang' | 'all'

const STATUS_BADGE: Record<KaryaItemApi['social_media_status'], { label: string; className: string }> = {
    belum_tayang: { label: 'Belum Tayang', className: 'bg-amber-50 text-amber-700 border-amber-200' },
    terjadwal: { label: 'Terjadwal', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    sudah_tayang: { label: 'Sudah Tayang', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

const PLATFORM_OPTIONS = [
    'Instagram Feed',
    'Instagram Reels',
    'TikTok',
    'YouTube',
    'Facebook',
    'WhatsApp Channel',
] as const

const TYPE_OPTIONS = [
    { value: '', label: 'Semua Tipe' },
    { value: 'desain', label: 'Desain' },
    { value: 'foto', label: 'Foto' },
    { value: 'video', label: 'Video' },
    { value: 'dokumen', label: 'Dokumen' },
    { value: 'lainnya', label: 'Lainnya' },
] as const

function toDatetimeLocalValue(iso?: string | null): string {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function buildDefaultCaption(item: KaryaItemApi): string {
    const creator = item.assigned_user?.full_name || item.assigned_name || 'Tim Santri Media'
    const body = item.evidence_note || item.deskripsi || ''
    return [
        item.judul,
        body,
        `Karya: ${creator} (${item.divisi?.nama || 'Santri Media'})`,
        '#SantriMedia #MultimediaPesantren #KaryaSantri',
    ].filter(Boolean).join('\n\n')
}

export default function PublikasiSosmedPage() {
    const { user, hasPermission } = useAuthStore()
    const [tab, setTab] = useState<SosmedTab>('belum_tayang')
    const [search, setSearch] = useState('')
    const debouncedSearch = useDebouncedValue(search, 300)
    const [divisiId, setDivisiId] = useState('')
    const [evidenceType, setEvidenceType] = useState('')
    const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({})

    const [previewItem, setPreviewItem] = useState<KaryaItemApi | null>(null)
    const [captionItem, setCaptionItem] = useState<KaryaItemApi | null>(null)
    const [captionText, setCaptionText] = useState('')
    const [copiedCaption, setCopiedCaption] = useState(false)

    const [editItem, setEditItem] = useState<KaryaItemApi | null>(null)
    const [formStatus, setFormStatus] = useState<KaryaItemApi['social_media_status']>('sudah_tayang')
    const [formPlatforms, setFormPlatforms] = useState<string[]>([])
    const [formScheduledAt, setFormScheduledAt] = useState('')
    const [formUrl, setFormUrl] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

    const canManageSosmed = Boolean(user && (user.baseRole === 'admin' || hasPermission('staf_sosmed')))

    const endpoint = `/tasks/karya?limit=60`
        + (tab !== 'all' ? `&social_media_status=${tab}` : '')
        + (divisiId ? `&divisi_id=${divisiId}` : '')
        + (evidenceType ? `&evidence_type=${evidenceType}` : '')
        + (debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : '')

    const { data: karyaRes, isLoading, fetchData } = useApi<ApiListResponse<KaryaItemApi>>(endpoint, {
        immediate: canManageSosmed,
    })
    const { data: countBelum, fetchData: fetchCountBelum } = useApi<ApiListResponse<KaryaItemApi>>('/tasks/karya?limit=1&social_media_status=belum_tayang', { immediate: canManageSosmed })
    const { data: countTerjadwal, fetchData: fetchCountTerjadwal } = useApi<ApiListResponse<KaryaItemApi>>('/tasks/karya?limit=1&social_media_status=terjadwal', { immediate: canManageSosmed })
    const { data: countTayang, fetchData: fetchCountTayang } = useApi<ApiListResponse<KaryaItemApi>>('/tasks/karya?limit=1&social_media_status=sudah_tayang', { immediate: canManageSosmed })
    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: canManageSosmed })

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
    const divisions = divisiRes?.data || []

    const tabs: TabItem<SosmedTab>[] = [
        { id: 'belum_tayang', label: 'Belum Tayang', badge: countBelum?.pagination?.total },
        { id: 'terjadwal', label: 'Terjadwal', badge: countTerjadwal?.pagination?.total },
        { id: 'sudah_tayang', label: 'Sudah Tayang', badge: countTayang?.pagination?.total },
        { id: 'all', label: 'Semua' },
    ]

    const openEditModal = (item: KaryaItemApi) => {
        setEditItem(item)
        setFormStatus(item.social_media_status === 'belum_tayang' ? 'terjadwal' : item.social_media_status)
        setFormPlatforms(
            item.social_media_platform
                ? item.social_media_platform.split(',').map((p) => p.trim()).filter(Boolean)
                : []
        )
        setFormScheduledAt(toDatetimeLocalValue(item.social_media_scheduled_at))
        setFormUrl(item.social_media_url || '')
        setFeedback(null)
    }

    const togglePlatform = (platform: string) => {
        setFormPlatforms((prev) =>
            prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]
        )
    }

    const openCaptionModal = (item: KaryaItemApi) => {
        setCaptionItem(item)
        setCaptionText(buildDefaultCaption(item))
        setCopiedCaption(false)
    }

    const handleCopyCaption = () => {
        navigator.clipboard?.writeText(captionText).then(() => {
            setCopiedCaption(true)
            setTimeout(() => setCopiedCaption(false), 2000)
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
                    social_media_platform: formPlatforms.length > 0 ? formPlatforms.join(', ') : null,
                    social_media_scheduled_at: formScheduledAt ? new Date(formScheduledAt).toISOString() : null,
                    social_media_url: formUrl.trim() || null,
                }),
            })
            setEditItem(null)
            setFeedback({ type: 'success', message: 'Status & jadwal publikasi sosmed diperbarui.' })
            void Promise.all([fetchData(), fetchCountBelum(), fetchCountTerjadwal(), fetchCountTayang()])
        } catch (err) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal memperbarui status sosmed.') })
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="space-y-5 sm:space-y-6 pb-32 lg:pb-24 animate-in fade-in duration-300">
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
                            Kelola antrean konten ACC, jadwalkan tayang ke kalender, pilih platform, dan salin caption siap posting.
                        </p>
                    </div>
                </div>
                <Link href="/dashboard/kalender">
                    <Button variant="outline" size="sm" className="rounded-xl gap-1.5 w-fit">
                        <Calendar size={14} aria-hidden="true" /> Lihat di Kalender
                    </Button>
                </Link>
            </div>

            {/* KPI Strip: selalu 3 kolom kompak di semua layar HP termasuk 372px */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
                {[
                    { id: 'belum_tayang' as const, label: 'Belum Tayang', val: countBelum?.pagination?.total ?? 0, tone: 'text-amber-700 bg-amber-50 border-amber-200/80' },
                    { id: 'terjadwal' as const, label: 'Terjadwal', val: countTerjadwal?.pagination?.total ?? 0, tone: 'text-indigo-700 bg-indigo-50 border-indigo-200/80' },
                    { id: 'sudah_tayang' as const, label: 'Sudah Tayang', val: countTayang?.pagination?.total ?? 0, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
                ].map((kpi) => (
                    <button
                        key={kpi.id}
                        type="button"
                        onClick={() => setTab(kpi.id)}
                        className={`rounded-xl sm:rounded-2xl border p-2.5 sm:p-4 text-left transition-all shadow-xs hover:shadow-sm min-w-0 ${
                            tab === kpi.id ? `${kpi.tone} ring-2 ring-brand-500/20` : 'bg-white border-slate-200/80'
                        }`}
                    >
                        <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">{kpi.label}</p>
                        <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">{kpi.val}</p>
                    </button>
                ))}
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

            <div className="space-y-3">
                <TabNav tabs={tabs} activeTab={tab} variant="pills" onChange={setTab} ariaLabel="Filter status publikasi sosmed" />
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                    <div className="relative flex-1 sm:max-w-xs">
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
                    <select
                        aria-label="Filter divisi sosmed"
                        value={divisiId}
                        onChange={(e) => setDivisiId(e.target.value)}
                        className="h-11 sm:h-10 px-3 py-0 leading-normal rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm text-slate-700"
                    >
                        <option value="">Semua Divisi</option>
                        {divisions.map((d) => <option key={d.id} value={d.id}>{d.nama}</option>)}
                    </select>
                    <select
                        aria-label="Filter tipe karya sosmed"
                        value={evidenceType}
                        onChange={(e) => setEvidenceType(e.target.value)}
                        className="h-11 sm:h-10 px-3 py-0 leading-normal rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm text-slate-700"
                    >
                        {TYPE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                </div>
            </div>

            {isLoading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map((i) => <div key={i} className="h-36 rounded-2xl bg-slate-100 animate-pulse" />)}
                </div>
            ) : items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-sm text-slate-500">
                    Tidak ada karya pada filter ini.
                </div>
            ) : (
                <div className="space-y-3.5">
                    {items.map((item) => {
                        const badge = STATUS_BADGE[item.social_media_status] || STATUS_BADGE.belum_tayang
                        const downloadUrl = getGoogleDriveDownloadUrl(item.evidence_url)
                        const creatorName = item.assigned_user?.full_name || item.assigned_name || 'Anggota'
                        const driveThumb = getGoogleDriveThumbnailUrl(item.evidence_url, 600)
                        const directImg = isDirectImageUrl(item.evidence_url) ? item.evidence_url : null
                        const thumbSrc = !brokenThumbs[item.id] ? (driveThumb || directImg) : null
                        const platforms = item.social_media_platform
                            ? item.social_media_platform.split(',').map((p) => p.trim()).filter(Boolean)
                            : []

                        return (
                            <article key={item.id} className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden shadow-xs p-3 sm:p-4 flex flex-col sm:flex-row gap-3 sm:gap-4">
                                <div className="flex items-start gap-3 sm:contents">
                                    <button
                                        type="button"
                                        onClick={() => setPreviewItem(item)}
                                        className="w-24 h-20 sm:w-56 sm:h-auto sm:aspect-video sm:self-center shrink-0 rounded-xl bg-slate-100 relative overflow-hidden flex items-center justify-center group cursor-pointer border border-slate-200/60"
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
                                            <div className="flex flex-col items-center gap-1 text-slate-400 p-2">
                                                {item.evidence_type === 'video' ? <Film size={20} aria-hidden="true" /> :
                                                    item.evidence_type === 'dokumen' ? <FileText size={20} aria-hidden="true" /> :
                                                        <ImageIcon size={20} aria-hidden="true" />}
                                                <span className="text-[10px] font-semibold uppercase">{item.evidence_type || 'Karya'}</span>
                                            </div>
                                        )}
                                    </button>

                                    <div className="sm:hidden flex-1 min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-1">
                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">{item.divisi?.nama || 'General'}</Badge>
                                            <Badge className={`text-[10px] px-1.5 py-0 border ${badge.className}`}>{badge.label}</Badge>
                                        </div>
                                        <h2 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">{item.judul}</h2>
                                        <p className="text-[11px] text-slate-500 truncate">
                                            {creatorName} · ACC {format(new Date(item.completed_at || item.updated_at), 'dd MMM yy', { locale: localeId })}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex-1 min-w-0 flex flex-col gap-2">
                                    <div className="hidden sm:flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge variant="outline" className="text-xs">{item.divisi?.nama || 'General'}</Badge>
                                                {item.evidence_type && (
                                                    <Badge variant="outline" className="text-xs uppercase">{item.evidence_type}</Badge>
                                                )}
                                                <Badge className={`text-xs border ${badge.className}`}>{badge.label}</Badge>
                                                {platforms.map((p) => (
                                                    <Badge key={p} className="text-[11px] bg-slate-100 text-slate-700 border-slate-200">{p}</Badge>
                                                ))}
                                            </div>
                                            <h2 className="text-base font-bold text-slate-900 leading-snug">{item.judul}</h2>
                                        </div>
                                        {safeExternalUrl(item.social_media_url) && (
                                            <a
                                                href={safeExternalUrl(item.social_media_url)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline shrink-0"
                                            >
                                                Lihat Postingan <ExternalLink size={12} aria-hidden="true" />
                                            </a>
                                        )}
                                    </div>

                                    <div className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                        <span className="inline-flex items-center gap-1.5">
                                            <UserAvatar src={item.assigned_user?.avatar_url} name={creatorName} size="xs" />
                                            <strong className="text-slate-700">{creatorName}</strong>
                                        </span>
                                        <span>ACC {format(new Date(item.completed_at || item.updated_at), 'dd MMM yyyy', { locale: localeId })}</span>
                                        {item.social_media_scheduled_at && (
                                            <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                                                <Calendar size={12} aria-hidden="true" />
                                                Jadwal: {format(new Date(item.social_media_scheduled_at), 'dd MMM yyyy HH:mm', { locale: localeId })}
                                            </span>
                                        )}
                                    </div>

                                    {(item.evidence_note || item.deskripsi) && (
                                        <p className="hidden sm:block text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 line-clamp-2">
                                            {item.evidence_note || item.deskripsi}
                                        </p>
                                    )}

                                    <div className="flex flex-wrap items-center gap-2 mt-auto pt-1">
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
                                                <Download size={14} aria-hidden="true" /> Unduh
                                            </a>
                                        )}
                                        <Button type="button" variant="outline" size="sm" onClick={() => openCaptionModal(item)} className="h-10 sm:h-9 rounded-xl text-xs gap-1.5">
                                            <Copy size={14} aria-hidden="true" /> Caption
                                        </Button>
                                        <Link
                                            href={`/dashboard/tasks/${item.id}`}
                                            className="inline-flex h-10 sm:h-9 items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-brand-50 hover:text-brand-700 text-xs font-semibold text-slate-600 transition-colors"
                                        >
                                            <MessageSquare size={14} aria-hidden="true" /> Chat Kreator
                                        </Link>
                                        <Button type="button" size="sm" onClick={() => openEditModal(item)} className="h-10 sm:h-9 rounded-xl text-xs bg-brand-600 hover:bg-brand-700 text-white sm:ml-auto">
                                            Atur Publikasi
                                        </Button>
                                    </div>
                                </div>
                            </article>
                        )
                    })}
                </div>
            )}

            {/* Edit Sosmed Status, Platform & Schedule Modal */}
            <Modal
                isOpen={!!editItem}
                onClose={() => setEditItem(null)}
                title="Atur Publikasi Media Sosial"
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

                    <div className="space-y-2">
                        <p className="text-sm font-medium text-slate-700">Platform Tujuan</p>
                        <div className="flex flex-wrap gap-2">
                            {PLATFORM_OPTIONS.map((p) => {
                                const selected = formPlatforms.includes(p)
                                return (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => togglePlatform(p)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                            selected
                                                ? 'bg-brand-600 text-white border-brand-600'
                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        {p}
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    <Input
                        label="Jadwal Tayang (Otomatis Muncul di Kalender)"
                        type="datetime-local"
                        value={formScheduledAt}
                        onChange={(e) => setFormScheduledAt(e.target.value)}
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
                            Simpan Publikasi
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Editable Caption Modal */}
            <Modal
                isOpen={!!captionItem}
                onClose={() => setCaptionItem(null)}
                title="Template Caption Siap Posting"
                description="Sesuaikan teks atau hashtag lalu salin dalam satu klik."
                size="md"
            >
                <div className="space-y-4">
                    <textarea
                        rows={7}
                        value={captionText}
                        onChange={(e) => setCaptionText(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-[16px] sm:text-sm text-slate-800 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    />
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setCaptionItem(null)}>Tutup</Button>
                        <Button type="button" onClick={handleCopyCaption} className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl gap-1.5">
                            {copiedCaption ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                            {copiedCaption ? 'Caption Tersalin!' : 'Salin Caption'}
                        </Button>
                    </div>
                </div>
            </Modal>

            <PortfolioDetailModal
                item={previewItem}
                onClose={() => setPreviewItem(null)}
                allowDownload
            />
        </div>
    )
}
