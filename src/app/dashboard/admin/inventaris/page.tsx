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
    Upload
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
    is_enabled: boolean
    is_available: boolean
}

type BorrowRecord = {
    id: string
    estimasi_kembali: string
    alat?: { nama: string } | null
    user?: { full_name?: string | null } | null
}

type ImportResult = { imported: unknown[]; errors: { row: number; error: string }[] }

type PendingAction =
    | { kind: 'approve' | 'return' | 'delete'; id: string; label: string }
    | { kind: 'reject'; id: string; label: string }

export default function AdminInventarisPage() {
    const { user, hasAnyPermission } = useAuthStore()
    const canManage = user?.baseRole === 'admin' || hasAnyPermission('staf_alat')

    // Data Fetching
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
    const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
    const [isActing, setIsActing] = useState(false)
    const [itemForm, setItemForm] = useState({
        nama: '',
        kategori: '',
        serial_number: '',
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
            setItemForm({ nama: '', kategori: kategoriOptions[0]?.nama || '', serial_number: '', is_enabled: true })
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
            alert(getApiErrorMessage(err, 'Gagal import data'))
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
                        <Camera size={18} />
                    </div>
                    <div>
                        <p className="font-bold text-slate-800 leading-none">{row.original.nama}</p>
                        <p className="text-xs sm:text-[10px] text-slate-400 font-mono mt-1 uppercase">SN: {row.original.serial_number || '-'}</p>
                    </div>
                </div>
            )
        },
        { accessorKey: 'kategori', header: 'Kategori' },
        {
            id: 'stok',
            header: 'Stok Siap',
            cell: ({ row }) => (
                <span className={`font-mono text-xs sm:text-[11px] font-black ${
                    (row.original.jumlah_tersedia ?? 0) > 0 ? 'text-emerald-600' : 'text-rose-500'
                }`}>
                    {row.original.jumlah_tersedia ?? row.original.jumlah ?? 0}/{row.original.jumlah ?? 1}
                </span>
            )
        },
        {
            accessorKey: 'is_available',
            header: 'Status',
            cell: ({ row }) => (
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs sm:text-[10px] font-black uppercase tracking-widest border ${
                    row.original.is_available
                    ? 'bg-brand-100 text-brand-700 border-brand-200'
                    : 'bg-amber-100 text-amber-700 border-amber-200'
                }`}>
                    {!row.original.is_enabled ? 'Nonaktif' : row.original.is_available ? 'Ready' : 'Pinjam'}
                </span>
            )
        },
        ...(canManage ? [{
            id: 'actions',
            header: () => <div className="text-right">Aksi</div>,
            cell: ({ row }: { row: { original: InventoryItem } }) => (
                <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 hover:bg-brand-50 text-brand-600" onClick={() => {
                        setEditingItem(row.original)
                        setItemForm({
                            nama: row.original.nama,
                            kategori: row.original.kategori,
                            serial_number: row.original.serial_number || '',
                            is_enabled: row.original.is_enabled ?? row.original.is_available
                        })
                        setItemError(null)
                        setIsItemModalOpen(true)
                    }}>
                        <Edit2 size={14} />
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 hover:bg-rose-50 text-rose-600 border-rose-100"
                        onClick={() => setPendingAction({ kind: 'delete', id: row.original.id, label: row.original.nama })}
                        title="Alat dengan riwayat peminjaman/sewa akan diarsipkan, bukan dihapus total"
                    >
                        <Trash2 size={14} />
                    </Button>
                </div>
            )
        }] : [])
    ]

    return (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
            {/* Header Area */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="flex items-center gap-5">
                    <div className="w-16 h-16 rounded-3xl bg-brand-600 flex items-center justify-center text-white shadow-xl shadow-brand-900/10 border border-white/10">
                        <Box size={32} />
                    </div>
                    <div>
                        <h1 className="text-3xl font-black tracking-tight text-slate-900 uppercase leading-none">Pusat Kendali Alat</h1>
                        <p className="text-slate-500 font-medium mt-1">Kelola Aset Multimedia & Validasi Peminjaman Unit.</p>
                    </div>
                </div>
                {canManage && (
                    <>
                        <Button
                            onClick={() => { setEditingItem(null); setItemError(null); setItemForm({ nama: '', kategori: kategoriOptions[0]?.nama || '', serial_number: '', is_enabled: true }); setIsItemModalOpen(true); }}
                            className="h-14 px-8 rounded-2xl bg-slate-900 text-white font-black uppercase tracking-widest text-xs flex items-center gap-2 hover:bg-slate-800 transition-all shadow-xl"
                        >
                            <Plus size={18} /> Daftarkan Alat Baru
                        </Button>
                        <Button 
                            onClick={() => { setIsImportModalOpen(true); setImportResult(null); setImportFile(null); }}
                            variant="outline"
                            className="h-14 px-8 rounded-2xl border-slate-200 text-slate-700 font-black uppercase tracking-widest text-xs flex items-center gap-2 hover:bg-slate-50 transition-all"
                        >
                            <Upload size={18} /> Import Excel
                        </Button>
                    </>
                )}
            </div>

            {actionError && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                    {actionError}
                </div>
            )}

            {/* Quick Stats Grid */}
            <div className="grid md:grid-cols-3 gap-6">
                {[
                    { label: 'Menunggu Validasi', val: requests?.pagination?.total ?? requests?.data?.length ?? 0, icon: RefreshCw, color: 'text-amber-500', bg: 'bg-amber-50' },
                    { label: 'Unit Di Luar', val: activeBorrows?.pagination?.total ?? activeBorrows?.data?.length ?? 0, icon: ClipboardCheck, color: 'text-brand-500', bg: 'bg-brand-50' },
                    { label: 'Total Aset', val: catalog?.pagination?.total ?? catalog?.data?.length ?? 0, icon: HardDrive, color: 'text-brand-500', bg: 'bg-brand-50' },
                ].map((stat, i) => (
                    <div key={i} className="glass-panel p-8 rounded-[40px] flex items-center gap-6 border-white shadow-lg shadow-slate-200/50">
                        <div className={`p-4 rounded-3xl ${stat.bg} ${stat.color}`}>
                            <stat.icon size={28} />
                        </div>
                        <div>
                            <p className="text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{stat.label}</p>
                            <p className="text-3xl font-black text-slate-900">{stat.val}</p>
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-10">
                {/* Requests Table */}
                <div className="min-w-0 space-y-6">
                    <div className="flex items-center gap-4 px-2">
                        <h2 className="text-2xl font-black text-slate-900 tracking-tight uppercase">Permohonan Pinjam</h2>
                        <div className="h-[2px] flex-1 bg-slate-100"></div>
                        <Badge className="bg-amber-100 text-amber-700 border-amber-200 font-black">{requests?.pagination?.total ?? requests?.data?.length ?? 0} Baru</Badge>
                    </div>

                    <div className="space-y-4">
                        {isLoadingRequests ? (
                            <div className="h-40 rounded-[40px] bg-slate-100 animate-pulse"></div>
                        ) : requests && requests.data.length > 0 ? (
                            requests.data.map((r) => (
                                <div key={r.id} className="glass-panel p-6 rounded-[35px] border-amber-100 bg-amber-50/20 group hover:border-amber-300 transition-all">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 rounded-xl bg-white border border-amber-100 flex items-center justify-center text-amber-500">
                                                <Camera size={24} />
                                            </div>
                                            <div>
                                                <h4 className="font-black text-slate-800 uppercase text-sm tracking-tight">{r.alat?.nama}</h4>
                                                <p className="text-xs sm:text-[10px] font-bold text-slate-400 flex items-center gap-1"><User size={10}/> {r.user?.full_name}</p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest">Wajib Kembali</p>
                                            <p className="text-xs font-bold text-rose-500">{format(new Date(r.estimasi_kembali), 'dd MMM HH:mm', { locale: id })}</p>
                                        </div>
                                    </div>
                                    {canManage && (
                                        <div className="flex gap-3 mt-4">
                                            <Button
                                                onClick={() => setPendingAction({ kind: 'approve', id: r.id, label: r.alat?.nama || 'peminjaman ini' })}
                                                className="flex-1 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl h-11 font-black text-xs sm:text-[10px] uppercase tracking-widest gap-2 shadow-lg shadow-brand-500/10"
                                            >
                                                <CheckCircle2 size={16} /> Setujui & Berikan
                                            </Button>
                                            <Button
                                                onClick={() => setPendingAction({ kind: 'reject', id: r.id, label: r.alat?.nama || 'peminjaman ini' })}
                                                variant="outline"
                                                className="flex-1 border-rose-200 text-rose-600 hover:bg-rose-50 rounded-2xl h-11 font-black text-xs sm:text-[10px] uppercase tracking-widest gap-2"
                                            >
                                                <XCircle size={16} /> Tolak
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            ))
                        ) : (
                            <div className="py-20 text-center glass-panel rounded-[40px] border-dashed border-2 border-slate-100">
                                <p className="text-sm font-bold text-slate-300 uppercase tracking-widest">Tidak ada permohonan baru.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Active Loans Table */}
                <div className="min-w-0 space-y-6">
                    <div className="flex items-center gap-4 px-2">
                        <h2 className="text-2xl font-black text-slate-900 tracking-tight uppercase">Distribusi Unit Aktif</h2>
                        <div className="h-[2px] flex-1 bg-slate-100"></div>
                    </div>

                    <div className="glass-panel rounded-[40px] overflow-hidden border-white shadow-xl shadow-slate-200/50">
                        {isLoadingActive ? (
                            <div className="h-60 bg-white animate-pulse"></div>
                        ) : (
                            <div className="overflow-x-auto w-full">
                                <table className="w-full min-w-[600px] text-left border-collapse">
                                    <thead className="bg-slate-50">
                                        <tr>
                                            <th className="px-6 py-4 font-black text-xs sm:text-[10px] uppercase tracking-widest text-slate-400">Peminjam</th>
                                            <th className="px-6 py-4 font-black text-xs sm:text-[10px] uppercase tracking-widest text-slate-400">Info Unit</th>
                                            <th className="px-6 py-4 font-black text-xs sm:text-[10px] uppercase tracking-widest text-slate-400 text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {activeBorrows?.data?.map((b) => (
                                            <tr key={b.id} className="hover:bg-brand-50/50 transition-colors">
                                                <td className="px-6 py-5">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs">
                                                            {b.user?.full_name?.charAt(0)}
                                                        </div>
                                                        <span className="font-bold text-slate-700 text-sm">{b.user?.full_name}</span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-5">
                                                    <p className="font-bold text-slate-900 text-sm">{b.alat?.nama}</p>
                                                    <p className="text-xs sm:text-[10px] text-rose-500 font-bold uppercase">Batas: {format(new Date(b.estimasi_kembali), 'dd MMM HH:mm', { locale: id })}</p>
                                                </td>
                                                <td className="px-6 py-5 text-right">
                                                    {canManage && (
                                                        <Button
                                                            onClick={() => setPendingAction({ kind: 'return', id: b.id, label: `${b.alat?.nama || 'unit'} — ${b.user?.full_name || 'santri'}` })}
                                                            className="h-11 px-5 sm:h-8 sm:px-4 rounded-lg bg-brand-600 text-white text-xs sm:text-[9px] font-black uppercase tracking-widest hover:bg-brand-600 shadow-md"
                                                        >
                                                            Konfirmasi Kembali
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {(!activeBorrows?.data || activeBorrows.data.length === 0) && (
                                            <tr><td colSpan={3} className="px-6 py-20 text-center text-slate-300 italic text-sm font-medium">Belum ada unit yang dipinjam keluar.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Catalog Management Section */}
            <div className="space-y-6">
                 <div className="flex items-center gap-4 px-2">
                    <h2 className="text-2xl font-black text-slate-900 tracking-tight uppercase">Katalog Aset Utama</h2>
                    <div className="h-[2px] flex-1 bg-slate-100"></div>
                </div>
                <div className="glass-panel p-2 rounded-[40px] border-white shadow-2xl shadow-slate-200/50">
                    <DataTable columns={catalogColumns} data={catalog?.data || []} searchKey="nama" searchPlaceholder="Cari nama alat..." />
                </div>
            </div>

            {/* Modal Item */}
            <Modal
                isOpen={isItemModalOpen}
                onClose={() => { setIsItemModalOpen(false); setEditingItem(null); setItemError(null); }}
                title={editingItem ? 'Edit Aset Unit' : 'Daftarkan Barang Baru'}
                description="Masukkan detail spesifikasi unit alat multimedia baru ke database."
            >
                <form onSubmit={handleSaveItem} className="space-y-5 py-4">
                    {itemError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{itemError}</div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                        <Input label="Nama Unit/Alat" required value={itemForm.nama} onChange={e => setItemForm({...itemForm, nama: e.target.value})} />
                        <Select
                            label="Kategori"
                            value={itemForm.kategori}
                            onChange={e => setItemForm({...itemForm, kategori: e.target.value})}
                            options={kategoriOptions.map(k => ({ value: k.nama, label: k.nama }))}
                            placeholder={kategoriOptions.length === 0 ? 'Kamus kategori masih kosong' : 'Pilih kategori'}
                        />
                    </div>
                    <Input label="Nomer Seri (Serial Number)" value={itemForm.serial_number} onChange={e => setItemForm({...itemForm, serial_number: e.target.value})} />
                    <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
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
                    
                    <div className="flex justify-end gap-3 pt-6 border-t border-slate-50">
                         <Button type="button" variant="outline" className="rounded-xl h-12" onClick={() => setIsItemModalOpen(false)}>Batalkan</Button>
                         <Button type="submit" isLoading={submitting} className="bg-slate-900 text-white rounded-xl px-8 h-12 font-black uppercase tracking-widest text-xs sm:text-[10px] shadow-xl">
                             {editingItem ? 'Update Aset' : 'Simpan ke Katalog'}
                         </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Import */}
            <Modal isOpen={isImportModalOpen} onClose={() => setIsImportModalOpen(false)} title="Import Data Alat" size="lg">
                <form onSubmit={handleImport} className="space-y-6 py-4">
                    <div className="p-4 rounded-2xl bg-brand-50 border border-brand-100 text-brand-800 text-sm flex gap-3">
                        <AlertCircle size={18} className="shrink-0 mt-0.5" />
                        <span>
                            Upload file Excel/CSV dengan kolom: <strong>nama, kategori, serial_number, is_enabled, kondisi, lokasi_penyimpanan</strong>.
                            Kolom lama <strong>is_available</strong> tetap diterima sebagai alias.
                            Nilai <strong>kategori</strong> harus sudah ada di kamus kategori alat — baris dengan kategori asing ditolak.
                        </span>
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-bold text-slate-700">File Excel/CSV</label>
                        <input type="file" accept=".xlsx,.csv" className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-[16px] sm:text-sm" onChange={e => setImportFile(e.target.files?.[0] || null)} />
                        {importFile && <p className="text-xs text-slate-500">{importFile.name}</p>}
                    </div>
                    {importResult && (
                        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 text-sm space-y-1">
                            <p className="font-bold text-emerald-800">Import selesai!</p>
                            <p className="text-emerald-700">{importResult.imported?.length || 0} berhasil diimport</p>
                            {(importResult.errors?.length || 0) > 0 && (
                                <div className="mt-2 max-h-32 overflow-y-auto text-xs text-rose-600">
                                    {(importResult.errors || []).slice(0, 20).map((err, i) => (
                                        <div key={i}>Baris {err.row}: {err.error}</div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-50">
                        <Button type="button" variant="outline" className="rounded-xl h-12" onClick={() => setIsImportModalOpen(false)} disabled={importing}>Tutup</Button>
                        <Button type="submit" isLoading={importing} className="bg-brand-600 text-white rounded-xl px-8 h-12 font-black uppercase tracking-widest text-xs sm:text-[10px] shadow-xl">
                            <Upload size={16} className="mr-2" /> Import Sekarang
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

function Badge({ children, className }: { children: React.ReactNode, className?: string }) {
    return <span className={`inline-flex items-center px-4 py-1 rounded-xl text-xs sm:text-[10px] font-black uppercase tracking-widest border border-slate-100 ${className}`}>{children}</span>
}