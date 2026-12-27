'use client'

import { useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    Star, CheckCircle2, ArrowUpRight,
    Camera, Save, Loader2, AlertCircle, Edit3,
    FolderOpen, Link2, Copy, Check, Unplug, KeyRound, ChevronDown, ChevronUp, Trash2, ExternalLink, PlayCircle, Play, Maximize2
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { KangAhmadMascot } from '@/components/onboarding/KangAhmadMascot'
import { GOOGLE_DRIVE_TUTORIAL_VIDEO_URL, getTutorialVideoEmbedUrl } from '@/config/tutorials'
import { getGoogleDriveThumbnailUrl } from '@/lib/googleDrive'
import { PortfolioGrid, PortfolioDetailModal } from '@/components/portfolio/PortfolioGallery'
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
    const [showDriveSetup, setShowDriveSetup] = useState(false)
    const [showDriveGuide, setShowDriveGuide] = useState(false)
    const [isPlayingTutorialVideo, setIsPlayingTutorialVideo] = useState(false)
    const [isTutorialModalOpen, setIsTutorialModalOpen] = useState(false)
    const [tutorialThumbFailed, setTutorialThumbFailed] = useState(false)
    const [driveClientId, setDriveClientId] = useState('')
    const [driveClientSecret, setDriveClientSecret] = useState('')
    const [isSavingDriveCfg, setIsSavingDriveCfg] = useState(false)
    const [copiedRedirect, setCopiedRedirect] = useState(false)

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

    if (!user) return null

    const openEditModal = () => {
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
        setIsEditModalOpen(true)
    }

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

    const isDivisiLocked = Boolean(user.isProfileComplete && user.baseRole !== 'admin')

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsSubmitting(true)
        setSubmitError(null)

        try {
            const payload: Record<string, string | null> = {
                full_name: formData.fullName,
                bio: formData.bio,
                alamat: formData.alamat || null,
                no_hp: formData.noHp || null,
                avatar_url: formData.avatarUrl || null,
            }
            if (!isDivisiLocked) {
                payload.divisi_id = formData.divisiId || null
            }
            await apiFetch('/users/me', {
                method: 'PATCH',
                body: JSON.stringify(payload)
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
            setDriveNotice({ type: 'success', message: 'Koneksi Google Drive diputuskan. Kredensial OAuth pribadi tetap tersimpan.' })
            fetchDriveStatus()
        } catch (err) {
            setDriveNotice({ type: 'error', message: getApiErrorMessage(err, 'Gagal memutuskan Google Drive.') })
        } finally {
            setIsConnectingDrive(false)
        }
    }

    const handleSaveDriveConfig = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsSavingDriveCfg(true)
        setDriveNotice(null)
        try {
            await apiFetch('/drive/config', {
                method: 'PUT',
                body: JSON.stringify({
                    client_id: driveClientId.trim(),
                    client_secret: driveClientSecret.trim(),
                }),
            })
            setDriveClientId('')
            setDriveClientSecret('')
            setShowDriveSetup(false)
            setDriveNotice({
                type: 'success',
                message: 'Kredensial Google Cloud OAuth Anda tersimpan terenkripsi. Klik "Hubungkan Google Drive" untuk menautkan akun.',
            })
            fetchDriveStatus()
        } catch (err) {
            setDriveNotice({ type: 'error', message: getApiErrorMessage(err, 'Gagal menyimpan konfigurasi Google Drive.') })
        } finally {
            setIsSavingDriveCfg(false)
        }
    }

    const handleClearDriveConfig = async () => {
        setIsSavingDriveCfg(true)
        setDriveNotice(null)
        try {
            await apiFetch('/drive/config', { method: 'DELETE' })
            setShowDriveSetup(false)
            setDriveNotice({ type: 'success', message: 'Kredensial Google Cloud pribadi telah dihapus.' })
            fetchDriveStatus()
        } catch (err) {
            setDriveNotice({ type: 'error', message: getApiErrorMessage(err, 'Gagal menghapus konfigurasi Google Drive.') })
        } finally {
            setIsSavingDriveCfg(false)
        }
    }

    const effectiveRedirectUri =
        driveStatus?.redirect_uri
        || (typeof window !== 'undefined' ? `${window.location.origin}/api/v1/drive/callback` : 'https://santri-media.vercel.app/api/v1/drive/callback')

    const handleCopyRedirectUri = async () => {
        if (!effectiveRedirectUri || typeof navigator === 'undefined') return
        try {
            await navigator.clipboard.writeText(effectiveRedirectUri)
            setCopiedRedirect(true)
            setTimeout(() => setCopiedRedirect(false), 2000)
        } catch {}
    }

    const publicPortfolioPath = `/portfolio/${user.nomorInduk || user.id}`
    const driveTutorialEmbedUrl = getTutorialVideoEmbedUrl(GOOGLE_DRIVE_TUTORIAL_VIDEO_URL)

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
                <div className="rounded-2xl border border-brand-200/90 bg-gradient-to-br from-brand-50/90 via-sky-50/50 to-white p-5 sm:p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                        <KangAhmadMascot size="md" waving className="shrink-0" />
                        <div className="space-y-1 flex-1 min-w-0">
                            <Badge className="bg-brand-100 text-brand-700 border-brand-200 text-[11px] font-bold">
                                Sambutan Kang Ahmad · Anggota Baru
                            </Badge>
                            <h2 className="text-base sm:text-lg font-bold text-slate-900">
                                Assalamu&apos;alaikum, {user.fullName?.split(' ')[0] || 'Sobat'}! Yuk selesaikan 2 langkah awal.
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                                Lengkapi profil wajib terlebih dahulu agar semua menu Santri Media terbuka. Setelah itu Anda juga bisa menautkan Google Drive pribadi.
                            </p>
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                        <div className="rounded-xl bg-white border border-amber-200/90 p-3.5 flex flex-col justify-between gap-3">
                            <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-amber-800">Langkah 1 · Lengkapi Profil</span>
                                    <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]">Wajib</Badge>
                                </div>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                    Isi Nama Lengkap, pilih Divisi Multimedia, Alamat, dan Nomor HP aktif Anda.
                                </p>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                onClick={openEditModal}
                                className="w-full sm:w-fit rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold"
                            >
                                Lengkapi Profil Sekarang
                            </Button>
                        </div>

                        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 flex flex-col justify-between gap-3">
                            <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-800">Langkah 2 · Tautkan Google Drive</span>
                                    <Badge className="bg-slate-100 text-slate-600 border-slate-200 text-[10px]">Opsional</Badge>
                                </div>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                    Hubungkan Google Drive pribadi untuk setor file karya langsung (tersedia panduan &amp; video tutorial). Bisa juga dilakukan nanti.
                                </p>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    setShowDriveSetup(true)
                                    setShowDriveGuide(true)
                                    window.setTimeout(() => {
                                        document.getElementById('google-drive')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                                    }, 60)
                                }}
                                className="w-full sm:w-fit rounded-xl gap-1.5"
                            >
                                <FolderOpen size={14} aria-hidden="true" /> Buka Panduan Google Drive
                            </Button>
                        </div>
                    </div>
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
                                <label htmlFor="hero-avatar-upload" className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex flex-col items-center justify-center cursor-pointer transition-all duration-200">
                                    <Camera size={28} className="text-white mb-1.5" aria-hidden="true" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider">Ganti Foto</span>
                                    <input id="hero-avatar-upload" type="file" className="hidden" accept="image/*" onChange={handleFileChange} disabled={isUploading} />
                                </label>
                                <label htmlFor="hero-avatar-upload" className="sm:hidden absolute bottom-1.5 left-1.5 h-8 w-8 rounded-lg bg-slate-900/85 border border-white/25 text-white flex items-center justify-center cursor-pointer shadow-sm" aria-label="Ganti foto profil">
                                    <Camera size={14} aria-hidden="true" />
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
                                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight">{user.fullName}</h1>
                                <button
                                    type="button"
                                    aria-label="Edit profil"
                                    onClick={openEditModal}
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

                        <div className="w-full max-w-md space-y-2 mx-auto lg:mx-0">
                            <div className="flex w-full items-center justify-between gap-3 text-xs font-bold uppercase tracking-wider text-brand-300">
                                <span>Progres Level {currentLevel}</span>
                                <span className="tabular-nums">{currentXP % xpToNextLevel} / {xpToNextLevel} Poin</span>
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
                        <p className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-none">{stat.val}</p>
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

            <div className="grid md:grid-cols-2 gap-4 items-start">
                <div id="google-drive" className="scroll-mt-20 min-w-0 overflow-hidden bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-3.5">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                            <FolderOpen size={18} aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm sm:text-base font-bold text-slate-900">Google Drive Pribadi</h3>
                                {driveStatus?.connected ? (
                                    <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">Terhubung</Badge>
                                ) : driveStatus?.has_custom_config ? (
                                    <Badge className="bg-sky-50 text-sky-700 border-sky-200 text-[10px]">OAuth Pribadi Siap</Badge>
                                ) : null}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                {driveStatus?.connected
                                    ? `Terhubung sebagai ${driveStatus.google_email}. Hanya file tugas terpilih yang dibuka akses lihatnya.`
                                    : 'Tautkan Google Drive milik Anda menggunakan kredensial Google Cloud Console pribadi agar file karya langsung bisa dipilih saat setor tugas.'}
                            </p>
                            {driveStatus?.custom_client_id_masked && (
                                <p className="text-[11px] font-mono text-slate-500 mt-1">
                                    Client ID tersimpan: {driveStatus.custom_client_id_masked}
                                </p>
                            )}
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
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowDriveSetup((v) => !v)}
                            className="rounded-xl gap-1.5"
                        >
                            <KeyRound size={14} aria-hidden="true" />
                            {driveStatus?.has_custom_config ? 'Ubah Kredensial' : 'Atur Google Cloud Console'}
                            {showDriveSetup ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                        </Button>
                    </div>

                    {!driveStatus?.configured && !showDriveSetup && (
                        <p className="text-[11px] text-amber-700 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3 py-2 leading-relaxed">
                            Belum diatur. Klik <strong>Atur Google Cloud Console</strong> di atas untuk menautkan Drive Anda sendiri, atau tetap bisa setor tugas dengan cara tempel link Google Drive manual.
                        </p>
                    )}

                    {showDriveSetup && (
                        <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800">
                            <div className="pb-3.5 space-y-1.5 sm:rounded-xl sm:bg-slate-50 sm:dark:bg-slate-800/50 sm:border sm:border-slate-200 sm:dark:border-slate-700 sm:p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                        Authorized Redirect URI
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleCopyRedirectUri}
                                        className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-brand-700 dark:text-brand-400 hover:underline cursor-pointer"
                                    >
                                        {copiedRedirect ? <Check size={13} className="text-emerald-600" aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                                        {copiedRedirect ? 'Tersalin' : 'Salin URI'}
                                    </button>
                                </div>
                                <code className="block text-[11px] font-mono text-slate-800 dark:text-slate-200 break-all bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 select-all">
                                    {effectiveRedirectUri}
                                </code>
                            </div>

                            <div className="py-3.5 sm:mt-3.5 sm:rounded-xl sm:border sm:border-brand-200/70 sm:dark:border-brand-900/60 sm:bg-brand-50/40 sm:dark:bg-brand-950/20 sm:p-3 space-y-2.5">
                                <button
                                    type="button"
                                    onClick={() => setShowDriveGuide((v) => !v)}
                                    className="w-full min-h-[40px] flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-bold text-brand-900 dark:text-brand-300 cursor-pointer"
                                >
                                    <span className="inline-flex items-center gap-2 min-w-0">
                                        <PlayCircle size={16} className="text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
                                        <span>Video Tutorial &amp; Panduan 5 Langkah (3 Menit)</span>
                                    </span>
                                    {showDriveGuide ? <ChevronUp size={16} className="shrink-0" aria-hidden="true" /> : <ChevronDown size={16} className="shrink-0" aria-hidden="true" />}
                                </button>
                                {showDriveGuide && (
                                    <div className="space-y-3 pt-1">
                                        {driveTutorialEmbedUrl ? (
                                            <div className="space-y-2">
                                                <div className="relative isolate aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                                                    {isPlayingTutorialVideo ? (
                                                        <iframe
                                                            src={driveTutorialEmbedUrl}
                                                            title="Video Tutorial Menautkan Google Drive"
                                                            width={1280}
                                                            height={720}
                                                            className="absolute inset-0 w-full h-full border-0"
                                                            referrerPolicy="no-referrer"
                                                            allow="autoplay; fullscreen"
                                                            allowFullScreen
                                                        />
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => setIsPlayingTutorialVideo(true)}
                                                            className="group absolute inset-0 w-full h-full flex flex-col items-center justify-center p-4 text-center bg-slate-900 dark:bg-slate-950 text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                                            aria-label="Putar Video Tutorial Menautkan Google Drive"
                                                        >
                                                            {!tutorialThumbFailed && getGoogleDriveThumbnailUrl(GOOGLE_DRIVE_TUTORIAL_VIDEO_URL, 1280) && (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <img
                                                                    src={getGoogleDriveThumbnailUrl(GOOGLE_DRIVE_TUTORIAL_VIDEO_URL, 1280) || ''}
                                                                    alt="Sampul Video Tutorial Google Drive"
                                                                    width={1280}
                                                                    height={720}
                                                                    onError={() => setTutorialThumbFailed(true)}
                                                                    className="absolute inset-0 w-full h-full object-cover object-center opacity-80 group-hover:scale-105 transition-transform duration-300"
                                                                />
                                                            )}
                                                            <span className="absolute inset-0 bg-slate-950/40 group-hover:bg-slate-950/30 transition-colors" aria-hidden="true" />
                                                            <span className="relative z-10 h-14 w-14 rounded-full bg-brand-600/95 group-hover:bg-brand-500 text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
                                                                <Play size={24} className="ml-0.5 fill-current" aria-hidden="true" />
                                                            </span>
                                                            <span className="relative z-10 mt-2.5 px-3 py-1 rounded-full bg-slate-950/80 text-[11px] font-bold tracking-wide text-white">
                                                                Putar Tutorial (3 Menit)
                                                            </span>
                                                        </button>
                                                    )}
                                                </div>
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsTutorialModalOpen(true)}
                                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                                    >
                                                        <Maximize2 size={13} aria-hidden="true" />
                                                        Perbesar Video
                                                    </button>
                                                    <a
                                                        href={GOOGLE_DRIVE_TUTORIAL_VIDEO_URL}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-brand-700 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors"
                                                    >
                                                        Buka di Drive <ExternalLink size={12} aria-hidden="true" />
                                                    </a>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="rounded-xl border border-dashed border-brand-200 bg-white/80 px-3 py-2.5 flex items-center gap-2.5 text-xs text-slate-600">
                                                <PlayCircle size={16} className="text-brand-600 shrink-0" aria-hidden="true" />
                                                <span>Video tutorial segera tersedia di sini. Sementara ini ikuti 5 langkah ringkas di bawah.</span>
                                            </div>
                                        )}
                                        <ol className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 space-y-2 list-decimal pl-4 leading-relaxed pr-1">
                                        <li>
                                            Buka{' '}
                                            <a
                                                href="https://console.cloud.google.com/apis/dashboard"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="font-semibold text-brand-700 dark:text-brand-400 underline inline-flex items-center gap-0.5"
                                            >
                                                Google Cloud Console <ExternalLink size={11} aria-hidden="true" />
                                            </a>
                                            {' '}dengan akun Gmail Anda, lalu buat Project baru (misal: <em>Santri Media Drive</em>).
                                        </li>
                                        <li>
                                            Buka menu <strong>APIs &amp; Services &gt; Library</strong>, cari <strong>Google Drive API</strong>, lalu klik <strong>Enable</strong>.
                                        </li>
                                        <li>
                                            Buka <strong>Google Auth Platform / OAuth consent screen</strong>, pilih <strong>External</strong>, isi nama aplikasi, lalu di bagian <strong>Audience / Test users</strong> tambahkan email Gmail Anda sendiri.
                                        </li>
                                        <li>
                                            Buka <strong>Clients / Credentials &gt; Create OAuth client ID</strong>, pilih tipe <strong>Web application</strong>, lalu tempel <strong>Authorized Redirect URI</strong> di atas pada kolom <em>Authorized redirect URIs</em>.
                                        </li>
                                        <li>
                                            Salin <strong>Client ID</strong> (berakhiran <code className="font-mono">.apps.googleusercontent.com</code>) dan <strong>Client Secret</strong> ke form di bawah ini, lalu simpan &amp; klik <strong>Hubungkan Google Drive</strong>.
                                        </li>
                                    </ol>
                                    </div>
                                )}
                            </div>

                            <form onSubmit={handleSaveDriveConfig} className="pt-3.5 space-y-3">
                                <Input
                                    label="Google Client ID"
                                    placeholder="1234567890-xxxx.apps.googleusercontent.com"
                                    value={driveClientId}
                                    onChange={(e) => setDriveClientId(e.target.value)}
                                    required
                                />
                                <Input
                                    label="Google Client Secret"
                                    type="password"
                                    placeholder="GOCSPX-..."
                                    value={driveClientSecret}
                                    onChange={(e) => setDriveClientSecret(e.target.value)}
                                    required
                                />
                                <p className="text-[11px] text-slate-500">
                                    Client Secret dienkripsi AES-256-GCM sebelum disimpan dan hanya dipakai untuk akun Anda sendiri.
                                </p>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                    {driveStatus?.has_custom_config ? (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={isSavingDriveCfg}
                                            onClick={handleClearDriveConfig}
                                            className="rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50 gap-1.5"
                                        >
                                            <Trash2 size={13} aria-hidden="true" /> Hapus Kredensial
                                        </Button>
                                    ) : <span />}
                                    <Button
                                        type="submit"
                                        size="sm"
                                        isLoading={isSavingDriveCfg}
                                        className="rounded-xl gap-1.5"
                                    >
                                        <Save size={14} aria-hidden="true" /> Simpan Kredensial
                                    </Button>
                                </div>
                            </form>
                        </div>
                    )}
                </div>

                <div className="min-w-0 overflow-hidden bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <Link2 size={18} aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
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

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">Riwayat Perolehan Poin</h2>
                        <p className="text-xs text-slate-500">
                            Bobot standar: Ringan 10, Sedang 25, Berat 50, Proyek 100. Tepat waktu 100%, terlambat deadline 70%.
                        </p>
                    </div>
                    <Badge className="bg-amber-50 text-amber-700 border border-amber-200 font-bold">
                        Total: {user.totalPoin} Poin
                    </Badge>
                </div>
                {(portfolioData?.data || []).length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">Belum ada riwayat poin dari tugas yang di-ACC.</p>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {(portfolioData?.data || []).slice(0, 8).map((item) => (
                            <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-800 truncate">{item.judul}</p>
                                    <p className="text-xs text-slate-500">
                                        {new Date(item.completed_at || item.updated_at).toLocaleDateString('id-ID', {
                                            day: 'numeric',
                                            month: 'short',
                                            year: 'numeric',
                                        })}
                                        {item.point_note ? ` · ${item.point_note}` : ''}
                                    </p>
                                </div>
                                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                                    +{item.awarded_points ?? item.poin} Poin
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="space-y-4">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 px-1">Portofolio Karya</h2>
                {(() => {
                    const portfolioItems = (portfolioData?.data || []).filter((t) => t.show_in_portfolio !== false)
                    if (isPortfolioLoading) {
                        return (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-5">
                                {[1, 2, 3].map((i) => <Skeleton key={i} className="h-48 sm:h-64 rounded-xl sm:rounded-2xl" />)}
                            </div>
                        )
                    }
                    return (
                        <>
                            <PortfolioGrid
                                items={portfolioItems}
                                badgeMode="xp"
                                onSelectDetail={setPreviewTask}
                                emptyTitle="Belum ada karya yang diselesaikan."
                                emptySubtitle="Tugas yang selesai dan disetujui akan muncul di portofolio ini."
                            />
                            <PortfolioDetailModal
                                item={previewTask}
                                onClose={() => setPreviewTask(null)}
                            />
                        </>
                    )
                })()}
            </div>

            <Modal
                isOpen={isTutorialModalOpen}
                onClose={() => setIsTutorialModalOpen(false)}
                title="Video Tutorial Google Drive API"
                size="xl"
            >
                <div className="space-y-3">
                    {driveTutorialEmbedUrl && (
                        <div className="relative isolate aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                            <iframe
                                src={driveTutorialEmbedUrl}
                                title="Video Tutorial Menautkan Google Drive (Layar Lebar)"
                                width={1280}
                                height={720}
                                className="absolute inset-0 w-full h-full border-0"
                                referrerPolicy="no-referrer"
                                allow="autoplay; fullscreen"
                                allowFullScreen
                            />
                        </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Putar ponsel ke posisi mendatar (landscape) untuk melihat teks Google Cloud Console lebih jelas.
                        </p>
                        <a
                            href={GOOGLE_DRIVE_TUTORIAL_VIDEO_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-brand-700 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/40 hover:bg-brand-100 transition-colors"
                        >
                            Buka di Google Drive <ExternalLink size={13} aria-hidden="true" />
                        </a>
                    </div>
                </div>
            </Modal>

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
                        <p className="text-xs font-medium text-slate-500">Foto Profil <span className="text-slate-400 font-normal">(Opsional)</span> · JPG, PNG, atau WEBP (maks. 2MB)</p>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                        <Input label="Nama Lengkap" value={formData.fullName} onChange={(e) => setFormData(p => ({ ...p, fullName: e.target.value }))} required />
                        <div className="space-y-1">
                            <Select
                                label="Divisi Multimedia"
                                value={formData.divisiId}
                                disabled={isDivisiLocked}
                                required={user.baseRole !== 'admin'}
                                onChange={(e) => setFormData(p => ({ ...p, divisiId: e.target.value }))}
                                options={[{ value: '', label: 'Pilih Divisi' }, ...divisiList.map((d) => ({ value: d.id, label: d.nama }))]}
                            />
                            {isDivisiLocked && (
                                <p className="text-[11px] text-slate-500">
                                    Divisi terkunci setelah profil lengkap. Hubungi Admin jika perlu pindah divisi.
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                        <Input label="Alamat" value={formData.alamat} onChange={(e) => setFormData(p => ({ ...p, alamat: e.target.value }))} required={user.baseRole !== 'admin'} optional={user.baseRole === 'admin'} />
                        <Input label="Nomor HP" placeholder="08123456789" value={formData.noHp} onChange={(e) => setFormData(p => ({ ...p, noHp: e.target.value }))} required={user.baseRole !== 'admin'} optional={user.baseRole === 'admin'} />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="profile-bio-input" className="text-sm font-medium text-slate-700 block">
                            Bio Singkat <span className="text-xs font-normal text-slate-400">(Opsional)</span>
                        </label>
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
