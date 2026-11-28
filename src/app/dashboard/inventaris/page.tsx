'use client'

import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { 
    Search, 
    Box, 
    Camera, 
    Mic, 
    Lightbulb, 
    Monitor, 
    Gamepad2, 
    History
} from 'lucide-react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import type { ApiDataResponse, ApiListResponse, BorrowApi, InventoryApi, KategoriAlatApi, TarifSewaApi } from '@/types/api'

const todayInput = () => new Date().toISOString().slice(0, 10)
const rupiah = (n: number) => `Rp${new Intl.NumberFormat('id-ID').format(n)}`

export default function InventarisPage() {
    const { user } = useAuthStore()
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedKategori, setSelectedKategori] = useState('Semua')

    // Limit besar agar katalog tampil utuh tanpa terpotong paginasi 20 item.
    const { data: catalogData, isLoading: isLoadingCatalog, fetchData: fetchCatalog } = useApi<ApiListResponse<InventoryApi>>('/inventaris?limit=100', { immediate: false })
    const { data: borrowData, isLoading: isLoadingBorrows, fetchData: fetchBorrows } = useApi<ApiListResponse<BorrowApi>>(`/inventaris/pinjam?user_id=${user?.id}&limit=100`, { immediate: false })
    const { data: kategoriData, fetchData: fetchKategori } = useApi<ApiDataResponse<{ kategori: KategoriAlatApi[] }>>('/inventaris/kategori', { immediate: false })
    const { data: tarifData, fetchData: fetchTarif } = useApi<ApiDataResponse<{ tarif: TarifSewaApi[] }>>('/inventaris/tarif', { immediate: false })

    useEffect(() => {
        if (user) {
            fetchCatalog(undefined, true)
            fetchBorrows(undefined, true)
            fetchKategori(undefined, true)
            fetchTarif(undefined, true)
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user])

    const catalog = catalogData?.data || []
    const borrows = borrowData?.data || []
    const kategoriList = ['Semua', ...(kategoriData?.data?.kategori || []).filter((k) => k.is_enabled).map((k) => k.nama)]

    // Tarif dipetakan per alat (id dulu, nama sebagai cadangan) agar kartu bisa menampilkan harga.
    const tarifByAlat = new Map<string, number>()
    for (const t of tarifData?.data?.tarif || []) {
        const harga = Number(t.harga) || 0
        if (harga <= 0) continue
        if (t.alat_id) tarifByAlat.set(t.alat_id, harga)
        else tarifByAlat.set(`nama:${t.nama_alat}`, harga)
    }
    const tarifUntuk = (alat: InventoryApi) =>
        tarifByAlat.get(alat.id) ?? tarifByAlat.get(`nama:${alat.nama}`) ?? null

    const filteredCatalog = catalog.filter((item) => {
        const matchesSearch = item.nama.toLowerCase().includes(searchQuery.toLowerCase())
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

    const handlePinjam = (alat: InventoryApi) => {
        if (!alat.is_available) return
        setSelectedAlat(alat)
        setModalError(null)
        setIsModalOpen(true)
    }

    const handleSubmit = async () => {
        if (!selectedAlat) return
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

    const getKategoriIcon = (kat?: string) => {
        switch (kat?.toLowerCase()) {
            case 'kamera': return <Camera size={20} aria-hidden="true" />
            case 'audio': return <Mic size={20} aria-hidden="true" />
            case 'lighting': return <Lightbulb size={20} aria-hidden="true" />
            case 'monitor': return <Monitor size={20} aria-hidden="true" />
            case 'aksesoris': return <Gamepad2 size={20} aria-hidden="true" />
            default: return <Box size={20} aria-hidden="true" />
        }
    }

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">
            <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-6 sm:p-8 lg:p-10 text-white shadow-lg">
                <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="text-center md:text-left">
                        <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-1.5">Inventaris Media</h1>
                        <p className="text-brand-300 font-semibold text-sm">Pusat Peminjaman Alat Multimedia Pesantren</p>
                    </div>
                    <div className="flex gap-3 sm:gap-4">
                        <div className="bg-white/10 px-6 py-4 rounded-xl border border-white/10 flex flex-col items-center">
                            <span className="text-xs sm:text-[10px] font-bold text-brand-300 uppercase tracking-wider mb-1">Unit Siap Pakai</span>
                            <span className="text-2xl sm:text-3xl font-black">{catalog.reduce((n, i) => n + (i.is_available ? i.jumlah_tersedia : 0), 0)}</span>
                        </div>
                        <div className="bg-white/10 px-6 py-4 rounded-xl border border-white/10 flex flex-col items-center">
                            <span className="text-xs sm:text-[10px] font-bold text-amber-300 uppercase tracking-wider mb-1">Sedang Keluar</span>
                            <span className="text-2xl sm:text-3xl font-black">{borrows.filter((i) => i.status === 'approved' || i.status === 'terlambat').length}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-4">
                <div className="flex-1 relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" size={20} aria-hidden="true" />
                    <input 
                        type="text"
                        aria-label="Cari alat multimedia"
                        placeholder="Cari seri kamera, merk lensa, atau nama alat..."
                        className="w-full h-12 sm:h-14 pl-12 pr-4 rounded-xl bg-white border border-slate-200 focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/20 outline-none font-semibold text-slate-800 transition-all shadow-sm text-[16px] sm:text-sm"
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
                            className={`min-h-[44px] h-12 sm:h-14 px-5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
                                selectedKategori === kat 
                                ? 'bg-brand-600 text-white shadow-sm' 
                                : 'bg-white text-slate-600 border border-slate-200 hover:border-brand-300'
                            }`}
                        >
                            {kat}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6">
                {isLoadingCatalog ? (
                    Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="h-64 rounded-2xl bg-white animate-pulse border border-slate-100"></div>
                    ))
                ) : filteredCatalog.length > 0 ? (
                    filteredCatalog.map((item) => (
                        <div 
                            key={item.id}
                            role={item.is_available ? 'button' : undefined}
                            tabIndex={item.is_available ? 0 : undefined}
                            aria-disabled={!item.is_available}
                            onClick={() => handlePinjam(item)}
                            onKeyDown={(e) => {
                                if (item.is_available && (e.key === 'Enter' || e.key === ' ')) {
                                    e.preventDefault()
                                    handlePinjam(item)
                                }
                            }}
                            className={`min-w-0 group bg-white rounded-2xl overflow-hidden transition-all duration-200 border flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                                item.is_available 
                                ? 'hover:border-brand-400 cursor-pointer border-slate-200/80 shadow-sm hover:shadow-md' 
                                : 'opacity-70 grayscale border-slate-200 cursor-not-allowed'
                            }`}
                        >
                            <div className="p-5 pb-4">
                                <div className="flex justify-between items-start mb-4">
                                    <div className={`p-3 rounded-xl ${item.is_available ? 'bg-brand-50 text-brand-600' : 'bg-slate-100 text-slate-400'}`}>
                                        {getKategoriIcon(item.kategori)}
                                    </div>
                                    <span className={`text-xs sm:text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border ${
                                        item.is_available 
                                        ? 'bg-brand-50 text-brand-700 border-brand-200' 
                                        : 'bg-rose-50 text-rose-700 border-rose-200'
                                    }`}>
                                        {item.is_available ? 'Tersedia' : 'Dipakai'}
                                    </span>
                                </div>
                                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight mb-1 group-hover:text-brand-600 transition-colors line-clamp-2">
                                    {item.nama}
                                </h3>
                                <p className="text-xs text-slate-500 font-semibold mb-0.5">{item.kategori || 'Umum'}</p>
                                <p className="text-xs text-slate-400 font-mono mb-4">SN: {item.serial_number || 'Unit-Internal'}</p>
                                
                                <div className="h-px w-full bg-slate-100 mb-3"></div>

                                <div className="space-y-1.5 text-xs font-semibold">
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500">Kondisi</span>
                                        <span className="text-brand-700">{item.kondisi || 'Baik'}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500">Stok Siap</span>
                                        <span className={item.jumlah_tersedia > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                                            {item.jumlah_tersedia}/{item.jumlah ?? 1} unit
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500">Tarif Sewa</span>
                                        <span className="text-slate-700">
                                            {(() => {
                                                const tarif = tarifUntuk(item)
                                                return tarif ? `${rupiah(tarif)} / pinjam` : 'Belum ada tarif'
                                            })()}
                                        </span>
                                    </div>
                                </div>
                                <p className="mt-2.5 text-[11px] font-bold text-emerald-700">
                                    Peminjaman santri gratis
                                </p>
                            </div>
                            <div className={`min-h-[44px] h-11 flex items-center justify-center font-bold uppercase transition-all text-xs tracking-wider ${
                                item.is_available 
                                ? 'bg-brand-600 text-white group-hover:bg-brand-700' 
                                : 'bg-slate-200 text-slate-500'
                            }`}>
                                {item.is_available ? 'Ajukan Peminjaman' : 'Alat Tidak Tersedia'}
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="col-span-full py-16 text-center bg-white/80 rounded-2xl border border-dashed border-slate-200">
                         <Box className="w-12 h-12 mx-auto mb-3 text-slate-300" aria-hidden="true" />
                         <p className="text-base font-bold text-slate-600">Alat tidak ditemukan</p>
                         <p className="text-xs text-slate-400 mt-1">Ubah kata kunci pencarian atau pilih kategori lain.</p>
                    </div>
                )}
            </div>

            <div className="space-y-6">
                <div className="flex items-center gap-4 px-1">
                    <h2 className="text-2xl font-black text-slate-900 tracking-tight">Status Pinjaman Anda</h2>
                    <div className="h-px flex-1 bg-slate-200"></div>
                </div>

                {borrowMessage && (
                    <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
                        {borrowMessage}
                    </div>
                )}

                {isLoadingBorrows ? (
                    <div className="h-40 rounded-2xl bg-slate-100 animate-pulse"></div>
                ) : borrows.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                        {borrows.map((b) => (
                            <div key={b.id} className="min-w-0 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden">
                                <div className="relative z-10">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-10 h-10 rounded-xl shrink-0 bg-brand-50 flex items-center justify-center text-brand-600 border border-brand-100">
                                            {getKategoriIcon(b.alat?.kategori)}
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="text-sm font-extrabold text-slate-900 truncate">{b.alat?.nama}</h4>
                                            <div className="flex items-center gap-2 mt-1">
                                                <Badge variant={
                                                    b.status === 'approved' ? 'info' : 
                                                    b.status === 'terlambat' ? 'error' :
                                                    b.status === 'pending' ? 'warning' : 'default'
                                                }>
                                                    {b.status === 'approved' ? 'Sedang Dipinjam' : 
                                                     b.status === 'terlambat' ? 'Terlambat' :
                                                     b.status === 'pending' ? 'Menunggu Validasi' : b.status}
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
                                            className="mt-4 w-full min-h-[44px] h-11 sm:h-10 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold disabled:opacity-50 transition"
                                        >
                                            {cancellingId === b.id ? 'Membatalkan...' : 'Batalkan Pengajuan'}
                                        </button>
                                    )}
                                </div>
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

            <Modal
                isOpen={isModalOpen}
                onClose={() => { setIsModalOpen(false); setSelectedAlat(null); }}
                title="Formulir Peminjaman Alat"
                description="Isi detail penggunaan unit multimedia dengan bertanggung jawab."
            >
                <div className="space-y-5 pt-2">
                    {selectedAlat && (
                         <div className="p-4 rounded-xl bg-brand-50 border border-brand-100 flex items-center gap-4">
                            <div className="w-14 h-14 rounded-xl bg-white flex items-center justify-center text-brand-600 shadow-sm border border-brand-100 shrink-0">
                                {getKategoriIcon(selectedAlat.kategori)}
                            </div>
                            <div>
                                <h4 className="text-base font-black text-slate-900">{selectedAlat.nama}</h4>
                                <p className="text-xs text-brand-700 font-semibold mt-0.5">
                                    {selectedAlat.jumlah_tersedia} unit siap dipakai (peminjaman santri gratis)
                                </p>
                            </div>
                         </div>
                    )}

                    {modalError && (
                        <div className="p-3.5 bg-rose-50 text-rose-700 text-xs font-bold rounded-xl border border-rose-200">
                            {modalError}
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label htmlFor="pinjam-keperluan-input" className="text-sm font-bold text-slate-700 block">Nama Project / Keperluan (Opsional)</label>
                        <textarea
                            id="pinjam-keperluan-input"
                            className="w-full min-h-[100px] p-4 rounded-xl bg-slate-50 border border-slate-200 focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/20 outline-none font-medium text-[16px] sm:text-sm transition-all"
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
                            className="w-full min-h-[44px] h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/20 outline-none font-semibold text-[16px] sm:text-sm transition-all"
                            value={estimasiKembali}
                            onChange={(e) => setEstimasiKembali(e.target.value)}
                        />
                    </div>

                    <div className="flex gap-3 pt-4 border-t border-slate-100">
                        <Button 
                            variant="outline" 
                            className="flex-1 rounded-xl"
                            onClick={() => { setIsModalOpen(false); setSelectedAlat(null); }}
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
                </div>
            </Modal>
        </div>
    )
}
