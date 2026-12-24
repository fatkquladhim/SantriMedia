'use client'

import { useEffect, useMemo, useState } from 'react'
import { useApi, invalidateCache } from '@/hooks/useApi'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { Button } from '@/components/ui/Button'
import { mapAlatFromApi, mapKondisiToLabel, mapSewaFromApi } from '@/features/staff-alat/lib/staffAlatTypes'
import type { Alat, Sewa } from '@/features/staff-alat/lib/staffAlatTypes'
import {
    calculateRentedCountForTool,
    calculateTotalRentedUnitsOnDashboard,
    daysBetween,
    formatRupiah,
} from '@/features/staff-alat/lib/staffAlatUtils'
import { Package, Clock, Wrench, TrendingUp, AlertTriangle, CheckCircle2, Eye, ChevronRight } from 'lucide-react'
import Image from 'next/image'
import type { ApiDataResponse } from '@/types/api'

interface DashboardTabProps {
    onNavigate: (tab: 'alat' | 'sewa') => void
}

export default function DashboardTab({ onNavigate }: DashboardTabProps) {
    const [viewImage, setViewImage] = useState<{ src: string; name: string } | null>(null)

    const { data: statsRes, isLoading: isLoadingStats, fetchData: fetchStats } = useApi<ApiDataResponse<{
        alat: Parameters<typeof mapAlatFromApi>[0][]
        sewa: Parameters<typeof mapSewaFromApi>[0][]
        uangAlat: number
    }>>('/staff-alat/dashboard/stats', { immediate: false })

    const alat: Alat[] = useMemo(() => (statsRes?.data?.alat || []).map(mapAlatFromApi), [statsRes])
    const sewa: Sewa[] = useMemo(() => (statsRes?.data?.sewa || []).map(mapSewaFromApi), [statsRes])
    const uangAlat = statsRes?.data?.uangAlat || 0

    const isLoading = isLoadingStats

    useEffect(() => {
        fetchStats()
    }, [fetchStats])

    const handleNavigate = (t: 'alat' | 'sewa') => {
        invalidateCache('/inventaris?limit=100')
        invalidateCache('/staff-alat/sewa?limit=100')
        invalidateCache('/inventaris/kategori')
        onNavigate(t)
    }

    const todayStr = new Date().toISOString().slice(0, 10)

    const stats = useMemo(() => {
        const totalAlat = alat.reduce((sum, a) => sum + (a.jumlah || 1), 0)
        const totalRentedUnits = calculateTotalRentedUnitsOnDashboard(sewa)
        const damagedAlat = alat.filter(
            (a) => a.kondisi === 'rusak_ringan' || a.kondisi === 'rusak_berat' || a.kondisi === 'maintenance' || a.kondisi === 'hilang'
        )
        const criticalSewa = sewa.filter((s) => {
            if (s.status === 'Lunas' || s.statusPengembalian === 'Sudah Mengembalikan') return false
            const daysLeft = daysBetween(todayStr, s.tanggalPengembalian)
            return daysLeft <= 1 || s.status === 'Terlambat'
        })
        const rentedAlatWithQty = alat
            .map((a) => ({ tool: a, rentedQty: calculateRentedCountForTool(a, sewa) }))
            .filter((item) => item.rentedQty > 0)
        return { totalAlat, totalRentedUnits, damagedAlat, criticalSewa, rentedAlatWithQty }
    }, [alat, sewa, todayStr])

    if (isLoading && alat.length === 0 && sewa.length === 0) {
        return (
            <div className="space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
                </div>
                <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
                    <Skeleton className="h-56 rounded-2xl" />
                    <Skeleton className="h-56 rounded-2xl" />
                </div>
            </div>
        )
    }

    const condStyles: Record<string, string> = {
        baik: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        rusak_ringan: 'bg-amber-50 text-amber-700 border-amber-200',
        rusak_berat: 'bg-rose-50 text-rose-700 border-rose-200',
        maintenance: 'bg-yellow-50 text-yellow-700 border-yellow-200',
        hilang: 'bg-brand-50 text-brand-700 border-brand-200',
    }

    const statCards = [
        { label: 'Total Inventaris', value: `${stats.totalAlat} Unit`, icon: Package, color: 'text-brand-600', bg: 'bg-brand-50' },
        { label: 'Sedang Disewa', value: `${stats.totalRentedUnits} Unit`, icon: Clock, color: 'text-purple-600', bg: 'bg-purple-50' },
        { label: 'Rusak / Servis', value: `${stats.damagedAlat.length} Unit`, icon: Wrench, color: 'text-amber-600', bg: 'bg-amber-50' },
        { label: 'Saldo Uang Alat', value: formatRupiah(uangAlat), icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    ]

    return (
        <div className="space-y-5 sm:space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {statCards.map((stat) => (
                    <Card key={stat.label} className="p-3.5 sm:p-5 rounded-2xl flex flex-col justify-between gap-2.5 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-500 leading-snug">{stat.label}</p>
                            <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${stat.bg} ${stat.color}`}>
                                <stat.icon size={16} aria-hidden="true" />
                            </div>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight tabular-nums leading-tight break-words">
                            {stat.value}
                        </p>
                    </Card>
                ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
                <Card className="p-4 sm:p-5 rounded-2xl flex flex-col">
                    <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                        <div className="flex items-center gap-2 min-w-0">
                            <AlertTriangle size={18} className="text-amber-500 shrink-0" aria-hidden="true" />
                            <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">Deadline &amp; Keterlambatan</h3>
                        </div>
                        {stats.criticalSewa.length > 0 && (
                            <Badge variant="warning" className="shrink-0">{stats.criticalSewa.length}</Badge>
                        )}
                    </div>
                    <div className="flex-1 overflow-y-auto max-h-[320px] space-y-2.5 pr-1">
                        {stats.criticalSewa.length === 0 ? (
                            <div className="flex flex-col items-center justify-center text-center py-8">
                                <CheckCircle2 size={32} className="text-emerald-500 mb-2" aria-hidden="true" />
                                <p className="text-sm font-semibold text-slate-700">Semua aman</p>
                                <p className="text-xs text-slate-500 mt-0.5">Tidak ada penyewa yang mendekati deadline atau terlambat.</p>
                            </div>
                        ) : (
                            stats.criticalSewa.map((s) => {
                                const daysLeft = daysBetween(todayStr, s.tanggalPengembalian)
                                const isOverdue = daysLeft < 0 || s.status === 'Terlambat'
                                const barang = (s.items || []).map((i) => i.namaAlat || i.alat?.nama || '(alat terhapus)').join(', ')
                                return (
                                    <div
                                        key={s.id}
                                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                                            isOverdue ? 'bg-rose-50/70 border-rose-200' : 'bg-amber-50/70 border-amber-200'
                                        }`}
                                    >
                                        <div className="space-y-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-semibold text-sm text-slate-900">{s.namaPenyewa}</span>
                                                <Badge variant={isOverdue ? 'error' : 'warning'} className="text-[11px] font-semibold">
                                                    {isOverdue ? 'Terlambat' : 'Segera Kembali'}
                                                </Badge>
                                            </div>
                                            <p className="text-xs text-slate-600 line-clamp-1">Barang: <span className="font-medium text-slate-800">{barang}</span></p>
                                            <p className="text-xs font-mono text-slate-500">
                                                Batas: {s.tanggalPengembalian} ({isOverdue ? `Terlambat ${Math.abs(daysLeft)} hari` : 'Hari ini / Besok'})
                                            </p>
                                        </div>
                                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 shrink-0">
                                            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">{formatRupiah(s.hargaSewa)}</span>
                                            <button
                                                type="button"
                                                onClick={() => onNavigate('sewa')}
                                                className="text-xs font-semibold text-brand-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                            >
                                                Lihat detail <ChevronRight size={13} aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                )
                            })
                        )}
                    </div>
                </Card>

                <Card className="p-4 sm:p-5 rounded-2xl flex flex-col">
                    <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                        <div className="flex items-center gap-2 min-w-0">
                            <Clock size={18} className="text-purple-500 shrink-0" aria-hidden="true" />
                            <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">Alat Sedang Disewa</h3>
                        </div>
                        <Badge className="bg-purple-50 text-purple-700 border-purple-200 font-semibold shrink-0">{stats.totalRentedUnits} Unit</Badge>
                    </div>
                    <div className="flex-1 overflow-y-auto max-h-[320px] space-y-2.5 pr-1">
                        {stats.rentedAlatWithQty.length === 0 ? (
                            <div className="flex flex-col items-center justify-center text-center py-8">
                                <Package size={32} className="text-slate-300 mb-2" aria-hidden="true" />
                                <p className="text-sm font-semibold text-slate-700">Semua unit tersedia</p>
                                <p className="text-xs text-slate-500 mt-0.5">Tidak ada alat yang sedang disewa pihak luar saat ini.</p>
                            </div>
                        ) : (
                            stats.rentedAlatWithQty.map(({ tool: a, rentedQty }) => {
                                const matchedSewa = sewa.filter((s) => (s.items || []).some((i) => i.alatId === a.id))
                                const renterNames = Array.from(new Set(matchedSewa.map((s) => s.namaPenyewa))).join(', ')
                                const nearestReturn = matchedSewa.length > 0
                                    ? matchedSewa.map((s) => s.tanggalPengembalian).sort()[0]
                                    : '-'
                                return (
                                    <div
                                        key={a.id}
                                        className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            {a.gambar ? (
                                                <div className="relative group shrink-0">
                                                    <Image
                                                        src={a.gambar}
                                                        alt={a.nama}
                                                        width={40}
                                                        height={40}
                                                        className="w-10 h-10 rounded-lg object-cover cursor-pointer"
                                                        onClick={() => setViewImage({ src: a.gambar as string, name: a.nama })}
                                                        referrerPolicy="no-referrer"
                                                        unoptimized
                                                    />
                                                    <div className="absolute inset-0 bg-black/40 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                                                        <Eye size={14} className="text-white" />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="w-10 h-10 rounded-lg bg-slate-200 flex items-center justify-center shrink-0">
                                                    <Package size={16} className="text-slate-400" />
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <h4 className="font-semibold text-sm text-slate-900 truncate">{a.nama}</h4>
                                                    <span className="text-[11px] font-mono font-bold bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded border border-purple-200 shrink-0">
                                                        {rentedQty} unit
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-600 truncate">
                                                    Penyewa: <span className="font-medium text-purple-700">{renterNames || 'Umum'}</span>
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex sm:flex-col items-center sm:items-end justify-between text-xs shrink-0 pl-[52px] sm:pl-0">
                                            <span className="text-slate-400">Batas kembali</span>
                                            <span className="font-bold font-mono text-amber-600">{nearestReturn}</span>
                                        </div>
                                    </div>
                                )
                            })
                        )}
                    </div>
                </Card>
            </div>

            <Card className="p-4 sm:p-5 rounded-2xl">
                <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                    <div className="flex items-center gap-2 min-w-0">
                        <Wrench size={18} className="text-amber-500 shrink-0" aria-hidden="true" />
                        <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">Alat Rusak, Perbaikan &amp; Hilang</h3>
                    </div>
                    <Button variant="link" size="sm" className="text-brand-600 font-semibold shrink-0 px-0 sm:px-2" onClick={() => handleNavigate('alat')}>
                        Lihat Alat <ChevronRight size={14} />
                    </Button>
                </div>
                {stats.damagedAlat.length === 0 ? (
                    <div className="py-8 flex flex-col items-center justify-center text-center">
                        <CheckCircle2 size={32} className="text-emerald-500 mb-2" aria-hidden="true" />
                        <p className="text-sm font-semibold text-slate-700">Semua unit dalam kondisi baik</p>
                        <p className="text-xs text-slate-500 mt-0.5">Tidak ada alat yang tercatat rusak, servis, atau hilang.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                        {stats.damagedAlat.map((a) => (
                            <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition-all flex items-start gap-3 min-w-0">
                                {a.gambar ? (
                                    <div className="relative group shrink-0">
                                        <Image
                                            src={a.gambar}
                                            alt={a.nama}
                                            width={48}
                                            height={48}
                                            className="w-12 h-12 rounded-lg object-cover cursor-pointer"
                                            onClick={() => setViewImage({ src: a.gambar as string, name: a.nama })}
                                            referrerPolicy="no-referrer"
                                            unoptimized
                                        />
                                        <div className="absolute inset-0 bg-black/40 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                                            <Eye size={14} className="text-white" />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="w-12 h-12 rounded-lg bg-slate-200 flex items-center justify-center shrink-0">
                                        <Package size={18} className="text-slate-400" />
                                    </div>
                                )}
                                <div className="min-w-0 space-y-1">
                                    <h4 className="font-semibold text-xs text-slate-900 truncate">{a.nama}</h4>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[11px] bg-white text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">{a.kategori}</span>
                                        <span className={`text-[11px] px-1.5 py-0.5 rounded font-semibold border ${condStyles[a.kondisi] || 'bg-slate-100 text-slate-600'}`}>
                                            {mapKondisiToLabel(a.kondisi)}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 truncate">{a.keterangan || 'Tanpa keterangan.'}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {viewImage && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setViewImage(null)}>
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs" />
                    <div className="relative bg-white rounded-2xl p-4 max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={viewImage.src} alt={viewImage.name} className="w-full max-h-[60vh] object-contain rounded-xl" />
                        <p className="text-sm font-bold text-slate-800 mt-3 text-center">{viewImage.name}</p>
                        <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => setViewImage(null)}>Tutup</Button>
                    </div>
                </div>
            )}
        </div>
    )
}
