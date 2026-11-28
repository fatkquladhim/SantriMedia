'use client'

import Link from 'next/link'
import { AlertCircle, ArrowLeft, Home } from 'lucide-react'
import {
    AuthShell,
    BrandHero,
    BrandShowcase,
    FormPanel,
} from '@/components/brand/BrandCanvas'

export default function NotFound() {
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
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 sm:mb-5 sm:h-16 sm:w-16">
                        <AlertCircle size={30} strokeWidth={2} />
                    </div>
                    <p className="text-4xl font-extrabold leading-none tracking-tight text-brand-500/30 sm:text-5xl">
                        404
                    </p>
                    <h2 className="mt-2 text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:mt-3 sm:text-3xl">
                        Halaman Tidak Ditemukan
                    </h2>
                    <p className="mt-1.5 max-w-[38ch] text-xs text-slate-500 sm:mt-2 sm:text-sm">
                        Halaman yang Anda tuju tidak ditemukan atau telah dipindahkan ke tautan lain.
                    </p>
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:mt-8 sm:flex-row">
                    <button
                        type="button"
                        onClick={() => window.history.back()}
                        className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold tracking-wide text-slate-700 transition-all duration-200 hover:bg-slate-50 active:scale-[0.99] sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm"
                    >
                        <ArrowLeft size={16} />
                        Kembali
                    </button>
                    <Link scroll={false} href="/dashboard" className="flex-1">
                        <button
                            type="button"
                            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-4 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 active:scale-[0.99] sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm"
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
