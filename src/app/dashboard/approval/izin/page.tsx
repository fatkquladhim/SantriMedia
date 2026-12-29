'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useApi } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { Check, X, Clock, FileText, RefreshCw, Calendar, CheckCircle2, History, AlertCircle } from 'lucide-react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import { ColumnDef } from '@tanstack/react-table'
import type { ApiListResponse, IzinApi } from '@/types/api'

export default function ApprovalIzinPage() {
    const { user, hasPermission } = useAuthStore()
    const { data: izinData, isLoading, error, fetchData } = useApi<ApiListResponse<IzinApi>>('/izin?mode=management&limit=100', { immediate: true })
    const [actionLoading, setActionLoading] = useState<string | null>(null)
    const [rejectTarget, setRejectTarget] = useState<IzinApi | null>(null)
    const [nowMs] = useState(() => Date.now())

    const isAdmin = user?.baseRole === 'admin'
    const canManageIzin = isAdmin || hasPermission('staf_kantor')

    const handleAction = async (id: string, action: 'approve' | 'reject', catatan?: string) => {
        setActionLoading(id)
        try {
            await apiFetch(`/izin/${id}/${action}`, { 
                method: 'PATCH',
                body: JSON.stringify({ catatan: catatan?.trim() || null })
            })
            fetchData()
            setRejectTarget(null)
        } catch (err) {
            console.error(err)
        } finally {
            setActionLoading(null)
        }
    }

    // Tampilkan skeleton selama store belum selesai hydrasi agar tidak berkedip "Akses Ditolak".
    if (!user) {
        return (
            <div className="space-y-6" aria-busy="true">
                <div className="h-28 rounded-2xl bg-slate-100 animate-pulse"></div>
                <div className="h-64 rounded-2xl bg-slate-100 animate-pulse"></div>
            </div>
        )
    }

    if (!canManageIzin) {
        return (
            <div className="flex flex-col items-center justify-center h-[70vh] text-center space-y-4">
                <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100">
                    <X size={40} aria-hidden="true" />
                </div>
                <h2 className="text-2xl font-black text-slate-800">Akses Ditolak</h2>
                <p className="text-slate-500 max-w-sm">Halaman ini hanya dapat diakses oleh Admin atau Staf Kantor Pesantren.</p>
                <Link href="/dashboard">
                    <Button className="rounded-xl px-8 bg-slate-800 text-white">Kembali ke Dashboard</Button>
                </Link>
            </div>
        )
    }

    const isExpired = (item: IzinApi) => Boolean(item.estimasi_kembali && new Date(item.estimasi_kembali).getTime() < nowMs)
    const pendingIzin = izinData?.data?.filter((i) => i.status === 'pending' && !isExpired(i)) || []
    const historyIzin = izinData?.data?.filter((i) =>
        i.status === 'approved' || i.status === 'rejected' || (i.status === 'pending' && isExpired(i))
    ) || []

    const getStatusVariant = (status: string) => {
        switch (status) {
            case 'approved': return 'success'
            case 'rejected': return 'error'
            default: return 'warning'
        }
    }

    const historyColumns: ColumnDef<IzinApi>[] = [
        {
            id: 'pendaftar',
            accessorKey: 'user.full_name',
            header: 'Pemohon',
            cell: ({ row }) => (
                <div className="flex items-center gap-2.5">
                    <UserAvatar src={row.original.user?.avatar_url} name={row.original.user?.full_name} size="sm" />
                    <div>
                        <p className="font-bold text-slate-800 leading-none">{row.original.user?.full_name}</p>
                        <p className="text-xs sm:text-[10px] text-slate-500 font-mono mt-1">
                            {row.original.user?.nomor_induk
                                ? (/^NIS/i.test(row.original.user.nomor_induk) ? row.original.user.nomor_induk : `NIS: ${row.original.user.nomor_induk}`)
                                : 'NIS: -'}
                        </p>
                    </div>
                </div>
            )
        },
        {
            accessorKey: 'alasan',
            header: 'Alasan',
            cell: ({ row }) => (
                <div className="flex items-center gap-2 max-w-[200px]">
                    <FileText size={14} className="text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="text-sm text-slate-600 truncate" title={row.getValue('alasan')}>{row.getValue('alasan')}</span>
                </div>
            )
        },
        {
            accessorKey: 'jam_keluar',
            header: 'Waktu / Tanggal',
            cell: ({ row }) => {
                const start = new Date(row.original.jam_keluar)
                const end = row.original.estimasi_kembali ? new Date(row.original.estimasi_kembali) : null
                return (
                    <div className="flex flex-col">
                        <div className="text-xs text-slate-600 font-bold flex items-center gap-1.5">
                            <Calendar size={12} className="text-brand-500" aria-hidden="true" />
                            {format(start, 'dd MMM yyyy', { locale: id })}
                        </div>
                        <div className="text-xs sm:text-[10px] text-brand-600 font-medium mt-1">
                            Mulai: {format(start, 'HH:mm')} - Selesai: {end ? format(end, 'HH:mm') : '?'}
                        </div>
                    </div>
                )
            }
        },
        {
            accessorKey: 'status',
            header: 'Keputusan',
            cell: ({ row }) => {
                const status: string = row.getValue('status')
                const expired = status === 'pending' && isExpired(row.original)
                return (
                    <Badge variant={expired ? 'outline' : getStatusVariant(status)} className="font-bold text-xs sm:text-[10px] uppercase tracking-wider px-2 rounded-lg">
                        {expired ? 'Kedaluwarsa' : status === 'approved' ? 'Disetujui' : status === 'rejected' ? 'Ditolak' : 'Menunggu'}
                    </Badge>
                )
            }
        }
    ]

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 h-full">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-800">Validasi Izin Malam</h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Tinjau dan proses permohonan izin santri atau staf.</p>
                </div>
                <Button
                    variant="outline"
                    onClick={() => fetchData()}
                    disabled={isLoading}
                    className="flex items-center gap-2 rounded-xl bg-white hover:bg-slate-50 shadow-xs border-slate-200 w-fit"
                >
                    <RefreshCw size={16} aria-hidden="true" className={isLoading ? 'animate-spin text-brand-600' : 'text-slate-500'} />
                    Muat Ulang Data
                </Button>
            </div>

            {error && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-3 shadow-sm">
                    <AlertCircle size={20} aria-hidden="true" />
                    <p className="text-sm font-medium">{error}</p>
                </div>
            )}

            <div className="grid gap-6 md:grid-cols-3">
                <div className="min-w-0 md:col-span-1 space-y-6">
                    <Card className="border-amber-200/80 bg-amber-50/40 shadow-sm overflow-hidden relative">
                        <CardHeader className="pb-4 border-b border-amber-200/50">
                            <CardTitle className="flex items-center gap-2 text-lg text-amber-900">
                                <Clock size={20} className="text-amber-600" aria-hidden="true" />
                                Antrean Persetujuan
                            </CardTitle>
                            <CardDescription className="text-amber-800/80 font-medium">
                                Tinjau alasan dan berikan keputusan.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="p-4 space-y-4 max-h-[600px] max-sm:max-h-none max-sm:overflow-visible overflow-y-auto custom-scrollbar">
                            {isLoading ? (
                                <div className="flex flex-col items-center justify-center py-10">
                                    <div className="w-8 h-8 border-4 border-amber-200 border-t-brand-500 rounded-full animate-spin mb-4" role="status" aria-label="Memuat antrean izin"></div>
                                    <p className="text-xs text-amber-700 font-medium">Memuat antrean izin...</p>
                                </div>
                            ) : pendingIzin.length > 0 ? (
                                pendingIzin.map((izin) => (
                                    <div key={izin.id} className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-sm flex flex-col">
                                        <div className="flex justify-between items-start gap-2 mb-2">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <UserAvatar src={izin.user?.avatar_url} name={izin.user?.full_name} size="sm" />
                                                <div className="min-w-0">
                                                    <div className="font-bold text-slate-800 leading-tight truncate">{izin.user?.full_name}</div>
                                                    <p className="text-xs sm:text-[10px] text-slate-500 font-mono mt-0.5">
                                                        {izin.user?.nomor_induk
                                                            ? (/^NIS/i.test(izin.user.nomor_induk) ? izin.user.nomor_induk : `NIS: ${izin.user.nomor_induk}`)
                                                            : 'NIS: -'}
                                                    </p>
                                                </div>
                                            </div>
                                            <Badge variant="warning" className="text-xs sm:text-[10px] h-5 bg-amber-50 text-amber-700 border-amber-200 shrink-0">
                                                Menunggu
                                            </Badge>
                                        </div>

                                        <div className="bg-amber-50/50 rounded-lg p-3 text-sm text-slate-700 border border-amber-100 mb-3 relative">
                                            <FileText size={14} className="absolute top-3 left-3 text-amber-500" aria-hidden="true" />
                                            <span className="pl-6 block line-clamp-3">{izin.alasan}</span>
                                        </div>

                                        <div className="flex flex-wrap items-center text-xs sm:text-[11px] text-slate-600 gap-2.5 font-bold mb-4 bg-slate-50 p-2 rounded-xl border border-slate-100">
                                            <div className="flex items-center gap-1.5">
                                                <Calendar size={13} className="text-brand-600" aria-hidden="true" />
                                                <span>{format(new Date(izin.jam_keluar), 'dd MMM yyyy')}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5 text-brand-700">
                                                <Clock size={13} aria-hidden="true" />
                                                <span>{format(new Date(izin.jam_keluar), 'HH:mm')} - {izin.estimasi_kembali ? format(new Date(izin.estimasi_kembali), 'HH:mm') : '?'}</span>
                                            </div>
                                        </div>

                                        {izin.user_id === user.id ? (
                                            <p className="mt-auto pt-3 border-t border-slate-100/80 text-xs font-semibold text-amber-700 text-center">
                                                Pengajuan milik Anda sendiri harus disetujui Staf Kantor / Admin lain.
                                            </p>
                                        ) : (
                                            <div className="flex items-center justify-between gap-2 mt-auto pt-3 border-t border-slate-100/80">
                                                <Button
                                                    variant="outline"
                                                    className="flex-1 h-11 sm:h-9 max-sm:text-xs border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-xl"
                                                    onClick={() => setRejectTarget(izin)}
                                                    disabled={actionLoading === izin.id}
                                                >
                                                    <X size={16} className="mr-1" aria-hidden="true" /> Tolak
                                                </Button>
                                                <Button
                                                    className="flex-1 h-11 sm:h-9 max-sm:text-xs bg-brand-600 hover:bg-brand-700 text-white rounded-xl shadow-sm whitespace-nowrap"
                                                    onClick={() => handleAction(izin.id, 'approve')}
                                                    isLoading={actionLoading === izin.id}
                                                >
                                                    <Check size={16} className="mr-1" aria-hidden="true" /> Setujui
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                ))
                            ) : (
                                <div className="flex flex-col items-center justify-center py-12 bg-white/70 rounded-2xl border border-dashed border-amber-200">
                                    <CheckCircle2 size={36} className="text-amber-500 mb-3" aria-hidden="true" />
                                    <p className="text-xs text-amber-800 font-semibold text-center">Semua permohonan izin telah diproses.</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="min-w-0 md:col-span-2 space-y-4">
                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        <div className="bg-white p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-2 border border-slate-200/80 shadow-xs">
                            <div>
                                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Disetujui</p>
                                <p className="text-2xl sm:text-3xl font-bold text-slate-800">{historyIzin.filter((i) => i.status === 'approved').length}</p>
                            </div>
                            <div className="p-2.5 sm:p-3 bg-brand-50 text-brand-600 rounded-xl shrink-0">
                                <Check size={20} aria-hidden="true" />
                            </div>
                        </div>
                        <div className="bg-white p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-2 border border-slate-200/80 shadow-xs">
                            <div>
                                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Riwayat</p>
                                <p className="text-2xl sm:text-3xl font-bold text-slate-800">{historyIzin.length}</p>
                            </div>
                            <div className="p-2.5 sm:p-3 bg-slate-100 text-slate-500 rounded-xl shrink-0">
                                <History size={20} aria-hidden="true" />
                            </div>
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="flex flex-col justify-center items-center h-64 rounded-2xl bg-white border border-slate-200/80">
                            <div className="w-9 h-9 border-4 border-slate-200 border-t-slate-400 rounded-full animate-spin" role="status" aria-label="Memuat riwayat izin"></div>
                            <p className="mt-3 text-slate-500 font-medium text-xs">Memuat riwayat izin...</p>
                        </div>
                    ) : (
                        <DataTable
                            columns={historyColumns}
                            data={historyIzin || []}
                            searchKey="pendaftar"
                            searchPlaceholder="Cari nama pemohon..."
                            emptyMessage="Belum ada riwayat izin malam."
                            renderMobileCard={(item) => {
                                const expired = item.status === 'pending' && isExpired(item)
                                const start = new Date(item.jam_keluar)
                                const end = item.estimasi_kembali ? new Date(item.estimasi_kembali) : null
                                return (
                                    <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <UserAvatar src={item.user?.avatar_url} name={item.user?.full_name} size="sm" />
                                                <div className="min-w-0">
                                                    <p className="text-sm font-bold text-slate-800 truncate">{item.user?.full_name}</p>
                                                    <p className="text-xs text-slate-500 font-mono">NIS: {item.user?.nomor_induk || '-'}</p>
                                                </div>
                                            </div>
                                            <Badge variant={expired ? 'outline' : getStatusVariant(item.status)} className="font-bold text-xs shrink-0">
                                                {expired ? 'Kedaluwarsa' : item.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-slate-600 line-clamp-2">{item.alasan}</p>
                                        <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                                            <span className="inline-flex items-center gap-1">
                                                <Calendar size={12} className="text-brand-500" aria-hidden="true" />
                                                {format(start, 'dd MMM yyyy', { locale: id })}
                                            </span>
                                            <span>{format(start, 'HH:mm')} - {end ? format(end, 'HH:mm') : '?'}</span>
                                        </div>
                                    </div>
                                )
                            }}
                        />
                    )}
                </div>
            </div>

            <ConfirmDialog
                isOpen={!!rejectTarget}
                title={`Tolak izin "${rejectTarget?.user?.full_name ?? ''}"?`}
                description="Permohonan akan berstatus ditolak dan santri yang bersangkutan mendapat notifikasinya."
                confirmLabel="Tolak Izin"
                tone="danger"
                optionalReason
                reasonLabel="Alasan penolakan"
                isLoading={!!rejectTarget && actionLoading === rejectTarget.id}
                onConfirm={(reason) => { if (rejectTarget) handleAction(rejectTarget.id, 'reject', reason) }}
                onClose={() => setRejectTarget(null)}
            />
        </div>
    )
}
