'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useApi, invalidateCache } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { KategoriAlatModal } from '@/features/staff-alat/components/KategoriAlatModal'
import {
    Alat,
    KondisiAlat,
    KONDISI_LABEL,
    KONDISI_LABEL_TO_VALUE,
    KategoriAlat,
    mapAlatFromApi,
    mapAlatToApi,
    mapKategoriFromApi,
    mapSewaFromApi,
    Sewa,
} from '@/features/staff-alat/lib/staffAlatTypes'
import {
    calculateRentedCountForTool,
    getToolStatus,
    getErrorMessage,
} from '@/features/staff-alat/lib/staffAlatUtils'
import {
    ArrowUpDown, Search, Plus, Download, Filter, Upload, Trash2, Edit2,
    Image as ImageIcon, FileSpreadsheet, Package, Eye, X, RefreshCw, Tags, Scale, CheckCircle2, AlertCircle, MapPin,
} from 'lucide-react'
import Image from 'next/image'
import type { ApiDataResponse, ApiListResponse, KategoriAlatApi, UploadApiResponse } from '@/types/api'

type SortField = 'nama' | 'kategori' | 'kondisi' | 'jumlah' | 'lokasi_penyimpanan'
type SortOrder = 'asc' | 'desc'

interface ParsedAlatPreviewItem {
    nama: string
    kategori: string
    kondisi: string
    jumlah: number
    serial_number: string
    lokasi_penyimpanan: string
    keterangan: string
}

/** Baris hasil RPC alat_stock_report() lewat GET /inventaris/stok-opname. */
interface OpnameRow {
    alat_id: string
    nama: string
    kategori: string
    jumlah: number
    hold_peminjaman: number
    hold_penyewaan: number
    tersedia_seharusnya: number
    tersedia_tersimpan: number
    selisih: number
    is_enabled: boolean
}

