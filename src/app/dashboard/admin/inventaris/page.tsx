'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
import type { ApiListResponse } from '@/types/api'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { TabNav, useUrlTab, type TabItem } from '@/components/ui/TabNav'
import {
    Box,
    CheckCircle2,
    XCircle,
    RefreshCw,
    Camera,
    User,
    ClipboardCheck,
    ArrowRight,
} from 'lucide-react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'

type BorrowRecord = {
    id: string
    estimasi_kembali: string
    catatan?: string | null
    alat?: { nama: string } | null
    user?: { full_name?: string | null; avatar_url?: string | null } | null
}

type PendingAction = { kind: 'approve' | 'return' | 'reject'; id: string; label: string }

type AdminInventarisTab = 'requests' | 'active'
const VALID_TABS: readonly AdminInventarisTab[] = ['requests', 'active']

/**
 * Halaman khusus Approval & Pemantauan Peminjaman Santri.
 * CRUD katalog & impor alat dipusatkan di "Data & Tarif Alat" (/dashboard/admin/staff-alat?tab=alat)
 * agar tidak terjadi duplikasi data alat.
 */
export default function AdminInventarisPage() {
    const { user, hasAnyPermission } = useAuthStore()
    const canManage = user?.baseRole === 'admin' || hasAnyPermission('staf_alat')
    const [activeTab, switchTab] = useUrlTab<AdminInventarisTab>(VALID_TABS, 'requests')

    const { data: requests, isLoading: isLoadingRequests, fetchData: fetchRequests } = useApi<ApiListResponse<BorrowRecord>>('/inventaris/pinjam?status=pending&limit=100', { immediate: Boolean(canManage) })
    const { data: activeBorrows, isLoading: isLoadingActive, fetchData: fetchActive } = useApi<ApiListResponse<BorrowRecord>>('/inventaris/pinjam?status=approved,terlambat&limit=100', { immediate: Boolean(canManage) })

    const [actionError, setActionError] = useState<string | null>(null)
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
    const [isActing, setIsActing] = useState(false)

    const refreshAll = () => {
        fetchRequests()
        fetchActive()
    }

    const executePendingAction = async (reason?: string) => {
        if (!pendingAction) return
        setIsActing(true)
        setActionError(null)
        try {
            if (pendingAction.kind === 'approve') {
                await apiFetch(`/inventaris/pinjam/${pendingAction.id}/approve`, { method: 'PATCH' })
            } else if (pendingAction.kind === 'reject') {
                await apiFetch(`/inventaris/pinjam/${pendingAction.id}/reject`, {
                    method: 'PATCH',
                    body: JSON.stringify({ catatan: reason || 'Ditolak oleh staf alat' }),
                })
            } else if (pendingAction.kind === 'return') {
                await apiFetch(`/inventaris/pinjam/${pendingAction.id}/return`, { method: 'PATCH' })
            }
            setPendingAction(null)
            refreshAll()
        } catch (err) {
            setActionError(getApiErrorMessage(err, 'Gagal memproses tindakan peminjaman'))
        } finally {
            setIsActing(false)
        }
    }

    const pendingCount = requests?.pagination?.total ?? requests?.data?.length ?? 0
    const activeCount = activeBorrows?.pagination?.total ?? activeBorrows?.data?.length ?? 0

    const tabs: TabItem<AdminInventarisTab>[] = [
        { id: 'requests', label: 'Permohonan', icon: RefreshCw, badge: pendingCount },
        { id: 'active', label: 'Sedang Dipinjam', icon: ClipboardCheck, badge: activeCount },
    ]

    if (!user) {
        return <div className="h-48 rounded-2xl bg-slate-100 animate-pulse" aria-busy="true" />
    }

    if (!canManage) {
        return (
            <div className="flex flex-col items-center justify-center h-[65vh] text-center space-y-4">
                <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100">
                    <XCircle size={32} aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Akses Ditolak</h2>
                <p className="text-sm text-slate-500 max-w-sm">
                    Halaman Approval Peminjaman hanya dapat diakses oleh Admin atau Staf Alat.
                </p>
                <Link href="/dashboard">
                    <Button className="rounded-xl px-6 bg-slate-800 text-white">Kembali ke Beranda</Button>
                </Link>
            </div>
        )
    }

    return (
        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="hidden sm:flex h-11 w-11 shrink-0 rounded-2xl bg-brand-600 items-center justify-center text-white shadow-xs">
                        <Box size={22} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Approval Peminjaman</h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            Validasi permohonan pinjam santri dan catat pengembalian unit.
                        </p>
                    </div>
                </div>
                {canManage && (
                    <Link
                        href="/dashboard/admin/staff-alat?tab=alat"
                        className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors w-fit shrink-0"
                    >
                        Kelola Data &amp; Tarif Alat <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                )}
            </div>

            {actionError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                    {actionError}
                </div>
            )}

            <TabNav
                tabs={tabs}
                activeTab={activeTab}
                onChange={switchTab}
                ariaLabel="Navigasi approval peminjaman"
            />

            {activeTab === 'requests' && (
                <div className="space-y-4">
                    {isLoadingRequests ? (
                        <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
                    ) : requests && requests.data.length > 0 ? (
                        <div className="grid md:grid-cols-2 gap-3.5">
                            {requests.data.map((r) => (
                                <div key={r.id} className="bg-white p-4 sm:p-5 rounded-2xl border border-amber-200/80 shadow-xs space-y-3.5">
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-10 h-10 shrink-0 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                                                <Camera size={20} aria-hidden="true" />
                                            </div>
                                            <div className="min-w-0">
                                                <h4 className="font-bold text-slate-800 text-sm truncate">{r.alat?.nama}</h4>
                                                <p className="text-xs font-semibold text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                                                    <User size={12} className="shrink-0" aria-hidden="true" />
                                                    <span className="truncate">{r.user?.full_name || 'Santri'}</span>
                                                </p>
                                            </div>
                                        </div>
                                        <span className="text-xs font-mono font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 shrink-0">
                                            {format(new Date(r.estimasi_kembali), 'dd MMM HH:mm', { locale: id })}
                                        </span>
                                    </div>
                                    {r.catatan && (
                                        <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                                            {r.catatan}
                                        </p>
                                    )}
                                    {canManage && (
                                        <div className="flex gap-2 pt-1">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="flex-1 rounded-xl border-rose-200 text-rose-600 hover:bg-rose-50"
                                                onClick={() => setPendingAction({ kind: 'reject', id: r.id, label: `${r.alat?.nama || 'unit'} (${r.user?.full_name || 'santri'})` })}
                                            >
                                                <XCircle size={15} aria-hidden="true" /> Tolak
                                            </Button>
                                            <Button
                                                size="sm"
                                                className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                                                onClick={() => setPendingAction({ kind: 'approve', id: r.id, label: `${r.alat?.nama || 'unit'} (${r.user?.full_name || 'santri'})` })}
                                            >
                                                <CheckCircle2 size={15} aria-hidden="true" /> Setujui
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="rounded-2xl bg-white border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500">
                            Tidak ada permohonan peminjaman menunggu persetujuan.
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'active' && (
                <div className="space-y-4">
                    {isLoadingActive ? (
                        <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
                    ) : (
                        <>
                            <div className="md:hidden space-y-2.5">
                                {activeBorrows?.data && activeBorrows.data.length > 0 ? (
                                    activeBorrows.data.map((b) => (
                                        <div key={b.id} className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <UserAvatar src={b.user?.avatar_url} name={b.user?.full_name} size="sm" />
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-bold text-sm text-slate-900 truncate">{b.alat?.nama}</p>
                                                    <p className="text-xs text-slate-500 truncate">{b.user?.full_name}</p>
                                                </div>
                                            </div>
                                            <p className="text-xs text-rose-600 font-semibold">
                                                Batas kembali: {format(new Date(b.estimasi_kembali), 'dd MMM HH:mm', { locale: id })}
                                            </p>
                                            {canManage && (
                                                <Button
                                                    size="sm"
                                                    onClick={() => setPendingAction({ kind: 'return', id: b.id, label: `${b.alat?.nama || 'unit'} (${b.user?.full_name || 'santri'})` })}
                                                    className="w-full rounded-xl bg-brand-600 text-white hover:bg-brand-700"
                                                >
                                                    <CheckCircle2 size={15} aria-hidden="true" /> Konfirmasi Kembali
                                                </Button>
                                            )}
                                        </div>
                                    ))
                                ) : (
                                    <div className="rounded-2xl bg-white border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                                        Belum ada unit yang sedang dipinjam keluar.
                                    </div>
                                )}
                            </div>
                            <div className="hidden md:block bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-xs">
                                <div className="overflow-x-auto w-full">
                                    <table className="w-full min-w-[540px] text-left border-collapse">
                                        <thead className="bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-wider text-slate-500">Peminjam</th>
                                                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-wider text-slate-500">Info Unit</th>
                                                <th className="px-5 py-3.5 font-bold text-xs uppercase tracking-wider text-slate-500 text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {activeBorrows?.data?.map((b) => (
                                                <tr key={b.id} className="hover:bg-brand-50/30 transition-colors">
                                                    <td className="px-5 py-4">
                                                        <div className="flex items-center gap-2.5">
                                                            <UserAvatar src={b.user?.avatar_url} name={b.user?.full_name} size="sm" />
                                                            <span className="font-bold text-slate-700 text-sm">{b.user?.full_name}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <p className="font-bold text-slate-900 text-sm">{b.alat?.nama}</p>
                                                        <p className="text-xs text-rose-600 font-semibold">Batas: {format(new Date(b.estimasi_kembali), 'dd MMM HH:mm', { locale: id })}</p>
                                                    </td>
                                                    <td className="px-5 py-4 text-right">
                                                        {canManage && (
                                                            <Button
                                                                size="sm"
                                                                onClick={() => setPendingAction({ kind: 'return', id: b.id, label: `${b.alat?.nama || 'unit'} (${b.user?.full_name || 'santri'})` })}
                                                                className="rounded-lg bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                                                            >
                                                                Konfirmasi Kembali
                                                            </Button>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                            {(!activeBorrows?.data || activeBorrows.data.length === 0) && (
                                                <tr><td colSpan={3} className="px-6 py-14 text-center text-slate-500 text-sm font-medium">Belum ada unit yang sedang dipinjam keluar.</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            <ConfirmDialog
                isOpen={!!pendingAction}
                onClose={() => setPendingAction(null)}
                onConfirm={executePendingAction}
                isLoading={isActing}
                tone={pendingAction?.kind === 'reject' ? 'danger' : 'brand'}
                requireReason={pendingAction?.kind === 'reject'}
                reasonLabel="Alasan Penolakan"
                title={
                    pendingAction?.kind === 'approve' ? 'Setujui Peminjaman?' :
                    pendingAction?.kind === 'reject' ? 'Tolak Peminjaman?' :
                    'Konfirmasi Unit Kembali?'
                }
                description={pendingAction ? `Unit: ${pendingAction.label}` : undefined}
                confirmLabel={
                    pendingAction?.kind === 'approve' ? 'Ya, Setujui' :
                    pendingAction?.kind === 'reject' ? 'Tolak Pengajuan' :
                    'Sudah Kembali'
                }
            />
        </div>
    )
}
