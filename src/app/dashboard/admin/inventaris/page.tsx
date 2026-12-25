'use client'

import { useState } from 'react'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
import type { ApiDataResponse, ApiListResponse, KategoriAlatApi } from '@/types/api'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { DataTable } from '@/components/ui/DataTable'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { TabNav, useUrlTab, type TabItem } from '@/components/ui/TabNav'
import {
    Box,
    Plus,
    CheckCircle2,
    XCircle,
    RefreshCw,
    AlertCircle,
    Camera,
    HardDrive,
    User,
    ClipboardCheck,
    Trash2,
    Edit2,
    Upload,
    FileSpreadsheet,
    MapPin,
} from 'lucide-react'
import { ColumnDef } from '@tanstack/react-table'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'

type InventoryItem = {
    id: string
    nama: string
    kategori: string
    jumlah?: number | null
    jumlah_tersedia?: number | null
    serial_number: string | null
    lokasi_penyimpanan?: string | null
    is_enabled: boolean
    is_available: boolean
}

type BorrowRecord = {
    id: string
    estimasi_kembali: string
    alat?: { nama: string } | null
    user?: { full_name?: string | null; avatar_url?: string | null } | null
}

type ImportResult = { imported: unknown[]; errors: { row: number; error: string }[] }

type PendingAction =
    | { kind: 'approve' | 'return' | 'delete'; id: string; label: string }
    | { kind: 'reject'; id: string; label: string }

type AdminInventarisTab = 'requests' | 'active' | 'catalog'
const VALID_TABS: readonly AdminInventarisTab[] = ['requests', 'active', 'catalog']

