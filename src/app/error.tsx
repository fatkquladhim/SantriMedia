'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, RefreshCw, Home } from 'lucide-react'
import {
    AuthShell,
    BrandHero,
    BrandShowcase,
    FormPanel,
} from '@/components/brand/BrandCanvas'

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    useEffect(() => {
        console.error('Unhandled app error:', error)
    }, [error])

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
                <div className="flex flex-col items-center text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100 sm:mb-5 sm:h-16 sm:w-16">
                        <AlertTriangle size={30} strokeWidth={2} />
                    </div>
                    <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                        Terjadi Kendala Sistem
                    </h2>
                    <p className="mt-1.5 max-w-[42ch] text-xs text-slate-500 sm:mt-2 sm:text-sm">
                        Mohon maaf, aplikasi mengalami kesalahan tak terduga. Silakan coba muat ulang halaman.
                    </p>
                </div>

                {error?.message && (
                    <div className="mt-3 w-full break-all rounded-xl border border-rose-200 bg-rose-50 p-3 text-left font-mono text-xs text-rose-700 sm:mt-6 sm:rounded-2xl sm:text-xs">
                        {error.message}
                    </div>
                )}

                <div className="mt-4 flex flex-col gap-3 sm:mt-8 sm:flex-row">
                    <button
                        type="button"
                        onClick={() => reset()}
                        className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-4 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 active:scale-[0.99] sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm"
                    >
                        <RefreshCw size={16} />
                        Coba Lagi
                    </button>
                    <Link scroll={false} href="/dashboard" className="flex-1">
                        <button
                            type="button"
                            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold tracking-wide text-slate-700 transition-all duration-200 hover:bg-slate-50 active:scale-[0.99] sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm"
                        >
                            <Home size={16} />
                            Dashboard
                        </button>
                    </Link>
                </div>
            </FormPanel>
        </AuthShell>
    )
}
