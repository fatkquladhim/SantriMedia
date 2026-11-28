'use client'

import { useState, useEffect } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    Star, CheckCircle2, ArrowUpRight,
    Camera, Save, Loader2, AlertCircle, Edit3, Eye, FileText, Film, Image as ImageIcon,
    FolderOpen, Link2, Copy, Check, Unplug
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import {
    getGoogleDriveEmbedUrl,
    getGoogleDriveThumbnailUrl,
    isDirectImageUrl,
    isGoogleDriveUrl,
} from '@/lib/googleDrive'
import type { ApiDataResponse, ApiListResponse, DivisionSummary, DriveStatusApi, TaskApi } from '@/types/api'
import { getApiListData } from '@/types/api'

export default function ProfilePage() {
    const { user, fetchUser } = useAuthStore()
    
    const { data: portfolioData, isLoading: isPortfolioLoading } = useApi<ApiListResponse<TaskApi>>(
        user?.id ? `/tasks?assigned_to=${user.id}&status=done` : '',
        { immediate: !!user?.id }
    )
    const { data: divisionsData } = useApi<ApiListResponse<DivisionSummary> | DivisionSummary[]>('/divisi')

    const divisiList = getApiListData(divisionsData)

    const [isEditModalOpen, setIsEditModalOpen] = useState(false)
    const [previewTask, setPreviewTask] = useState<TaskApi | null>(null)
    const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({})
    const [copiedPortfolio, setCopiedPortfolio] = useState(false)
    const [driveNotice, setDriveNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(() => {
        if (typeof window === 'undefined') return null
        const params = new URLSearchParams(window.location.search)
        const status = params.get('drive')
        if (status === 'connected') return { type: 'success', message: 'Google Drive berhasil dihubungkan.' }
        if (status === 'error') return { type: 'error', message: `Gagal menghubungkan Google Drive (${params.get('reason') || 'dibatalkan'}).` }
        return null
    })
    const [isConnectingDrive, setIsConnectingDrive] = useState(false)

    const { data: driveStatusRes, fetchData: fetchDriveStatus } = useApi<ApiDataResponse<DriveStatusApi>>(
        '/drive/status',
        { immediate: !!user?.id }
    )
    const driveStatus = driveStatusRes?.data
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [submitError, setSubmitError] = useState<string | null>(null)
    const [uploadError, setUploadError] = useState<string | null>(null)

    const [formData, setFormData] = useState({
        fullName: user?.fullName ?? '',
        bio: user?.bio ?? '',
        divisiId: user?.divisiId ?? '',
        alamat: user?.alamat ?? '',
        noHp: user?.noHp ?? '',
        avatarUrl: user?.avatarUrl ?? '',
    })

    useEffect(() => {
        if (isEditModalOpen && user) {
            setFormData({
                fullName: user.fullName ?? '',
                bio: user.bio ?? '',
                divisiId: user.divisiId ?? '',
                alamat: user.alamat ?? '',
                noHp: user.noHp ?? '',
                avatarUrl: user.avatarUrl ?? '',
            })
            setSubmitError(null)
            setUploadError(null)
        }
    }, [isEditModalOpen, user])

    if (!user) return null

    const xpToNextLevel = 1000
    const currentXP = user.totalPoin
    const progress = (currentXP % xpToNextLevel) / xpToNextLevel * 100
    const currentLevel = Math.floor(currentXP / xpToNextLevel) + 1

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setIsUploading(true)
        setUploadError(null)
        const uploadFormData = new FormData()
        uploadFormData.append('file', file)

        try {
            const res = await apiFetch<{ data?: { url: string }; url?: string }>('/upload/avatar', {
                method: 'POST',
                body: uploadFormData,
            })
            const result = res.data || res
            const avatarUrl = result.url
            if (avatarUrl) setFormData(prev => ({ ...prev, avatarUrl }))
        } catch (err) {
            console.error('Upload failed:', err)
            setUploadError(getApiErrorMessage(err, 'Gagal mengunggah foto profil.'))
        } finally {
            setIsUploading(false)
        }
    }

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsSubmitting(true)
        setSubmitError(null)

        try {
            await apiFetch('/users/me', {
                method: 'PATCH',
                body: JSON.stringify({
                    full_name: formData.fullName,
                    bio: formData.bio,
                    divisi_id: formData.divisiId || null,
                    alamat: formData.alamat || null,
                    no_hp: formData.noHp || null,
                    avatar_url: formData.avatarUrl || null,
                })
            })
            // Refresh session agar klaim JWT is_profile_complete langsung terbarui.
            const { createClient } = await import('@/lib/supabase/client')
            const supabase = createClient()
            await supabase.auth.refreshSession()
            await fetchUser()
            setIsEditModalOpen(false)
        } catch (err: unknown) {
            const msg = getApiErrorMessage(err, 'Gagal memperbarui profil.')
            setSubmitError(msg)
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleConnectDrive = async () => {
        setIsConnectingDrive(true)
        setDriveNotice(null)
        try {
            const res = await apiFetch<ApiDataResponse<{ url: string }>>('/drive/auth-url?return_to=%2Fdashboard%2Fprofile')
            window.location.assign(res.data.url)
        } catch (err) {
            setDriveNotice({ type: 'error', message: getApiErrorMessage(err, 'Gagal memulai koneksi Google Drive.') })
            setIsConnectingDrive(false)
        }
    }

    const handleDisconnectDrive = async () => {
        setIsConnectingDrive(true)
        try {
            await apiFetch('/drive/disconnect', { method: 'DELETE' })
            setDriveNotice({ type: 'success', message: 'Koneksi Google Drive diputuskan.' })
            fetchDriveStatus()
        } catch (err) {
            setDriveNotice({ type: 'error', message: getApiErrorMessage(err, 'Gagal memutuskan Google Drive.') })
        } finally {
            setIsConnectingDrive(false)
        }
    }

    const publicPortfolioPath = `/portfolio/${user.nomorInduk || user.id}`

    const handleCopyPortfolioLink = async () => {
        if (typeof window === 'undefined') return
        const fullUrl = `${window.location.origin}${publicPortfolioPath}`
        try {
            await navigator.clipboard.writeText(fullUrl)
            setCopiedPortfolio(true)
            setTimeout(() => setCopiedPortfolio(false), 2000)
        } catch {
            // Abaikan jika clipboard diblokir browser.
        }
    }

    return (
        <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-24 sm:pb-20">
            {!user.isProfileComplete && user.baseRole !== 'admin' && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
                    <div className="flex items-center gap-4 text-amber-800">
                        <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                            <AlertCircle size={24} aria-hidden="true" />
                        </div>
                        <div>
                            <h3 className="font-black text-lg">Profil Belum Lengkap</h3>
                            <p className="text-xs font-medium text-amber-700 mt-0.5">Mohon lengkapi divisi dan kontak untuk akses penuh fitur ERP.</p>
                        </div>
                    </div>
                    <Button 
                        onClick={() => setIsEditModalOpen(true)}
                        className="bg-amber-600 hover:bg-amber-700 text-white px-6 h-11 rounded-xl font-bold shrink-0"
                    >
                        Lengkapi Sekarang
                    </Button>
                </div>
            )}

            {uploadError && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center gap-2">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>{uploadError}</span>
                </div>
            )}

            <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-6 sm:p-10 lg:p-12 text-white shadow-lg">
                <div className="relative z-10 flex flex-col lg:flex-row items-center gap-8 lg:gap-10 text-center lg:text-left">
                    <div className="relative group">
                        <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-3xl bg-gradient-to-tr from-brand-500 to-brand-400 p-1 shadow-lg">
                            <div className="w-full h-full rounded-[20px] bg-slate-900 overflow-hidden border-2 border-slate-900 relative">
                                {user.avatarUrl ? (
                                    <img src={user.avatarUrl} alt={`Foto profil ${user.fullName}`} width={160} height={160} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-4xl font-black text-brand-400">
                                        {user.fullName.charAt(0)}
                                    </div>
                                )}
                                <label htmlFor="hero-avatar-upload" className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center cursor-pointer transition-all duration-200">
                                    <Camera size={28} className="text-white mb-1.5" aria-hidden="true" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider">Ganti Foto</span>
                                    <input id="hero-avatar-upload" type="file" className="hidden" accept="image/*" onChange={handleFileChange} disabled={isUploading} />
                                </label>
                            </div>
                        </div>
                        <div className="absolute -bottom-2 -right-2 w-11 h-11 bg-white text-slate-900 rounded-xl flex items-center justify-center font-black text-base shadow-md ring-2 ring-slate-900" title={`Level ${currentLevel}`}>
                            {currentLevel}
                        </div>
                    </div>

                    <div className="flex-1 space-y-5">
                        <div className="space-y-3">
                            <div className="flex flex-wrap justify-center lg:justify-start gap-2">
                                <Badge className="bg-brand-500/15 text-brand-300 border-brand-500/30 px-3 py-1 text-xs font-bold uppercase tracking-wider">
                                    {user.baseRole.replace('_', ' ')}
                                </Badge>
                                {user.divisiNama ? (
                                    <Badge className="bg-amber-500/15 text-amber-300 border-amber-500/30 px-3 py-1 text-xs font-bold uppercase tracking-wider">
                                        {user.divisiNama}
                                    </Badge>
                                ) : (
                                    <Badge className="bg-rose-500/15 text-rose-300 border-rose-500/30 px-3 py-1 text-xs font-bold uppercase tracking-wider">
                                        Belum Ada Divisi
                                    </Badge>
                                )}
                            </div>
                            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                                <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{user.fullName}</h1>
                                <button
                                    type="button"
                                    aria-label="Edit profil"
                                    onClick={() => setIsEditModalOpen(true)}
                                    className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-brand-600 text-white flex items-center justify-center self-center lg:self-auto transition-all"
                                >
                                    <Edit3 size={18} aria-hidden="true" />
                                </button>
                            </div>
                            <p className="text-slate-300 font-medium text-base max-w-xl">
                                {user.bio || 'Belum ada deskripsi singkat untuk profil ini.'}
                            </p>
                            {/* NIS dibuat otomatis saat admin menyetujui pendaftaran dan ditampilkan di halaman profil. */}
                            {user.nomorInduk && (
                                <div className="mt-3 inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-white/5 border border-white/10">
                                    <span className="text-xs font-bold uppercase tracking-wider text-brand-300">
                                        NIS
                                    </span>
                                    <span className="font-mono text-base font-bold text-white tracking-wider">
                                        {user.nomorInduk}
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="max-w-md space-y-2 mx-auto lg:mx-0">
                            <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-brand-300">
                                <span>Progres Level {currentLevel}</span>
                                <span>{currentXP % xpToNextLevel} / {xpToNextLevel} XP</span>
                            </div>
                            <div className="h-2.5 w-full bg-white/10 rounded-full overflow-hidden">
                                <div 
                                    className="h-full bg-brand-400 transition-all duration-500"
                                    style={{ width: `${progress}%` }}
                                ></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:gap-6">
                {[
                    { label: 'Total Poin', val: user.totalPoin, icon: Star, color: 'text-amber-600', bg: 'bg-amber-50' },
                    { label: 'Tugas Selesai', val: portfolioData?.pagination?.total || 0, icon: CheckCircle2, color: 'text-brand-600', bg: 'bg-brand-50' },
                ].map((stat, i) => (
                    <div key={i} className="bg-white p-5 sm:p-6 rounded-2xl flex flex-col items-center gap-2.5 text-center border border-slate-200/80 shadow-sm">
                        <div className={`p-3 rounded-xl ${stat.bg} ${stat.color}`}>
                            <stat.icon size={22} aria-hidden="true" />
                        </div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider leading-none">{stat.label}</p>
                        <p className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">{stat.val}</p>
                    </div>
                ))}
            </div>

            {driveNotice && (
                <div className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
                    driveNotice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}>
                    <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                    <span>{driveNotice.message}</span>
                </div>
            )}

            <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                            <FolderOpen size={18} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900">Google Drive Pribadi</h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                {driveStatus?.connected
                                    ? `Terhubung sebagai ${driveStatus.google_email}. Hanya file tugas terpilih yang dibuka akses lihatnya.`
                                    : 'Hubungkan akun Google Drive untuk memilih file karya langsung saat setor tugas atau revisi.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {driveStatus?.connected ? (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                isLoading={isConnectingDrive}
                                onClick={handleDisconnectDrive}
                                className="rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50 gap-1.5"
                            >
                                <Unplug size={14} aria-hidden="true" /> Putuskan Koneksi
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                size="sm"
                                isLoading={isConnectingDrive}
                                disabled={driveStatus !== undefined && !driveStatus.configured}
                                onClick={handleConnectDrive}
                                className="rounded-xl gap-1.5"
                            >
                                <FolderOpen size={14} aria-hidden="true" /> Hubungkan Google Drive
                            </Button>
                        )}
                        {driveStatus !== undefined && !driveStatus.configured && (
                            <span className="text-[11px] text-amber-700 self-center">OAuth server belum diisi; gunakan tempel link Drive.</span>
                        )}
                    </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <Link2 size={18} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-bold text-slate-900">Halaman Portofolio Publik</h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Bagikan karya tugas Anda yang sudah ACC ke siapa saja tanpa perlu login.
                            </p>
                            <p className="text-xs font-mono text-brand-700 mt-1 truncate">{publicPortfolioPath}</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleCopyPortfolioLink}
                            className="rounded-xl gap-1.5"
                        >
                            {copiedPortfolio ? <Check size={14} className="text-emerald-600" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                            {copiedPortfolio ? 'Tersalin' : 'Salin Link'}
                        </Button>
                        <a
                            href={publicPortfolioPath}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
                        >
                            Buka Halaman Publik <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                    </div>
                </div>
            </div>

            <div className="space-y-4">
                <h2 className="text-2xl font-black text-slate-900 px-1">Portofolio Karya</h2>
                {(() => {
                    const portfolioItems = (portfolioData?.data || []).filter((t) => t.show_in_portfolio !== false)
                    const previewEmbedUrl = getGoogleDriveEmbedUrl(previewTask?.evidence_url)
                    const previewDirectImg = isDirectImageUrl(previewTask?.evidence_url)
                    return (
                        <>
                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                                {isPortfolioLoading ? (
                                    [1, 2, 3].map(i => <Skeleton key={i} className="h-64 rounded-2xl" />)
                                ) : portfolioItems.length > 0 ? (
                                    portfolioItems.map((task) => {
                                        const driveThumb = getGoogleDriveThumbnailUrl(task.evidence_url, 800)
                                        const directImg = isDirectImageUrl(task.evidence_url) ? task.evidence_url : null
                                        const thumbSrc = !brokenThumbs[task.id] ? (driveThumb || directImg) : null
                                        const isDrive = isGoogleDriveUrl(task.evidence_url)
                                        const TypeIcon = task.evidence_type === 'video' ? Film : task.evidence_type === 'dokumen' ? FileText : ImageIcon

                                        return (
                                            <div key={task.id} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                                                <div className="aspect-video w-full bg-slate-100 relative overflow-hidden flex items-center justify-center">
                                                    {thumbSrc ? (
                                                        <img
                                                            src={thumbSrc}
                                                            alt={task.judul}
                                                            onError={() => setBrokenThumbs((prev) => ({ ...prev, [task.id]: true }))}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="flex flex-col items-center gap-1.5 text-slate-400">
                                                            <TypeIcon size={28} aria-hidden="true" />
                                                            <span className="text-[11px] font-semibold uppercase tracking-wider">
                                                                {task.evidence_type || (isDrive ? 'Google Drive' : 'Karya')}
                                                            </span>
                                                        </div>
                                                    )}
                                                    <Badge className="absolute top-2.5 right-2.5 bg-white/95 text-brand-700 border-brand-200 font-bold text-xs shadow-xs">
                                                        +{task.poin} XP
                                                    </Badge>
                                                </div>

                                                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                                                    <div>
                                                        <h3 className="font-bold text-slate-800 line-clamp-2 text-sm sm:text-base">{task.judul}</h3>
                                                        {task.evidence_note && (
                                                            <p className="text-xs text-slate-500 line-clamp-2 mt-1">{task.evidence_note}</p>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
                                                        <p className="text-xs text-slate-500 font-medium">
                                                            {new Date(task.updated_at).toLocaleDateString('id-ID')}
                                                        </p>
                                                        {task.evidence_url && (
                                                            <div className="flex items-center gap-2">
                                                                {(getGoogleDriveEmbedUrl(task.evidence_url) || isDirectImageUrl(task.evidence_url)) && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setPreviewTask(task)}
                                                                        className="text-xs font-bold text-slate-700 hover:text-brand-600 inline-flex items-center gap-1 cursor-pointer"
                                                                    >
                                                                        <Eye size={13} aria-hidden="true" /> Pratinjau
                                                                    </button>
                                                                )}
                                                                <a
                                                                    href={task.evidence_url}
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
                                            </div>
                                        )
                                    })
                                ) : (
                                    <div className="col-span-full py-14 text-center bg-white/80 rounded-2xl border border-dashed border-slate-200">
                                        <p className="text-slate-500 font-semibold text-sm">Belum ada karya yang diselesaikan.</p>
                                        <p className="text-xs text-slate-400 mt-1">Tugas yang selesai dan disetujui akan muncul di portofolio ini.</p>
                                    </div>
                                )}
                            </div>

                            <Modal
                                isOpen={!!previewTask}
                                onClose={() => setPreviewTask(null)}
                                title={previewTask?.judul || 'Pratinjau Karya'}
                                size="lg"
                            >
                                {previewTask && (
                                    <div className="space-y-4">
                                        {previewEmbedUrl ? (
                                            <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                                                <iframe
                                                    src={previewEmbedUrl}
                                                    title={previewTask.judul}
                                                    className="w-full h-full border-0"
                                                    allow="autoplay"
                                                />
                                            </div>
                                        ) : previewDirectImg && previewTask.evidence_url ? (
                                            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-[60vh] flex items-center justify-center">
                                                <img src={previewTask.evidence_url} alt={previewTask.judul} className="max-h-[60vh] w-auto object-contain" />
                                            </div>
                                        ) : null}
                                        {previewTask.evidence_note && (
                                            <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                                {previewTask.evidence_note}
                                            </p>
                                        )}
                                        {previewTask.evidence_url && (
                                            <div className="flex justify-end">
                                                <a
                                                    href={previewTask.evidence_url}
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
                        </>
                    )
                })()}
            </div>

            <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="Perbarui Profil" size="lg">
                <form onSubmit={handleUpdateProfile} className="space-y-6 py-2">
                    {submitError && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex gap-2.5">
                            <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
                            <span>{submitError}</span>
                        </div>
                    )}
                    <div className="flex flex-col items-center gap-3 pb-4 border-b border-slate-100">
                        <div className="relative">
                            <div className="w-24 h-24 rounded-2xl bg-slate-100 overflow-hidden border border-slate-200">
                                {isUploading ? (
                                    <div className="w-full h-full flex items-center justify-center bg-slate-50">
                                        <Loader2 className="w-7 h-7 text-brand-500 animate-spin" aria-label="Mengunggah foto" />
                                    </div>
                                ) : formData.avatarUrl ? (
                                    <img src={formData.avatarUrl} alt="Pratinjau foto profil" width={96} height={96} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-3xl font-black text-slate-400">
                                        {user.fullName.charAt(0)}
                                    </div>
                                )}
                            </div>
                            <label htmlFor="modal-avatar-upload" className="absolute -bottom-2 -right-2 w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-md cursor-pointer hover:bg-brand-700 transition-colors">
                                <Camera size={16} aria-hidden="true" />
                                <span className="sr-only">Pilih file foto profil</span>
                                <input id="modal-avatar-upload" type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                            </label>
                        </div>
                        <p className="text-xs font-medium text-slate-500">Format JPG, PNG, atau WEBP (maks. 2MB)</p>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                        <Input label="Nama Lengkap" value={formData.fullName} onChange={(e) => setFormData(p => ({ ...p, fullName: e.target.value }))} required />
                        <Select
                            label="Divisi Multimedia"
                            value={formData.divisiId}
                            onChange={(e) => setFormData(p => ({ ...p, divisiId: e.target.value }))}
                            options={[{ value: '', label: 'Pilih Divisi' }, ...divisiList.map((d) => ({ value: d.id, label: d.nama }))]}
                        />
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                        <Input label="Alamat" value={formData.alamat} onChange={(e) => setFormData(p => ({ ...p, alamat: e.target.value }))} />
                        <Input label="Nomor HP" placeholder="08123456789" value={formData.noHp} onChange={(e) => setFormData(p => ({ ...p, noHp: e.target.value }))} />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="profile-bio-input" className="text-sm font-medium text-slate-700 block">Bio Singkat</label>
                        <textarea
                            id="profile-bio-input"
                            rows={2}
                            className="w-full p-3 rounded-lg border border-slate-300 bg-white focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:border-brand-400 outline-none text-[16px] sm:text-sm transition-all"
                            placeholder="Contoh: Fokus di desain grafis dan editing video"
                            value={formData.bio}
                            onChange={(e) => setFormData(p => ({ ...p, bio: e.target.value }))}
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setIsEditModalOpen(false)}>Batal</Button>
                        <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl px-6" isLoading={isSubmitting}>
                            <Save size={16} className="mr-2" aria-hidden="true" /> Simpan Profil
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    )
}
