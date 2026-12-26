'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    User, Bell, Lock, Loader2, CheckCircle2, AlertCircle, ExternalLink, Trash2
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { TabNav, useUrlTab, type TabItem } from '@/components/ui/TabNav'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { InstallAppCard } from '@/components/pwa/PwaSupport'
import { safeExternalUrl, safeInternalPath } from '@/lib/safeUrl'
import { cn } from '@/lib/utils'
import type { ApiListResponse, TableRow } from '@/types/api'

type SettingsTabKey = 'account' | 'notif'
const SETTINGS_TABS: TabItem<SettingsTabKey>[] = [
    { id: 'account', label: 'Tampilan & Akun', icon: Lock },
    { id: 'notif', label: 'Notifikasi', icon: Bell },
]
const VALID_SETTINGS_TABS: readonly SettingsTabKey[] = ['account', 'notif']

export default function SettingsPage() {
    const router = useRouter()
    const { user } = useAuthStore()
    const [activeTab, setActiveTab] = useUrlTab<SettingsTabKey>(VALID_SETTINGS_TABS, 'account')
    const [isConfirmClearNotif, setIsConfirmClearNotif] = useState(false)
    const [isDeletingNotifs, setIsDeletingNotifs] = useState(false)
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

    const { data: notifData, isLoading: isNotifLoading, fetchData: fetchNotifs } = useApi<ApiListResponse<TableRow<'notifications'>>>('/notifications?limit=20', { immediate: !!user })
    const notifications = notifData?.data || []

    if (!user) return null

    const handleMarkAllRead = async () => {
        try {
            await apiFetch('/notifications/read-all', { method: 'PATCH' })
            fetchNotifs()
            setFeedback({ type: 'success', message: 'Semua notifikasi ditandai sudah dibaca.' })
        } catch (err) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal memperbarui notifikasi.') })
        }
    }

    const handleDeleteOneNotif = async (id: string) => {
        try {
            await apiFetch(`/notifications/${id}`, { method: 'DELETE' })
            fetchNotifs()
        } catch (err) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menghapus notifikasi.') })
        }
    }

    const handleDeleteReadNotifs = async () => {
        setIsDeletingNotifs(true)
        try {
            await apiFetch('/notifications?only_read=true', { method: 'DELETE' })
            fetchNotifs()
            setFeedback({ type: 'success', message: 'Notifikasi yang sudah dibaca berhasil dihapus.' })
        } catch (err) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menghapus notifikasi.') })
        } finally {
            setIsDeletingNotifs(false)
        }
    }

    const handleDeleteAllNotifs = async () => {
        setIsDeletingNotifs(true)
        try {
            await apiFetch('/notifications', { method: 'DELETE' })
            setIsConfirmClearNotif(false)
            fetchNotifs()
            setFeedback({ type: 'success', message: 'Semua riwayat notifikasi berhasil dihapus.' })
        } catch (err) {
            setFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menghapus semua notifikasi.') })
        } finally {
            setIsDeletingNotifs(false)
        }
    }

    const handleOpenNotif = async (notif: TableRow<'notifications'>) => {
        if (!notif.is_read) {
            await apiFetch(`/notifications/${notif.id}/read`, { method: 'PATCH' }).catch(() => {})
            fetchNotifs()
        }
        if (notif.link) {
            const internal = safeInternalPath(notif.link)
            if (internal) {
                router.push(internal)
            } else {
                const external = safeExternalUrl(notif.link)
                if (external) window.open(external, '_blank', 'noopener,noreferrer')
            }
        }
    }

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-8">
            <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">Pengaturan</h1>
                <p className="text-xs sm:text-sm text-slate-500">Kelola tema tampilan, pemasangan aplikasi, status akun, dan notifikasi Anda.</p>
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

            <TabNav
                tabs={SETTINGS_TABS}
                activeTab={activeTab}
                onChange={(next) => { setFeedback(null); setActiveTab(next) }}
                ariaLabel="Menu pengaturan"
            />

            <div className="min-w-0">
                <div className="bg-white p-4 sm:p-7 rounded-2xl border border-slate-200/80 shadow-sm space-y-6">
                        {activeTab === 'account' && (
                            <div className="space-y-6 animate-in fade-in duration-300">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brand-200/70 bg-brand-50/40 p-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="h-10 w-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
                                            <User size={18} aria-hidden="true" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-slate-900 truncate">{user.fullName || user.email}</p>
                                            <p className="text-xs text-slate-500">Edit foto profil, biodata, alamat, nomor HP &amp; Google Drive di halaman Profil.</p>
                                        </div>
                                    </div>
                                    <Link
                                        href="/dashboard/profile"
                                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-white border border-brand-200 px-3.5 py-2 text-xs font-bold text-brand-700 hover:bg-brand-50 transition-colors shrink-0"
                                    >
                                        Buka Profil <ExternalLink size={13} aria-hidden="true" />
                                    </Link>
                                </div>
                                <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                                    <h3 className="text-base sm:text-lg font-bold text-slate-800">Tampilan &amp; Tema</h3>
                                    <ThemeToggle variant="segmented" />
                                </div>

                                <InstallAppCard />

                                <div className="space-y-2">
                                    <label htmlFor="settings-email" className="text-base sm:text-lg font-bold text-slate-800 block">Email Terdaftar</label>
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
                                    <h3 className="text-base sm:text-lg font-bold text-slate-800">Izin Dinamis Aktif</h3>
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
                            <div className="space-y-5 animate-in fade-in duration-300">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <h3 className="text-base sm:text-lg font-bold text-slate-800">Riwayat Notifikasi</h3>
                                        <p className="text-xs sm:text-sm text-slate-500">Daftar pemberitahuan terbaru untuk akun Anda.</p>
                                    </div>
                                    {notifications.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            {notifications.some((n) => !n.is_read) && (
                                                <Button variant="outline" size="sm" onClick={handleMarkAllRead} className="rounded-xl text-xs">
                                                    <CheckCircle2 size={14} className="mr-1.5" aria-hidden="true" /> Tandai Dibaca
                                                </Button>
                                            )}
                                            {notifications.some((n) => n.is_read) && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={isDeletingNotifs}
                                                    onClick={handleDeleteReadNotifs}
                                                    className="rounded-xl text-xs text-slate-700"
                                                >
                                                    <Trash2 size={14} className="mr-1.5" aria-hidden="true" /> Hapus Sudah Dibaca
                                                </Button>
                                            )}
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                disabled={isDeletingNotifs}
                                                onClick={() => setIsConfirmClearNotif(true)}
                                                className="rounded-xl text-xs border-rose-200 text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 size={14} className="mr-1.5" aria-hidden="true" /> Hapus Semua
                                            </Button>
                                        </div>
                                    )}
                                </div>

                                {isNotifLoading ? (
                                    <p className="py-8 text-center text-sm text-slate-500">Memuat notifikasi...</p>
                                ) : notifications.length === 0 ? (
                                    <p className="py-8 text-center text-sm text-slate-500">Belum ada notifikasi untuk akun Anda.</p>
                                ) : (
                                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                                        {notifications.map((n) => (
                                            <div key={n.id} className={cn('p-3.5 sm:p-4 flex items-start justify-between gap-3 transition-colors hover:bg-slate-50/70', !n.is_read && 'bg-brand-50/40')}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenNotif(n)}
                                                    className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-sm font-bold text-slate-800">{n.title}</p>
                                                        {!n.is_read && (
                                                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-brand-100 text-brand-700 shrink-0">
                                                                Baru
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-slate-500 leading-relaxed">{n.message}</p>
                                                </button>
                                                <button
                                                    type="button"
                                                    aria-label={`Hapus notifikasi ${n.title}`}
                                                    onClick={() => handleDeleteOneNotif(n.id)}
                                                    className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                                    title="Hapus notifikasi"
                                                >
                                                    <Trash2 size={15} aria-hidden="true" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                </div>
            </div>

            <ConfirmDialog
                isOpen={isConfirmClearNotif}
                title="Hapus semua riwayat notifikasi?"
                description="Seluruh daftar pemberitahuan pada akun Anda akan dihapus permanen."
                confirmLabel="Hapus Semua"
                tone="danger"
                isLoading={isDeletingNotifs}
                onConfirm={handleDeleteAllNotifs}
                onClose={() => setIsConfirmClearNotif(false)}
            />
        </div>
    )
}