export default function AdminInventarisPage() {
    const { user, hasAnyPermission } = useAuthStore()
    const canManage = user?.baseRole === 'admin' || hasAnyPermission('staf_alat')
    const [activeTab, switchTab] = useUrlTab<AdminInventarisTab>(VALID_TABS, 'requests')

    const { data: catalog, fetchData: fetchCatalog } = useApi<ApiListResponse<InventoryItem>>('/inventaris?limit=100', { immediate: true })
    const { data: requests, isLoading: isLoadingRequests, fetchData: fetchRequests } = useApi<ApiListResponse<BorrowRecord>>('/inventaris/pinjam?status=pending&limit=100', { immediate: true })
    const { data: activeBorrows, isLoading: isLoadingActive, fetchData: fetchActive } = useApi<ApiListResponse<BorrowRecord>>('/inventaris/pinjam?status=approved,terlambat&limit=100', { immediate: true })
    const { data: kategoriRes, fetchData: fetchKategori } = useApi<ApiDataResponse<{ kategori: KategoriAlatApi[] }>>('/inventaris/kategori', { immediate: true })

    const [isItemModalOpen, setIsItemModalOpen] = useState(false)
    const [isImportModalOpen, setIsImportModalOpen] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [importing, setImporting] = useState(false)
    const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
    const [itemError, setItemError] = useState<string | null>(null)
    const [actionError, setActionError] = useState<string | null>(null)
    const [importError, setImportError] = useState<string | null>(null)
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
    const [isActing, setIsActing] = useState(false)
    const [itemForm, setItemForm] = useState({
        nama: '',
        kategori: '',
        serial_number: '',
        lokasi_penyimpanan: '',
        is_enabled: true
    })
    const [importFile, setImportFile] = useState<File | null>(null)
    const [importResult, setImportResult] = useState<ImportResult | null>(null)

    const kategoriOptions = (kategoriRes?.data?.kategori || []).filter((k) => k.is_enabled)
    const refreshAll = () => {
        fetchCatalog()
        fetchRequests()
        fetchActive()
        fetchKategori()
    }

    const handleSaveItem = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!itemForm.nama.trim()) { setItemError('Nama alat wajib diisi'); return }
        if (!itemForm.kategori) { setItemError('Kategori wajib dipilih dari kamus kategori'); return }
        setSubmitting(true)
        setItemError(null)
        try {
            if (editingItem) {
                await apiFetch(`/inventaris/${editingItem.id}`, {
                    method: 'PUT',
                    body: JSON.stringify(itemForm)
                })
            } else {
                await apiFetch('/inventaris', {
                    method: 'POST',
                    body: JSON.stringify(itemForm)
                })
            }
            setIsItemModalOpen(false)
            setEditingItem(null)
            setItemForm({ nama: '', kategori: kategoriOptions[0]?.nama || '', serial_number: '', lokasi_penyimpanan: '', is_enabled: true })
            fetchCatalog()
        } catch (err) {
            setItemError(getApiErrorMessage(err, 'Gagal menyimpan alat'))
        } finally {
            setSubmitting(false)
        }
    }

    const runAction = async (action: PendingAction, reason?: string) => {
        setIsActing(true)
        setActionError(null)
        try {
            if (action.kind === 'approve') {
                await apiFetch(`/inventaris/pinjam/${action.id}/approve`, { method: 'PATCH' })
            } else if (action.kind === 'return') {
                await apiFetch(`/inventaris/pinjam/${action.id}/return`, { method: 'PATCH' })
            } else if (action.kind === 'reject') {
                await apiFetch(`/inventaris/pinjam/${action.id}/reject`, {
                    method: 'PATCH',
                    body: JSON.stringify({ catatan: reason })
                })
            } else {
                await apiFetch(`/inventaris/${action.id}`, { method: 'DELETE' })
            }
            setPendingAction(null)
            refreshAll()
        } catch (err) {
            setActionError(getApiErrorMessage(err, 'Aksi gagal dilakukan'))
            setPendingAction(null)
        } finally {
            setIsActing(false)
        }
    }

    const handleImport = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!importFile) return
        setImporting(true)
        setImportResult(null)
        setImportError(null)
        try {
            const formData = new FormData()
            formData.append('file', importFile)
            const res = await apiFetch<ApiDataResponse<ImportResult>>('/inventaris/import', {
                method: 'POST',
                body: formData,
            })
            setImportResult(res.data)
            fetchCatalog()
        } catch (err: unknown) {
            setImportError(getApiErrorMessage(err, 'Gagal mengimpor data alat.'))
        } finally {
            setImporting(false)
        }
    }

    const catalogColumns: ColumnDef<InventoryItem>[] = [
        {
            accessorKey: 'nama',
            header: 'Nama Alat',
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-brand-50 text-brand-600 border border-brand-100">
                        <Camera size={18} aria-hidden="true" />
                    </div>
                    <div>
                        <p className="font-bold text-slate-800 leading-none">{row.original.nama}</p>
                        <p className="text-xs sm:text-[10px] text-slate-500 font-mono mt-1 uppercase">SN: {row.original.serial_number || '-'}</p>
                    </div>
                </div>
            )
        },
        { accessorKey: 'kategori', header: 'Kategori' },
        {
            accessorKey: 'lokasi_penyimpanan',
            header: 'Lokasi Simpan',
            cell: ({ row }) => row.original.lokasi_penyimpanan ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <MapPin size={12} className="text-brand-600 shrink-0" aria-hidden="true" />
                    {row.original.lokasi_penyimpanan}
                </span>
            ) : <span className="text-xs text-slate-400">-</span>
        },
        {
            id: 'stok',
            header: 'Stok Siap',
            cell: ({ row }) => (
                <span className={`font-mono text-xs sm:text-[11px] font-black ${
                    (row.original.jumlah_tersedia ?? 0) > 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}>
                    {row.original.jumlah_tersedia ?? row.original.jumlah ?? 0}/{row.original.jumlah ?? 1}
                </span>
            )
        },
        {
            accessorKey: 'is_available',
            header: 'Status',
            cell: ({ row }) => (
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs sm:text-[10px] font-bold uppercase tracking-wider border ${
                    row.original.is_available
                    ? 'bg-brand-50 text-brand-700 border-brand-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                    {!row.original.is_enabled ? 'Nonaktif' : row.original.is_available ? 'Tersedia' : 'Dipinjam'}
                </span>
            )
        },
        ...(canManage ? [{
            id: 'actions',
            header: () => <div className="text-right">Aksi</div>,
            cell: ({ row }: { row: { original: InventoryItem } }) => (
                <div className="flex justify-end gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${row.original.nama}`}
                        className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 hover:bg-brand-50 text-brand-600"
                        onClick={() => {
                            setEditingItem(row.original)
                            setItemForm({
                                nama: row.original.nama,
                                kategori: row.original.kategori,
                                serial_number: row.original.serial_number || '',
                                lokasi_penyimpanan: row.original.lokasi_penyimpanan || '',
                                is_enabled: row.original.is_enabled ?? row.original.is_available
                            })
                            setItemError(null)
                            setIsItemModalOpen(true)
                        }}
                    >
                        <Edit2 size={14} aria-hidden="true" />
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Hapus ${row.original.nama}`}
                        className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 hover:bg-rose-50 text-rose-600 border-rose-100"
                        onClick={() => setPendingAction({ kind: 'delete', id: row.original.id, label: row.original.nama })}
                        title="Alat dengan riwayat peminjaman/sewa akan diarsipkan, bukan dihapus total"
                    >
                        <Trash2 size={14} aria-hidden="true" />
                    </Button>
                </div>
            )
        }] : [])
    ]

    const pendingCount = requests?.pagination?.total ?? requests?.data?.length ?? 0
    const activeCount = activeBorrows?.pagination?.total ?? activeBorrows?.data?.length ?? 0
    const catalogCount = catalog?.pagination?.total ?? catalog?.data?.length ?? 0

    const tabs: TabItem<AdminInventarisTab>[] = [
        { id: 'requests', label: 'Permohonan', icon: RefreshCw, badge: pendingCount },
        { id: 'active', label: 'Dipinjam', icon: ClipboardCheck, badge: activeCount },
        { id: 'catalog', label: 'Katalog', icon: HardDrive, badge: catalogCount },
    ]

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="hidden sm:flex h-12 w-12 shrink-0 rounded-2xl bg-brand-600 items-center justify-center text-white shadow-xs">
                        <Box size={24} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">Pusat Kendali Alat</h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Kelola aset multimedia dan validasi peminjaman unit.</p>
                    </div>
                </div>
                {canManage && (
                    <div className="flex flex-wrap gap-3">
                        <Button
                            onClick={() => {
                                setEditingItem(null)
                                setItemError(null)
                                setItemForm({ nama: '', kategori: kategoriOptions[0]?.nama || '', serial_number: '', lokasi_penyimpanan: '', is_enabled: true })
                                setIsItemModalOpen(true)
                            }}
                            className="h-11 px-5 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center gap-2 hover:bg-slate-800 transition-all shadow-xs"
                        >
                            <Plus size={18} aria-hidden="true" /> Daftarkan Alat Baru
                        </Button>
                        <Button
                            onClick={() => { setIsImportModalOpen(true); setImportResult(null); setImportError(null); setImportFile(null) }}
                            variant="outline"
                            className="h-11 px-5 rounded-xl border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 hover:bg-slate-50 transition-all"
                        >
                            <Upload size={18} aria-hidden="true" /> Import Excel
                        </Button>
                    </div>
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
                ariaLabel="Navigasi pusat kendali alat"
            />

            {activeTab === 'requests' && (
                <div className="space-y-4">
                    {isLoadingRequests ? (
                        <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
                    ) : requests && requests.data.length > 0 ? (
                        <div className="grid md:grid-cols-2 gap-4">
                            {requests.data.map((r) => (
                                <div key={r.id} className="bg-white p-4 sm:p-5 rounded-2xl border border-amber-200/80 shadow-xs">
                                    <div className="flex justify-between items-start gap-2 mb-4">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-11 h-11 shrink-0 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                                                <Camera size={22} aria-hidden="true" />
                                            </div>
                                            <div className="min-w-0">
                                                <h4 className="font-bold text-slate-800 text-sm truncate">{r.alat?.nama}</h4>
                                                <p className="text-xs font-semibold text-slate-500 flex items-center gap-1 mt-0.5 truncate"><User size={12} className="shrink-0" aria-hidden="true" /> <span className="truncate">{r.user?.full_name}</span></p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider">Wajib Kembali</p>
                                            <p className="text-xs font-bold text-rose-600">{format(new Date(r.estimasi_kembali), 'dd MMM HH:mm', { locale: id })}</p>
                                        </div>
                                    </div>
                                    {canManage && (
                                        <div className="flex gap-3 mt-4">
                                            <Button
                                                onClick={() => setPendingAction({ kind: 'approve', id: r.id, label: r.alat?.nama || 'peminjaman ini' })}
                                                className="flex-1 bg-brand-600 hover:bg-brand-700 text-white rounded-xl h-11 font-bold text-xs gap-2"
                                            >
                                                <CheckCircle2 size={16} aria-hidden="true" /> Setujui & Berikan
                                            </Button>
                                            <Button
                                                onClick={() => setPendingAction({ kind: 'reject', id: r.id, label: r.alat?.nama || 'peminjaman ini' })}
                                                variant="outline"
                                                className="flex-1 border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl h-11 font-bold text-xs gap-2"
                                            >
                                                <XCircle size={16} aria-hidden="true" /> Tolak
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="py-14 text-center bg-white/80 rounded-2xl border border-dashed border-slate-200">
                            <p className="text-sm font-semibold text-slate-500">Tidak ada permohonan peminjaman baru.</p>
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'active' && (
                <div>
                    {isLoadingActive ? (
                        <div className="h-60 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                    ) : (
                        <>
                            <div className="md:hidden space-y-2.5">
                                {activeBorrows?.data && activeBorrows.data.length > 0 ? (
                                    activeBorrows.data.map((b) => (
                                        <div key={b.id} className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-3">
                                            <div className="flex items-center gap-2.5">
                                                <UserAvatar src={b.user?.avatar_url} name={b.user?.full_name} size="sm" />
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-bold text-slate-900 text-sm truncate">{b.alat?.nama}</p>
                                                    <p className="text-xs text-slate-500 truncate">{b.user?.full_name}</p>
                                                </div>
                                            </div>
                                            <p className="text-xs text-rose-600 font-semibold">
                                                Batas kembali: {format(new Date(b.estimasi_kembali), 'dd MMM HH:mm', { locale: id })}
                                            </p>
                                            {canManage && (
                                                <Button
                                                    onClick={() => setPendingAction({ kind: 'return', id: b.id, label: `${b.alat?.nama || 'unit'} (${b.user?.full_name || 'santri'})` })}
                                                    className="w-full h-11 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                                                >
                                                    Konfirmasi Kembali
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
                                                                onClick={() => setPendingAction({ kind: 'return', id: b.id, label: `${b.alat?.nama || 'unit'} (${b.user?.full_name || 'santri'})` })}
                                                                className="h-9 px-4 rounded-lg bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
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

            {activeTab === 'catalog' && (
                <DataTable
                    columns={catalogColumns}
                    data={catalog?.data || []}
                    searchKey="nama"
                    searchPlaceholder="Cari nama alat..."
                    emptyMessage="Belum ada unit terdaftar di katalog."
                    renderMobileCard={(item) => (
                        <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="h-9 w-9 shrink-0 rounded-xl bg-brand-50 text-brand-600 border border-brand-100 flex items-center justify-center">
                                        <Camera size={16} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-900 truncate">{item.nama}</p>
                                        <p className="text-xs text-slate-500 font-mono uppercase">SN: {item.serial_number || '-'}</p>
                                    </div>
                                </div>
                                <span className={`inline-flex shrink-0 items-center px-2.5 py-1 rounded-full text-xs font-bold border ${
                                    item.is_available
                                        ? 'bg-brand-50 text-brand-700 border-brand-200'
                                        : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}>
                                    {!item.is_enabled ? 'Nonaktif' : item.is_available ? 'Tersedia' : 'Dipinjam'}
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                                <span className="font-semibold text-slate-700">{item.kategori}</span>
                                <span className={`font-mono font-bold ${(item.jumlah_tersedia ?? 0) > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                    Stok {item.jumlah_tersedia ?? item.jumlah ?? 0}/{item.jumlah ?? 1}
                                </span>
                                {item.lokasi_penyimpanan && (
                                    <span className="inline-flex items-center gap-1 text-slate-600">
                                        <MapPin size={12} className="text-brand-600 shrink-0" aria-hidden="true" />
                                        {item.lokasi_penyimpanan}
                                    </span>
                                )}
                            </div>

                            {canManage && (
                                <div className="flex gap-2 pt-2 border-t border-slate-100">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="flex-1 h-11 rounded-xl text-xs font-bold text-brand-600 hover:bg-brand-50 gap-1.5"
                                        onClick={() => {
                                            setEditingItem(item)
                                            setItemForm({
                                                nama: item.nama,
                                                kategori: item.kategori,
                                                serial_number: item.serial_number || '',
                                                lokasi_penyimpanan: item.lokasi_penyimpanan || '',
                                                is_enabled: item.is_enabled ?? item.is_available
                                            })
                                            setItemError(null)
                                            setIsItemModalOpen(true)
                                        }}
                                    >
                                        <Edit2 size={14} aria-hidden="true" /> Edit
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="flex-1 h-11 rounded-xl text-xs font-bold text-rose-600 border-rose-200 hover:bg-rose-50 gap-1.5"
                                        onClick={() => setPendingAction({ kind: 'delete', id: item.id, label: item.nama })}
                                    >
                                        <Trash2 size={14} aria-hidden="true" /> Hapus
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                />
            )}

            <Modal
                isOpen={isItemModalOpen}
                onClose={() => { setIsItemModalOpen(false); setEditingItem(null); setItemError(null) }}
                title={editingItem ? 'Edit Aset Unit' : 'Daftarkan Barang Baru'}
                description="Masukkan detail spesifikasi unit alat multimedia ke database."
            >
                <form onSubmit={handleSaveItem} className="space-y-5 py-2">
                    {itemError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{itemError}</div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="Nama Unit/Alat" required value={itemForm.nama} onChange={e => setItemForm({ ...itemForm, nama: e.target.value })} />
                        <Select
                            label="Kategori"
                            value={itemForm.kategori}
                            onChange={e => setItemForm({ ...itemForm, kategori: e.target.value })}
                            options={kategoriOptions.map(k => ({ value: k.nama, label: k.nama }))}
                            placeholder={kategoriOptions.length === 0 ? 'Kamus kategori masih kosong' : 'Pilih kategori'}
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="Nomor Seri (Serial Number)" value={itemForm.serial_number} onChange={e => setItemForm({ ...itemForm, serial_number: e.target.value })} />
                        <Input label="Lokasi Penyimpanan" placeholder="Contoh: Lemari Kamera A1" value={itemForm.lokasi_penyimpanan} onChange={e => setItemForm({ ...itemForm, lokasi_penyimpanan: e.target.value })} />
                    </div>
                    <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={itemForm.is_enabled}
                            onChange={e => setItemForm({ ...itemForm, is_enabled: e.target.checked })}
                            className="mt-1 h-4 w-4 accent-brand-600"
                        />
                        <span>
                            <span className="block text-sm font-bold text-slate-800">Aktif untuk peminjaman</span>
                            <span className="block text-xs text-slate-500">Jika dimatikan, stok tetap tercatat dan unit yang sedang dipinjam tetap dapat dikembalikan.</span>
                        </span>
                    </label>

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" className="rounded-xl" onClick={() => setIsItemModalOpen(false)}>Batalkan</Button>
                        <Button type="submit" isLoading={submitting} className="bg-slate-900 text-white rounded-xl px-6">
                            {editingItem ? 'Simpan Perubahan' : 'Simpan ke Katalog'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={isImportModalOpen} onClose={() => setIsImportModalOpen(false)} title="Import Data Alat" size="lg">
                <form onSubmit={handleImport} className="space-y-5 py-2">
                    <div className="p-4 rounded-xl bg-brand-50 border border-brand-100 text-brand-800 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex gap-3">
                            <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
                            <span>
                                Kolom didukung: <strong>Nama Alat, Kategori, Kondisi, Jumlah Total, Serial Number, Lokasi Penyimpanan, Keterangan</strong>.
                                Nilai <strong>Kategori</strong> harus terdaftar di kamus.
                            </span>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                                const { downloadAlatTemplateExcel } = await import('@/features/staff-alat/lib/excelService')
                                await downloadAlatTemplateExcel(kategoriOptions.map((k) => k.nama))
                            }}
                            className="shrink-0 gap-1.5 bg-white"
                        >
                            <FileSpreadsheet size={15} className="text-brand-600" aria-hidden="true" />
                            Unduh Template
                        </Button>
                    </div>
                    {importError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                            {importError}
                        </div>
                    )}
                    <div className="space-y-2">
                        <label htmlFor="import-excel-file" className="text-sm font-bold text-slate-700 block">File Excel/CSV</label>
                        <input id="import-excel-file" type="file" accept=".xlsx,.csv" className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-[16px] sm:text-sm" onChange={e => setImportFile(e.target.files?.[0] || null)} />
                        {importFile && <p className="text-xs text-slate-500">{importFile.name}</p>}
                    </div>
                    {importResult && (
                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm space-y-1">
                            <p className="font-bold text-emerald-800">Import selesai</p>
                            <p className="text-emerald-700">{importResult.imported?.length || 0} baris berhasil diimport</p>
                            {(importResult.errors?.length || 0) > 0 && (
                                <div className="mt-2 max-h-32 overflow-y-auto text-xs text-rose-600">
                                    {(importResult.errors || []).slice(0, 20).map((err, i) => (
                                        <div key={i}>Baris {err.row}: {err.error}</div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" className="rounded-xl" onClick={() => setIsImportModalOpen(false)} disabled={importing}>Tutup</Button>
                        <Button type="submit" isLoading={importing} className="bg-brand-600 text-white rounded-xl px-6">
                            <Upload size={16} className="mr-2" aria-hidden="true" /> Import Sekarang
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!pendingAction}
                title={
                    pendingAction?.kind === 'approve' ? `Setujui peminjaman "${pendingAction.label}"?`
                        : pendingAction?.kind === 'return' ? `Konfirmasi pengembalian "${pendingAction.label}"?`
                        : pendingAction?.kind === 'reject' ? `Tolak pengajuan "${pendingAction.label}"?`
                        : `Hapus alat "${pendingAction?.label ?? ''}"?`
                }
                description={
                    pendingAction?.kind === 'approve' ? 'Unit alat dicatat keluar dari stok siap pinjam. Santri harus mengembalinya sebelum batas waktu.'
                        : pendingAction?.kind === 'return' ? 'Pastikan kondisi fisik alat sudah dicek. Unit kembali tersedia untuk dipinjam.'
                        : pendingAction?.kind === 'reject' ? 'Alasan dikirim ke santri sebagai catatan penolakan.'
                        : 'Alat yang masih punya pengajuan aktif tidak akan dihapus. Kalau ada riwayat peminjaman atau sewa, data diarsipkan agar riwayat tetap terbaca.'
                }
                confirmLabel={
                    pendingAction?.kind === 'approve' ? 'Setujui'
                        : pendingAction?.kind === 'return' ? 'Konfirmasi Kembali'
                        : pendingAction?.kind === 'reject' ? 'Tolak Pengajuan'
                        : 'Hapus Alat'
                }
                tone={pendingAction?.kind === 'approve' || pendingAction?.kind === 'return' ? 'brand' : 'danger'}
                requireReason={pendingAction?.kind === 'reject'}
                reasonLabel="Alasan penolakan"
                isLoading={isActing}
                onConfirm={(reason) => { if (pendingAction) runAction(pendingAction, reason) }}
                onClose={() => setPendingAction(null)}
            />
        </div>
    )
}
