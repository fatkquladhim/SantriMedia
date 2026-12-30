'use client'

import { useMemo, useEffect, useRef, useState } from 'react'
import { useApi, invalidateCache } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import {
    StaffAlatProfil, Alat, Sewa, HargaSewaItem, KasEntri,
    mapAlatFromApi, mapSewaFromApi, mapHargaFromApi, mapKasFromApi,
    mapProfilFromApi, mapProfilToApi,
} from '@/features/staff-alat/lib/staffAlatTypes'
import { getErrorMessage, formatRupiah } from '@/features/staff-alat/lib/staffAlatUtils'
import { User, Calendar, Wallet, Upload, FileOutput, RefreshCw, ShieldCheck, CheckCircle2, ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { ApiDataResponse, ApiListResponse, UploadApiResponse } from '@/types/api'

interface KasRespon {
    items: Parameters<typeof mapKasFromApi>[0][]
    saldo: number
    total: number
}

const SUMBER_LABEL: Record<string, string> = {
    sewa: 'Pembayaran Sewa',
    penyesuaian: 'Mutasi Manual',
    rekonsiliasi: 'Koreksi Sistem',
}

export default function ProfilKasTab() {
    const [isEditing, setIsEditing] = useState(false)
    const [formNama, setFormNama] = useState('')
    const [formSejak, setFormSejak] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [customLogo, setCustomLogo] = useState('')

    const [kasAmount, setKasAmount] = useState('')
    const [kasArah, setKasArah] = useState<'masuk' | 'keluar'>('masuk')
    const [kasKeterangan, setKasKeterangan] = useState('')
    const [kasError, setKasError] = useState<string | null>(null)
    const [isSavingKas, setIsSavingKas] = useState(false)
    const [isRecomputeOpen, setIsRecomputeOpen] = useState(false)
    const [isRecomputing, setIsRecomputing] = useState(false)
    const [isExportingBackup, setIsExportingBackup] = useState(false)

    const { data: profilRes, isLoading: isLoadingProfil, fetchData: fetchProfil } = useApi<ApiDataResponse<Parameters<typeof mapProfilFromApi>[0]>>('/staff-alat/profil', { immediate: false })
    const { data: kasRes, fetchData: fetchKas } = useApi<ApiDataResponse<KasRespon>>('/staff-alat/kas?limit=50', { immediate: false })

    const profil: StaffAlatProfil | null = useMemo(() => (profilRes?.data ? mapProfilFromApi(profilRes.data) : null), [profilRes])
    const kasEntries: KasEntri[] = useMemo(() => (kasRes?.data?.items || []).map(mapKasFromApi), [kasRes])
    // Ledger adalah sumber saldo; uang_alat di profil hanya cache hasil rekonsiliasi.
    const saldoKas = kasRes?.data?.saldo ?? profil?.uangAlat ?? 0

    useEffect(() => {
        void Promise.all([fetchProfil(), fetchKas()])
    }, [fetchProfil, fetchKas])

    const handleRefresh = async () => {
        invalidateCache('/staff-alat/profil')
        invalidateCache('/staff-alat/kas?limit=50')
        await Promise.all([fetchProfil(), fetchKas()])
    }

    const handleExportBackup = async () => {
        setIsExportingBackup(true)
        try {
            const [alatData, sewaData, hargaData, { downloadExcelBackup }] = await Promise.all([
                apiFetch<ApiListResponse<Parameters<typeof mapAlatFromApi>[0]>>('/inventaris?limit=100'),
                apiFetch<ApiListResponse<Parameters<typeof mapSewaFromApi>[0]>>('/staff-alat/sewa?limit=100'),
                apiFetch<ApiListResponse<Parameters<typeof mapHargaFromApi>[0]>>('/staff-alat/harga-sewa?limit=100'),
                import('@/features/staff-alat/lib/excelService'),
            ])
            const alat: Alat[] = (alatData?.data || []).map(mapAlatFromApi)
            const sewa: Sewa[] = (sewaData?.data || []).map(mapSewaFromApi)
            const hargaSewaList: HargaSewaItem[] = (hargaData?.data || []).map(mapHargaFromApi)
            await downloadExcelBackup({
                alat,
                sewa,
                hargaSewaList,
                profil: profil || {
                    id: '',
                    namaStaff: 'Pengurus Mediatech',
                    sejak: 'Januari 2025',
                    uangAlat: saldoKas,
                    logoUrl: null,
                },
            })
        } catch (err: unknown) {
            alert(getErrorMessage(err, 'Gagal mengunduh backup Excel'))
        } finally {
            setIsExportingBackup(false)
        }
    }

    const startEditing = () => {
        setFormNama(profil?.namaStaff || '')
        setFormSejak(profil?.sejak || '')
        setIsEditing(true)
    }

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!formNama.trim()) return
        setSubmitting(true)
        try {
            let logoUrl = profil?.logoUrl || null
            if (customLogo) {
                const res = await fetch(customLogo)
                const blob = await res.blob()
                const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : blob.type === 'image/gif' ? 'gif' : 'jpg'
                const file = new File([blob], `logo-upload.${ext}`, { type: blob.type || 'image/jpeg' })
                const formData = new FormData()
                formData.append('file', file)
                const uploadRes = await apiFetch<UploadApiResponse>('/upload/alat-image', { method: 'POST', body: formData })
                logoUrl = uploadRes?.data?.url || logoUrl
            }
            await apiFetch('/staff-alat/profil', {
                method: 'PUT',
                body: JSON.stringify(mapProfilToApi({
                    namaStaff: formNama,
                    sejak: formSejak,
                    logoUrl,
                })),
            })
            setIsEditing(false)
            setCustomLogo('')
            await handleRefresh()
        } catch (err: unknown) {
            alert(getErrorMessage(err, 'Gagal menyimpan profil'))
        } finally {
            setSubmitting(false)
        }
    }

    const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (!file.type.startsWith('image/')) {
            alert('Hanya file gambar yang diperbolehkan!')
            return
        }
        const reader = new FileReader()
        reader.onload = (ev) => {
            const base64 = ev.target?.result as string
            setCustomLogo(base64)
        }
        reader.readAsDataURL(file)
    }

    const handleRecordKas = async (e: React.FormEvent) => {
        e.preventDefault()
        const nilai = Math.abs(Number(kasAmount.replace(/[^\d]/g, '')) || 0)
        if (nilai === 0) { setKasError('Isi nilai mutasi lebih besar dari 0'); return }
        if (kasKeterangan.trim().length < 3) { setKasError('Keterangan wajib diisi (minimal 3 karakter)'); return }
        setIsSavingKas(true)
        setKasError(null)
        try {
            await apiFetch('/staff-alat/kas', {
                method: 'POST',
                body: JSON.stringify({
                    amount: kasArah === 'masuk' ? nilai : -nilai,
                    keterangan: kasKeterangan.trim(),
                }),
            })
            setKasAmount('')
            setKasKeterangan('')
            await handleRefresh()
        } catch (err: unknown) {
            setKasError(getErrorMessage(err, 'Gagal mencatat mutasi kas'))
        } finally {
            setIsSavingKas(false)
        }
    }

    const handleRecompute = async () => {
        setIsRecomputing(true)
        try {
            await apiFetch('/staff-alat/profil/recompute', { method: 'POST' })
            setIsRecomputeOpen(false)
            await handleRefresh()
        } catch (err: unknown) {
            alert(getErrorMessage(err, 'Gagal menyamakan saldo dengan ledger'))
        } finally {
            setIsRecomputing(false)
        }
    }

    if (isLoadingProfil && !profil) {
        return <div className="py-20 text-center text-slate-400 font-medium">Memuat profil...</div>
    }

    return (
        <div className="space-y-5 sm:space-y-6">
            {/* Header */}
            <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Profil &amp; Kas Uang Alat</h2>
                <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
                    Kelola profil pengurus dan kas keuangan. Saldo dihitung otomatis dari ledger mutasi.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
                {/* Staff Profile Card */}
                <Card className="p-4 sm:p-6 rounded-2xl lg:col-span-1 relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-brand-50 text-brand-600 p-2 text-xs sm:text-[10px] font-black uppercase tracking-wider rounded-bl-xl border-l border-b border-brand-100">
                        Staff Aktif
                    </div>

                    <div className="flex flex-col items-center text-center space-y-4">
                        <div className="relative group w-24 h-24 rounded-full overflow-hidden border-2 border-slate-200 shadow-lg bg-brand-50 flex items-center justify-center">
                            {customLogo || profil?.logoUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={customLogo || profil?.logoUrl || ''}
                                    alt="Staff Logo"
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                />
                            ) : (
                                <User size={38} className="text-brand-600" aria-hidden="true" />
                            )}
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                                title="Ganti Foto Profil / Logo"
                            >
                                <Upload size={20} className="text-white" />
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleLogoChange}
                                className="hidden"
                            />
                        </div>

                        {!isEditing ? (
                            <div className="space-y-1 w-full">
                                <h3 className="text-lg font-black text-slate-900">{profil?.namaStaff}</h3>
                                <p className="text-xs text-brand-600 font-bold flex items-center justify-center gap-1.5">
                                    <Calendar size={14} /> Menjabat Sejak: {profil?.sejak}
                                </p>
                                <div className="mt-4 p-3 bg-emerald-50 rounded-xl border border-emerald-200 inline-flex items-center gap-2 w-full justify-center">
                                    <Wallet size={18} className="text-emerald-600 shrink-0" />
                                    <div className="text-left">
                                        <span className="text-xs sm:text-[9px] text-emerald-600/60 font-black uppercase block leading-none">Saldo Kas (dari Ledger)</span>
                                        <span className="text-sm font-mono font-black text-emerald-700">{formatRupiah(saldoKas)}</span>
                                    </div>
                                </div>
                                <Button onClick={startEditing} variant="outline" className="w-full mt-4 rounded-xl">
                                    Edit Profil
                                </Button>
                            </div>
                        ) : (
                            <form onSubmit={handleSave} className="space-y-4 text-left w-full">
                                <Input label="Nama Staff" required value={formNama} onChange={(e) => setFormNama(e.target.value)} />
                                <Input label="Sejak Kapan Menjabat" required value={formSejak} onChange={(e) => setFormSejak(e.target.value)} />
                                {customLogo && (
                                    <div className="flex items-center gap-2">
                                        <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 font-black"><CheckCircle2 size={12} /> Logo baru siap disimpan</Badge>
                                        <button type="button" onClick={() => setCustomLogo('')} className="text-xs text-rose-500 font-bold hover:underline">Batal</button>
                                    </div>
                                )}
                                <div className="flex gap-2 pt-2">
                                    <Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={() => setIsEditing(false)}>Batal</Button>
                                    <Button type="submit" isLoading={submitting} className="flex-1 bg-brand-600 hover:bg-brand-700 text-white rounded-xl">Simpan</Button>
                                </div>
                            </form>
                        )}
                    </div>
                </Card>

                {/* Right Side */}
                <div className="lg:col-span-2 space-y-5 sm:space-y-6">
                    {/* Kas Card - flat on mobile to prevent nested card-in-card clutter */}
                    <Card className="p-0 sm:p-6 rounded-none sm:rounded-2xl border-0 sm:border bg-transparent sm:bg-white dark:sm:bg-slate-900 shadow-none sm:shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 mb-5">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                    <ShieldCheck size={18} className="text-emerald-500 shrink-0" aria-hidden="true" /> Ledger Kas Uang Alat
                                </h3>
                                <p className="text-xs text-slate-500">Setiap mutasi tercatat dengan keterangan. Saldo = jumlah semua baris ledger.</p>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs sm:text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200 w-fit shrink-0">
                                Append-only
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 md:col-span-2">
                                <span className="text-xs sm:text-[10px] font-black text-emerald-600 uppercase tracking-widest block">Saldo Saat Ini</span>
                                <p className="text-2xl sm:text-3xl font-mono font-black text-emerald-700 break-all">{formatRupiah(saldoKas)}</p>
                                <p className="text-xs sm:text-[11px] text-emerald-700/70 mt-1">
                                    {Number(kasRes?.data?.total || 0)} mutasi tercatat
                                </p>
                            </div>
                            <div className="space-y-2">
                                <Button variant="outline" className="w-full rounded-xl text-slate-600 border-slate-200" onClick={() => setIsRecomputeOpen(true)}>
                                    <RefreshCw size={14} /> Samakan Cache Saldo
                                </Button>
                                <p className="text-xs sm:text-[11px] text-slate-400 leading-relaxed">
                                    Hanya menyinkronkan angka cache di profil dengan ledger. Tidak mengubah uang.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleRecordKas} className="mt-5 space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sm:bg-slate-50/60 dark:sm:bg-slate-800/60 p-4">
                            <p className="text-xs font-black uppercase tracking-wider text-slate-500">Catat Mutasi Manual</p>
                            {kasError && (
                                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{kasError}</div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="flex gap-2">
                                    {(['masuk', 'keluar'] as const).map((arah) => (
                                        <button
                                            key={arah}
                                            type="button"
                                            onClick={() => setKasArah(arah)}
                                            className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-1 rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors ${
                                                kasArah === arah
                                                    ? arah === 'masuk' ? 'border-emerald-300 bg-emerald-100 text-emerald-700' : 'border-rose-300 bg-rose-100 text-rose-700'
                                                    : 'border-slate-200 bg-white text-slate-500'
                                            }`}
                                        >
                                            {arah === 'masuk' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                                            {arah}
                                        </button>
                                    ))}
                                </div>
                                <input
                                    aria-label="Nilai mutasi kas"
                                    inputMode="numeric"
                                    value={kasAmount}
                                    onChange={(e) => setKasAmount(e.target.value)}
                                    placeholder="Nilai (Rp)"
                                    className="h-11 sm:h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-[16px] sm:text-sm font-mono focus:border-emerald-500 focus:outline-none"
                                />
                                <input
                                    aria-label="Keterangan mutasi kas"
                                    value={kasKeterangan}
                                    onChange={(e) => setKasKeterangan(e.target.value)}
                                    placeholder="Keterangan wajib"
                                    className="h-11 sm:h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-[16px] sm:text-sm focus:border-emerald-500 focus:outline-none"
                                />
                            </div>
                            <Button type="submit" isLoading={isSavingKas} className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl">
                                Simpan Mutasi
                            </Button>
                        </form>

                        {/* Mobile Ledger Cards */}
                        <div className="md:hidden mt-5 space-y-2">
                            {kasEntries.length === 0 ? (
                                <p className="p-5 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">Belum ada mutasi kas tercatat.</p>
                            ) : (
                                kasEntries.map((entri) => (
                                    <div key={entri.id} className="p-3 rounded-xl border border-slate-200 bg-white space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-mono text-slate-500">
                                                {new Date(entri.occurredAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                                            </span>
                                            <span className={`font-mono text-sm font-bold ${entri.arah === 'masuk' ? 'text-emerald-600' : 'text-rose-500'}`}>
                                                {entri.arah === 'masuk' ? '+' : '-'}{formatRupiah(Math.abs(entri.jumlah))}
                                            </span>
                                        </div>
                                        <p className="text-xs font-semibold text-slate-800 break-words">{entri.keterangan}</p>
                                        <p className="text-[11px] text-slate-500">{SUMBER_LABEL[entri.sumber] || entri.sumber}</p>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Desktop Ledger Table */}
                        <div className="hidden md:block mt-5 border border-slate-200 rounded-xl overflow-x-auto">
                            <table className="w-full min-w-[520px] text-left border-collapse text-xs md:text-sm">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200 font-black uppercase tracking-wider text-slate-500">
                                        <th className="p-3">Tanggal</th>
                                        <th className="p-3">Sumber</th>
                                        <th className="p-3">Keterangan</th>
                                        <th className="p-3 text-right">Mutasi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 font-medium">
                                    {kasEntries.length === 0 ? (
                                        <tr><td colSpan={4} className="p-6 text-center text-slate-400">Belum ada mutasi kas tercatat.</td></tr>
                                    ) : (
                                        kasEntries.map((entri) => (
                                            <tr key={entri.id} className="hover:bg-slate-50">
                                                <td className="p-3 whitespace-nowrap font-mono text-slate-500">
                                                    {new Date(entri.occurredAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                </td>
                                                <td className="p-3 whitespace-nowrap text-slate-600">{SUMBER_LABEL[entri.sumber] || entri.sumber}</td>
                                                <td className="p-3 max-w-[240px]"><div className="truncate" title={entri.keterangan}>{entri.keterangan}</div></td>
                                                <td className={`p-3 text-right font-mono font-bold ${entri.arah === 'masuk' ? 'text-emerald-600' : 'text-rose-500'}`}>
                                                    {entri.arah === 'masuk' ? '+' : '-'}{formatRupiah(Math.abs(entri.jumlah))}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* Backup Card */}
                    <Card className="p-4 sm:p-6 rounded-2xl border-emerald-200">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 mb-4">
                            <div>
                                <h3 className="font-black text-slate-900 text-base flex items-center gap-2 text-emerald-700">
                                    <FileOutput size={20} className="text-emerald-500" /> Format Excel Backup
                                </h3>
                                <p className="text-xs text-slate-500">Unduh seluruh data (alat, sewa, tarif, profil) dalam satu file Excel (.xlsx).</p>
                            </div>
                            <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 font-black">4 Sheet</Badge>
                        </div>

                        <div className="space-y-4">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs sm:text-[11px] text-emerald-700">
                                <div className="p-2 rounded bg-emerald-50 border border-emerald-100 text-center font-bold">1. Data Alat</div>
                                <div className="p-2 rounded bg-emerald-50 border border-emerald-100 text-center font-bold">2. Transaksi Sewa</div>
                                <div className="p-2 rounded bg-emerald-50 border border-emerald-100 text-center font-bold">3. Tarif Harga</div>
                                <div className="p-2 rounded bg-emerald-50 border border-emerald-100 text-center font-bold">4. Profil & Kas</div>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                    <User size={16} className="text-brand-500" aria-hidden="true" />
                                    <span><strong>{profil?.namaStaff}</strong> (Menjabat sejak {profil?.sejak})</span>
                                </div>
                                <Button
                                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                                    isLoading={isExportingBackup}
                                    onClick={handleExportBackup}
                                >
                                    <FileOutput size={16} /> Unduh File Excel (.xlsx)
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            <ConfirmDialog
                isOpen={isRecomputeOpen}
                title="Samakan cache saldo dengan ledger?"
                description="Menulis ulang angka uang_alat di profil agar sama dengan total mutasi ledger. Tidak ada uang yang berubah."
                confirmLabel="Samakan Sekarang"
                isLoading={isRecomputing}
                onConfirm={handleRecompute}
                onClose={() => setIsRecomputeOpen(false)}
            />
        </div>
    )
}
