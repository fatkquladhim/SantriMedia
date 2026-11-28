'use client'

import { useState, Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { clearSessionCache } from '@/lib/api'
import { createClient } from '@/lib/supabase/client'
import { Input } from '@/components/ui/Input'
import {
    AuthShell,
    BrandHero,
    BrandShowcase,
    FormPanel,
    FormDivider,
} from '@/components/brand/BrandCanvas'
import { AlertCircle, Loader2 } from 'lucide-react'

const fieldCls =
    'min-h-[44px] rounded-xl border-slate-200 bg-[#F4F7F6] px-4 py-2.5 text-xs shadow-none transition duration-150 placeholder:text-slate-400 focus-visible:border-brand-500 focus-visible:bg-white focus-visible:ring-4 focus-visible:ring-brand-500/15 sm:min-h-[48px] sm:rounded-2xl sm:py-3 sm:text-sm'

const labelCls = 'mb-1.5 block text-xs font-semibold text-slate-700'

const submitCls =
    'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-6 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 hover:shadow-lg hover:shadow-brand-500/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm'

const circleCls =
    'relative flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm transition hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:h-12 sm:w-12 before:absolute before:-inset-0.5 before:content-[\'\']'

const REMEMBER_KEY = 'santri-media:remembered-email'

const HERO_PILLS = ['Cyber', 'Desain', 'Foto', 'Video', 'Audio']

function LoginForm() {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [remember, setRemember] = useState(true)
    const [isLoading, setIsLoading] = useState(false)
    const [oauthLoading, setOauthLoading] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)

    const router = useRouter()
    const searchParams = useSearchParams()
    const { fetchUser } = useAuthStore()

    const urlError = searchParams.get('error')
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
            setError('Profil belum dapat dimuat. Silakan coba kembali.')
            setIsLoading(false)
            return
        } else if (u.status !== 'active') {
            router.replace('/pending', { scroll: false })
        } else if (!u.isProfileComplete) {
            router.replace('/dashboard/profile', { scroll: false })
        } else {
            router.replace('/dashboard', { scroll: false })
        }
    }

    const handleOAuthLogin = async (provider: 'google' | 'github') => {
        clearUrlError()
        setOauthLoading(provider)
        setError(null)
        const supabase = createClient()

        const { error: authError } = await supabase.auth.signInWithOAuth({
            provider,
            options: {
                // Kembali ke origin yang sedang dibuka visitor (localhost atau devtunnels), bukan nilai build-time.
                redirectTo: `${window.location.origin}/auth/callback`,
                queryParams: provider === 'google' ? {
                    access_type: 'offline',
                    prompt: 'consent',
                } : undefined,
            }
        })

        if (authError) {
            setError(authError.message)
            setOauthLoading(null)
        }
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
                <div id="masuk" className="mb-6 text-center sm:mb-8 sm:text-left">
                    <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                        Masuk ke Akun Anda
                    </h2>
                    <p className="mt-1.5 text-xs font-normal text-slate-500 sm:mt-2 sm:text-sm">
                        Silakan masukkan detail akun santri Anda untuk melanjutkan.
                    </p>
                </div>

                {visibleError && (
                    <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 sm:text-sm">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <p>{visibleError}</p>
                    </div>
                )}

                <form id="login-form" onSubmit={handleLogin} className="space-y-4">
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
                            <button
                                type="button"
                                onClick={() => setError('Kata sandi diatur oleh admin pesantren. Hubungi admin untuk reset akun.')}
                                className="relative text-xs font-semibold text-brand-600 transition hover:text-brand-700 before:absolute before:-inset-y-3.5 before:-inset-x-1 before:content-['']"
                            >
                                Lupa password?
                            </button>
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
                        <button type="submit" disabled={isLoading || oauthLoading !== null} className={submitCls}>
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

                <div className="flex items-center justify-center gap-3 sm:gap-4">
                    <button
                        type="button"
                        aria-label="Masuk dengan Google"
                        onClick={() => handleOAuthLogin('google')}
                        disabled={isLoading || oauthLoading !== null}
                        className={circleCls + ' hover:bg-slate-50'}
                    >
                        {oauthLoading === 'google' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-slate-400 sm:h-5 sm:w-5" aria-hidden="true" />
                        ) : (
                            <svg className="h-4 w-4 sm:h-5 sm:w-5" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z" fill="#EA4335" />
                                <path d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z" fill="#4285F4" />
                                <path d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 10.8 0 12s.7 2.3 1.9 4.7l3.7-2.9z" fill="#FBBC05" />
                                <path d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 6.3 10.1 6.3z" fill="#34A853" />
                            </svg>
                        )}
                    </button>
                    <button
                        type="button"
                        aria-label="Masuk dengan GitHub"
                        onClick={() => handleOAuthLogin('github')}
                        disabled={isLoading || oauthLoading !== null}
                        className={circleCls + ' hover:bg-slate-50'}
                    >
                        {oauthLoading === 'github' ? (
                            <Loader2 className="h-4 w-4 animate-spin text-slate-400 sm:h-5 sm:w-5" aria-hidden="true" />
                        ) : (
                            <svg className="h-4 w-4 text-slate-800 sm:h-5 sm:w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" fillRule="evenodd" />
                            </svg>
                        )}
                    </button>
                    <button
                        type="submit"
                        form="login-form"
                        aria-label="Masuk dengan Santri ID"
                        disabled={isLoading || oauthLoading !== null}
                        className={circleCls + ' group hover:bg-brand-50'}
                    >
                        <span className="text-xs font-extrabold text-brand-600 transition-transform group-hover:scale-110 sm:text-sm">
                            ID
                        </span>
                    </button>
                </div>

                <div className="mt-6 text-center sm:mt-8">
                    <p className="text-xs text-slate-500">
                        Belum punya akun?{' '}
                        <button
                            type="button"
                            onClick={() => router.push('/register', { scroll: false })}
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
