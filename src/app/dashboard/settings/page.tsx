'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    Bot, Bell, Lock, Loader2, CheckCircle2, AlertCircle, Trash2, LogOut, ArrowRight,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { TabNav, useUrlTab, type TabItem } from '@/components/ui/TabNav'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { InstallAppCard } from '@/components/pwa/PwaSupport'
import { AiRouterSettings } from '@/features/ai/AiRouterSettings'
import { safeExternalUrl, safeInternalPath } from '@/lib/safeUrl'
import { cn } from '@/lib/utils'
import type { ApiDataResponse, ApiListResponse, TableRow } from '@/types/api'

type SettingsTabKey = 'account' | 'ai' | 'notif'
const SETTINGS_TABS: TabItem<SettingsTabKey>[] = [
    { id: 'account', label: 'Tampilan & Akun', icon: Lock },
    { id: 'ai', label: 'Asisten AI (LLM)', icon: Bot },
    { id: 'notif', label: 'Notifikasi', icon: Bell },
]
const VALID_SETTINGS_TABS: readonly SettingsTabKey[] = ['account', 'ai', 'notif']

export default function SettingsPage() {
    const router = useRouter()
    const { user, logout } = useAuthStore()
    const [activeTab, setActiveTab] = useUrlTab<SettingsTabKey>(VALID_SETTINGS_TABS, 'account')
    const [isConfirmClearNotif, setIsConfirmClearNotif] = useState(false)
    const [isDeletingNotifs, setIsDeletingNotifs] = useState(false)
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

    const { data: capRes } = useApi<ApiDataResponse<{ server_key_configured: boolean; role_label: string; scope_summary: string }>>(
        '/ai/capabilities',
        { immediate: !!user }
    )
    const { data: notifData, isLoading: isNotifLoading, fetchData: fetchNotifs } = useApi<ApiListResponse<TableRow<'notifications'>>>(
        '/notifications?limit=20',
        { immediate: !!user }
    )
    const notifications = notifData?.data || []

    if (!user) return null

    const serverKeyReady = Boolean(capRes?.data?.server_key_configured)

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
        <div className="space-y-5 pb-8">
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3.5 min-w-0">
                    <UserAvatar src={user.avatarUrl} name={user.fullName || user.email} size="lg" rounded="2xl" />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                                {user.fullName || 'Pengguna'}
                            </h1>
                            <Badge variant="info" className="text-[10px] uppercase font-bold">
                                {capRes?.data?.role_label || user.baseRole}
                            </Badge>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
                        {user.nomorInduk && (
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5">{user.nomorInduk}</p>
                        )}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                        href="/dashboard/profile"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-3.5 py-2 text-xs font-bold text-white transition-colors"
                    >
                        Profil Lengkap <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => logout()}
                        className="rounded-xl min-h-[44px] text-rose-600 border-rose-200 hover:bg-rose-50"
                    >
                        <LogOut size={14} aria-hidden="true" /> Keluar
                    </Button>
                </div>
            </section>

            {feedback && (
                <div className={cn(
                    'p-3.5 rounded-xl border flex items-center gap-2.5 text-xs sm:text-sm font-semibold',
                    feedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                )}>
                    {feedback.type === 'success' ? <CheckCircle2 size={17} className="shrink-0" aria-hidden="true" /> : <AlertCircle size={17} className="shrink-0" aria-hidden="true" />}
                    <span className="break-words">{feedback.message}</span>
                </div>
            )}

            <TabNav
                tabs={SETTINGS_TABS}
                activeTab={activeTab}
                onChange={(next) => { setFeedback(null); setActiveTab(next) }}
                ariaLabel="Menu pengaturan"
            />

            {activeTab === 'account' && (
                <div className="space-y-5 divide-y divide-slate-200/70 dark:divide-slate-800">
                    <div className="space-y-2.5 pb-1">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">Tampilan &amp; Tema</h2>
                        <ThemeToggle variant="segmented" />
                    </div>

                    <div className="pt-5">
                        <InstallAppCard />
                    </div>

                    <div className="pt-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">Status &amp; Hak Akses</h2>
                                <p className="text-xs text-slate-500">{user.email}</p>
                            </div>
                            <Badge variant="success" className="px-3 py-1 rounded-lg text-xs font-bold">
                                {(user.status || 'active').toUpperCase()}
                            </Badge>
                        </div>

                        {user.dynamicPermissions && user.dynamicPermissions.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {user.dynamicPermissions.map((perm) => (
                                    <Badge key={perm} variant="info" className="px-2.5 py-1 text-[11px] uppercase font-bold">
                                        {perm.replace('_', ' ')}
                                    </Badge>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'ai' && (
                <AiRouterSettings serverKeyReady={serverKeyReady} onFeedback={setFeedback} />
            )}

            {activeTab === 'notif' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                        <div>
                            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Riwayat Notifikasi</h2>
                            <p className="text-xs text-slate-500">Notifikasi dibersihkan otomatis setelah 30 hari.</p>
                        </div>
                        {notifications.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={handleMarkAllRead} className="rounded-xl">
                                    Tandai Dibaca
                                </Button>
                                <Button type="button" variant="outline" size="sm" disabled={isDeletingNotifs} onClick={handleDeleteReadNotifs} className="rounded-xl">
                                    Hapus yang Dibaca
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isDeletingNotifs}
                                    onClick={() => setIsConfirmClearNotif(true)}
                                    className="rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50"
                                >
                                    <Trash2 size={14} aria-hidden="true" /> Hapus Semua
                                </Button>
                            </div>
                        )}
                    </div>

                    {isNotifLoading ? (
                        <div className="py-10 flex items-center justify-center text-slate-400 gap-2 text-sm">
                            <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Memuat notifikasi...
                        </div>
                    ) : notifications.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-500">
                            Belum ada riwayat notifikasi.
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-200/70 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                            {notifications.map((n) => (
                                <div key={n.id} className={cn('flex items-start gap-2 px-4 py-3', !n.is_read && 'bg-brand-50/40 dark:bg-brand-950/20')}>
                                    <button type="button" onClick={() => handleOpenNotif(n)} className="flex-1 min-w-0 text-left cursor-pointer">
                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">{n.title}</p>
                                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{n.message}</p>
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={`Hapus notifikasi ${n.title}`}
                                        onClick={() => handleDeleteOneNotif(n.id)}
                                        className="h-10 w-10 shrink-0 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                                    >
                                        <Trash2 size={15} aria-hidden="true" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            <ConfirmDialog
                isOpen={isConfirmClearNotif}
                onClose={() => setIsConfirmClearNotif(false)}
                onConfirm={handleDeleteAllNotifs}
                isLoading={isDeletingNotifs}
                tone="danger"
                title="Hapus semua notifikasi?"
                description="Seluruh riwayat notifikasi pada akun Anda akan dihapus permanen."
                confirmLabel="Hapus Semua"
            />
        </div>
    )
}
