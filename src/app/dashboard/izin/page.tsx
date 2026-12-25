'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PageTipBanner } from '@/components/onboarding/QuickGuide'
import { Plus, Calendar, Clock, MapPin, CheckCircle2, XCircle, AlertCircle, History } from 'lucide-react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import type { ApiListResponse, IzinApi } from '@/types/api'

export default function IzinPage() {
    const router = useRouter()
    const { user } = useAuthStore()
    const isAdmin = user?.baseRole === 'admin'

    const { data, isLoading, error, fetchData } = useApi<ApiListResponse<IzinApi>>('/izin', { immediate: false })

    useEffect(() => {
        if (user) {
            if (isAdmin) {
                router.replace('/dashboard/admin/izin')
                return
            }
            fetchData()
        }
    }, [user, fetchData, isAdmin, router])

    const izinList = data?.data || []

    const [isModalOpen, setIsModalOpen] = useState(false)
    const [formData, setFormData] = useState({
        alasan: 'Tugas Multimedia',
        tujuan: 'Kantor Multimedia',
        jam_keluar: '',
        estimasi_kembali: ''
    })
    const [submitting, setSubmitting] = useState(false)
    const [submitError, setSubmitError] = useState<string | null>(null)

    const handleSubmit = async () => {
        setSubmitError(null)
        if (!formData.jam_keluar || !formData.estimasi_kembali) {
            setSubmitError('Harap isi jam mulai dan estimasi selesai.')
            return
        }

        setSubmitting(true)
        try {
            const now = new Date()

            const [hKeluar, mKeluar] = formData.jam_keluar.split(':').map(Number)
            const dateKeluar = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hKeluar, mKeluar)

            const [hKembali, mKembali] = formData.estimasi_kembali.split(':').map(Number)
            const dateKembali = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hKembali, mKembali)

            // Jika jam kembali lebih awal dari jam keluar, anggap berlanjut ke hari berikutnya.
            if (dateKembali < dateKeluar) {
                dateKembali.setDate(dateKembali.getDate() + 1)
            }

            const payload = {
                ...formData,
                jam_keluar: dateKeluar.toISOString(),
                estimasi_kembali: dateKembali.toISOString()
            }

            await apiFetch('/izin', {
                method: 'POST',
                body: JSON.stringify(payload)
            })
            setIsModalOpen(false)
            setFormData({ alasan: 'Tugas Multimedia', tujuan: 'Kantor Multimedia', jam_keluar: '', estimasi_kembali: '' })
            fetchData()
        } catch (err) {
            setSubmitError(getApiErrorMessage(err, 'Gagal mengirim pengajuan izin.'))
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">Izin Keluar / Bermalam</h1>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">Ajukan izin dan pantau status persetujuan staf kantor.</p>
                </div>
                <Button
                    className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl shadow-sm"
                    onClick={() => { setSubmitError(null); setIsModalOpen(true) }}
                >
                    <Plus size={18} aria-hidden="true" /> Pengajuan Baru
                </Button>
            </div>

            <PageTipBanner
                pageKey="izin"
                title="Ajukan Izin Malam Sebelum Beraktivitas"
                message="Isi keperluan, tujuan, jam mulai, dan estimasi selesai lewat tombol Pengajuan Baru. Pengajuan yang belum diproses dan sudah melewati estimasi kembali otomatis ditandai Kedaluwarsa."
            />

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title="Form Pengajuan Izin"
                description="Pastikan alasan dan durasi izin sudah sesuai dengan peraturan."
                size="lg"
            >
                <div className="space-y-5 pt-2">
                    {submitError && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2.5 text-sm font-medium">
                            <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
                            <span>{submitError}</span>
                        </div>
                    )}
                    <div className="space-y-2 focus-within:text-brand-700 transition-colors">
                        <label htmlFor="izin-alasan-input" className="text-sm font-bold text-slate-700 ml-1 block">Keperluan / Alasan Izin</label>
                        <textarea
                            id="izin-alasan-input"
                            className="w-full min-h-[100px] p-4 rounded-xl border border-slate-200 bg-slate-50/50 text-[16px] sm:text-sm focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:border-brand-500 outline-none transition-all resize-none"
                            placeholder="Contoh: Liputan kegiatan malam / keperluan mendesak..."
                            value={formData.alasan}
                            onChange={(e) => setFormData({ ...formData, alasan: e.target.value })}
                        />
                    </div>
                    <Input
                        label="Tujuan"
                        placeholder="Contoh: Kantor Multimedia"
                        value={formData.tujuan}
                        onChange={(e) => setFormData({ ...formData, tujuan: e.target.value })}
                        className="rounded-xl"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                            type="time"
                            label="Jam Mulai Izin"
                            value={formData.jam_keluar}
                            onChange={(e) => setFormData({ ...formData, jam_keluar: e.target.value })}
                            className="rounded-xl"
                        />
                        <Input
                            type="time"
                            label="Estimasi Jam Selesai"
                            value={formData.estimasi_kembali}
                            onChange={(e) => setFormData({ ...formData, estimasi_kembali: e.target.value })}
                            className="rounded-xl"
                        />
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 sm:gap-3 pt-5 border-t border-slate-100">
                        <Button variant="outline" className="rounded-xl px-5 sm:px-6" onClick={() => setIsModalOpen(false)}>Batal</Button>
                        <Button onClick={handleSubmit} isLoading={submitting} className="rounded-xl bg-brand-600 hover:bg-brand-700 px-6 sm:px-8 text-white shadow-sm">
                            Kirim Pengajuan
                        </Button>
                    </div>
                </div>
            </Modal>

            <div className="space-y-4">
                <div className="flex items-center gap-2 px-2">
                    <History size={20} className="text-brand-500" aria-hidden="true" />
                    <h2 className="text-xl font-bold text-slate-800">Riwayat Pengajuan</h2>
                </div>

                {error && (
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-3">
                        <AlertCircle size={20} aria-hidden="true" />
                        <p className="text-sm font-medium">{error}</p>
                    </div>
                )}

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {isLoading ? (
                        [1, 2, 3].map((i) => (
                            <div key={i} className="h-40 rounded-2xl animate-pulse bg-slate-100"></div>
                        ))
                    ) : izinList.length === 0 ? (
                        <div className="col-span-full py-14 flex flex-col items-center justify-center bg-white/80 rounded-2xl border border-dashed border-slate-200">
                            <div className="p-4 bg-slate-50 rounded-full mb-3">
                                <MapPin size={32} className="text-slate-400" aria-hidden="true" />
                            </div>
                            <p className="text-slate-600 font-semibold text-sm">Belum ada riwayat pengajuan izin.</p>
                            <p className="text-xs text-slate-400 mt-1">Gunakan tombol Pengajuan Baru untuk membuat permohonan izin.</p>
                        </div>
                    ) : (
                        izinList.map((izin) => (
                            <div key={izin.id} className="group p-5 rounded-2xl border border-slate-200/80 bg-white hover:border-brand-300 transition-all duration-200 flex flex-col shadow-sm">
                                <div className="flex justify-between items-start gap-2 mb-4">
                                    <div className="flex flex-col min-w-0">
                                        <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                                            <Calendar size={14} aria-hidden="true" />
                                            <span className="text-xs font-bold uppercase tracking-wider">
                                                {format(new Date(izin.jam_keluar), 'dd MMM yyyy', { locale: id })}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-brand-600 font-bold">
                                            <Clock size={14} aria-hidden="true" />
                                            <span className="text-xs">
                                                {format(new Date(izin.jam_keluar), 'HH:mm')} - {izin.estimasi_kembali ? format(new Date(izin.estimasi_kembali), 'HH:mm') : '?'} (Selesai)
                                            </span>
                                        </div>
                                    </div>
                                    <span className={`px-3 py-1 rounded-full text-xs sm:text-[10px] font-bold uppercase tracking-widest border ${izin.status === 'approved'
                                        ? 'bg-brand-50 text-brand-700 border-brand-200'
                                        : izin.status === 'rejected'
                                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                                            : 'bg-amber-50 text-amber-700 border-amber-200'
                                        }`}>
                                        {izin.status === 'approved' ? 'Disetujui' :
                                            izin.status === 'rejected' ? 'Ditolak' : 'Menunggu'}
                                    </span>
                                </div>

                                <div className="space-y-3 flex-1">
                                    <div className="flex items-start gap-2">
                                        <div className="mt-1 p-1 bg-slate-100 rounded-md">
                                            <MapPin size={12} className="text-slate-500" aria-hidden="true" />
                                        </div>
                                        <p className="text-sm font-bold text-slate-700 line-clamp-1">{izin.tujuan || 'Tanpa Tujuan'}</p>
                                    </div>
                                    <p className="text-xs text-slate-600 line-clamp-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                        {izin.alasan}
                                    </p>
                                    {izin.catatan_approval && (
                                        <p className={`text-xs p-2.5 rounded-xl border ${
                                            izin.status === 'rejected'
                                                ? 'bg-rose-50/80 border-rose-200 text-rose-700'
                                                : 'bg-brand-50/60 border-brand-100 text-brand-800'
                                        }`}>
                                            <strong>Catatan Staf:</strong> {izin.catatan_approval}
                                        </p>
                                    )}
                                </div>

                                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <UserAvatar
                                            src={izin.user?.avatar_url || user?.avatarUrl}
                                            name={izin.user?.full_name || izin.user?.nama || user?.fullName || 'Pemohon'}
                                            size="xs"
                                        />
                                        <span className="text-xs sm:text-[11px] font-medium text-slate-600 truncate">
                                            {izin.user?.full_name || izin.user?.nama || user?.fullName || 'Pemohon'}
                                        </span>
                                    </div>
                                    {izin.status === 'approved' ? (
                                        <CheckCircle2 size={16} className="text-brand-600" aria-hidden="true" />
                                    ) : izin.status === 'rejected' ? (
                                        <XCircle size={16} className="text-rose-600" aria-hidden="true" />
                                    ) : (
                                        <AlertCircle size={16} className="text-amber-600" aria-hidden="true" />
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    )
}
