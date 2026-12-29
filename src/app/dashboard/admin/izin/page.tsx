'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { DataTable } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import {
    Moon,
    Clock,
    MapPin,
    CheckCircle2,
    AlertCircle,
    Calendar,
    Activity,
    ShieldAlert,
} from 'lucide-react'
import { ColumnDef } from '@tanstack/react-table'
import type { LucideIcon } from 'lucide-react'
import type { ApiListResponse, IzinApi } from '@/types/api'

function getStatusBadgeInfo(status: IzinApi['status'], expired: boolean): { label: string; color: string; icon: LucideIcon } {
    if (status === 'pending') {
        return expired
            ? { label: 'Kedaluwarsa', color: 'bg-slate-100 text-slate-600 border-slate-200', icon: Clock }
            : { label: 'Menunggu', color: 'bg-amber-100 text-amber-700 border-amber-200', icon: Activity }
    }
    if (status === 'approved') {
        return expired
            ? { label: 'Selesai', color: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 }
            : { label: 'Izin Aktif', color: 'bg-brand-100 text-brand-700 border-brand-200', icon: CheckCircle2 }
    }
    if (status === 'rejected') {
        return { label: 'Ditolak', color: 'bg-rose-100 text-rose-700 border-rose-200', icon: AlertCircle }
    }
    return { label: status, color: 'bg-slate-100 text-slate-700 border-slate-200', icon: AlertCircle }
}