const IMAGE_PRESETS: { key: string; url: string }[] = [
    { key: 'kamera', url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=600&auto=format&fit=crop&q=80' },
    { key: 'canon', url: 'https://images.unsplash.com/photo-1502920917128-1da500764c6e?w=600&auto=format&fit=crop&q=80' },
    { key: 'camcorder', url: 'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?w=600&auto=format&fit=crop&q=80' },
    { key: 'mic', url: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=600&auto=format&fit=crop&q=80' },
    { key: 'tripod', url: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=600&auto=format&fit=crop&q=80' },
    { key: 'switcher', url: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?w=600&auto=format&fit=crop&q=80' },
    { key: 'laptop', url: 'https://images.unsplash.com/photo-1496181130204-755241524eab?w=600&auto=format&fit=crop&q=80' },
    { key: 'printer', url: 'https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=600&auto=format&fit=crop&q=80' },
]

interface AlatForm {
    nama: string
    kategori: string
    kondisi: KondisiAlat
    jumlah: number
    keterangan: string
    gambar: string
    serial_number: string
    lokasi_penyimpanan: string
    is_enabled: boolean
}

const emptyForm: AlatForm = {
    nama: '',
    kategori: '',
    kondisi: 'baik',
    jumlah: 1,
    keterangan: '',
    gambar: IMAGE_PRESETS[0].url,
    serial_number: '',
    lokasi_penyimpanan: '',
    is_enabled: true,
}

export default function DataAlatTab() {
    const [searchTerm, setSearchTerm] = useState('')
    const [filterKategori, setFilterKategori] = useState('Semua')
    const [filterKondisi, setFilterKondisi] = useState('Semua')
    const [sortField, setSortField] = useState<SortField>('nama')
    const [sortOrder, setSortOrder] = useState<SortOrder>('asc')

    const [isFormOpen, setIsFormOpen] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [form, setForm] = useState<AlatForm>(emptyForm)
    const [submitting, setSubmitting] = useState(false)
    const [customImageBase64, setCustomImageBase64] = useState('')

    const [isImportOpen, setIsImportOpen] = useState(false)
    const [parsedImportItems, setParsedImportItems] = useState<ParsedAlatPreviewItem[]>([])
    const [importFileName, setImportFileName] = useState('')
    const [isParsing, setIsParsing] = useState(false)
    const importInputRef = useRef<HTMLInputElement>(null)
    const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; message: string; details?: string[] } | null>(null)

    const [viewImage, setViewImage] = useState<{ src: string; name: string } | null>(null)

    const [deleteTarget, setDeleteTarget] = useState<Alat | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [isKategoriOpen, setIsKategoriOpen] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)

    const { data: alatRes, isLoading: isLoadingAlat, fetchData: fetchAlat } = useApi<ApiListResponse<Parameters<typeof mapAlatFromApi>[0]>>('/inventaris?limit=100', { immediate: false })
    const { data: kategoriRes, fetchData: fetchKategori } = useApi<ApiDataResponse<{ kategori: KategoriAlatApi[] }>>('/inventaris/kategori', { immediate: false })
    const { data: sewaRes, isLoading: isLoadingSewa, fetchData: fetchSewa } = useApi<ApiListResponse<Parameters<typeof mapSewaFromApi>[0]>>('/staff-alat/sewa?limit=100', { immediate: false })
    const { data: opnameRes, fetchData: fetchOpname } = useApi<ApiDataResponse<OpnameRow[]>>('/inventaris/stok-opname', { immediate: false })

    const alat: Alat[] = useMemo(() => (alatRes?.data || []).map(mapAlatFromApi), [alatRes])
    const sewa: Sewa[] = useMemo(() => (sewaRes?.data || []).map(mapSewaFromApi), [sewaRes])
    // Kamus kategori dikelola staff; hanya nama aktif yang boleh dipilih untuk alat baru.
    const kategoriAll: KategoriAlat[] = useMemo(
        () => (kategoriRes?.data?.kategori || []).map(mapKategoriFromApi),
        [kategoriRes]
    )
    const categories: string[] = useMemo(
        () => kategoriAll.filter((k) => k.is_enabled).map((k) => k.nama),
        [kategoriAll]
    )
    const editingAlat: Alat | null = useMemo(
        () => alat.find((a) => a.id === editingId) || null,
        [alat, editingId]
    )

    const isLoading = isLoadingAlat || isLoadingSewa

    useEffect(() => {
        fetchAlat()
        fetchKategori()
        fetchSewa()
        fetchOpname()
    }, [fetchAlat, fetchKategori, fetchSewa, fetchOpname])

    const handleRefresh = async () => {
        invalidateCache('/inventaris?limit=100')
        invalidateCache('/inventaris/kategori')
        invalidateCache('/staff-alat/sewa?limit=100')
        invalidateCache('/inventaris/stok-opname')
        await fetchAlat()
        await fetchKategori()
        await fetchSewa()
        await fetchOpname()
    }

    // Hanya alat yang stok tersimpannya tidak sama dengan hitungan transaksi.
    const stokDrift: OpnameRow[] = useMemo(
        () => (opnameRes?.data || []).filter((r) => r.selisih !== 0),
        [opnameRes]
    )

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
        } else {
            setSortField(field)
            setSortOrder('asc')
        }
    }

    const filteredAlat = useMemo(() => {
        return [...alat]
            .filter((item) => {
                const q = searchTerm.toLowerCase()
                const matchSearch = item.nama.toLowerCase().includes(q) ||
                    (item.keterangan || '').toLowerCase().includes(q) ||
                    (item.lokasi_penyimpanan || '').toLowerCase().includes(q) ||
                    (item.serial_number || '').toLowerCase().includes(q)
                const matchKategori = filterKategori === 'Semua' || item.kategori === filterKategori
                const matchKondisi = filterKondisi === 'Semua' || item.kondisi === filterKondisi
                return matchSearch && matchKategori && matchKondisi
            })
            .sort((a, b) => {
                let aVal: string | number = (a[sortField] ?? '') as string | number
                let bVal: string | number = (b[sortField] ?? '') as string | number
                if (typeof aVal === 'string') {
                    aVal = aVal.toLowerCase()
                    bVal = String(bVal).toLowerCase()
                }
                if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1
                if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1
                return 0
            })
    }, [alat, searchTerm, filterKategori, filterKondisi, sortField, sortOrder])

    const openAddForm = () => {
        setEditingId(null)
        setFormError(null)
        setForm({ ...emptyForm, kategori: categories[0] || '' })
        setCustomImageBase64('')
        setIsFormOpen(true)
    }

    const openEditForm = (item: Alat) => {
        setEditingId(item.id)
        setFormError(null)
        setForm({
            nama: item.nama,
            kategori: item.kategori,
            kondisi: item.kondisi,
            jumlah: item.jumlah || 1,
            keterangan: item.keterangan || '',
            gambar: item.gambar || '',
            serial_number: item.serial_number || '',
            lokasi_penyimpanan: item.lokasi_penyimpanan || '',
            is_enabled: item.is_enabled,
        })
        const isPreset = IMAGE_PRESETS.some((p) => p.url === item.gambar)
        setCustomImageBase64(item.gambar && !isPreset ? (item.gambar as string) : '')
        setIsFormOpen(true)
    }

    const processImageFile = (file: File) => {
        if (!file.type.startsWith('image/')) {
            setFormError('Hanya file gambar yang diperbolehkan!')
            return
        }
        const reader = new FileReader()
        reader.onload = (e) => {
            const base64 = e.target?.result as string
            setCustomImageBase64(base64)
            setForm((prev) => ({ ...prev, gambar: base64 }))
        }
        reader.readAsDataURL(file)
    }

    const uploadImage = async (base64OrUrl: string): Promise<string> => {
        if (!base64OrUrl) return ''
        if (base64OrUrl.startsWith('http') && !base64OrUrl.startsWith('data:')) return base64OrUrl
        const res = await fetch(base64OrUrl)
        const blob = await res.blob()
        const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : blob.type === 'image/gif' ? 'gif' : 'jpg'
        const file = new File([blob], `alat-upload.${ext}`, { type: blob.type || 'image/jpeg' })
        const formData = new FormData()
        formData.append('file', file)
        const uploadRes = await apiFetch<UploadApiResponse>('/upload/alat-image', { method: 'POST', body: formData })
        return uploadRes?.data?.url || base64OrUrl
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!form.nama.trim()) { setFormError('Nama alat wajib diisi'); return }
        if (!form.kategori.trim()) { setFormError('Kategori wajib dipilih dari kamus kategori'); return }
        setSubmitting(true)
        setFormError(null)
        try {
            const gambarUrl = form.gambar ? await uploadImage(form.gambar) : null
            const payload = mapAlatToApi({
                nama: form.nama,
                kategori: form.kategori.trim(),
                kondisi: form.kondisi,
                jumlah: form.jumlah,
                keterangan: form.keterangan,
                gambar: gambarUrl,
                serial_number: form.serial_number,
                lokasi_penyimpanan: form.lokasi_penyimpanan,
                is_enabled: form.is_enabled,
            })
            if (editingId) {
                await apiFetch(`/inventaris/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) })
            } else {
                await apiFetch('/inventaris', { method: 'POST', body: JSON.stringify(payload) })
            }
            setIsFormOpen(false)
            await handleRefresh()
        } catch (err: unknown) {
            setFormError(getErrorMessage(err, 'Gagal menyimpan alat'))
        } finally {
            setSubmitting(false)
        }
    }

    const confirmDelete = async () => {
        if (!deleteTarget) return
        setIsDeleting(true)
        try {
            await apiFetch(`/inventaris/${deleteTarget.id}`, { method: 'DELETE' })
            setDeleteTarget(null)
            setStatusNotice({ type: 'success', message: `Alat "${deleteTarget.nama}" berhasil dihapus.` })
            await handleRefresh()
        } catch (err: unknown) {
            setStatusNotice({ type: 'error', message: getErrorMessage(err, 'Gagal menghapus alat') })
            setDeleteTarget(null)
        } finally {
            setIsDeleting(false)
        }
    }

    const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (categories.length === 0) {
            setIsKategoriOpen(true)
            return
        }
        setImportFileName(file.name)
        setIsParsing(true)
        setStatusNotice(null)
        try {
            const { parseAlatFile } = await import('@/features/staff-alat/lib/excelService')
            const items = await parseAlatFile(file, categories[0])
            if (items.length === 0) {
                setStatusNotice({ type: 'error', message: 'Tidak ada data alat yang terbaca dari file tersebut.' })
            } else {
                setParsedImportItems(items)
                setIsImportOpen(true)
            }
        } catch (err) {
            console.error('Gagal membaca file:', err)
            setStatusNotice({
                type: 'error',
                message: `Gagal memproses file: ${getErrorMessage(err, 'Format tidak valid')}. Gunakan .xlsx, .csv, atau .docx.`,
            })
        } finally {
            setIsParsing(false)
            e.target.value = ''
        }
    }

    const handleConfirmImport = async () => {
        if (parsedImportItems.length === 0) return
        setSubmitting(true)
        let success = 0
        const rowErrors: string[] = []
        try {
            const categoryMap = new Map(categories.map((c) => [c.trim().toLowerCase(), c]))
            for (let i = 0; i < parsedImportItems.length; i++) {
                const item = parsedImportItems[i]
                const canonicalKat = categoryMap.get(item.kategori.trim().toLowerCase()) || item.kategori.trim()
                try {
                    await apiFetch('/inventaris', {
                        method: 'POST',
                        body: JSON.stringify(mapAlatToApi({
                            nama: item.nama,
                            kategori: canonicalKat,
                            kondisi: KONDISI_LABEL_TO_VALUE[item.kondisi] || 'baik',
                            jumlah: item.jumlah,
                            serial_number: item.serial_number || undefined,
                            lokasi_penyimpanan: item.lokasi_penyimpanan || undefined,
                            keterangan: item.keterangan || 'Hasil Impor Data',
                            gambar: IMAGE_PRESETS[0].url,
                        })),
                    })
                    success += 1
                } catch (err) {
                    rowErrors.push(`Baris ${i + 1} (${item.nama}): ${getErrorMessage(err, 'Gagal menyimpan')}`)
                }
            }
            setStatusNotice({
                type: rowErrors.length > 0 && success === 0 ? 'error' : 'success',
                message: `Berhasil mengimpor ${success} alat baru${rowErrors.length > 0 ? `, ${rowErrors.length} baris gagal` : ''}.`,
                details: rowErrors.length > 0 ? rowErrors : undefined,
            })
            setIsImportOpen(false)
            setParsedImportItems([])
            await handleRefresh()
        } finally {
            setSubmitting(false)
        }
    }

    const kondisiStyles: Record<string, string> = {
        baik: 'bg-emerald-100 text-emerald-700 border-emerald-200',
        rusak_ringan: 'bg-amber-100 text-amber-700 border-amber-200',
        rusak_berat: 'bg-rose-100 text-rose-700 border-rose-200',
        maintenance: 'bg-yellow-100 text-yellow-700 border-yellow-200',
        hilang: 'bg-brand-100 text-brand-700 border-brand-200',
    }

    const statusStyles: Record<string, string> = {
        'Tersedia': 'bg-emerald-100 text-emerald-700 border-emerald-200',
        'Disewa': 'bg-brand-100 text-brand-700 border-brand-200',
        'Dipakai': 'bg-purple-100 text-purple-700 border-purple-200',
        'Diperbaiki': 'bg-amber-100 text-amber-700 border-amber-200',
        'Tidak Ada/Rusak': 'bg-rose-100 text-rose-700 border-rose-200',
    }

    const kondisiOptions = (Object.keys(KONDISI_LABEL) as KondisiAlat[]).map((k) => ({
        value: k,
        label: KONDISI_LABEL[k],
    }))

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Data Alat Multimedia</h2>
                    <p className="text-slate-500 text-xs sm:text-sm mt-0.5">Kelola data inventaris, status, dan kondisi fisik peralatan.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <input
                        type="file"
                        ref={importInputRef}
                        onChange={handleImportFile}
                        accept=".xlsx, .csv, .docx, .doc"
                        className="hidden"
                    />
                    <Button
                        variant="outline"
                        onClick={() => importInputRef.current?.click()}
                        disabled={isParsing}
                        tooltip="Impor data dari file Word (.docx) atau Excel (.xlsx/.csv)"
                    >
                        {isParsing ? <RefreshCw size={16} className="animate-spin" /> : <Upload size={16} className="text-emerald-500" />}
                        {isParsing ? 'Memproses File...' : 'Impor Data (Word/Excel)'}
                    </Button>
                    <Button variant="outline" onClick={async () => {
                        const { downloadAlatTemplateExcel } = await import('@/features/staff-alat/lib/excelService')
                        await downloadAlatTemplateExcel(categories)
                    }} tooltip="Unduh contoh format Excel siap isi">
                        <FileSpreadsheet size={16} className="text-brand-600" /> Unduh Template
                    </Button>
                    <Button variant="outline" onClick={async () => {
                        const { downloadAlatExcel } = await import('@/features/staff-alat/lib/excelService')
                        await downloadAlatExcel(filteredAlat)
                    }} tooltip="Ekspor data alat ke Excel">
                        <Download size={16} className="text-emerald-500" /> Ekspor Excel
                    </Button>
                    <Button variant="outline" onClick={() => setIsKategoriOpen(true)} tooltip="Kelola kamus kategori alat">
                        <Tags size={16} className="text-brand-500" /> Kategori ({categories.length})
                    </Button>
                    <Button onClick={openAddForm} className="bg-slate-900 text-white hover:bg-slate-800 rounded-xl">
                        <Plus size={16} /> Tambah Alat
                    </Button>
                </div>
            </div>

            {statusNotice && (
                <div className={`p-4 rounded-2xl border flex items-start justify-between gap-3 ${
                    statusNotice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}>
                    <div className="flex items-start gap-2.5 text-sm">
                        {statusNotice.type === 'success'
                            ? <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                            : <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                        }
                        <div className="space-y-1">
                            <p className="font-bold">{statusNotice.message}</p>
                            {statusNotice.details && statusNotice.details.length > 0 && (
                                <ul className="list-disc pl-4 text-xs space-y-0.5 text-rose-700">
                                    {statusNotice.details.slice(0, 10).map((d, i) => <li key={i}>{d}</li>)}
                                </ul>
                            )}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setStatusNotice(null)}
                        aria-label="Tutup pemberitahuan"
                        className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                    >
                        <X size={15} aria-hidden="true" />
                    </button>
                </div>
            )}

            {/* Filter panel */}
            <Card className="p-4 rounded-2xl">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="relative">
                        <Search size={16} className="absolute left-3 top-3.5 sm:top-3 text-slate-400" aria-hidden="true" />
                        <input
                            type="text"
                            aria-label="Cari nama alat atau keterangan"
                            placeholder="Cari nama alat atau keterangan..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3 h-11 sm:h-10 text-[16px] sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus-visible:outline-none focus-visible:border-brand-500"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter size={16} className="text-slate-400 shrink-0" />
                        <Select
                            value={filterKategori}
                            onChange={(e) => setFilterKategori(e.target.value)}
                            options={[{ value: 'Semua', label: 'Semua Kategori' }, ...categories.map((c) => ({ value: c, label: c }))]}
                            placeholder="Pilih kategori"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Eye size={16} className="text-slate-400 shrink-0" />
                        <Select
                            value={filterKondisi}
                            onChange={(e) => setFilterKondisi(e.target.value)}
                            options={[{ value: 'Semua', label: 'Semua Kondisi' }, ...kondisiOptions.map((k) => ({ value: k.value, label: k.label }))]}
                            placeholder="Pilih kondisi"
                        />
                    </div>
                </div>
            </Card>

            {/* Selisih stok: hanya muncul kalau ada alat yang angkanya tidak cocok */}
            {stokDrift.length > 0 && (
                <Card className="p-4 rounded-2xl border border-amber-200 bg-amber-50/70">
                    <div className="flex items-start gap-3">
                        <Scale size={18} className="text-amber-600 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-amber-800">
                                Selisih stok: {stokDrift.length} alat
                            </p>
                            <p className="text-xs text-amber-700 mt-0.5">
                                Stok siap di data alat tidak sama dengan unit yang masih tertahan peminjaman/penyewaan.
                                Perbaiki dengan menyesuaikan jumlah atau menonaktifkan alat yang rusak/hilang, lalu muat ulang.
                            </p>
                            <div className="overflow-x-auto w-full mt-3">
                                <table className="text-left border-collapse min-w-[560px]">
                                    <thead>
                                        <tr className="text-xs font-black uppercase tracking-wider text-amber-700">
                                            <th className="py-1.5 pr-4">Nama Alat</th>
                                            <th className="py-1.5 pr-4">Pinjam</th>
                                            <th className="py-1.5 pr-4">Sewa</th>
                                            <th className="py-1.5 pr-4">Seharusnya</th>
                                            <th className="py-1.5 pr-4">Tersimpan</th>
                                            <th className="py-1.5">Selisih</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-amber-100 text-sm">
                                        {stokDrift.map((r) => (
                                            <tr key={r.alat_id}>
                                                <td className="py-1.5 pr-4 max-w-[220px]">
                                                    <div className="truncate font-semibold text-slate-900" title={r.nama}>{r.nama}</div>
                                                </td>
                                                <td className="py-1.5 pr-4 font-mono text-xs text-slate-600">{r.hold_peminjaman}</td>
                                                <td className="py-1.5 pr-4 font-mono text-xs text-slate-600">{r.hold_penyewaan}</td>
                                                <td className="py-1.5 pr-4 font-mono text-xs text-slate-600">{r.tersedia_seharusnya}</td>
                                                <td className="py-1.5 pr-4 font-mono text-xs text-slate-600">{r.tersedia_tersimpan}</td>
                                                <td className="py-1.5">
                                                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-white text-rose-600 border border-rose-200">
                                                        {r.selisih > 0 ? `+${r.selisih}` : r.selisih}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </Card>
            )}

            {/* Mobile Card View */}
            <div className="md:hidden space-y-2.5">
                {isLoading && alat.length === 0 ? (
                    <Card className="p-8 text-center text-sm text-slate-400 rounded-2xl">Memuat data...</Card>
                ) : filteredAlat.length === 0 ? (
                    <Card className="p-8 text-center text-sm text-slate-400 font-medium rounded-2xl">Tidak ada data alat ditemukan dengan filter saat ini.</Card>
                ) : (
                    filteredAlat.map((item) => {
                        const rentedCount = calculateRentedCountForTool(item, sewa)
                        const status = getToolStatus(item, rentedCount, sewa)
                        return (
                            <Card key={item.id} className="p-3.5 rounded-2xl space-y-2.5">
                                <div className="flex items-start gap-3">
                                    {item.gambar ? (
                                        <button
                                            type="button"
                                            onClick={() => setViewImage({ src: item.gambar as string, name: item.nama })}
                                            className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 shrink-0 cursor-pointer"
                                            aria-label={`Lihat foto ${item.nama}`}
                                        >
                                            <Image src={item.gambar} alt={item.nama} width={48} height={48} className="w-full h-full object-cover" referrerPolicy="no-referrer" unoptimized />
                                        </button>
                                    ) : (
                                        <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                                            <Package size={18} className="text-slate-400" aria-hidden="true" />
                                        </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold text-sm text-slate-900 leading-snug break-words">{item.nama}</p>
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                            <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">{item.kategori}</span>
                                            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold border ${kondisiStyles[item.kondisi] || 'bg-slate-100 text-slate-600'}`}>
                                                {KONDISI_LABEL[item.kondisi] || item.kondisi}
                                            </span>
                                            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold border ${statusStyles[status] || 'bg-slate-100 text-slate-600'}`}>
                                                {status}
                                            </span>
                                            {!item.is_enabled && (
                                                <span className="text-[11px] font-black uppercase text-rose-600">Nonaktif</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                                    <div>
                                        <span className="text-slate-400 block text-[11px]">Stok Siap/Total</span>
                                        <span className={`font-mono font-bold ${item.jumlah_tersedia > 0 ? 'text-slate-800' : 'text-rose-600'}`}>
                                            {item.jumlah_tersedia}/{item.jumlah || 1} unit
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block text-[11px]">Ditahan Sewa</span>
                                        <span className="font-mono font-bold text-brand-700">{rentedCount} unit</span>
                                    </div>
                                    {item.lokasi_penyimpanan && (
                                        <div className="col-span-2 flex items-center gap-1 text-slate-600 pt-1 border-t border-slate-200/60">
                                            <MapPin size={12} className="text-brand-600 shrink-0" aria-hidden="true" />
                                            <span className="truncate">{item.lokasi_penyimpanan}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-1">
                                    <Button variant="outline" size="sm" className="min-h-[40px] rounded-xl gap-1.5 text-brand-700 border-brand-200" onClick={() => openEditForm(item)}>
                                        <Edit2 size={14} aria-hidden="true" /> Edit
                                    </Button>
                                    <Button variant="outline" size="sm" className="min-h-[40px] rounded-xl gap-1.5 text-rose-600 border-rose-200" onClick={() => setDeleteTarget(item)}>
                                        <Trash2 size={14} aria-hidden="true" /> Hapus
                                    </Button>
                                </div>
                            </Card>
                        )
                    })
                )}
            </div>

            {/* Desktop Table */}
            <Card className="hidden md:block overflow-hidden rounded-2xl">
                <div className="overflow-x-auto w-full">
                    <table className="w-full text-left border-collapse min-w-[900px]">
                        <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-black uppercase tracking-wider text-slate-500">
                                <th className="p-4">Gambar</th>
                                <th onClick={() => handleSort('nama')} className="p-4 cursor-pointer hover:bg-slate-100">
                                    <span className="inline-flex items-center gap-1">Nama Alat <ArrowUpDown size={12} /></span>
                                </th>
                                <th onClick={() => handleSort('kategori')} className="p-4 cursor-pointer hover:bg-slate-100">
                                    <span className="inline-flex items-center gap-1">Kategori <ArrowUpDown size={12} /></span>
                                </th>
                                <th onClick={() => handleSort('kondisi')} className="p-4 cursor-pointer hover:bg-slate-100">
                                    <span className="inline-flex items-center gap-1">Kondisi <ArrowUpDown size={12} /></span>
                                </th>
                                <th className="p-4">Status</th>
                                <th onClick={() => handleSort('lokasi_penyimpanan')} className="p-4 cursor-pointer hover:bg-slate-100">
                                    <span className="inline-flex items-center gap-1">Lokasi <ArrowUpDown size={12} /></span>
                                </th>
                                <th onClick={() => handleSort('jumlah')} className="p-4 cursor-pointer hover:bg-slate-100">
                                    <span className="inline-flex items-center gap-1">Stok Siap/Total <ArrowUpDown size={12} /></span>
                                </th>
                                <th className="p-4">Ditahan Sewa</th>
                                <th className="p-4">Keterangan</th>
                                <th className="p-4 text-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 text-sm">
                            {isLoading && alat.length === 0 ? (
                                <tr><td colSpan={10} className="p-12 text-center text-slate-400">Memuat data...</td></tr>
                            ) : filteredAlat.length === 0 ? (
                                <tr><td colSpan={10} className="p-12 text-center text-slate-400 font-medium">Tidak ada data alat ditemukan dengan filter saat ini.</td></tr>
                            ) : (
                                filteredAlat.map((item) => {
                                    const rentedCount = calculateRentedCountForTool(item, sewa)
                                    const status = getToolStatus(item, rentedCount, sewa)
                                    return (
                                        <tr key={item.id} className="hover:bg-brand-50/30 transition-colors">
                                            <td className="p-4">
                                                {item.gambar ? (
                                                    <div className="relative group w-12 h-12 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                                                        <Image
                                                            src={item.gambar}
                                                            alt={item.nama}
                                                            width={48}
                                                            height={48}
                                                            className="w-full h-full object-cover cursor-pointer"
                                                            onClick={() => setViewImage({ src: item.gambar as string, name: item.nama })}
                                                            referrerPolicy="no-referrer"
                                                            unoptimized
                                                        />
                                                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                                                            <Eye size={14} className="text-white" />
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center">
                                                        <Package size={18} className="text-slate-400" />
                                                    </div>
                                                )}
                                            </td>
                                            <td className="p-4 max-w-[220px]">
                                                <div className="truncate font-semibold text-slate-900" title={item.nama}>{item.nama}</div>
                                                {!item.is_enabled && (
                                                    <span className="mt-1 inline-block text-xs sm:text-[10px] font-black uppercase tracking-wider text-rose-600">Nonaktif</span>
                                                )}
                                            </td>
                                            <td className="p-4">
                                                <span className="text-xs bg-white text-slate-600 px-2.5 py-1 rounded-md border border-slate-200">{item.kategori}</span>
                                            </td>
                                            <td className="p-4">
                                                <span className={`text-xs px-2.5 py-1 rounded-full font-bold border ${kondisiStyles[item.kondisi] || 'bg-slate-100 text-slate-600'}`}>
                                                    {KONDISI_LABEL[item.kondisi] || item.kondisi}
                                                </span>
                                            </td>
                                            <td className="p-4">
                                                <span className={`text-xs px-2.5 py-1 rounded-full font-bold border ${statusStyles[status] || 'bg-slate-100 text-slate-600'}`}>{status}</span>
                                            </td>
                                            <td className="p-4 text-xs text-slate-700 max-w-[160px]">
                                                {item.lokasi_penyimpanan ? (
                                                    <span className="inline-flex items-center gap-1 truncate" title={item.lokasi_penyimpanan}>
                                                        <MapPin size={12} className="text-brand-600 shrink-0" aria-hidden="true" />
                                                        <span className="truncate">{item.lokasi_penyimpanan}</span>
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">-</span>
                                                )}
                                            </td>
                                            <td className="p-4">
                                                <span className={`font-mono text-xs font-bold px-2.5 py-1 rounded-md ${item.jumlah_tersedia > 0 ? 'bg-slate-100 text-slate-700' : 'bg-rose-50 text-rose-600'}`}>
                                                    {item.jumlah_tersedia}/{item.jumlah || 1}
                                                </span>
                                            </td>
                                            <td className="p-4">
                                                <span className={`font-mono text-xs font-bold px-2.5 py-1 rounded-md ${rentedCount > 0 ? 'bg-brand-100 text-brand-700' : 'bg-slate-50 text-slate-400'}`}>
                                                    {rentedCount} unit
                                                </span>
                                            </td>
                                            <td className="p-4 text-xs text-slate-500 max-w-[200px]">
                                                <div className="truncate" title={item.keterangan || ''}>{item.keterangan || '-'}</div>
                                            </td>
                                            <td className="p-4 text-center">
                                                <div className="flex items-center justify-center gap-1.5">
                                                    <Button variant="ghost" size="sm" className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 text-brand-600 hover:bg-brand-50" tooltip="Edit Alat" onClick={() => openEditForm(item)}>
                                                        <Edit2 size={14} />
                                                    </Button>
                                                    <Button variant="ghost" size="sm" className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 text-rose-500 hover:bg-rose-50" tooltip="Hapus" onClick={() => setDeleteTarget(item)}>
                                                        <Trash2 size={14} />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Form Modal (Add/Edit) */}
            <Modal
                isOpen={isFormOpen}
                onClose={() => setIsFormOpen(false)}
                title={editingId ? 'Ubah Detail Alat' : 'Tambah Alat Multimedia Baru'}
                description="Kelola detail spesifikasi alat, kondisi, jumlah, dan gambar."
                size="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-5 py-2">
                    {formError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                            {formError}
                        </div>
                    )}
                    <Input label="Nama Alat" required placeholder="Contoh: Kamera Sony ILCE-6400" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label htmlFor="alat-kategori" className="block text-sm font-medium text-slate-700 mb-1.5">Kategori</label>
                            <input
                                id="alat-kategori"
                                type="text"
                                list="kategori-list"
                                value={form.kategori}
                                onChange={(e) => setForm({ ...form, kategori: e.target.value })}
                                className="flex h-11 sm:h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[16px] sm:text-sm"
                                placeholder="Ketik atau pilih kategori"
                            />
                            <datalist id="kategori-list">
                                {categories.map((c) => <option key={c} value={c} />)}
                            </datalist>
                            <p className="mt-1.5 text-xs text-slate-500">
                                Hanya kategori dari kamus yang bisa disimpan.{' '}
                                <button type="button" className="font-semibold text-brand-600 underline-offset-2 hover:underline" onClick={() => setIsKategoriOpen(true)}>
                                    Kelola kategori
                                </button>
                            </p>
                        </div>
                        <Select
                            label="Kondisi"
                            value={form.kondisi}
                            onChange={(e) => setForm({ ...form, kondisi: e.target.value as KondisiAlat })}
                            options={kondisiOptions.map((k) => ({ value: k.value, label: `${k.label}` }))}
                        />
                        <Input label="Jumlah Alat" type="number" min={1} required value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: Math.max(1, parseInt(e.target.value) || 1) })} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="Serial Number" placeholder="Contoh: SN-8374829" value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} />
                        <Input label="Lokasi Penyimpanan" placeholder="Contoh: Gudang 1, Rak A" value={form.lokasi_penyimpanan} onChange={(e) => setForm({ ...form, lokasi_penyimpanan: e.target.value })} />
                    </div>
                    <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                        <span>
                            <span className="block text-sm font-semibold text-slate-800">Alat Aktif</span>
                            <span className="block text-xs text-slate-500">Nonaktifkan agar alat tidak muncul di katalog peminjaman santri.</span>
                        </span>
                        <input
                            type="checkbox"
                            checked={form.is_enabled}
                            onChange={(e) => setForm({ ...form, is_enabled: e.target.checked })}
                            className="h-5 w-5 shrink-0 accent-brand-600"
                        />
                    </label>
                    {editingAlat && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs sm:text-sm text-slate-600">
                            Unit siap diambil: <strong className="font-mono">{editingAlat.jumlah_tersedia}</strong> dari {editingAlat.jumlah || 1}.
                            Jumlah tidak bisa diturunkan di bawah unit yang sedang ditahan peminjaman atau sewa.
                        </div>
                    )}
                    <div>
                        <label htmlFor="alat-keterangan" className="block text-sm font-medium text-slate-700 mb-1.5">Keterangan Alat</label>
                        <textarea
                            id="alat-keterangan"
                            rows={3}
                            placeholder="Contoh: No Seri 8374829, kelengkapan tas, charger, baterai cadangan..."
                            value={form.keterangan}
                            onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                            className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 resize-none"
                        />
                    </div>

                    {/* Gambar */}
                    <div className="space-y-2">
                        <label className="block text-sm font-medium text-slate-700">Gambar Alat</label>
                        <div className="flex gap-2 overflow-x-auto pb-2">
                            {IMAGE_PRESETS.map((preset) => (
                                <button
                                    type="button"
                                    key={preset.key}
                                    onClick={() => { setForm({ ...form, gambar: preset.url }); setCustomImageBase64('') }}
                                    className={`relative w-12 h-12 rounded-lg overflow-hidden border shrink-0 transition-all ${
                                        form.gambar === preset.url && !customImageBase64 ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-slate-200 opacity-70 hover:opacity-100'
                                    }`}
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={preset.url} alt={preset.key} className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>
                        <div className="flex items-center gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => document.getElementById('alat-image-input')?.click()}
                            >
                                <ImageIcon size={14} /> {customImageBase64 ? 'Ganti Gambar Upload' : 'Upload Gambar Sendiri'}
                            </Button>
                            <input
                                id="alat-image-input"
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => { if (e.target.files?.[0]) processImageFile(e.target.files[0]) }}
                            />
                            {form.gambar && (
                                <div className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={form.gambar} alt="Preview" className="w-full h-full object-cover" />
                                </div>
                            )}
                            {customImageBase64 && (
                                <button
                                    type="button"
                                    onClick={() => { setCustomImageBase64(''); setForm({ ...form, gambar: IMAGE_PRESETS[0].url }) }}
                                    className="text-xs text-rose-500 font-semibold hover:underline inline-flex items-center gap-1"
                                >
                                    <X size={12} /> Reset ke preset
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>Batal</Button>
                        <Button type="submit" isLoading={submitting} className="bg-slate-900 text-white hover:bg-slate-800 rounded-xl">
                            {editingId ? 'Simpan Perubahan' : 'Simpan Alat'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Import Preview Modal */}
            <Modal
                isOpen={isImportOpen}
                onClose={() => setIsImportOpen(false)}
                title="Pratinjau Impor Data Alat"
                description="Edit terlebih dahulu jika perlu, lalu konfirmasi untuk memasukkan data ke database."
                size="xl"
            >
                <div className="space-y-4">
                    <div className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                        <div className="flex items-center gap-2.5">
                            <FileSpreadsheet size={20} className="text-emerald-500" />
                            <div>
                                <p className="text-xs font-bold text-emerald-900">Sumber File: {importFileName}</p>
                                <p className="text-xs sm:text-[11px] text-emerald-700">Terdeteksi <strong>{parsedImportItems.length} alat</strong> siap dimasukkan.</p>
                            </div>
                        </div>
                    </div>
                    <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-[350px] overflow-y-auto">
                        <table className="w-full min-w-[780px] text-left border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-black uppercase tracking-wider">
                                    <th className="p-3">#</th>
                                    <th className="p-3">Nama Alat</th>
                                    <th className="p-3">Kategori</th>
                                    <th className="p-3">Kondisi</th>
                                    <th className="p-3 text-center">Jumlah</th>
                                    <th className="p-3">Serial Number</th>
                                    <th className="p-3">Lokasi Simpan</th>
                                    <th className="p-3">Keterangan</th>
                                    <th className="p-3 text-center">Hapus</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {parsedImportItems.map((item, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50">
                                        <td className="p-3 font-mono text-slate-400">{idx + 1}</td>
                                        <td className="p-3 font-semibold text-slate-900">
                                            <input
                                                type="text"
                                                value={item.nama}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setParsedImportItems((prev) => prev.map((it, i) => i === idx ? { ...it, nama: val } : it))
                                                }}
                                                className="w-full bg-transparent border-b border-slate-200 focus:border-brand-400 focus:outline-none text-xs font-semibold"
                                            />
                                        </td>
                                        <td className="p-3">
                                            <input
                                                type="text"
                                                list="kategori-import-list"
                                                value={item.kategori}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setParsedImportItems((prev) => prev.map((it, i) => i === idx ? { ...it, kategori: val } : it))
                                                }}
                                                className="w-full bg-transparent border-b border-slate-200 focus:border-brand-400 focus:outline-none text-xs text-brand-600"
                                            />
                                        </td>
                                        <td className="p-3">
                                            <select
                                                value={item.kondisi}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setParsedImportItems((prev) => prev.map((it, i) => i === idx ? { ...it, kondisi: val } : it))
                                                }}
                                                className="bg-white text-slate-900 text-xs p-1.5 rounded border border-slate-200 focus:outline-none"
                                            >
                                                {Object.values(KONDISI_LABEL).map((label) => (
                                                    <option key={label} value={label}>{label}</option>
                                                ))}
                                            </select>
                                        </td>
                                        <td className="p-3 text-center">
                                            <input
                                                type="number"
                                                min={1}
                                                value={item.jumlah}
                                                onChange={(e) => {
                                                    const val = Math.max(1, parseInt(e.target.value) || 1)
                                                    setParsedImportItems((prev) => prev.map((it, i) => i === idx ? { ...it, jumlah: val } : it))
                                                }}
                                                className="bg-transparent border-b border-slate-200 focus:border-brand-400 focus:outline-none w-12 text-center font-mono text-emerald-600"
                                            />
                                        </td>
                                        <td className="p-3">
                                            <input
                                                type="text"
                                                value={item.serial_number}
                                                placeholder="Opsional"
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setParsedImportItems((prev) => prev.map((it, i) => i === idx ? { ...it, serial_number: val } : it))
                                                }}
                                                className="w-full bg-transparent border-b border-slate-200 focus:border-brand-400 focus:outline-none text-xs font-mono text-slate-600"
                                            />
                                        </td>
                                        <td className="p-3">
                                            <input
                                                type="text"
                                                value={item.lokasi_penyimpanan}
                                                placeholder="Contoh: Rak A1"
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setParsedImportItems((prev) => prev.map((it, i) => i === idx ? { ...it, lokasi_penyimpanan: val } : it))
                                                }}
                                                className="w-full bg-transparent border-b border-slate-200 focus:border-brand-400 focus:outline-none text-xs text-slate-700"
                                            />
                                        </td>
                                        <td className="p-3">
                                            <input
                                                type="text"
                                                value={item.keterangan}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    setParsedImportItems((prev) => prev.map((it, i) => i === idx ? { ...it, keterangan: val } : it))
                                                }}
                                                className="w-full bg-transparent border-b border-slate-200 focus:border-brand-400 focus:outline-none text-xs text-slate-600"
                                            />
                                        </td>
                                        <td className="p-3 text-center">
                                            <button
                                                type="button"
                                                onClick={() => setParsedImportItems((prev) => prev.filter((_, i) => i !== idx))}
                                                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1 rounded text-rose-500 hover:bg-rose-50"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <datalist id="kategori-import-list">
                        {categories.map((c) => <option key={c} value={c} />)}
                    </datalist>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                        <span className="text-xs text-slate-500">Tips: kategori harus ada di kamus, selain itu baris akan gagal.</span>
                        <div className="flex flex-wrap justify-end gap-2">
                            <Button variant="outline" onClick={() => setIsImportOpen(false)}>Batal</Button>
                            <Button onClick={handleConfirmImport} isLoading={submitting} className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl">
                                Konfirmasi Impor ({parsedImportItems.length} Alat)
                            </Button>
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Image preview modal */}
            {viewImage && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setViewImage(null)}>
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" />
                    <div className="relative bg-white rounded-2xl p-4 max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={viewImage.src} alt={viewImage.name} className="w-full max-h-[60vh] object-contain rounded-xl" />
                        <p className="text-sm font-bold text-slate-800 mt-3 text-center">{viewImage.name}</p>
                        <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => setViewImage(null)}>Tutup</Button>
                    </div>
                </div>
            )}

            <ConfirmDialog
                isOpen={!!deleteTarget}
                title={`Hapus "${deleteTarget?.nama ?? ''}"?`}
                description="Alat yang masih punya pengajuan aktif tidak bisa dihapus; kalau ada riwayat peminjaman atau sewa, data akan diarsipkan supaya riwayat tetap terbaca."
                confirmLabel="Hapus Alat"
                tone="danger"
                isLoading={isDeleting}
                onConfirm={confirmDelete}
                onClose={() => setDeleteTarget(null)}
            />

            <KategoriAlatModal
                isOpen={isKategoriOpen}
                onClose={() => setIsKategoriOpen(false)}
                kategori={kategoriAll}
                onChanged={handleRefresh}
            />
        </div>
    )
}
