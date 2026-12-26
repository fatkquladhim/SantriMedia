'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useApi, invalidateCache } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import {
    Alat, HargaSewaItem, KategoriSewa,
    mapAlatFromApi, mapHargaFromApi, mapHargaToApi,
} from '@/features/staff-alat/lib/staffAlatTypes'
import { formatRupiah, getErrorMessage } from '@/features/staff-alat/lib/staffAlatUtils'
import {
    Tag, Plus, Edit2, Trash2, Search, Filter, Info,
    FileOutput, FileInput, CheckCircle2,
} from 'lucide-react'
import type { ApiListResponse } from '@/types/api'

interface TarifForm {
    namaAlat: string
    kategori: KategoriSewa
    jumlah: number
    harga: number
    alatId: string | null
}

const emptyForm: TarifForm = {
    namaAlat: '',
    kategori: 'Umum',
    jumlah: 1,
    harga: 0,
    alatId: null,
}

const LEGACY_ALAT_VALUE = '__legacy__'

export default function TarifTab() {
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedCategory, setSelectedCategory] = useState<'Semua' | KategoriSewa>('Semua')

    const [isFormOpen, setIsFormOpen] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [form, setForm] = useState<TarifForm>(emptyForm)
    const [submitting, setSubmitting] = useState(false)

    const [isImportOpen, setIsImportOpen] = useState(false)
    const [pendingImportItems, setPendingImportItems] = useState<{ namaAlat: string; kategori: 'Umum' | 'Paket Santri'; jumlah: number; harga: number }[]>([])
    const [importResult, setImportResult] = useState<string | null>(null)
    const excelInputRef = useRef<HTMLInputElement>(null)

    const [deleteTarget, setDeleteTarget] = useState<HargaSewaItem | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)

    const { data: hargaRes, isLoading: isLoadingHarga, error: hargaError, fetchData: fetchHarga } = useApi<ApiListResponse<Parameters<typeof mapHargaFromApi>[0]>>('/staff-alat/harga-sewa?limit=100', { immediate: false })
    const { data: alatRes, isLoading: isLoadingAlat, fetchData: fetchAlat } = useApi<ApiListResponse<Parameters<typeof mapAlatFromApi>[0]>>('/inventaris?limit=100', { immediate: false })

    const hargaSewaList: HargaSewaItem[] = useMemo(() => (hargaRes?.data || []).map(mapHargaFromApi), [hargaRes])
    const alatList: Alat[] = useMemo(() => {
        return (alatRes?.data || [])
            .map(mapAlatFromApi)
            .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
    }, [alatRes])

    useEffect(() => {
        fetchHarga()
        fetchAlat()
    }, [fetchHarga, fetchAlat])

    const handleRefresh = async () => {
        invalidateCache('/staff-alat/harga-sewa?limit=100')
        await fetchHarga()
    }

    const alatOptions = useMemo(() => {
        const opts = alatList.map((a) => ({
            value: a.id,
            label: `${a.nama} (${a.kategori})`,
        }))
        // Pertahankan nilai lama saat edit tarif legacy yang belum/tidak lagi tertaut ke inventaris.
        if (editingId && form.namaAlat && !alatList.some((a) => a.id === form.alatId)) {
            opts.unshift({
                value: form.alatId || LEGACY_ALAT_VALUE,
                label: `${form.namaAlat} (Data lama)`,
            })
        }
        return opts
    }, [alatList, editingId, form.alatId, form.namaAlat])

    const filteredList = useMemo(() => {
        return hargaSewaList.filter((item) => {
            const matchesSearch = item.namaAlat.toLowerCase().includes(searchTerm.toLowerCase())
            const matchesCategory = selectedCategory === 'Semua' || item.kategori === selectedCategory
            return matchesSearch && matchesCategory
        })
    }, [hargaSewaList, searchTerm, selectedCategory])

    const handleAlatSelect = (selectedId: string) => {
        const found = alatList.find((a) => a.id === selectedId)
        if (!found) return
        setForm((prev) => ({
            ...prev,
            alatId: found.id,
            namaAlat: found.nama,
        }))
    }

    const handleAddSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!form.alatId || !form.namaAlat.trim()) {
            setFormError('Pilih nama alat dari daftar inventaris')
            return
        }
        setSubmitting(true)
        setFormError(null)
        try {
            await apiFetch('/staff-alat/harga-sewa', {
                method: 'POST',
                body: JSON.stringify(mapHargaToApi(form)),
            })
            setIsFormOpen(false)
            await handleRefresh()
        } catch (err: unknown) {
            setFormError(getErrorMessage(err, 'Gagal menambah tarif'))
        } finally {
            setSubmitting(false)
        }
    }

    const openEditForm = (item: HargaSewaItem) => {
        setEditingId(item.id)
        setFormError(null)
        const matchedAlat = item.alatId
            ? alatList.find((a) => a.id === item.alatId)
            : alatList.find((a) => a.nama.trim().toLowerCase() === item.namaAlat.trim().toLowerCase())
        setForm({
            namaAlat: matchedAlat ? matchedAlat.nama : item.namaAlat,
            kategori: item.kategori,
            jumlah: item.jumlah || 1,
            harga: item.harga,
            alatId: matchedAlat ? matchedAlat.id : item.alatId,
        })
        setIsFormOpen(true)
    }

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!editingId) return
        if (!form.namaAlat.trim()) { setFormError('Pilih nama alat dari daftar inventaris'); return }
        setSubmitting(true)
        setFormError(null)
        try {
            await apiFetch(`/staff-alat/harga-sewa/${editingId}`, {
                method: 'PUT',
                body: JSON.stringify(mapHargaToApi({
                    ...form,
                    alatId: form.alatId === LEGACY_ALAT_VALUE ? null : form.alatId,
                })),
            })
            setIsFormOpen(false)
            await handleRefresh()
        } catch (err: unknown) {
            setFormError(getErrorMessage(err, 'Gagal mengupdate tarif'))
        } finally {
            setSubmitting(false)
        }
    }

    const confirmDelete = async () => {
        if (!deleteTarget) return
        setIsDeleting(true)
        try {
            await apiFetch(`/staff-alat/harga-sewa/${deleteTarget.id}`, { method: 'DELETE' })
            setDeleteTarget(null)
            await handleRefresh()
        } catch (err: unknown) {
            alert(getErrorMessage(err, 'Gagal menghapus tarif'))
        } finally {
            setIsDeleting(false)
        }
    }

    const handleExcelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        try {
            const { parseTarifFile } = await import('@/features/staff-alat/lib/excelService')
            const parsed = await parseTarifFile(file)
            if (parsed.length === 0) {
                alert('Tidak ada data tarif yang valid ditemukan dalam file Excel tersebut.')
                return
            }
            setPendingImportItems(parsed)
            setImportResult(null)
            setIsImportOpen(true)
        } catch (err: unknown) {
            alert(`Gagal membaca file Excel: ${getErrorMessage(err, 'Format tidak valid')}`)
        } finally {
            if (excelInputRef.current) excelInputRef.current.value = ''
        }
    }

    /**
     * Upsert per (nama alat + kategori): baris lama diperbarui lewat PUT, sisanya POST.
     * Mode "hapus semua lalu insert" dibuang karena menghapus tarif juga memutus
     * alat_id yang sudah tertaut ke inventaris_alat.
     */
    const handleConfirmImport = async () => {
        setSubmitting(true)
        setImportResult(null)
        try {
            const existing = new Map(
                hargaSewaList.map((h) => [`${h.namaAlat.trim().toLowerCase()}|${h.kategori}`, h.id])
            )
            let updated = 0
            let created = 0
            let failed = 0
            for (const item of pendingImportItems) {
                const key = `${item.namaAlat.trim().toLowerCase()}|${item.kategori}`
                const id = existing.get(key)
                const body = JSON.stringify(mapHargaToApi({
                    namaAlat: item.namaAlat.trim(),
                    kategori: item.kategori,
                    jumlah: item.jumlah,
                    harga: item.harga,
                }))
                try {
                    if (id) {
                        await apiFetch(`/staff-alat/harga-sewa/${id}`, { method: 'PUT', body })
                        updated += 1
                    } else {
                        await apiFetch('/staff-alat/harga-sewa', { method: 'POST', body })
                        created += 1
                    }
                } catch {
                    failed += 1
                }
            }
            setImportResult(
                `${created} tarif baru dibuat, ${updated} tarif lama diperbarui${failed > 0 ? `, ${failed} baris gagal` : ''}.`
            )
            setIsImportOpen(false)
            setPendingImportItems([])
            await handleRefresh()
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="space-y-5 sm:space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                        <Tag size={18} className="text-amber-500 shrink-0" aria-hidden="true" /> Tarif Harga Sewa Alat
                    </h2>
                    <p className="text-slate-500 text-xs sm:text-sm mt-0.5">Daftar tarif sewa alat kategori Umum dan Paket Santri.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" onClick={async () => {
                        const { downloadTarifExcel } = await import('@/features/staff-alat/lib/excelService')
                        await downloadTarifExcel(hargaSewaList)
                    }} tooltip="Ekspor seluruh tarif ke Excel (.xlsx)">
                        <FileOutput size={16} className="text-emerald-500" /> Ekspor .xlsx
                    </Button>
                    <input
                        ref={excelInputRef}
                        type="file"
                        accept=".xlsx, .csv"
                        onChange={handleExcelSelect}
                        className="hidden"
                    />
                    <Button variant="outline" onClick={() => excelInputRef.current?.click()} tooltip="Impor tarif dari file Excel (.xlsx / .csv)">
                        <FileInput size={16} className="text-brand-500" /> Impor Excel
                    </Button>
                    <Button onClick={() => { setEditingId(null); setForm(emptyForm); setFormError(null); setIsFormOpen(true) }} className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl">
                        <Plus size={16} /> Tambah Tarif Baru
                    </Button>
                </div>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs leading-relaxed text-amber-800">
                <Info size={18} className="text-amber-500 shrink-0 mt-0.5" />
                <div>
                    <span className="font-bold block text-amber-700 mb-0.5">Aturan Penghitungan Otomatis:</span>
                    Saat membuat transaksi penyewaan baru, memilih nama alat dan kategori akan otomatis mengisi harga sewa dan jumlah unit sesuai tarif di halaman ini.
                </div>
            </div>

            {importResult && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3 text-xs leading-relaxed text-emerald-800">
                    <span className="flex items-start gap-2">
                        <CheckCircle2 size={18} className="text-emerald-500 shrink-0 mt-0.5" />
                        <span className="font-bold">{importResult}</span>
                    </span>
                    <button type="button" onClick={() => setImportResult(null)} className="min-h-[44px] sm:min-h-0 px-2 text-xs sm:text-[10px] font-black uppercase tracking-widest text-emerald-700 hover:text-emerald-900 cursor-pointer">Tutup</button>
                </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                <Card className="col-span-2 sm:col-span-1 p-4 sm:p-5 rounded-2xl border-amber-200">
                    <p className="text-xs font-semibold text-slate-500">Total Master Tarif</p>
                    <p className="text-lg sm:text-2xl font-bold text-amber-600 mt-1">{hargaSewaList.length} Barang</p>
                </Card>
                <Card className="p-4 sm:p-5 rounded-2xl border-brand-200">
                    <p className="text-xs font-semibold text-slate-500">Kategori Umum</p>
                    <p className="text-lg sm:text-2xl font-bold text-brand-600 mt-1">{hargaSewaList.filter((h) => h.kategori === 'Umum').length} Item</p>
                </Card>
                <Card className="p-4 sm:p-5 rounded-2xl border-purple-200">
                    <p className="text-xs font-semibold text-slate-500">Paket Santri</p>
                    <p className="text-lg sm:text-2xl font-bold text-purple-600 mt-1">{hargaSewaList.filter((h) => h.kategori === 'Paket Santri').length} Item</p>
                </Card>
            </div>

            <Card className="p-4 sm:p-5 rounded-2xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100">
                    <div className="relative flex-1">
                        <Search size={16} className="absolute left-3.5 top-3.5 sm:top-3 text-slate-400" aria-hidden="true" />
                        <input
                            type="text"
                            aria-label="Cari tarif nama alat"
                            placeholder="Cari nama alat..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 h-11 sm:h-10 bg-slate-50 border border-slate-200 rounded-xl text-[16px] sm:text-sm focus-visible:outline-none focus-visible:border-amber-500"
                        />
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 flex items-center gap-1 shrink-0"><Filter size={14} /> Kategori:</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {(['Semua', 'Umum', 'Paket Santri'] as const).map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setSelectedCategory(cat)}
                                    className={`min-h-[40px] px-3.5 py-2 sm:min-h-0 sm:px-3 sm:py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                                        selectedCategory === cat ? 'bg-amber-500 text-white shadow-md' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                                    }`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Mobile Tariff Cards */}
                <div className="md:hidden space-y-2.5">
                    {isLoadingHarga && hargaSewaList.length === 0 ? (
                        <p className="p-6 text-center text-sm text-slate-400">Memuat data...</p>
                    ) : hargaError ? (
                        <p className="p-6 text-center text-sm text-rose-600 font-medium">Gagal memuat tarif: {hargaError}</p>
                    ) : filteredList.length === 0 ? (
                        <p className="p-6 text-center text-sm text-slate-400">Tidak ada tarif harga sewa yang cocok dengan pencarian.</p>
                    ) : (
                        filteredList.map((item) => (
                            <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-bold text-sm text-slate-900 break-words">{item.namaAlat}</p>
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                            <Badge className={item.kategori === 'Paket Santri' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-brand-100 text-brand-700 border-brand-200'}>
                                                {item.kategori}
                                            </Badge>
                                            <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-xs font-bold">{item.jumlah || 1} unit</span>
                                        </div>
                                    </div>
                                    <span className="font-mono text-sm font-black text-emerald-600 shrink-0">{formatRupiah(item.harga)}</span>
                                </div>
                                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                                    <Button variant="outline" size="sm" className="min-h-[40px] rounded-xl gap-1.5 text-brand-700 border-brand-200" onClick={() => openEditForm(item)}>
                                        <Edit2 size={14} aria-hidden="true" /> Edit
                                    </Button>
                                    <Button variant="outline" size="sm" className="min-h-[40px] rounded-xl gap-1.5 text-rose-600 border-rose-200" onClick={() => setDeleteTarget(item)}>
                                        <Trash2 size={14} aria-hidden="true" /> Hapus
                                    </Button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Desktop Tariff Table */}
                <div className="hidden md:block border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left border-collapse text-xs md:text-sm">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 font-black uppercase tracking-wider text-slate-500">
                                <th className="p-3">Nama Alat</th>
                                <th className="p-3">Kategori</th>
                                <th className="p-3 text-center">Jumlah Standard</th>
                                <th className="p-3 text-right">Harga Sewa</th>
                                <th className="p-3 text-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium">
                            {isLoadingHarga && hargaSewaList.length === 0 ? (
                                <tr><td colSpan={5} className="p-8 text-center text-slate-400">Memuat data...</td></tr>
                            ) : hargaError ? (
                                <tr><td colSpan={5} className="p-8 text-center text-rose-600 font-medium">Gagal memuat tarif: {hargaError}</td></tr>
                            ) : filteredList.length === 0 ? (
                                <tr><td colSpan={5} className="p-8 text-center text-slate-400">Tidak ada tarif harga sewa yang cocok dengan pencarian.</td></tr>
                            ) : (
                                filteredList.map((item) => (
                                    <tr key={item.id} className="hover:bg-amber-50/30 transition-colors">
                                        <td className="p-3 font-semibold text-slate-900">{item.namaAlat}</td>
                                        <td className="p-3">
                                            <Badge className={item.kategori === 'Paket Santri' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-brand-100 text-brand-700 border-brand-200'}>
                                                {item.kategori}
                                            </Badge>
                                        </td>
                                        <td className="p-3 text-center">
                                            <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded text-xs font-bold">{item.jumlah || 1} unit</span>
                                        </td>
                                        <td className="p-3 text-right font-mono text-emerald-600 font-bold">{formatRupiah(item.harga)}</td>
                                        <td className="p-3 text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                <Button variant="ghost" size="sm" className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 text-brand-600 hover:bg-brand-50" tooltip="Ubah Detail Tarif" onClick={() => openEditForm(item)}>
                                                    <Edit2 size={14} />
                                                </Button>
                                                <Button variant="ghost" size="sm" className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 text-rose-500 hover:bg-rose-50" tooltip="Hapus Tarif" onClick={() => setDeleteTarget(item)}>
                                                    <Trash2 size={14} />
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Modal
                isOpen={isFormOpen}
                onClose={() => setIsFormOpen(false)}
                title={editingId ? 'Ubah Tarif Harga Sewa' : 'Tambah Tarif Harga Sewa'}
                description="Tarif dipakai untuk auto-fill harga saat transaksi sewa baru."
            >
                <form onSubmit={editingId ? handleEditSubmit : handleAddSubmit} className="space-y-4 py-2">
                    {formError && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold leading-relaxed text-rose-700">
                            {formError}
                        </div>
                    )}
                    <Select
                        label="Nama Alat"
                        required
                        disabled={isLoadingAlat}
                        placeholder={isLoadingAlat ? 'Memuat daftar alat...' : 'Pilih alat dari inventaris...'}
                        value={form.alatId || (editingId && form.namaAlat ? LEGACY_ALAT_VALUE : '')}
                        onChange={(e) => handleAlatSelect(e.target.value)}
                        options={alatOptions}
                    />
                    {!isLoadingAlat && alatList.length === 0 && (
                        <p className="text-xs text-amber-700">
                            Belum ada data alat di inventaris. Tambahkan alat terlebih dahulu pada tab Data Alat.
                        </p>
                    )}
                    <Select
                        label="Kategori Tarif"
                        value={form.kategori}
                        onChange={(e) => setForm({ ...form, kategori: e.target.value as KategoriSewa })}
                        options={[
                            { value: 'Umum', label: 'Umum' },
                            { value: 'Paket Santri', label: 'Paket Santri' },
                        ]}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                            label="Jumlah Barang (Unit)"
                            type="number"
                            min={1}
                            required
                            value={form.jumlah === 0 ? '' : String(form.jumlah)}
                            onChange={(e) => {
                                const cleaned = e.target.value.replace(/\D/g, '')
                                setForm({ ...form, jumlah: cleaned ? Math.max(1, parseInt(cleaned, 10)) : 0 })
                            }}
                        />
                        <Input
                            label="Harga Sewa (Rp)"
                            type="text"
                            inputMode="numeric"
                            required
                            placeholder="Contoh: 100000"
                            value={form.harga === 0 ? '' : String(form.harga)}
                            onChange={(e) => {
                                const cleaned = e.target.value.replace(/\D/g, '')
                                setForm({ ...form, harga: cleaned ? parseInt(cleaned, 10) : 0 })
                            }}
                        />
                    </div>
                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>Batal</Button>
                        <Button type="submit" isLoading={submitting} disabled={!isLoadingAlat && alatList.length === 0 && !editingId} className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl">
                            {editingId ? 'Simpan Perubahan' : 'Simpan Tarif'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={isImportOpen}
                onClose={() => setIsImportOpen(false)}
                title="Konfirmasi Impor Data Tarif Excel"
                description="Data diimpor sebagai pembaruan, bukan penggantian total."
            >
                <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-brand-50 border border-brand-200 text-xs leading-relaxed text-brand-900">
                        Baris dengan <strong>nama alat + kategori</strong> yang sudah ada akan diperbarui harganya. Baris baru ditambahkan.
                        Tarif yang tidak disebut di file <strong>tidak dihapus</strong>, supaya tautan <code className="font-mono">alat_id</code> ke inventaris tetap utuh.
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs leading-relaxed text-emerald-800">
                        <span className="font-bold block text-emerald-700 mb-1 flex items-center gap-1.5">
                            <CheckCircle2 size={16} className="text-emerald-500" /> File Excel Terbaca
                        </span>
                        Ditemukan <strong className="text-emerald-900">{pendingImportItems.length} tarif</strong> dalam file yang diunggah.
                    </div>
                    {pendingImportItems.length > 0 && (
                        <div className="border border-slate-200 rounded-xl max-h-48 overflow-y-auto p-2 bg-slate-50 divide-y divide-slate-100 text-xs">
                            {pendingImportItems.slice(0, 5).map((item, i) => (
                                <div key={i} className="py-1.5 px-2 flex items-center justify-between">
                                    <span className="font-medium text-slate-800 truncate max-w-[180px]">{item.namaAlat}</span>
                                    <span className="font-mono text-emerald-600">{formatRupiah(item.harga)}</span>
                                </div>
                            ))}
                            {pendingImportItems.length > 5 && (
                                <div className="py-1 px-2 text-xs sm:text-[10px] text-slate-400 italic text-center">...dan {pendingImportItems.length - 5} item lainnya</div>
                            )}
                        </div>
                    )}
                    <div className="flex flex-col gap-2.5 pt-2">
                        <Button
                            onClick={handleConfirmImport}
                            isLoading={submitting}
                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                        >
                            Simpan Sebagai Pembaruan <span className="text-xs sm:text-[10px] opacity-75 font-mono">(Upsert)</span>
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setIsImportOpen(false)} className="w-full">Batal</Button>
                    </div>
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleteTarget}
                title={`Hapus tarif "${deleteTarget?.namaAlat ?? ''}"?`}
                description="Tarif yang dihapus tidak lagi dipakai untuk auto-fill harga sewa. Transaksi lama tetap menyimpan harganya sendiri."
                confirmLabel="Hapus Tarif"
                tone="danger"
                isLoading={isDeleting}
                onConfirm={confirmDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </div>
    )
}