export default function GlobalIzinMonitorPage() {
    const { user } = useAuthStore()
    const isAdmin = user?.baseRole === 'admin'
    const { data: izinData, isLoading, error } = useApi<ApiListResponse<IzinApi>>('/izin?mode=management&limit=100', { immediate: isAdmin })
    const [nowMs] = useState(() => Date.now())

    if (!user) return null
    if (!isAdmin) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 animate-in fade-in duration-300">
                <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-500 flex items-center justify-center mb-4">
                    <ShieldAlert size={32} aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Akses Ditolak</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-2">
                    Halaman Monitor Izin Global hanya tersedia untuk Admin.
                </p>
                <Link href="/dashboard" className="mt-6">
                    <Button className="rounded-xl px-6">Kembali ke Dashboard</Button>
                </Link>
            </div>
        )
    }
    const allIzin = izinData?.data || []
    const isPastReturn = (item: IzinApi) => Boolean(item.estimasi_kembali && new Date(item.estimasi_kembali).getTime() < nowMs)
    const activeApprovedCount = allIzin.filter((i) => i.status === 'approved' && !isPastReturn(i)).length
    const activePendingCount = allIzin.filter((i) => i.status === 'pending' && !isPastReturn(i)).length

    const columns: ColumnDef<IzinApi>[] = [
        {
            accessorKey: 'user',
            header: 'Santri',
            filterFn: (row, _columnId, value) => {
                const name = row.original.user?.full_name || ''
                return name.toLowerCase().includes(String(value).toLowerCase())
            },
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <UserAvatar src={row.original.user?.avatar_url} name={row.original.user?.full_name} size="sm" />
                    <div className="min-w-0">
                        <p className="font-bold text-slate-800 leading-tight truncate">{row.original.user?.full_name || 'Santri'}</p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">{row.original.user?.nomor_induk || `ID: ${row.original.user?.id?.substring(0, 8) || '-'}`}</p>
                    </div>
                </div>
            ),
        },
        {
            accessorKey: 'jam_keluar',
            header: 'Waktu',
            cell: ({ row }) => {
                const jamKeluar = new Date(row.original.jam_keluar)
                const estimasiKembali = new Date(row.original.estimasi_kembali)

                return (
                    <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                            <Calendar size={13} className="text-brand-500 shrink-0" aria-hidden="true" />
                            {jamKeluar.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                            <Clock size={12} className="shrink-0" aria-hidden="true" />
                            {jamKeluar.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} - {estimasiKembali.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                    </div>
                )
            },
        },
        {
            accessorKey: 'tujuan',
            header: 'Tujuan & Alasan',
            cell: ({ row }) => (
                <div className="max-w-[260px]">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-brand-700 uppercase tracking-tight mb-0.5">
                        <MapPin size={12} className="shrink-0" aria-hidden="true" />
                        <span className="truncate">{row.original.tujuan}</span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {row.original.alasan}
                    </p>
                </div>
            ),
        },
        {
            accessorKey: 'status',
            header: 'Status Izin',
            cell: ({ row }) => {
                const s = getStatusBadgeInfo(row.original.status, isPastReturn(row.original))
                return (
                    <Badge className={`${s.color} border py-1 px-2.5 rounded-xl font-bold text-xs gap-1.5 inline-flex w-fit items-center`}>
                        <s.icon size={12} aria-hidden="true" />
                        {s.label}
                    </Badge>
                )
            },
        },
    ]

    return (
        <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="hidden sm:flex h-12 w-12 shrink-0 rounded-2xl bg-slate-900 items-center justify-center text-white shadow-xs">
                        <Moon size={22} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
                            Monitor Izin Global
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            Pemantauan seluruh pengajuan izin malam santri.
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-2 w-full sm:w-auto bg-white px-4 py-3 rounded-2xl border border-slate-200/80 shadow-xs divide-x divide-slate-200">
                    <div className="pr-4 text-center">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-none mb-1">Lembur Aktif</p>
                        <p className="text-xl sm:text-2xl font-bold text-brand-600 leading-none">{activeApprovedCount}</p>
                    </div>
                    <div className="pl-4 text-center">
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-none mb-1">Menunggu</p>
                        <p className="text-xl sm:text-2xl font-bold text-amber-600 leading-none">{activePendingCount}</p>
                    </div>
                </div>
            </div>

            {isLoading ? (
                <div className="flex flex-col justify-center items-center h-64 rounded-2xl bg-white border border-slate-200/80">
                    <div className="w-9 h-9 border-4 border-brand-100 border-t-brand-600 rounded-full animate-spin" role="status" aria-label="Memuat data izin"></div>
                    <p className="mt-3 text-slate-600 font-semibold text-xs">Memuat data izin...</p>
                </div>
            ) : error ? (
                <div className="flex flex-col justify-center items-center h-56 rounded-2xl bg-white border border-rose-200 text-center px-4">
                    <AlertCircle size={30} className="text-rose-500 mb-2" aria-hidden="true" />
                    <p className="text-sm font-semibold text-slate-700">Gagal memuat data izin malam</p>
                    <p className="text-xs text-slate-500 mt-1">{error}</p>
                </div>
            ) : (
                <DataTable
                    columns={columns}
                    data={allIzin}
                    searchKey="user"
                    searchPlaceholder="Cari nama santri..."
                    emptyMessage="Belum ada data pengajuan izin malam."
                    renderMobileCard={(item) => {
                        const jamKeluar = new Date(item.jam_keluar)
                        const estimasiKembali = new Date(item.estimasi_kembali)
                        const s = getStatusBadgeInfo(item.status, isPastReturn(item))
                        return (
                            <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <UserAvatar src={item.user?.avatar_url} name={item.user?.full_name} size="sm" />
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-slate-900 truncate leading-tight">
                                                {item.user?.full_name || 'Santri'}
                                            </p>
                                            <p className="text-xs text-slate-500 font-mono">
                                                {item.user?.nomor_induk || `ID: ${item.user?.id?.substring(0, 8) || '-'}`}
                                            </p>
                                        </div>
                                    </div>
                                    <Badge className={`${s.color} border py-1 px-2.5 rounded-xl font-bold text-xs gap-1 shrink-0 inline-flex items-center`}>
                                        <s.icon size={11} aria-hidden="true" />
                                        {s.label}
                                    </Badge>
                                </div>

                                <div className="rounded-xl bg-slate-50 px-3 py-2 space-y-1">
                                    <div className="flex items-center gap-1.5 text-xs font-bold text-brand-700 uppercase">
                                        <MapPin size={12} className="shrink-0" aria-hidden="true" />
                                        <span className="truncate">{item.tujuan}</span>
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed">{item.alasan}</p>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-medium">
                                    <span className="inline-flex items-center gap-1">
                                        <Calendar size={12} className="text-brand-500" aria-hidden="true" />
                                        {jamKeluar.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <Clock size={12} aria-hidden="true" />
                                        {jamKeluar.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} - {estimasiKembali.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                            </div>
                        )
                    }}
                />
            )}
        </div>
    )
}
