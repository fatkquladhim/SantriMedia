'use client'

import { useState, Suspense, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { clearSessionCache } from '@/lib/api'
import { createClient } from '@/lib/supabase/client'
import { Input } from '@/components/ui/Input'
import { OAuthButtons } from '@/components/auth/OAuthButtons'
import {
    AuthShell,
    BrandHero,
    BrandShowcase,
    FormPanel,
    FormDivider,
} from '@/components/brand/BrandCanvas'
import { AlertCircle, Loader2 } from 'lucide-react'

const fieldCls =
    'min-h-[44px] rounded-xl border-slate-200 bg-[#F4F7F6] dark:bg-slate-900 dark:border-slate-700 px-4 py-2.5 text-[16px] shadow-none transition duration-150 placeholder:text-slate-400 focus-visible:border-brand-500 focus-visible:bg-white dark:focus-visible:bg-slate-950 focus-visible:ring-4 focus-visible:ring-brand-500/15 sm:min-h-[48px] sm:rounded-2xl sm:py-3 sm:text-sm'

const labelCls = 'mb-1.5 block text-xs font-semibold text-slate-700'

const submitCls =
    'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-6 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 hover:shadow-lg hover:shadow-brand-500/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm'

const REMEMBER_KEY = 'santri-media:remembered-email'

const HERO_PILLS = ['Cyber', 'Desain', 'Foto', 'Video', 'Audio']

function LoginForm() {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [remember, setRemember] = useState(true)
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const router = useRouter()
    const searchParams = useSearchParams()
    const { fetchUser } = useAuthStore()

    const rawUrlError = searchParams.get('error')
    const urlError = rawUrlError === 'auth_callback_failed'
        ? 'Tautan verifikasi tidak valid atau sudah kedaluwarsa. Jika email sudah terverifikasi, silakan langsung login.'
        : rawUrlError
    const isJustVerified = searchParams.get('verified') === '1'
    const visibleError = error || urlError

    // Email terakhir hanya dibaca setelah mount supaya markup SSR tetap identik.
    useEffect(() => {
        const saved = localStorage.getItem(REMEMBER_KEY)
        // eslint-disable-next-line react-hooks/set-state-in-effect -- satu kali baca, tidak berantai
        if (saved) setEmail(saved)
    }, [])

    const clearUrlError = () => {
        if (urlError) window.history.replaceState({}, '', '/login')
    }

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault()
        clearUrlError()
        setIsLoading(true)
        setError(null)

        const supabase = createClient()
        const { error: authError } = await supabase.auth.signInWithPassword({
            email,
            password,
        })

        if (authError) {
            setError(authError.message)
            setIsLoading(false)
            return
        }

        if (remember) {
            localStorage.setItem(REMEMBER_KEY, email.trim())
        } else {
            localStorage.removeItem(REMEMBER_KEY)
        }

        clearSessionCache()
        await fetchUser()

        // Arahkan berdasarkan status akun terbaru dari backend, bukan klaim JWT lama.
        const u = useAuthStore.getState().user
        if (!u) {
            router.push('/login')
        } else if (u.status !== 'active') {
            router.push('/pending')
        } else if (u.baseRole !== 'admin' && !u.isProfileComplete) {
            router.push('/dashboard/profile')
        } else {
            router.push('/dashboard')
        }
        router.refresh()
    }

    return (
        <AuthShell>
            <BrandHero
                eyebrow="WELCOME TO"
                footer={
                    <>
                        <a href="#masuk" className="transition-colors duration-150 hover:text-brand-100">
                            MASUK PORTAL
                        </a>
                        <span className="font-normal opacity-60">|</span>
                        <a href="#pelajari" className="transition-colors duration-150 hover:text-brand-100">
                            PELAJARI LEBIH LANJUT
                        </a>
                    </>
                }
            >
                <BrandShowcase
                    id="pelajari"
                    title="Santri Media"
                    tagline="Portal ekosistem digital santri kreatif dan inovatif. Wadah kolaborasi teknologi & multimedia."
                    pills={HERO_PILLS}
                />
            </BrandHero>

            <FormPanel>
                <div id="masuk" className="mb-4 text-center sm:mb-7 lg:text-left">
                    <h2 className="text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl sm:font-extrabold">
                        Masuk ke Akun
                    </h2>
                    <p className="mt-1 hidden text-xs font-normal text-slate-500 sm:block sm:mt-2 sm:text-sm">
                        Masukkan email dan kata sandi akun santri Anda.
                    </p>
                </div>

                {isJustVerified && !visibleError && (
                    <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-700 sm:mb-4 sm:p-3 sm:text-sm">
                        Email Anda berhasil diverifikasi. Silakan login untuk melihat status persetujuan akun.
                    </div>
                )}

                {visibleError && (
                    <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-600 sm:mb-4 sm:p-3 sm:text-sm">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <p>{visibleError}</p>
                    </div>
                )}

                <form id="login-form" onSubmit={handleLogin} className="space-y-3 sm:space-y-4">
                    <div>
                        <label className={labelCls} htmlFor="email">Alamat Email</label>
                        <div className="relative">
                            <Input
                                id="email"
                                name="email"
                                type="email"
                                placeholder="nama@pesantren.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                autoComplete="email"
                                required
                                disabled={isLoading}
                                className={fieldCls}
                            />
                        </div>
                    </div>

                    <div>
                        <div className="mb-1.5 flex items-center justify-between">
                            <label className="block text-xs font-semibold text-slate-700" htmlFor="password">
                                Password
                            </label>
                            <Link
                                href="/forgot-password"
                                className="relative text-xs font-semibold text-brand-600 transition hover:text-brand-700 hover:underline before:absolute before:-inset-y-3 before:-inset-x-1 before:content-['']"
                            >
                                Lupa password?
                            </Link>
                        </div>
                        <div className="relative">
                            <Input
                                id="password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                placeholder="Masukkan kata sandi"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="current-password"
                                required
                                disabled={isLoading}
                                className={fieldCls + ' pr-11'}
                            />
                            <button
                                type="button"
                                aria-label="Tampilkan atau sembunyikan kata sandi"
                                onClick={() => setShowPassword((v) => !v)}
                                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-lg"
                            >
                                {showPassword ? (
                                    <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.582 11.94a3 3 0 11-3.56-4.018M3.793 3.793C2.586 5.126 1.648 6.726 1.097 8.504c-.19.643-.19 1.349 0 1.992C1.884 12.94 4.581 16 12 16c1.236 0 2.36-.082 3.363-.226M9.879 15.746A9.6 9.6 0 0012 16c7.419 0 10.116-3.06 10.903-5.504a2.5 2.5 0 000-1.992A11.3 11.3 0 0018.94 4.81M9.88 5.218A9.57 9.57 0 0112 5c7.419 0 10.116 3.06 10.903 5.504" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3l18 18" />
                                    </svg>
                                ) : (
                                    <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                                        <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                                    </svg>
                                )}
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center pt-1">
                        <input
                            id="remember"
                            type="checkbox"
                            checked={remember}
                            onChange={(e) => setRemember(e.target.checked)}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-600 focus-visible:ring-brand-500"
                        />
                        <label htmlFor="remember" className="relative ml-2 cursor-pointer select-none text-xs text-slate-600 before:absolute before:-inset-y-3.5 before:-inset-x-2 before:content-['']">
                            Ingat saya di perangkat ini
                        </label>
                    </div>

                    <div className="pt-2">
                        <button type="submit" disabled={isLoading} className={submitCls}>
                            {isLoading ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                    Memeriksa...
                                </>
                            ) : (
                                'Masuk Sekarang'
                            )}
                        </button>
                    </div>
                </form>

                <FormDivider label="atau masuk dengan" />

                <OAuthButtons
                    mode="login"
                    disabled={isLoading}
                    onStart={() => {
                        clearUrlError()
                        setError(null)
                    }}
                    onError={setError}
                />

                <div className="mt-4 text-center sm:mt-6">
                    <p className="text-xs text-slate-500">
                        Belum punya akun?{' '}
                        <button
                            type="button"
                            onClick={() => router.push('/register')}
                            className="relative font-bold text-brand-600 transition hover:text-brand-700 hover:underline before:absolute before:-inset-y-3.5 before:-inset-x-1 before:content-['']"
                        >
                            Daftar sekarang
                        </button>
                    </p>
                </div>
            </FormPanel>
        </AuthShell>
    )
}

export default function LoginPage() {
    return (
        <Suspense fallback={
            <div className="flex min-h-screen items-center justify-center bg-brand-50">
                <Loader2 className="h-6 w-6 animate-spin text-brand-500" aria-label="Memuat halaman login" />
            </div>
        }>
            <LoginForm />
        </Suspense>
    )
}
