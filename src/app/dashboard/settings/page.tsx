'use client'

import { Suspense, useState } from 'react'
import { useUrlTab } from '@/hooks/useUrlTab'
import Loading from './loading'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    User, Save, Camera, Bell, Lock, Loader2, CheckCircle2, AlertCircle, ExternalLink
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import type { ApiListResponse, TableRow } from '@/types/api'

export default function SettingsPage() {
    return <Suspense fallback={<Loading />}><SettingsContent /></Suspense>
}

function SettingsContent() {
    const { user, setUser } = useAuthStore()
    const [activeTab, setActiveTab] = useUrlTab(['profile', 'account', 'notif'], 'profile')
    const [isSaving, setIsSaving] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

    const [fullNameDraft, setFullName] = useState<string>()
    const fullName = fullNameDraft ?? user?.fullName ?? ''
    const [bioDraft, setBio] = useState<string>()
    const bio = bioDraft ?? user?.bio ?? ''
    const [avatarUrlDraft, setAvatarUrl] = useState<string>()
    const avatarUrl = avatarUrlDraft ?? user?.avatarUrl ?? ''

    const { data: notifData, isLoading: isNotifLoading, fetchData: fetchNotifs } = useApi<ApiListResponse<TableRow<'notifications'>>>('/notifications?limit=20', { immediate: !!user && activeTab === 'notif' })
    const notifications = notifData?.data || []

    if (!user) return null

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setIsUploading(true)
        setFeedback(null)
        try {
            const formData = new FormData()
            formData.append('file', file)

            const res = await apiFetch<{ success: boolean; data: { url: string } }>('/upload/avatar', {
                method: 'POST',
                body: formData
            })

            if (res.success) {
                const newUrl = `${res.data.url}?t=${Date.now()}`
                setAvatarUrl(newUrl)

                const saveRes = await apiFetch<{ success: boolean }>('/users/me', {
                    method: 'PATCH',
                    body: JSON.stringify({ avatar_url: newUrl })
                })

                if (saveRes.success) {
                    setUser({ ...user, avatarUrl: newUrl })
                    setFeedback({ type: 'success', message: 'Foto profil berhasil diperbarui.' })
                }
            }
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal mengunggah foto.') })
        } finally {
            setIsUploading(false)
        }
    }

    const handleSave = async () => {
        setIsSaving(true)
        setFeedback(null)
        try {
            const res = await apiFetch<{ success: boolean }>('/users/me', {
                method: 'PATCH',
                body: JSON.stringify({ full_name: fullName, bio, avatar_url: avatarUrl })
            })

            if (res.success) {
                setUser({ ...user, fullName, bio, avatarUrl })
                setFeedback({ type: 'success', message: 'Profil berhasil diperbarui.' })
            }
        } catch (err: unknown) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal memperbarui profil.') })
        } finally {
            setIsSaving(false)
        }
    }

    const handleMarkAllRead = async () => {
        try {
            await apiFetch('/notifications/read-all', { method: 'PATCH' })
            fetchNotifs()
            setFeedback({ type: 'success', message: 'Semua notifikasi ditandai sudah dibaca.' })
        } catch (err) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal memperbarui notifikasi.') })
        }
    }

    const tabs = [
        { id: 'profile' as const, label: 'Profil Dasar', icon: User },
        { id: 'account' as const, label: 'Akun & Hak Akses', icon: Lock },
        { id: 'notif' as const, label: 'Notifikasi', icon: Bell },
    ]

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-1">
                    <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">Pengaturan</h1>
                    <p className="text-slate-500 font-medium">Kelola informasi profil, status akun, dan riwayat notifikasi Anda.</p>
                </div>

                {activeTab === 'profile' && (
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex min-h-[44px] items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isSaving ? <Loader2 className="animate-spin" size={18} aria-hidden="true" /> : <Save size={18} aria-hidden="true" />}
                        {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </button>
                )}
            </div>

            {feedback && (
                <div className={cn(
                    'p-4 rounded-xl border flex items-center gap-3 text-sm font-semibold',
                    feedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                )}>
                    {feedback.type === 'success' ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
                    <span>{feedback.message}</span>
                </div>
            )}

            <div className="grid lg:grid-cols-4 gap-8">
                <div className="min-w-0 lg:col-span-1 space-y-2" role="tablist" aria-label="Menu pengaturan">
                    {tabs.map((tab) => {
                        const Icon = tab.icon
                        const isActive = activeTab === tab.id
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => { setFeedback(null); setActiveTab(tab.id) }}
                                className={cn(
                                    'w-full min-h-[44px] flex items-center gap-4 px-5 py-3.5 rounded-xl font-bold text-sm transition-all',
                                    isActive
                                        ? 'bg-white text-brand-600 shadow-sm border border-brand-200'
                                        : 'text-slate-600 hover:bg-white/60 hover:text-slate-800'
                                )}
                            >
                                <Icon size={20} aria-hidden="true" className={isActive ? 'text-brand-600' : 'text-slate-400'} />
                                {tab.label}
                            </button>
                        )
                    })}
                </div>

                <div className="min-w-0 lg:col-span-3">
                    <div className="bg-white p-5 sm:p-8 rounded-2xl border border-slate-200/80 shadow-sm space-y-8">
                        {activeTab === 'profile' && (
                            <div className="space-y-8">
                                <div className="flex flex-col sm:flex-row items-center gap-6">
                                    <div className="relative group">
                                        <input
                                            type="file"
                                            id="avatar-upload"
                                            className="hidden"
                                            accept="image/png,image/jpeg,image/webp,image/gif"
                                            onChange={handleFileUpload}
                                        />
                                        <label
                                            htmlFor="avatar-upload"
                                            className="w-28 h-28 rounded-2xl bg-brand-50 border-2 border-slate-200 shadow-sm flex items-center justify-center overflow-hidden cursor-pointer hover:ring-2 hover:ring-brand-500/30 transition-all"
                                        >
                                            {isUploading ? (
                                                <Loader2 className="animate-spin text-brand-500" size={28} aria-label="Mengunggah foto" />
                                            ) : avatarUrl ? (
                                                <img src={avatarUrl} alt="Foto profil" width={112} height={112} className="w-full h-full object-cover" />
                                            ) : (
                                                <User size={40} className="text-brand-300" aria-hidden="true" />
                                            )}
                                            <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Camera size={22} className="text-white" aria-hidden="true" />
                                            </div>
                                        </label>
                                    </div>
                                    <div className="text-center sm:text-left space-y-1.5">
                                        <h3 className="text-lg font-black text-slate-800">Foto Profil</h3>
                                        <p className="text-sm text-slate-500 max-w-xs">Klik gambar untuk mengunggah foto profil (PNG, JPG, WEBP, atau GIF).</p>
                                        <Link scroll={false} href="/dashboard/profile" className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:text-brand-700">
                                            Edit divisi, alamat & nomor HP di halaman Profil Lengkap <ExternalLink size={13} aria-hidden="true" />
                                        </Link>
                                    </div>
                                </div>

                                <div className="grid sm:grid-cols-2 gap-5">
                                    <div className="min-w-0 space-y-1.5">
                                        <label htmlFor="settings-fullname" className="text-xs font-bold text-slate-600 uppercase tracking-wider ml-1 block">Nama Lengkap</label>
                                        <input
                                            id="settings-fullname"
                                            type="text"
                                            value={fullName}
                                            onChange={(e) => setFullName(e.target.value)}
                                            className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 focus-visible:ring-2 focus-visible:ring-brand-500/20 focus-visible:border-brand-500 outline-none font-semibold transition-all text-slate-900 text-[16px] sm:text-sm"
                                        />
                                    </div>
                                    <div className="min-w-0 space-y-1.5">
                                        <label htmlFor="settings-role" className="text-xs font-bold text-slate-600 uppercase tracking-wider ml-1 block">Peran Sistem</label>
                                        <input
                                            id="settings-role"
                                            type="text"
                                            value={user.baseRole.replace('_', ' ')}
                                            disabled
                                            className="w-full h-12 px-4 rounded-xl bg-slate-100 border border-slate-200 font-semibold text-slate-500 cursor-not-allowed uppercase text-[16px] sm:text-xs"
                                        />
                                    </div>
                                    <div className="min-w-0 sm:col-span-2 space-y-1.5">
                                        <label htmlFor="settings-bio" className="text-xs font-bold text-slate-600 uppercase tracking-wider ml-1 block">Biografi</label>
                                        <textarea
                                            id="settings-bio"
                                            rows={4}
                                            value={bio}
                                            onChange={(e) => setBio(e.target.value)}
                                            placeholder="Tuliskan deskripsi singkat atau keahlian Anda..."
                                            className="w-full p-4 rounded-xl bg-slate-50 border border-slate-200 focus-visible:ring-2 focus-visible:ring-brand-500/20 focus-visible:border-brand-500 outline-none font-medium transition-all text-slate-900 text-[16px] sm:text-sm"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'account' && (
                            <div className="space-y-6">
                                <div className="space-y-2">
                                    <label htmlFor="settings-email" className="text-lg font-black text-slate-800 block">Email Terdaftar</label>
                                    <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
                                        <input
                                            id="settings-email"
                                            type="email"
                                            value={user.email}
                                            disabled
                                            className="flex-1 h-12 px-4 rounded-xl bg-slate-100 border border-slate-200 font-semibold text-slate-500 cursor-not-allowed text-[16px] sm:text-sm"
                                        />
                                        <Badge variant="success" className="px-3.5 py-1.5 rounded-lg text-xs font-bold w-fit">
                                            Status: {(user.status || 'active').toUpperCase()}
                                        </Badge>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <h3 className="text-lg font-black text-slate-800">Izin Dinamis Aktif</h3>
                                    {user.dynamicPermissions && user.dynamicPermissions.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {user.dynamicPermissions.map((perm) => (
                                                <Badge key={perm} variant="info" className="px-3 py-1 text-xs uppercase font-bold">
                                                    {perm.replace('_', ' ')}
                                                </Badge>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-sm text-slate-500">Tidak ada izin khusus tambahan (menggunakan akses standar {user.baseRole}).</p>
                                    )}
                                </div>
                            </div>
                        )}

                        {activeTab === 'notif' && (
                            <div className="space-y-6">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <h3 className="text-lg font-black text-slate-800">Riwayat Notifikasi</h3>
                                        <p className="text-sm text-slate-500">Daftar pemberitahuan terbaru untuk akun Anda.</p>
                                    </div>
                                    {notifications.some((n) => !n.is_read) && (
                                        <Button variant="outline" size="sm" onClick={handleMarkAllRead}>
                                            <CheckCircle2 size={15} className="mr-1.5" aria-hidden="true" /> Tandai Semua Dibaca
                                        </Button>
                                    )}
                                </div>

                                {isNotifLoading ? (
                                    <p className="py-8 text-center text-sm text-slate-500">Memuat notifikasi...</p>
                                ) : notifications.length === 0 ? (
                                    <p className="py-8 text-center text-sm text-slate-500">Belum ada notifikasi untuk akun Anda.</p>
                                ) : (
                                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                                        {notifications.map((n) => (
                                            <div key={n.id} className={cn('p-4 flex items-start justify-between gap-4', !n.is_read && 'bg-brand-50/40')}>
                                                <div className="space-y-1">
                                                    <p className="text-sm font-bold text-slate-800">{n.title}</p>
                                                    <p className="text-xs text-slate-500">{n.message}</p>
                                                </div>
                                                {!n.is_read && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-100 text-brand-700 shrink-0">
                                                        Baru
                                                    </span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
