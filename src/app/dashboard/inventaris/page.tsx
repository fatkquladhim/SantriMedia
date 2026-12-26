'use client'

import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { TabNav, useUrlTab, type TabItem } from '@/components/ui/TabNav'
import {
    Search,
    Box,
    Camera,
    Mic,
    Lightbulb,
    Monitor,
    Gamepad2,
    History,
    MapPin,
    Package,
} from 'lucide-react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import type { ApiDataResponse, ApiListResponse, BorrowApi, InventoryApi, KategoriAlatApi, TarifSewaApi } from '@/types/api'

const todayInput = () => new Date().toISOString().slice(0, 10)
const rupiah = (n: number) => `Rp${new Intl.NumberFormat('id-ID').format(n)}`

type InventarisTab = 'katalog' | 'pinjaman'
const VALID_TABS: readonly InventarisTab[] = ['katalog', 'pinjaman']

export default function InventarisPage() {
    const { user } = useAuthStore()
    const [activeTab, switchTab] = useUrlTab<InventarisTab>(VALID_TABS, 'katalog')
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedKategori, setSelectedKategori] = useState('Semua')

    const { data: catalogData, isLoading: isLoadingCatalog, fetchData: fetchCatalog } = useApi<ApiListResponse<InventoryApi>>('/inventaris?limit=100', { immediate: false })
    const { data: borrowData, isLoading: isLoadingBorrows, fetchData: fetchBorrows } = useApi<ApiListResponse<BorrowApi>>(`/inventaris/pinjam?user_id=${user?.id}&limit=100`, { immediate: false })
    const { data: kategoriData, fetchData: fetchKategori } = useApi<ApiDataResponse<{ kategori: KategoriAlatApi[] }>>('/inventaris/kategori', { immediate: false })
    const { data: tarifData, fetchData: fetchTarif } = useApi<ApiDataResponse<{ tarif: TarifSewaApi[] }>>('/inventaris/tarif', { immediate: false })

    useEffect(() => {
        if (user) {
            fetchCatalog()
            fetchBorrows()
            fetchKategori()
            fetchTarif()
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user])

    const catalog = catalogData?.data || []
    const borrows = borrowData?.data || []
    const activeBorrowCount = borrows.filter((b) => b.status === 'pending' || b.status === 'approved' || b.status === 'terlambat').length
    const kategoriList = ['Semua', ...(kategoriData?.data?.kategori || []).filter((k) => k.is_enabled).map((k) => k.nama)]

    const tarifByAlat = new Map<string, number>()
    for (const t of tarifData?.data?.tarif || []) {
        const harga = Number(t.harga) || 0
        if (harga <= 0) continue
        const key = t.alat_id || `nama:${t.nama_alat}`
        // Prioritaskan tarif kategori 'Umum' agar label "Tarif Sewa Umum" selalu akurat.
        if (t.kategori === 'Umum' || !tarifByAlat.has(key)) {
            tarifByAlat.set(key, harga)
        }
    }
    const tarifUntuk = (alat: InventoryApi) =>
        tarifByAlat.get(alat.id) ?? tarifByAlat.get(`nama:${alat.nama}`) ?? null

    const filteredCatalog = catalog.filter((item) => {
        const q = searchQuery.toLowerCase()
        const matchesSearch = item.nama.toLowerCase().includes(q)
            || (item.lokasi_penyimpanan || '').toLowerCase().includes(q)
            || (item.kategori || '').toLowerCase().includes(q)
        const matchesKategori = selectedKategori === 'Semua' || item.kategori === selectedKategori
        return matchesSearch && matchesKategori
    })

    const [isModalOpen, setIsModalOpen] = useState(false)
    const [selectedAlat, setSelectedAlat] = useState<InventoryApi | null>(null)
    const [keperluan, setKeperluan] = useState('')
    const [estimasiKembali, setEstimasiKembali] = useState('')
    const [submitting, setSubmitting] = useState(false)

    const [modalError, setModalError] = useState<string | null>(null)
    const [cancellingId, setCancellingId] = useState<string | null>(null)
    const [borrowMessage, setBorrowMessage] = useState<string | null>(null)

    const handleCancelBorrow = async (idPinjam: string) => {
        setCancellingId(idPinjam)
        setBorrowMessage(null)
        try {
            await apiFetch(`/inventaris/pinjam/${idPinjam}/cancel`, { method: 'PATCH' })
            setBorrowMessage('Pengajuan dibatalkan.')
            fetchBorrows()
            fetchCatalog()
        } catch (err: unknown) {
            setBorrowMessage(err instanceof Error ? err.message : 'Gagal membatalkan pengajuan.')
        } finally {
            setCancellingId(null)
        }
    }

    const handleOpenDetail = (alat: InventoryApi) => {
        setSelectedAlat(alat)
        setModalError(null)
        setIsModalOpen(true)
    }

    const handleSubmit = async () => {
        if (!selectedAlat || !selectedAlat.is_available) return
        setSubmitting(true)
        setModalError(null)
        try {
            await apiFetch('/inventaris/pinjam', {
                method: 'POST',
                body: JSON.stringify({
                    alat_id: selectedAlat.id,
                    catatan: keperluan || undefined,
                    estimasi_kembali: estimasiKembali ? new Date(estimasiKembali).toISOString() : new Date().toISOString()
                })
            })
            setIsModalOpen(false)
            setKeperluan('')
            setEstimasiKembali('')
            fetchCatalog()
            fetchBorrows()
        } catch (err: unknown) {
            console.error(err)
            setModalError(err instanceof Error ? err.message : 'Gagal mengajukan peminjaman.')
        } finally {
            setSubmitting(false)
        }
    }

    const getKategoriIcon = (kat?: string, size = 20) => {
        switch (kat?.toLowerCase()) {
            case 'kamera': return <Camera size={size} aria-hidden="true" />
            case 'audio': return <Mic size={size} aria-hidden="true" />
            case 'lighting': return <Lightbulb size={size} aria-hidden="true" />
            case 'monitor': return <Monitor size={size} aria-hidden="true" />
            case 'aksesoris': return <Gamepad2 size={size} aria-hidden="true" />
            default: return <Box size={size} aria-hidden="true" />
        }
    }

    const tabs: TabItem<InventarisTab>[] = [
        { id: 'katalog', label: 'Katalog Alat', icon: Package, badge: catalog.length },
        { id: 'pinjaman', label: 'Pinjaman Saya', icon: History, badge: activeBorrowCount },
    ]

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
            <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-6 sm:p-8 text-white shadow-lg">
                <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="text-center md:text-left">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight mb-1">Inventaris Media</h1>
                        <p className="text-brand-300 font-semibold text-sm">Pusat Peminjaman Alat Multimedia Pesantren</p>
                    </div>
                    <div className="flex gap-3 sm:gap-4">
                        <div className="bg-white/10 px-5 py-3.5 rounded-xl border border-white/10 flex flex-col items-center">
                            <span className="text-xs sm:text-[10px] font-bold text-brand-300 uppercase tracking-wider mb-1">Unit Siap Pakai</span>
                            <span className="text-2xl sm:text-3xl font-bold">{catalog.reduce((n, i) => n + (i.is_available ? i.jumlah_tersedia : 0), 0)}</span>
                        </div>
                        <div className="bg-white/10 px-5 py-3.5 rounded-xl border border-white/10 flex flex-col items-center">
                            <span className="text-xs sm:text-[10px] font-bold text-amber-300 uppercase tracking-wider mb-1">Pinjaman Aktif</span>
                            <span className="text-2xl sm:text-3xl font-bold">{borrows.filter((i) => i.status === 'approved' || i.status === 'terlambat').length}</span>
                        </div>
                    </div>
                </div>
            </div>

            <TabNav
                tabs={tabs}
                activeTab={activeTab}
                onChange={switchTab}
                ariaLabel="Navigasi inventaris"
            />

            {activeTab === 'katalog' && (
                <div className="space-y-5">
                    <div className="flex flex-col lg:flex-row gap-3">
                        <div className="flex-1 relative group">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" size={18} aria-hidden="true" />
                            <input
                                type="text"
                                aria-label="Cari alat multimedia"
                                placeholder="Cari nama alat, kategori, atau lokasi simpan..."
                                className="w-full h-12 pl-11 pr-4 rounded-xl bg-white border border-slate-200 focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/20 outline-none font-medium text-slate-800 transition-all shadow-xs text-[16px] sm:text-sm"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                            {kategoriList.map((kat) => (
                                <button
                                    key={kat}
                                    type="button"
                                    onClick={() => setSelectedKategori(kat)}
                                    className={`min-h-[44px] h-11 sm:h-12 px-4 rounded-xl font-bold text-xs uppercase tracking-wider whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                                        selectedKategori === kat
                                            ? 'bg-brand-600 text-white shadow-xs'
                                            : 'bg-white text-slate-600 border border-slate-200 hover:border-brand-300'
                                    }`}
                                >
                                    {kat}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
                        {isLoadingCatalog ? (
                            Array.from({ length: 8 }).map((_, i) => (
                                <div key={i} className="h-52 rounded-2xl bg-white animate-pulse border border-slate-100" />
                            ))
                        ) : filteredCatalog.length > 0 ? (
                            filteredCatalog.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleOpenDetail(item)}
                                    className={`min-w-0 text-left group bg-white rounded-2xl overflow-hidden transition-all duration-200 border flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 cursor-pointer ${
                                        item.is_available
                                            ? 'border-slate-200/80 shadow-xs hover:border-brand-400 hover:shadow-md'
                                            : 'border-slate-200 opacity-75'
                                    }`}
                                >
                                    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden flex items-center justify-center">
                                        {item.gambar ? (
                                            <img
                                                src={item.gambar}
                                                alt={item.nama}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                            />
                                        ) : (
                                            <div className="text-slate-400">{getKategoriIcon(item.kategori, 28)}</div>
                                        )}
                                        <span className={`absolute top-2 right-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border shadow-xs ${
                                            item.is_available
                                                ? 'bg-white/95 text-emerald-700 border-emerald-200'
                                                : 'bg-white/95 text-rose-700 border-rose-200'
                                        }`}>
                                            {item.is_available ? 'Tersedia' : 'Dipakai'}
                                        </span>
                                    </div>

                                    <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2 w-full">
                                        <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-brand-600 transition-colors">
                                            {item.nama}
                                        </h3>
                                        <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 font-medium pt-1">
                                            <span className="truncate">{item.kategori || 'Umum'}</span>
                                            <span className={`font-semibold shrink-0 ${item.jumlah_tersedia > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                                {item.jumlah_tersedia}/{item.jumlah ?? 1} unit
                                            </span>
                                        </div>
                                    </div>
                                </button>
                            ))
                        ) : (
                            <div className="col-span-full py-16 text-center bg-white/80 rounded-2xl border border-dashed border-slate-200">
                                <Box className="w-12 h-12 mx-auto mb-3 text-slate-300" aria-hidden="true" />
                                <p className="text-base font-bold text-slate-600">Alat tidak ditemukan</p>
                                <p className="text-xs text-slate-400 mt-1">Ubah kata kunci pencarian atau pilih kategori lain.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'pinjaman' && (
                <div className="space-y-4">
                    {borrowMessage && (
                        <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
                            {borrowMessage}
                        </div>
                    )}

                    {isLoadingBorrows ? (
                        <div className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
                    ) : borrows.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                            {borrows.map((b) => (
                                <div key={b.id} className="min-w-0 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-10 h-10 rounded-xl shrink-0 bg-brand-50 flex items-center justify-center text-brand-600 border border-brand-100">
                                            {getKategoriIcon(b.alat?.kategori)}
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="text-sm font-extrabold text-slate-900 truncate">{b.alat?.nama}</h4>
                                            <div className="mt-1">
                                                <Badge variant={
                                                    b.status === 'approved' ? 'info' :
                                                    b.status === 'terlambat' ? 'error' :
                                                    b.status === 'pending' ? 'warning' : 'default'
                                                }>
                                                    {b.status === 'approved' ? 'Sedang Dipinjam' :
                                                     b.status === 'terlambat' ? 'Terlambat' :
                                                     b.status === 'pending' ? 'Menunggu Validasi' :
                                                     b.status === 'dikembalikan' ? 'Dikembalikan' :
                                                     b.status === 'rejected' ? 'Ditolak' : b.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-2 text-xs">
                                        <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                                            <span className="text-slate-500 font-medium">Waktu Ambil</span>
                                            <span className="text-slate-700 font-semibold">{format(new Date(b.created_at), 'dd MMM (HH:mm)', { locale: id })}</span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-slate-500 font-medium">Wajib Kembali</span>
                                            <span className="text-rose-600 font-semibold">{format(new Date(b.estimasi_kembali), 'dd MMM (HH:mm)', { locale: id })}</span>
                                        </div>
                                    </div>

                                    {b.status === 'pending' && (
                                        <button
                                            type="button"
                                            onClick={() => handleCancelBorrow(b.id)}
                                            disabled={cancellingId !== null}
                                            className="mt-4 w-full min-h-[44px] h-11 sm:h-10 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold disabled:opacity-50 transition cursor-pointer"
                                        >
                                            {cancellingId === b.id ? 'Membatalkan...' : 'Batalkan Pengajuan'}
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="py-12 text-center bg-white/80 rounded-2xl border border-dashed border-slate-200">
                            <History className="w-10 h-10 mx-auto mb-3 text-slate-300" aria-hidden="true" />
                            <p className="text-sm font-semibold text-slate-500">Anda tidak sedang meminjam alat apapun.</p>
                        </div>
                    )}
                </div>
            )}

            <Modal
                isOpen={isModalOpen}
                onClose={() => { setIsModalOpen(false); setSelectedAlat(null) }}
                title="Detail & Peminjaman Alat"
                description="Periksa spesifikasi unit sebelum mengajukan peminjaman."
            >
                <div className="space-y-5 pt-2">
                    {selectedAlat && (
                        <div className="space-y-3">
                            <div className="p-4 rounded-xl bg-brand-50 border border-brand-100 flex items-center gap-4">
                                <div className="w-14 h-14 rounded-xl bg-white flex items-center justify-center text-brand-600 shadow-xs border border-brand-100 shrink-0 overflow-hidden">
                                    {selectedAlat.gambar ? (
                                        <img src={selectedAlat.gambar} alt={selectedAlat.nama} className="w-full h-full object-cover" />
                                    ) : (
                                        getKategoriIcon(selectedAlat.kategori)
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <h4 className="text-base font-black text-slate-900">{selectedAlat.nama}</h4>
                                    <p className="text-xs text-brand-700 font-semibold mt-0.5">
                                        {selectedAlat.jumlah_tersedia}/{selectedAlat.jumlah ?? 1} unit siap dipakai (peminjaman santri gratis)
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
                                <div>
                                    <p className="text-slate-400 font-semibold">Kategori</p>
                                    <p className="font-bold text-slate-800">{selectedAlat.kategori || 'Umum'}</p>
                                </div>
                                <div>
                                    <p className="text-slate-400 font-semibold">Kondisi</p>
                                    <p className="font-bold text-slate-800">{selectedAlat.kondisi || 'Baik'}</p>
                                </div>
                                <div>
                                    <p className="text-slate-400 font-semibold">Nomor Seri</p>
                                    <p className="font-mono font-semibold text-slate-700">{selectedAlat.serial_number || 'Unit-Internal'}</p>
                                </div>
                                <div>
                                    <p className="text-slate-400 font-semibold">Lokasi Simpan</p>
                                    <p className="font-bold text-slate-800 inline-flex items-center gap-1">
                                        <MapPin size={12} className="text-brand-600" aria-hidden="true" />
                                        {selectedAlat.lokasi_penyimpanan || '-'}
                                    </p>
                                </div>
                                <div className="col-span-2 pt-1 border-t border-slate-200/70 flex justify-between">
                                    <span className="text-slate-500 font-semibold">Tarif Sewa Umum</span>
                                    <span className="font-bold text-slate-800">
                                        {(() => {
                                            const tarif = tarifUntuk(selectedAlat)
                                            return tarif ? `${rupiah(tarif)} / pinjam` : 'Belum diatur'
                                        })()}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    {modalError && (
                        <div className="p-3.5 bg-rose-50 text-rose-700 text-xs font-bold rounded-xl border border-rose-200">
                            {modalError}
                        </div>
                    )}

                    {selectedAlat?.is_available ? (
                        <>
                            <div className="space-y-1.5">
                                <label htmlFor="pinjam-keperluan-input" className="text-sm font-bold text-slate-700 block">Nama Project / Keperluan (Opsional)</label>
                                <textarea
                                    id="pinjam-keperluan-input"
                                    className="w-full min-h-[88px] p-3.5 rounded-xl bg-slate-50 border border-slate-200 focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/20 outline-none font-medium text-[16px] sm:text-sm transition-all"
                                    placeholder="Sebutkan detail project atau alasan peminjaman..."
                                    value={keperluan}
                                    onChange={(e) => setKeperluan(e.target.value)}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="pinjam-estimasi-input" className="text-sm font-bold text-slate-700 block">Batas Waktu Pengembalian</label>
                                <input
                                    id="pinjam-estimasi-input"
                                    type="datetime-local"
                                    min={`${todayInput()}T00:00`}
                                    className="w-full min-h-[44px] h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/20 outline-none font-semibold text-[16px] sm:text-sm transition-all"
                                    value={estimasiKembali}
                                    onChange={(e) => setEstimasiKembali(e.target.value)}
                                />
                            </div>

                            <div className="flex gap-3 pt-4 border-t border-slate-100">
                                <Button
                                    variant="outline"
                                    className="flex-1 rounded-xl"
                                    onClick={() => { setIsModalOpen(false); setSelectedAlat(null) }}
                                >
                                    Batalkan
                                </Button>
                                <Button
                                    className="flex-[2] rounded-xl bg-brand-600 hover:bg-brand-700 text-white"
                                    onClick={handleSubmit}
                                    isLoading={submitting}
                                    disabled={!estimasiKembali}
                                >
                                    Kirim Permohonan
                                </Button>
                            </div>
                        </>
                    ) : (
                        <div className="pt-2 space-y-3">
                            <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-3 text-center">
                                Unit ini sedang dipakai atau tidak aktif untuk peminjaman.
                            </p>
                            <Button
                                variant="outline"
                                className="w-full rounded-xl"
                                onClick={() => { setIsModalOpen(false); setSelectedAlat(null) }}
                            >
                                Tutup
                            </Button>
                        </div>
                    )}
                </div>
            </Modal>
        </div>
    )
}
