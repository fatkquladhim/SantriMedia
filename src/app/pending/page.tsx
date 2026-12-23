// src/app/pending/page.tsx
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useAuthStore } from '@/stores/authStore'
import {
    AuthShell,
    BrandHero,
    BrandShowcase,
    FormPanel,
} from '@/components/brand/BrandCanvas'
import { Ban, Clock, LogOut, PauseCircle, RefreshCw, XCircle } from 'lucide-react'

const btnPrimary =
    'flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-4 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm'

const btnGhost =
    'flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold tracking-wide text-slate-700 transition-all duration-200 hover:bg-slate-50 active:scale-[0.99] sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm'

export default function PendingPage() {
    const { user, isAuthenticated, isLoading, fetchUser, logout } = useAuthStore()
    const router = useRouter()
    const [refreshing, setRefreshing] = useState(false)

    // Halaman ini hanya untuk akun yang belum active. Kalau ternyata
    // sudah active, middleware akan mengarahkan ke dashboard.
    useEffect(() => {
        if (!isLoading && !isAuthenticated) router.replace('/login')
    }, [isLoading, isAuthenticated, router])

    const handleRefresh = async () => {
        setRefreshing(true)
        // Refresh sesi Supabase supaya user_metadata terbaru (hasil approval
        // admin) ikut terbawa ke JWT.
        const supabase = createClient()
        await supabase.auth.refreshSession()
        await fetchUser()
        setRefreshing(false)
        if (useAuthStore.getState().user?.status === 'active') {
            router.replace('/dashboard/profile')
        }
    }

    const isRejected = user?.status === 'rejected'
    const isInactive = user?.status === 'inactive'
    const isBanned = user?.status === 'banned'

    return (
        <AuthShell>
            <BrandHero eyebrow="WELCOME TO">
                <BrandShowcase
                    title="Santri Media"
                    tagline="Portal ekosistem digital santri kreatif dan inovatif. Wadah kolaborasi teknologi & multimedia."
                    pills={['Cyber', 'Desain', 'Foto', 'Video', 'Audio']}
                />
            </BrandHero>

            <FormPanel>
                {!isAuthenticated || !user ? (
                    <div className="flex items-center justify-center gap-3 py-12 text-sm text-slate-500">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Memuat status akun...
                    </div>
                ) : isBanned ? (
                    <>
                        <div className="mb-2 flex flex-col items-center text-center">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100 sm:mb-5 sm:h-16 sm:w-16">
                                <Ban size={30} />
                            </div>
                            <h2 className="text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
                                Akun Dibekukan
                            </h2>
                            <p className="mt-1.5 max-w-[42ch] text-xs text-slate-500 sm:mt-2 sm:text-sm">
                                {user.statusReason
                                    ? `Alasan: ${user.statusReason}`
                                    : 'Akses akun Anda telah dibekukan oleh admin.'}
                            </p>
                        </div>

                        <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50/50 p-3 sm:mt-5 sm:rounded-2xl sm:p-4">
                            <p className="text-xs font-semibold uppercase tracking-widest text-rose-700/70">
                                Email terdaftar
                            </p>
                            <p className="mt-1 break-all font-mono text-xs text-slate-700">{user.email}</p>
                        </div>

                        <p className="mt-4 text-center text-xs text-slate-500 sm:text-sm">
                            Hubungi pengurus atau admin pesantren untuk informasi pemulihan akun.
                        </p>

                        <div className="mt-4 flex flex-col gap-3 sm:mt-6 sm:flex-row">
                            <button
                                type="button"
                                onClick={() => logout().then(() => router.push('/login'))}
                                className={btnPrimary}
                            >
                                <LogOut size={16} />
                                Keluar
                            </button>
                        </div>
                    </>
                ) : isInactive ? (
                    <>
                        <div className="mb-2 flex flex-col items-center text-center">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100 sm:mb-5 sm:h-16 sm:w-16">
                                <PauseCircle size={30} />
                            </div>
                            <h2 className="text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
                                Akun Non-Aktif
                            </h2>
                            <p className="mt-1.5 max-w-[44ch] text-xs text-slate-500 sm:mt-2 sm:text-sm">
                                {user.statusReason
                                    ? `Keterangan: ${user.statusReason}`
                                    : 'Akun Anda saat ini berstatus non-aktif (alumni atau sedang tidak aktif di kepengurusan). Riwayat karya dan portofolio publik Anda tetap tersimpan.'}
                            </p>
                        </div>

                        <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50/50 p-3 sm:mt-5 sm:rounded-2xl sm:p-4">
                            <p className="text-xs font-semibold uppercase tracking-widest text-amber-700/80">
                                Email terdaftar
                            </p>
                            <p className="mt-1 break-all font-mono text-xs text-slate-700">{user.email}</p>
                        </div>

                        <div className="mt-4 flex flex-col gap-3 sm:mt-6 sm:flex-row">
                            <button
                                type="button"
                                onClick={handleRefresh}
                                disabled={refreshing}
                                className={btnPrimary}
                            >
                                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                                {refreshing ? 'Memeriksa...' : 'Cek Status'}
                            </button>
                            <button
                                type="button"
                                onClick={() => logout().then(() => router.push('/login'))}
                                className={btnGhost}
                            >
                                <LogOut size={16} />
                                Keluar
                            </button>
                        </div>
                    </>
                ) : isRejected ? (
                    <>
                        <div className="mb-2 flex flex-col items-center text-center">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100 sm:mb-5 sm:h-16 sm:w-16">
                                <XCircle size={30} />
                            </div>
                            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                                Pendaftaran Ditolak
                            </h2>
                            <p className="mt-1.5 max-w-[42ch] text-xs text-slate-500 sm:mt-2 sm:text-sm">
                                {user.rejectionReason
                                    ? `Alasan: ${user.rejectionReason}`
                                    : 'Pendaftaran Anda tidak disetujui admin.'}
                            </p>
                        </div>

                        <div className="mt-3 rounded-xl border border-brand-100 bg-brand-50/60 p-3 sm:mt-6 sm:rounded-2xl sm:p-4">
                            <p className="text-xs sm:text-[10px] font-semibold uppercase tracking-widest text-brand-700/70">
                                Email terdaftar
                            </p>
                            <p className="mt-1 break-all font-mono text-xs text-slate-600">{user.email}</p>
                        </div>

                        <p className="mt-4 text-center text-xs sm:text-[11px] text-slate-500 sm:mt-5 sm:text-sm">
                            Jika Anda merasa ini keliru, hubungi admin untuk memeriksa kembali.
                        </p>

                        <div className="mt-4 flex flex-col gap-3 sm:mt-6 sm:flex-row">
                            <button
                                type="button"
                                onClick={() => logout().then(() => router.push('/login'))}
                                className={btnPrimary}
                            >
                                <LogOut size={16} />
                                Keluar
                            </button>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="mb-2 flex flex-col items-center text-center">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 sm:mb-5 sm:h-16 sm:w-16">
                                <Clock size={30} />
                            </div>
                            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                                Menunggu Persetujuan Admin
                            </h2>
                            <p className="mt-1.5 max-w-[46ch] text-xs text-slate-500 sm:mt-2 sm:text-sm">
                                Akun Anda sudah terdaftar dan email sudah diverifikasi. Anda belum bisa masuk
                                aplikasi sampai admin menyetujui pendaftaran.
                            </p>
                        </div>

                        <div className="mt-3 rounded-xl border border-brand-100 bg-brand-50/60 p-3 sm:mt-6 sm:rounded-2xl sm:p-4">
                            <p className="text-xs sm:text-[10px] font-semibold uppercase tracking-widest text-brand-700/70">
                                Email terdaftar
                            </p>
                            <p className="mt-1 break-all font-mono text-xs text-slate-600">{user.email}</p>
                        </div>

                        <div className="mt-4 space-y-2 sm:mt-6">
                            {['Email terverifikasi', 'Antrean persetujuan admin', 'NIS dibuat otomatis saat disetujui'].map(
                                (label, i) => (
                                    <div key={label} className="flex items-center gap-3 text-xs text-slate-500 sm:text-sm">
                                        <span
                                            className={`flex h-5 w-5 items-center justify-center rounded-full text-xs sm:text-[10px] font-bold ${i === 0
                                                ? 'bg-brand-600 text-white'
                                                : 'border border-brand-200 text-brand-700/60'
                                                }`}
                                        >
                                            {i === 0 ? '✓' : i + 1}
                                        </span>
                                        {label}
                                    </div>
                                )
                            )}
                        </div>

                        <div className="mt-4 flex flex-col gap-3 sm:mt-7 sm:flex-row">
                            <button
                                type="button"
                                onClick={handleRefresh}
                                disabled={refreshing}
                                className={btnPrimary}
                            >
                                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                                {refreshing ? 'Memeriksa...' : 'Cek Status'}
                            </button>
                            <button
                                type="button"
                                onClick={() => logout().then(() => router.push('/login'))}
                                className={btnGhost}
                            >
                                <LogOut size={16} />
                                Keluar
                            </button>
                        </div>
                    </>
                )}
            </FormPanel>
        </AuthShell>
    )
}
