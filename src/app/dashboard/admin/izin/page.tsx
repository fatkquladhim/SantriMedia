'use client'

import { useApi } from '@/hooks/useApi'
import { DataTable } from '@/components/ui/DataTable'
import { Badge } from '@/components/ui/Badge'
import { 
    Moon, 
    Clock, 
    User, 
    MapPin, 
    CheckCircle2, 
    AlertCircle, 
    Calendar,
    Activity
} from 'lucide-react'
import { ColumnDef } from '@tanstack/react-table'
import type { LucideIcon } from 'lucide-react'
import type { ApiListResponse, IzinApi } from '@/types/api'

export default function GlobalIzinMonitorPage() {
    // Fetch ALL permits (admin view)
    const { data: izinData, isLoading } = useApi<ApiListResponse<IzinApi>>('/izin?mode=management', { immediate: true })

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
                    <div className="w-9 h-9 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold shadow-inner">
                        <User size={18} />
                    </div>
                    <div>
                        <p className="font-bold text-slate-800 leading-none">{row.original.user?.full_name}</p>
                        <p className="text-xs sm:text-[10px] text-slate-400 font-medium uppercase mt-1 tracking-tight">ID: {row.original.user?.id.substring(0, 8)}</p>
                    </div>
                </div>
            )
        },
        {
            accessorKey: 'jam_keluar',
            header: 'Waktu',
            cell: ({ row }) => {
                const jamKeluar = new Date(row.original.jam_keluar)
                const estimasiKembali = new Date(row.original.estimasi_kembali)

                return (
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                            <Calendar size={14} className="text-brand-500" />
                            {jamKeluar.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                        </div>
                        <div className="flex items-center gap-2 text-xs sm:text-[10px] text-slate-400 font-bold uppercase">
                            <Clock size={12} />
                            {jamKeluar.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} - {estimasiKembali.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                    </div>
                )
            }
        },
        {
            accessorKey: 'tujuan',
            header: 'Tujuan & Alasan',
            cell: ({ row }) => (
                <div className="max-w-[250px]">
                    <div className="flex items-center gap-1.5 text-xs font-black text-brand-700 uppercase tracking-tighter mb-1">
                        <MapPin size={12} />
                        {row.original.tujuan}
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed italic">
                        &quot;{row.original.alasan}&quot;
                    </p>
                </div>
            )
        },
        {
            accessorKey: 'status',
            header: 'Status Izin',
            cell: ({ row }) => {
                const status = row.original.status
                const config: Partial<Record<IzinApi['status'], { label: string; color: string; icon: LucideIcon }>> = {
                    pending: { label: 'Menunggu', color: 'bg-amber-100 text-amber-700 border-amber-200', icon: Activity },
                    approved: { label: 'IZIN AKTIF', color: 'bg-brand-100 text-brand-700 border-brand-200', icon: CheckCircle2 },
                    rejected: { label: 'DITOLAK', color: 'bg-rose-100 text-rose-700 border-rose-200', icon: AlertCircle },
                }
                const s = config[status] || { label: status, color: 'bg-slate-100', icon: AlertCircle }
                return (
                    <Badge className={`${s.color} border py-1.5 px-3 rounded-xl font-black text-xs sm:text-[10px] gap-2 flex w-fit uppercase tracking-widest`}>
                        <s.icon size={12} />
                        {s.label}
                    </Badge>
                )
            }
        }
    ]

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header Area */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="flex items-center gap-5">
                    <div className="w-16 h-16 rounded-3xl bg-slate-900 flex items-center justify-center text-white shadow-xl shadow-brand-900/10 border border-white/10">
                        <Moon size={32} />
                    </div>
                    <div>
                        <h1 className="text-3xl font-black tracking-tight text-slate-900">Monitor Izin Global</h1>
                        <p className="text-slate-500 font-medium">Pemantauan real-time seluruh santri yang lembur malam.</p>
                    </div>
                </div>
                
                <div className="flex gap-4">
                    <div className="glass-panel px-6 py-3 rounded-2xl flex items-center gap-4 border-white shadow-sm">
                        <div className="text-center">
                            <p className="text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Lembur Aktif</p>
                            <p className="text-2xl font-black text-brand-600 leading-none">
                                {izinData?.data?.filter((i) => i.status === 'approved').length || 0}
                            </p>
                        </div>
                        <div className="w-[1px] h-8 bg-slate-100"></div>
                        <div className="text-center">
                            <p className="text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">Menunggu</p>
                            <p className="text-2xl font-black text-amber-500 leading-none">
                                {izinData?.data?.filter((i) => i.status === 'pending').length || 0}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="glass-panel rounded-[40px] overflow-hidden border-white shadow-2xl shadow-slate-200/50">
                {isLoading ? (
                    <div className="flex flex-col justify-center items-center h-96 bg-white/50 backdrop-blur-sm">
                        <div className="w-12 h-12 border-4 border-brand-100 border-t-brand-600 rounded-full animate-spin"></div>
                        <p className="mt-4 text-brand-800 font-black uppercase tracking-widest text-xs">Memindai Database...</p>
                    </div>
                ) : (
                    <DataTable
                        columns={columns}
                        data={izinData?.data || []}
                        searchKey="user" 
                        searchPlaceholder="Cari nama santri..."
                    />
                )}
            </div>

            {/* Info Legend */}
            <div className="grid md:grid-cols-3 gap-6">
                 <div className="p-6 rounded-[30px] bg-white border border-slate-100 shadow-sm flex items-start gap-4">
                    <div className="p-3 rounded-2xl bg-amber-50 text-amber-600">
                        <Activity size={20} />
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-800 text-sm">Menunggu</h4>
                        <p className="text-xs text-slate-500 mt-1">Permohonan izin belum mendapatkan keputusan.</p>
                    </div>
                 </div>
                 <div className="p-6 rounded-[30px] bg-white border border-slate-100 shadow-sm flex items-start gap-4">
                    <div className="p-3 rounded-2xl bg-brand-50 text-brand-600">
                        <Clock size={20} />
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-800 text-sm">Disetujui</h4>
                        <p className="text-xs text-slate-500 mt-1">Permohonan izin telah disetujui.</p>
                    </div>
                 </div>
                 <div className="p-6 rounded-[30px] bg-white border border-slate-100 shadow-sm flex items-start gap-4">
                    <div className="p-3 rounded-2xl bg-brand-50 text-brand-600">
                        <CheckCircle2 size={20} />
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-800 text-sm">Ditolak</h4>
                        <p className="text-xs text-slate-500 mt-1">Permohonan izin tidak disetujui.</p>
                    </div>
                 </div>
            </div>
        </div>
    )
}