'use client'

import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { 
    Plus, 
    Search, 
    Box, 
    Camera, 
    Mic, 
    Lightbulb, 
    Monitor, 
    Gamepad2, 
    Clock, 
    CheckCircle2, 
    AlertCircle, 
    ArrowUpRight,
    Filter,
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

    // limit besar: katalog dipakai apa adanya, tanpa paginasi server, jadi jangan sampai terpotong 20.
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
    }, [user])

    const catalog = catalogData?.data || []
    const borrows = borrowData?.data || []
    const kategoriList = ['Semua', ...(kategoriData?.data?.kategori || []).filter((k) => k.is_enabled).map((k) => k.nama)]

    // Tarif dipetakan per alat (id dulu, nama sebagai cadangan) supaya kartu bisa menampilkan harga.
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

    /** Batalkan pengajuan yang masih pending — hanya milik sendiri, dijaga backend. */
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
            case 'kamera': return <Camera size={20} />
            case 'audio': return <Mic size={20} />
            case 'lighting': return <Lightbulb size={20} />
            case 'monitor': return <Monitor size={20} />
            case 'aksesoris': return <Gamepad2 size={20} />
            default: return <Box size={20} />
        }
    }

    return (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
            {/* Header Section */}
            <div className="relative overflow-hidden rounded-[40px] bg-slate-900 p-8 lg:p-12 text-white shadow-2xl">
                <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-brand-500/10 blur-[120px] -mr-32 -mt-32 rounded-full"></div>
                <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-8">
                    <div className="text-center md:text-left">
                        <h1 className="text-4xl lg:text-5xl font-black tracking-tight mb-2 uppercase">Inventaris Media</h1>
                        <p className="text-brand-400 font-bold uppercase tracking-widest text-sm italic">Pusat Peminjaman Alat Multimedia Pesantren</p>
                    </div>
                    <div className="flex gap-4">
                        <div className="glass-panel px-8 py-5 rounded-3xl border-white/10 flex flex-col items-center">
                            <span className="text-xs sm:text-[10px] font-black text-brand-500 uppercase tracking-[0.2em] mb-1">Unit Siap Pakai</span>
                            <span className="text-3xl font-black">{catalog.reduce((n, i) => n + (i.is_available ? i.jumlah_tersedia : 0), 0)}</span>
                        </div>
                        <div className="glass-panel px-8 py-5 rounded-3xl border-white/10 flex flex-col items-center">
                            <span className="text-xs sm:text-[10px] font-black text-amber-500 uppercase tracking-[0.2em] mb-1">Sedang Keluar</span>
                            <span className="text-3xl font-black">{borrows.filter((i) => i.status === 'approved' || i.status === 'terlambat').length}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Controls Bar */}
            <div className="flex flex-col lg:flex-row gap-6">
                <div className="flex-1 relative group">
                    <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-brand-500 transition-colors" size={20} />
                    <input 
                        type="text" 
                        placeholder="Cari seri kamera, merk lensa, atau nama alat..."
                        className="w-full h-16 pl-16 pr-6 rounded-3xl bg-white border-2 border-slate-100 focus:border-brand-500 outline-none font-bold text-slate-800 transition-all shadow-sm text-[16px] sm:text-sm"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
                    {kategoriList.map((kat) => (
                        <button
                            key={kat}
                            onClick={() => setSelectedKategori(kat)}
                            className={`h-16 px-8 rounded-3xl font-black text-xs uppercase tracking-widest transition-all ${
                                selectedKategori === kat 
                                ? 'bg-brand-600 text-white shadow-xl shadow-brand-500/20' 
                                : 'bg-white text-slate-500 border-2 border-slate-100 hover:border-brand-200'
                            }`}
                        >
                            {kat}
                        </button>
                    ))}
                </div>
            </div>

            {/* Catalog Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-8">
                {isLoadingCatalog ? (
                    Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="h-40 rounded-2xl sm:h-[380px] sm:rounded-[40px] bg-white animate-pulse border-2 border-slate-50"></div>
                    ))
                ) : filteredCatalog.length > 0 ? (
                    filteredCatalog.map((item) => (
                        <div 
                            key={item.id} 
                            onClick={() => handlePinjam(item)}
                            className={`min-w-0 group glass-panel rounded-2xl sm:rounded-[40px] overflow-hidden transition-all duration-500 border-2 ${
                                item.is_available 
                                ? 'hover:-translate-y-3 hover:border-brand-500 cursor-pointer border-white shadow-xl shadow-slate-200/50' 
                                : 'opacity-70 grayscale border-slate-100 cursor-not-allowed'
                            }`}
                        >
                            <div className="p-3 pb-2 sm:p-8 sm:pb-4">
                                <div className="flex justify-between items-start mb-2 sm:mb-6">
                                    <div className={`p-2 sm:p-4 rounded-2xl ${item.is_available ? 'bg-brand-50 text-brand-600' : 'bg-slate-100 text-slate-400'}`}>
                                        {getKategoriIcon(item.kategori)}
                                    </div>
                                    <span className={`text-xs sm:text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl border ${
                                        item.is_available 
                                        ? 'bg-brand-100/50 text-brand-700 border-brand-200' 
                                        : 'bg-rose-100/50 text-rose-700 border-rose-200'
                                    }`}>
                                        {item.is_available ? 'Tersedia' : 'Dipakai'}
                                    </span>
                                </div>
                                <h3 className="text-sm sm:text-xl font-black text-slate-900 leading-tight mb-2 group-hover:text-brand-600 transition-colors uppercase tracking-tight line-clamp-2">
                                    {item.nama}
                                </h3>
                                <p className="max-sm:tracking-normal text-xs sm:text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1">{item.kategori || 'Umum'}</p>
                                <p className="max-sm:tracking-normal max-sm:mb-3 text-xs text-slate-400 font-bold uppercase tracking-widest mb-6">SN: {item.serial_number || 'Unit-Internal'}</p>
                                
                                <div className="h-[1px] w-full bg-slate-100 mb-3 sm:mb-6"></div>

                                <div className="flex items-center justify-between max-sm:tracking-normal text-xs sm:text-[11px] font-black uppercase tracking-widest">
                                    <span className="text-slate-400">Kondisi</span>
                                    <span className="text-brand-500">{item.kondisi || 'Baik'}</span>
                                </div>
                                <div className="flex items-center justify-between max-sm:tracking-normal text-xs sm:text-[11px] font-black uppercase tracking-widest mt-2">
                                    <span className="text-slate-400">Stok Siap</span>
                                    <span className={item.jumlah_tersedia > 0 ? 'text-emerald-600' : 'text-rose-500'}>
                                        {item.jumlah_tersedia}/{item.jumlah ?? 1} unit
                                    </span>
                                </div>
                                <div className="flex items-center justify-between max-sm:tracking-normal text-xs sm:text-[11px] font-black uppercase tracking-widest mt-2">
                                    <span className="text-slate-400">Tarif Sewa</span>
                                    <span className="text-brand-500">
                                        {(() => {
                                            const tarif = tarifUntuk(item)
                                            return tarif ? `${rupiah(tarif)} / pinjam` : 'Belum ada tarif'
                                        })()}
                                    </span>
                                </div>
                                <p className="max-sm:tracking-wide mt-2 text-[10px] sm:text-[9px] font-bold uppercase tracking-widest text-emerald-600">
                                    Peminjaman santri gratis
                                </p>
                            </div>
                            <div className={`h-11 sm:h-14 flex items-center justify-center font-black uppercase transition-all text-xs max-sm:tracking-wider sm:text-[10px] sm:tracking-[0.3em] ${
                                item.is_available 
                                ? 'bg-brand-600 text-white group-hover:bg-slate-900' 
                                : 'bg-slate-200 text-slate-400'
                            }`}>
                                {item.is_available ? 'Ajukan Peminjaman' : 'Alat Tidak Tersedia'}
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="col-span-full py-16 sm:py-32 text-center glass-panel rounded-3xl sm:rounded-[50px] border-dashed border-4 border-slate-100">
                         <Box className="w-12 h-12 sm:w-20 sm:h-20 mx-auto mb-6 text-slate-200" />
                         <p className="text-base sm:text-2xl font-black text-slate-300 uppercase tracking-widest">Alat Tidak Ditemukan</p>
                    </div>
                )}
            </div>

            {/* My Active Borrows Section */}
            <div className="space-y-8">
                <div className="flex items-center gap-4 px-2">
                    <h2 className="text-3xl font-black text-slate-900 tracking-tight">Status Pinjaman Anda</h2>
                    <div className="h-[2px] flex-1 bg-slate-100"></div>
                </div>

                {borrowMessage && (
                    <div className="px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600">
                        {borrowMessage}
                    </div>
                )}

                {isLoadingBorrows ? (
                    <div className="h-40 rounded-2xl sm:rounded-[40px] bg-slate-100 animate-pulse"></div>
                ) : borrows.length > 0 ? (
                    <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                        {borrows.map((b) => (
                            <div key={b.id} className="min-w-0 glass-panel p-3 sm:p-8 rounded-2xl sm:rounded-[40px] border-brand-100 bg-brand-50/20 relative overflow-hidden group">
                                <div className="hidden sm:block absolute top-0 right-0 p-4 translate-x-4 -translate-y-4 opacity-10 text-brand-600 group-hover:scale-125 transition-transform duration-700">
                                    <Clock size={120} />
                                </div>
                                <div className="relative z-10">
                                    <div className="flex items-center gap-2 sm:gap-3 mb-3 sm:mb-6">
                                        <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl shrink-0 bg-white flex items-center justify-center text-brand-600 shadow-sm border border-brand-100">
                                            {getKategoriIcon(b.alat?.kategori)}
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="max-sm:text-xs max-sm:leading-snug font-extrabold text-slate-900 uppercase tracking-tight">{b.alat?.nama}</h4>
                                            <div className="flex items-center gap-2 mt-1">
                                                <Badge className={`max-sm:tracking-normal text-xs sm:text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-lg border ${
                                                    b.status === 'approved' ? 'bg-brand-600 text-white border-none' : 
                                                    b.status === 'terlambat' ? 'bg-rose-600 text-white border-none' :
                                                    b.status === 'pending' ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-slate-500 text-white border-none'
                                                }`}>
                                                    {b.status === 'approved' ? 'Sedang Dipinjam' : 
                                                     b.status === 'terlambat' ? 'Terlambat' :
                                                     b.status === 'pending' ? 'Tunggu Validasi' : b.status}
                                                </Badge>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-4 max-sm:space-y-2">
                                        <div className="flex max-sm:flex-col sm:justify-between items-center max-sm:items-start text-xs sm:text-[10px] max-sm:tracking-normal font-black uppercase tracking-widest border-b border-brand-100/50 pb-2">
                                            <span className="text-slate-400">Waktu Ambil</span>
                                            <span className="text-slate-700">{format(new Date(b.created_at), 'dd MMM (HH:mm)', { locale: id })}</span>
                                        </div>
                                        <div className="flex max-sm:flex-col sm:justify-between items-center max-sm:items-start text-xs sm:text-[10px] max-sm:tracking-normal font-black uppercase tracking-widest">
                                            <span className="text-slate-400">Wajib Kembali</span>
                                            <span className="text-rose-500">{format(new Date(b.estimasi_kembali), 'dd MMM (HH:mm)', { locale: id })}</span>
                                        </div>
                                    </div>

                                    {b.status === 'pending' && (
                                        <button
                                            type="button"
                                            onClick={() => handleCancelBorrow(b.id)}
                                            disabled={cancellingId !== null}
                                            className="mt-4 w-full h-11 sm:h-10 rounded-xl border-2 border-rose-200 text-rose-600 text-xs sm:text-[10px] max-sm:tracking-normal font-black uppercase tracking-widest disabled:opacity-50 active:scale-[0.98] transition"
                                        >
                                            {cancellingId === b.id ? 'Membatalkan...' : 'Batalkan Pengajuan'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="py-12 sm:py-20 text-center glass-panel rounded-3xl sm:rounded-[50px] bg-slate-50/50 border-2 border-dashed border-slate-200">
                        <History className="w-12 h-12 sm:w-16 sm:h-16 mx-auto mb-4 text-slate-300" />
                        <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">Anda tidak sedang meminjam alat apapun.</p>
                    </div>
                )}
            </div>

            {/* Modal Pinjam */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => { setIsModalOpen(false); setSelectedAlat(null); }}
                title="Formulir Peminjaman Alat"
                description="Harap isi detail penggunaan unit multimedia dengan bertanggung jawab."
            >
                <div className="space-y-6 pt-4">
                    {selectedAlat && (
                         <div className="p-6 rounded-[30px] bg-brand-50 border border-brand-100 flex items-center gap-6">
                            <div className="w-20 h-20 rounded-2xl bg-white flex items-center justify-center text-brand-600 shadow-sm border border-brand-100">
                                {getKategoriIcon(selectedAlat.kategori)}
                            </div>
                            <div>
                                <h4 className="text-lg font-black text-slate-900 uppercase tracking-tight">{selectedAlat.nama}</h4>
                                <p className="text-xs text-brand-700 font-bold uppercase tracking-widest mt-1">
                                    {selectedAlat.jumlah_tersedia} unit siap — peminjaman santri tidak dipungut biaya
                                </p>
                            </div>
                         </div>
                    )}

                    {modalError && (
                        <div className="p-4 bg-red-50 text-red-600 text-xs font-bold rounded-2xl border border-red-200">
                            {modalError}
                        </div>
                    )}

                    <div className="space-y-2">
                        <label className="text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nama Project (Opsional)</label>
                        <textarea
                            className="w-full min-h-[120px] p-5 rounded-[25px] bg-slate-50 border-2 border-slate-100 focus:border-brand-500 outline-none font-medium text-[16px] sm:text-sm transition-all shadow-inner"
                            placeholder="Sebutkan detail project atau alasan peminjaman..."
                            value={keperluan}
                            onChange={(e) => setKeperluan(e.target.value)}
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Batas Waktu Pengembalian</label>
                        <div className="relative">
                            <input
                                type="datetime-local"
                                min={`${todayInput()}T00:00`}
                                className="w-full h-14 p-4 rounded-2xl bg-slate-50 border-2 border-slate-100 focus:border-brand-500 outline-none font-bold text-[16px] sm:text-sm transition-all shadow-inner px-6"
                                value={estimasiKembali}
                                onChange={(e) => setEstimasiKembali(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="flex gap-4 pt-6">
                        <Button 
                            variant="outline" 
                            className="flex-1 h-14 rounded-2xl border-2 font-black uppercase tracking-widest text-xs sm:text-[10px]"
                            onClick={() => { setIsModalOpen(false); setSelectedAlat(null); }}
                        >
                            Batalkan
                        </Button>
                        <Button 
                            className="flex-[2] h-14 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-black uppercase tracking-[0.2em] text-xs sm:text-[10px] shadow-xl shadow-brand-500/20"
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

function Badge({ children, className }: { children: React.ReactNode, className?: string }) {
    return <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${className}`}>{children}</span>
}